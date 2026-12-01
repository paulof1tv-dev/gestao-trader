#!/usr/bin/env node
/* ============================================================
   diario-cli — ferramenta para o Claude (ou para você) gravar no diário online.

   Entra no Supabase com a chave pessoal (dtk_) ou com o login de QUEM usa (igual ao app),
   então as mesmas regras de segurança valem: só enxerga e altera os dados dessa conta.
   Tudo que grava aqui leva a marca "✦ Claude" (origem = claude).

   Configuração: copie .env.local.example para .env.local e preencha.
   Uso:        node scripts/diario-cli.mjs ajuda
   Sem dependências: precisa só do Node 18+.
   ============================================================ */
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { extname, basename, join, dirname, isAbsolute, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const DTMap = require(join(RAIZ, 'web', 'js', 'mapping.js'));

const TABELAS = DTMap.TABELAS;
const TABELAS_USO = TABELAS.filter((t) => t !== 'dias_pessoal');     // a parte pessoal do dia é gravada junto com o dia
const DOCS = DTMap.DOCS;
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' };
const MAX_IMG = 10 * 1024 * 1024;

const AJUDA = `Diário Trading B3 — linha de comando

  ajuda                                   mostra esta tela
  whoami                                  confere o login e mostra a conta
  list <tabela> [--de=AAAA-MM-DD] [--ate=AAAA-MM-DD]
  get <tabela> <chave>
  upsert <tabela> [arquivo.json]          grava 1 registro ou uma lista (sem arquivo: lê da entrada padrão)
        --replace                         troca o registro inteiro (padrão: só atualiza os campos enviados)
  delete <tabela> <chave>
  doc get <documento>                     lê um documento (veja a lista abaixo)
  doc set <documento> [arquivo.json]      (padrão: mistura com o que já existe; --replace troca tudo)
  print <chave-da-operação> <imagem> [--legenda="texto"]
  imagem-estudo <caminho-no-estudo> <imagem>   imagem de um estudo (pasta COMPARTILHADA)
        ex.: imagem-estudo prints/estudos/2026-12-01/dia_2026-12-01_WIN_estudo.png ./saida/dia.png
  import <diario.js|arquivo.json> [--prints=pasta] [--candles=estudos_candles.js] [--sobrescrever] [--dry]
        (leva também os candles e as imagens dos estudos; os candles são achados ao lado do diário)
  export [arquivo.json]                   cópia de segurança em JSON (config e disciplina já juntas)

COMPARTILHADO (as duas contas leem e editam o mesmo registro; cada mudança entra no histórico):
  tabelas   setups, agenda, dias (só a pré-abertura), estudos, licoes
  documentos config, curso, disciplina, backtests, backtests_candles
PESSOAL (só da sua conta):
  tabelas   operacoes, alertas, videos, conteudo
  documentos meta, config_pessoal (capital e risco), disciplina_pessoal (degrau, placar)
  Em "dias" você manda tudo junto: a parte pessoal (licao, seguiu_regras, violou_stop_diario,
  sem_operacao_motivo, notas) é separada sozinha e fica só com você.

A resposta sai em JSON na saída padrão; avisos e erros saem no stderr.`;

/* ---------- ambiente ---------- */
export function lerEnv(base = process.env, raiz = RAIZ) {
  const env = { ...base };
  const arq = base.DIARIO_ENV_FILE || join(raiz, '.env.local');      // DIARIO_ENV_FILE: outro arquivo de configuração (os testes usam para não ler o seu .env.local de verdade)
  if (existsSync(arq)) {
    for (const linha of readFileSync(arq, 'utf8').split(/\r?\n/)) {
      if (/^\s*#/.test(linha)) continue;
      const m = linha.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (!m) continue;
      let v = m[2];
      if (/^(['"]).*\1$/.test(v)) v = v.slice(1, -1);
      if (env[m[1]] === undefined || env[m[1]] === '') env[m[1]] = v;
    }
  }
  return env;
}

/* ---------- cliente HTTP ---------- */
export class Api {
  constructor(env) {
    this.url = String(env.SUPABASE_URL || '').replace(/\/+$/, '');
    this.anon = env.SUPABASE_ANON_KEY || '';
    this.email = env.DIARIO_EMAIL || '';
    this.senha = env.DIARIO_PASSWORD || '';
    this.chave = String(env.DIARIO_CHAVE || '').trim();       // chave pessoal de API (Config > Chaves de acesso): dispensa e-mail e senha
    this.token = null; this.uid = null; this.seq = 0; this.acesso = null;
  }

  async req(method, caminho, { body, headers = {}, _outraVez = false } = {}) {
    const h = { apikey: this.anon, ...headers };
    if (this.token) h.Authorization = 'Bearer ' + this.token;
    const res = await fetch(this.url + caminho, { method, headers: h, body });
    if (res.status === 401 && this.chave && this.token && !_outraVez) {        // a sessão da chave dura 1 hora: renova e repete uma vez
      this.token = null;
      await this.login();
      return this.req(method, caminho, { body, headers, _outraVez: true });
    }
    const txt = await res.text();
    let dados = null;
    try { dados = txt ? JSON.parse(txt) : null; } catch { dados = txt; }
    if (!res.ok) {
      const msg = (dados && typeof dados === 'object' && (dados.message || dados.msg || dados.error_description || dados.error)) || res.statusText || 'erro';
      const e = new Error(`${method} ${caminho.split('?')[0]} → ${res.status}: ${msg}`);
      e.status = res.status; e.corpo = dados;
      throw e;
    }
    return dados;
  }

  json(method, caminho, corpo, headers = {}) {
    return this.req(method, caminho, { body: corpo === undefined ? undefined : JSON.stringify(corpo), headers: { 'Content-Type': 'application/json', ...headers } });
  }

  async login() {
    if (this.token) return this;
    if (this.chave) return this.loginComChave();
    if (this.url && this.anon && !this.email && !this.senha) {       // .env.local já com os dados do Supabase, só falta a chave da pessoa
      throw new Error('Faltam no .env.local: DIARIO_CHAVE. Crie a sua no site em Config → Chaves de acesso → Criar chave e cole depois de DIARIO_CHAVE= (nunca use a chave de outra pessoa).');
    }
    const falta = ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'DIARIO_EMAIL', 'DIARIO_PASSWORD'].filter((k) => !{ SUPABASE_URL: this.url, SUPABASE_ANON_KEY: this.anon, DIARIO_EMAIL: this.email, DIARIO_PASSWORD: this.senha }[k]);
    if (falta.length) throw new Error(`Faltam no .env.local: ${falta.join(', ')} (ou DIARIO_CHAVE no lugar de e-mail e senha). Copie .env.local.example e preencha.`);
    try {
      const r = await this.json('POST', '/auth/v1/token?grant_type=password', { email: this.email, password: this.senha });
      this.token = r.access_token; this.uid = r.user && r.user.id; this.userEmail = r.user && r.user.email; this.acesso = 'senha';
    } catch (e) {
      if (e.status === 400 || e.status === 401) throw new Error('Login recusado: confira DIARIO_EMAIL e DIARIO_PASSWORD no .env.local.');
      throw e;
    }
    return this;
  }

  /** Troca a chave pessoal (dtk_…) por uma sessão de 1 hora desta pessoa (função "sessao" do Supabase). */
  async loginComChave() {
    const falta = ['SUPABASE_URL', 'SUPABASE_ANON_KEY'].filter((k) => !{ SUPABASE_URL: this.url, SUPABASE_ANON_KEY: this.anon }[k]);
    if (falta.length) throw new Error(`Faltam no .env.local: ${falta.join(', ')}. Copie .env.local.example e preencha.`);
    try {
      const r = await this.json('POST', '/functions/v1/sessao', { token: this.chave });
      this.token = r.access_token; this.uid = r.user && r.user.id; this.userEmail = r.user && r.user.email; this.acesso = 'chave';
    } catch (e) {
      if (e.status === 401) throw new Error('Chave recusada: confira DIARIO_CHAVE no .env.local. Ela pode ter sido revogada; crie outra em Config → Chaves de acesso.');
      if (e.status === 404) throw new Error('A função "sessao" ainda não está publicada neste projeto do Supabase.');
      throw e;
    }
    return this;
  }

  async buscarTudo(tabela, query = 'select=*') {
    const todos = [];
    for (let off = 0; ; off += 1000) {
      const lote = await this.req('GET', `/rest/v1/${tabela}?${query}&limit=1000&offset=${off}`);
      todos.push(...lote);
      if (lote.length < 1000) break;
    }
    return todos;
  }

  async linhasPorChave(tabela, chaves) {
    const mapa = new Map();
    const lista = [...new Set(chaves)];
    for (let i = 0; i < lista.length; i += 80) {
      const q = lista.slice(i, i + 80).map((c) => '"' + String(c).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"').join(',');
      const lote = await this.req('GET', `/rest/v1/${tabela}?select=*&chave=in.(${encodeURIComponent(q)})`);
      lote.forEach((r) => mapa.set(r.chave, r));
    }
    return mapa;
  }

  async upsertLinhas(tabela, linhas, ignorar = false) {
    for (let i = 0; i < linhas.length; i += 200) {
      await this.json('POST', `/rest/v1/${tabela}?on_conflict=${DTMap.conflito(tabela)}`, linhas.slice(i, i + 200),
        { Prefer: `resolution=${ignorar ? 'ignore' : 'merge'}-duplicates,return=minimal` });
    }
  }

  async enviarImagem(opChave, caminho) {
    const tipo = MIME[extname(caminho).toLowerCase()];
    if (!tipo) throw new Error(`Formato não aceito (use png, jpg, webp ou gif): ${caminho}`);
    const buf = readFileSync(caminho);
    if (buf.length > MAX_IMG) throw new Error(`Imagem maior que 10 MB: ${caminho}`);
    const arquivo = 'st/' + seg(opChave) + '/' + (Date.now() + this.seq++).toString(36) + '-' + nomeSeguro(basename(caminho));
    await this.req('POST', `/storage/v1/object/prints/${this.uid}/${arquivo.slice(3)}`,
      { body: buf, headers: { 'Content-Type': tipo, 'x-upsert': 'false' } });
    return arquivo;
  }

  /** Imagem dos estudos (backtests): vai para a pasta compartilhada "compartilhado", visível para todas as contas. */
  async enviarImagemEstudo(caminhoDoc, arquivoLocal) {
    const tipo = MIME[extname(arquivoLocal).toLowerCase()];
    if (!tipo) throw new Error(`Formato não aceito (use png, jpg, webp ou gif): ${arquivoLocal}`);
    const buf = readFileSync(arquivoLocal);
    if (buf.length > MAX_IMG) throw new Error(`Imagem maior que 10 MB: ${arquivoLocal}`);
    const destino = String(caminhoDoc).replace(/^prints\//, '');
    await this.req('POST', `/storage/v1/object/compartilhado/${destino.split('/').map(encodeURIComponent).join('/')}`,
      { body: buf, headers: { 'Content-Type': tipo, 'x-upsert': 'true' } });
    return destino;
  }

  async apagarPrints(opChave) {
    const dir = `${this.uid}/${seg(opChave)}`;
    const lista = await this.json('POST', '/storage/v1/object/list/prints', { prefix: dir, limit: 1000 });
    if (!Array.isArray(lista) || !lista.length) return 0;
    await this.json('DELETE', '/storage/v1/object/prints', { prefixes: lista.map((f) => `${dir}/${f.name}`) });
    return lista.length;
  }
}

/** Caminho de imagem de estudo: prints/estudos/<...>, sem "..", barra invertida, caractere de controle ou parte vazia (não sai da pasta dos estudos). */
export function caminhoDeEstudoValido(c) {
  const t = String(c || '');
  if (!/^prints\/estudos\/./.test(t) || t.includes('\\') || /[\u0000-\u001f]/.test(t)) return false;
  return t.split('/').every((parte) => parte !== '' && parte !== '.' && parte !== '..');
}
function seg(s) { return String(s).replace(/[^A-Za-z0-9._-]+/g, '_'); }
function nomeSeguro(nome) {
  return String(nome || 'print').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_').slice(-60) || 'print';
}
function deepMerge(a, b) {
  if (!ehObj(a) || !ehObj(b)) return b;
  const o = { ...a };
  for (const k of Object.keys(b)) o[k] = k in a ? deepMerge(a[k], b[k]) : b[k];
  return o;
}
function ehObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
function exigeTabela(t) {
  if (!TABELAS_USO.includes(t)) throw new Error(`Tabela desconhecida: "${t || ''}". Use: ${TABELAS_USO.join(', ')}.`);
  return t;
}
function exigeDoc(k) {
  if (!DOCS.includes(k)) throw new Error(`Documento desconhecido: "${k || ''}". Use: ${DOCS.join(', ')}.`);
  return k;
}
function lerJson(arquivo, stdin) {
  const txt = arquivo ? readFileSync(arquivo, 'utf8') : stdin;
  if (!txt || !String(txt).trim()) throw new Error('Nada para gravar: passe um arquivo .json ou envie o JSON pela entrada padrão.');
  try { return JSON.parse(String(txt).replace(/^﻿/, '')); } catch (e) { throw new Error('JSON inválido: ' + e.message); }
}

/* ---------- gravação de registros ---------- */
const ehData = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));

/**
 * Grava registros. O "dia" tem duas partes: a pré-abertura (compartilhada, tabela "dias")
 * e o relatório do dia (pessoal, tabela "dias_pessoal"); aqui você manda tudo junto e a divisão é automática.
 */
export async function gravar(api, tabela, recs, opts = {}) {
  if (tabela !== 'dias') return gravarTabela(api, tabela, recs, opts);
  const partes = recs.map((r) => {
    if (!ehObj(r)) throw new Error('Cada registro precisa ser um objeto JSON.');
    const s = DTMap.splitDia(r);
    const chave = r.id != null && r.id !== '' ? String(r.id) : r.data;
    const data = r.data || (ehData(chave) ? chave : undefined);
    return { chave, data, comp: s.comp, pess: s.pess };
  });
  const comp = partes.filter((p) => Object.keys(p.comp).some((k) => k !== 'data' && k !== 'id') || !Object.keys(p.pess).length)
    .map((p) => ({ ...p.comp, id: p.chave, ...(p.data ? { data: p.data } : {}) }));
  const pess = partes.filter((p) => Object.keys(p.pess).length)
    .map((p) => ({ ...p.pess, id: p.chave, ...(p.data ? { data: p.data } : {}) }));
  const out = comp.length ? await gravarTabela(api, 'dias', comp, opts) : [];
  if (pess.length) {
    const r2 = await gravarTabela(api, 'dias_pessoal', pess, opts);
    for (const x of r2) if (!out.some((y) => y.chave === x.chave)) out.push({ ...x, tabela: 'dias' });
  }
  return out;
}

async function gravarTabela(api, tabela, recs, { merge = true, origem = 'claude' } = {}) {
  const usados = new Map();            // ids de operação já distribuídos nesta chamada
  for (const r of recs) {
    if (!ehObj(r)) throw new Error('Cada registro precisa ser um objeto JSON.');
    if (tabela === 'operacoes' && !r.id) {
      if (!r.data) throw new Error('Operação nova precisa de "data" (AAAA-MM-DD).');
      if (!usados.has(r.data)) {
        const ja = await api.buscarTudo('operacoes', `select=chave&data=eq.${encodeURIComponent(r.data)}`);
        usados.set(r.data, ja.map((x) => x.chave));
      }
      r.id = DTMap.novoIdOp(r.data, usados.get(r.data));
      usados.get(r.data).push(r.id);
    }
  }
  const itens = recs.map((rec) => ({ rec, row: DTMap.toRow(tabela, rec, origem) }));
  const atuais = merge ? await api.linhasPorChave(tabela, itens.map((x) => x.row.chave)) : new Map();
  for (const { rec, row } of itens) {
    const a = atuais.get(row.chave);
    if (a) {
      row.dados = { ...(a.dados || {}), ...row.dados };
      if (DTMap.COM_DATA[tabela] && !rec.data) { row.data = String(a.data).slice(0, 10); row.dados.data = row.data; }
      if (tabela === 'conteudo') {
        if (!('tipo' in rec)) row.tipo = a.tipo;
        if (!('compartilhado' in rec)) row.compartilhado = a.compartilhado;
      }
    }
    if (DTMap.COM_DATA[tabela] && !/^\d{4}-\d{2}-\d{2}$/.test(String(row.data || ''))) throw new Error(`Registro "${row.chave}" sem "data" válida (AAAA-MM-DD).`);
    if (tabela === 'conteudo' && !DTMap.TIPOS_CONTEUDO.includes(row.tipo)) throw new Error(`"tipo" inválido em "${row.chave}". Use: ${DTMap.TIPOS_CONTEUDO.join(', ')}.`);
    if (tabela !== 'conteudo' && DTMap.COM_DATA[tabela]) row.dados.data = row.data;
  }
  await api.upsertLinhas(tabela, itens.map((x) => x.row));
  return itens.map((x) => ({ tabela, chave: x.row.chave, acao: atuais.has(x.row.chave) ? 'atualizado' : 'criado' }));
}

/* ---------- importação ---------- */
export function lerDiario(caminho) {
  const s = readFileSync(caminho, 'utf8').replace(/^﻿/, '').trim();
  if (!s) throw new Error('O arquivo está vazio.');
  try { return JSON.parse(s); } catch { /* tenta como diario.js */ }
  const i = s.indexOf('{'), j = s.lastIndexOf('}');
  if (i >= 0 && j > i) { try { return JSON.parse(s.slice(i, j + 1)); } catch { /* tenta executar */ } }
  const w = {};
  const ctx = vm.createContext({ window: w, self: w });
  try { vm.runInContext(s, ctx, { timeout: 5000 }); } catch (e) { throw new Error('Não consegui ler o arquivo (esperado: diario.js ou JSON do diário): ' + e.message); }
  const raw = w.DIARIO || ctx.DIARIO;
  if (!raw || typeof raw !== 'object') throw new Error('O arquivo não define window.DIARIO.');
  return raw;
}

/** Lê uma variável global de um arquivo .js do diário (ex.: window.ESTUDOS_CANDLES). */
export function lerGlobal(caminho, nome) {
  const w = {};
  const ctx = vm.createContext({ window: w, self: w });
  vm.runInContext(readFileSync(caminho, 'utf8'), ctx, { timeout: 5000 });
  return w[nome] || ctx[nome] || null;
}
/** Todos os caminhos de imagem citados nos estudos (backtests). */
export function imagensDosEstudos(bt) {
  const caminhos = new Set();
  for (const s of (bt && bt.sessoes) || []) {
    for (const p of [s.imagem, s.imagem_profit, ...((s.ops || []).map((o) => o.imagem))]) if (p && !/^(https?:|data:)/.test(p)) caminhos.add(p);
  }
  return [...caminhos];
}

export async function importar(api, arquivo, { prints, candles, sobrescrever = false, dry = false, origem = 'importado' } = {}) {
  const raw = lerDiario(arquivo);
  const base = prints ? resolve(prints) : RAIZ;
  const { docs, linhas } = DTMap.rowsFromRaw(raw, origem);
  // candles dos estudos: arquivo informado ou "estudos_candles.js" ao lado do diário
  const arqCandles = candles ? resolve(candles) : join(dirname(resolve(arquivo)), 'estudos_candles.js');
  if (!docs.backtests_candles && existsSync(arqCandles)) {
    const c = lerGlobal(arqCandles, 'ESTUDOS_CANDLES');
    if (c && typeof c === 'object') docs.backtests_candles = c;
  }
  const porTabela = {};
  for (const l of linhas) (porTabela[l.tabela] ||= []).push(l.row);

  const res = { docs: [], tabelas: {}, prints: { enviados: 0, semImagem: 0 }, estudos: { imagens_enviadas: 0, sem_imagem: 0 }, dry };
  for (const [t, rows] of Object.entries(porTabela)) {
    let novas = rows;
    if (!sobrescrever && !dry) {
      const ja = new Set((await api.buscarTudo(t, 'select=chave')).map((r) => r.chave));
      novas = rows.filter((r) => !ja.has(r.chave));
    }
    res.tabelas[t] = { no_arquivo: rows.length, gravados: dry ? 0 : novas.length, ignorados_ja_existem: dry ? 0 : rows.length - novas.length };
    if (dry && t === 'operacoes') {
      for (const row of rows) for (const p of row.dados.prints || []) {
        if (!p.arquivo || /^(st\/|https?:|data:)/.test(p.arquivo)) continue;
        existsSync(isAbsolute(p.arquivo) ? p.arquivo : join(base, p.arquivo)) ? res.prints.enviados++ : res.prints.semImagem++;
      }
    }
    if (dry) continue;
    if (t === 'operacoes') {
      for (const row of novas) {
        for (const p of row.dados.prints || []) {
          if (!p.arquivo || /^(st\/|https?:|data:)/.test(p.arquivo)) continue;
          const f = isAbsolute(p.arquivo) ? p.arquivo : join(base, p.arquivo);
          if (!existsSync(f)) { res.prints.semImagem++; continue; }
          p.arquivo = await api.enviarImagem(row.chave, f);
          res.prints.enviados++;
        }
      }
    }
    await api.upsertLinhas(t, novas, !sobrescrever);
  }
  for (const [k, dados] of Object.entries(docs)) {
    const tab = DTMap.tabelaDoc(k);          // compartilhado (config, curso, disciplina, backtests) ou pessoal (meta, config_pessoal, ...)
    if (!dry) {
      const ja = await api.req('GET', `/rest/v1/${tab}?select=chave&chave=eq.${k}`);
      if (ja.length && !sobrescrever) { res.docs.push({ chave: k, tabela: tab, acao: 'ignorado (já existe)' }); continue; }
      await api.json('POST', `/rest/v1/${tab}?on_conflict=${DTMap.conflitoDoc(k)}`, [{ chave: k, dados, origem }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
    }
    res.docs.push({ chave: k, tabela: tab, acao: dry ? 'seria gravado' : 'gravado' });
  }
  // imagens dos estudos: só quando o documento "backtests" foi (ou seria) gravado agora, para não reenviar tudo à toa
  const bt = res.docs.find((d) => d.chave === 'backtests');
  if (bt && /gravado|seria/.test(bt.acao) && !/ignorado/.test(bt.acao)) {
    for (const p of imagensDosEstudos(docs.backtests)) {
      const f = isAbsolute(p) ? p : join(base, p);
      if (!existsSync(f)) { res.estudos.sem_imagem++; continue; }
      if (!dry) await api.enviarImagemEstudo(p, f);
      res.estudos.imagens_enviadas++;
    }
  }
  return res;
}

/** Tudo o que esta conta enxerga, no formato window.DIARIO (config, dia e disciplina já juntos). */
export async function exportar(api) {
  const tabelas = {};
  for (const t of DTMap.TABELAS) tabelas[t] = new Map((await api.buscarTudo(t, 'select=*&order=created_at.asc')).map((r) => [r.chave, r]));
  const docs = {};
  for (const tab of ['documentos', 'documentos_compartilhados']) for (const r of await api.buscarTudo(tab, 'select=*')) docs[r.chave] = r;
  const raw = DTMap.rawFrom(tabelas, docs);
  raw.conteudo = [...tabelas.conteudo.values()].filter((r) => r.user_id === api.uid).map((r) => DTMap.fromRow('conteudo', r));   // só o meu, não o que o outro compartilhou
  for (const t of [...DTMap.LISTAS, 'conteudo']) for (const rec of raw[t]) for (const k of Object.keys(rec)) if (k.charAt(0) === '_') delete rec[k];
  return raw;
}

/* ---------- linha de comando ---------- */
function lerArgs(argv) {
  const pos = [], flags = {};
  for (const a of argv) {
    const m = a.match(/^--([^=]+)(?:=(.*))?$/);
    if (m) flags[m[1]] = m[2] === undefined ? true : m[2]; else pos.push(a);
  }
  return { pos, flags };
}
async function lerStdin() {
  if (process.stdin.isTTY) return '';
  const partes = [];
  for await (const p of process.stdin) partes.push(p);
  return Buffer.concat(partes).toString('utf8');
}
const saidaPadrao = (x) => process.stdout.write(JSON.stringify(x, null, 2) + '\n');

export async function main(argv, env = lerEnv(), stdin = lerStdin, saida = saidaPadrao) {
  const { pos, flags } = lerArgs(argv);
  const [cmd, a1, a2] = pos;
  if (!cmd || cmd === 'ajuda' || cmd === 'help' || flags.help) { console.log(AJUDA); return; }
  const api = new Api(env);

  switch (cmd) {
    case 'whoami': {
      await api.login();
      saida({ email: api.userEmail, user_id: api.uid, projeto: api.url, acesso: api.acesso });
      return;
    }
    case 'list': {
      exigeTabela(a1); await api.login();
      let q = 'select=*';
      if (DTMap.COM_DATA[a1]) {
        if (flags.de) q += `&data=gte.${encodeURIComponent(flags.de)}`;
        if (flags.ate) q += `&data=lte.${encodeURIComponent(flags.ate)}`;
        q += '&order=data.asc,chave.asc';
      } else q += '&order=created_at.asc';
      if (a1 === 'dias') {      // pré-abertura (compartilhada) + o seu relatório do dia, já juntos
        const mapa = async (t) => new Map((await api.buscarTudo(t, q)).map((r) => [r.chave, r]));
        saida(DTMap.rawFrom({ dias: await mapa('dias'), dias_pessoal: await mapa('dias_pessoal') }, {}).dias);
        return;
      }
      saida((await api.buscarTudo(a1, q)).map((r) => DTMap.fromRow(a1, r)));
      return;
    }
    case 'get': {
      exigeTabela(a1); if (!a2) throw new Error('Informe a chave.'); await api.login();
      if (a1 === 'dias') {
        const [a, p] = [(await api.linhasPorChave('dias', [a2])).get(a2), (await api.linhasPorChave('dias_pessoal', [a2])).get(a2)];
        if (!a && !p) throw new Error(`Não achei "${a2}" em dias.`);
        saida(DTMap.rawFrom({ dias: new Map(a ? [[a2, a]] : []), dias_pessoal: new Map(p ? [[a2, p]] : []) }, {}).dias[0]);
        return;
      }
      const r = (await api.linhasPorChave(a1, [a2])).get(a2);
      if (!r) throw new Error(`Não achei "${a2}" em ${a1}.`);
      saida(DTMap.fromRow(a1, r));
      return;
    }
    case 'upsert': {
      exigeTabela(a1); await api.login();
      const dados = lerJson(a2, a2 ? '' : await stdin());
      saida(await gravar(api, a1, Array.isArray(dados) ? dados : [dados], { merge: !flags.replace }));
      return;
    }
    case 'delete': {
      exigeTabela(a1); if (!a2) throw new Error('Informe a chave.'); await api.login();
      const apaga = (t) => api.json('DELETE', `/rest/v1/${t}?chave=eq.${encodeURIComponent(a2)}`, undefined, { Prefer: 'return=representation' });
      const apagados = await apaga(a1);
      const pessoal = a1 === 'dias' ? await apaga('dias_pessoal') : [];     // o relatório do dia (seu) vai junto
      if (!(apagados && apagados.length) && !(pessoal && pessoal.length)) throw new Error(`Não achei "${a2}" em ${a1}.`);
      const prints = a1 === 'operacoes' ? await api.apagarPrints(a2) : 0;
      saida({ tabela: a1, chave: a2, apagado: true, prints_apagados: prints, aviso: DTMap.ehCompartilhada(a1) ? 'registro compartilhado: sumiu para todas as contas (fica no histórico)' : undefined });
      return;
    }
    case 'doc': {
      const k = exigeDoc(a2); await api.login();
      const tab = DTMap.tabelaDoc(k);       // compartilhado (um para o grupo) ou pessoal (um por conta)
      if (a1 === 'get') {
        const r = await api.req('GET', `/rest/v1/${tab}?select=*&chave=eq.${k}`);
        if (!r.length) throw new Error(`O documento "${k}" ainda não existe.`);
        saida(r[0].dados);
      } else if (a1 === 'set') {
        const novo = lerJson(pos[3], pos[3] ? '' : await stdin());
        if (!ehObj(novo)) throw new Error('O documento precisa ser um objeto JSON.');
        let dados = novo;
        if (!flags.replace) {
          const r = await api.req('GET', `/rest/v1/${tab}?select=dados&chave=eq.${k}`);
          if (r.length) dados = deepMerge(r[0].dados || {}, novo);
        }
        await api.json('POST', `/rest/v1/${tab}?on_conflict=${DTMap.conflitoDoc(k)}`, [{ chave: k, dados, origem: 'claude' }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
        saida({ documento: k, escopo: DTMap.ehDocCompartilhado(k) ? 'compartilhado' : 'pessoal', gravado: true });
      } else throw new Error('Use: doc get <nome>  ou  doc set <nome> [arquivo.json]');
      return;
    }
    case 'print': {
      if (!a1 || !a2) throw new Error('Uso: print <chave-da-operação> <imagem> [--legenda="texto"]');
      await api.login();
      const op = (await api.linhasPorChave('operacoes', [a1])).get(a1);
      if (!op) throw new Error(`Não achei a operação "${a1}".`);
      const st = await api.enviarImagem(a1, a2);
      const novo = { arquivo: st };
      if (typeof flags.legenda === 'string') novo.legenda = flags.legenda;
      await gravar(api, 'operacoes', [{ id: a1, prints: [...((op.dados && op.dados.prints) || []), novo] }]);
      saida({ operacao: a1, print: novo });
      return;
    }
    case 'imagem-estudo': {
      if (!a1 || !a2) throw new Error('Uso: imagem-estudo <caminho-no-estudo> <imagem>');
      if (!caminhoDeEstudoValido(a1)) throw new Error('O caminho no estudo deve começar com prints/estudos/ e não pode ter "..", barra invertida ou partes vazias.');
      await api.login();
      saida({ enviado: await api.enviarImagemEstudo(a1, a2), caminho_no_estudo: a1, aviso: 'imagem compartilhada: aparece para todas as contas' });
      return;
    }
    case 'import': {
      if (!a1) throw new Error('Uso: import <diario.js|arquivo.json> [--prints=pasta] [--sobrescrever] [--dry]');
      await api.login();
      saida(await importar(api, a1, { prints: flags.prints, candles: flags.candles, sobrescrever: !!flags.sobrescrever, dry: !!flags.dry }));
      return;
    }
    case 'export': {
      await api.login();
      const raw = await exportar(api);
      if (a1) { writeFileSync(a1, JSON.stringify(raw, null, 2), 'utf8'); saida({ arquivo: a1, registros: Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, Array.isArray(v) ? v.length : 1])) }); }
      else saida(raw);
      return;
    }
    default:
      throw new Error(`Comando desconhecido: "${cmd}". Rode "ajuda".`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).catch((e) => {
    console.error('Erro: ' + (e && e.message ? e.message : e));
    process.exitCode = 1;
  });
}
