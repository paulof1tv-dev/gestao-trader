// Testes do web/js/store.js (camada de dados) em Node, com navegador e Supabase de mentira.
// Rodar:  node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
const MAPPING = readFileSync(join(RAIZ, 'web', 'js', 'mapping.js'), 'utf8');
const STORE = readFileSync(join(RAIZ, 'web', 'js', 'store.js'), 'utf8');
const plain = (x) => JSON.parse(JSON.stringify(x));   // objetos criados dentro do vm têm outro protótipo
const wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));

/* ---------- navegador de mentira ---------- */
function fakeLocalStorage(ini = {}) {
  const m = new Map(Object.entries(ini));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, _m: m };
}

/* ---------- Supabase de mentira (só o que o store.js usa) ---------- */
function fakeSupabase({ userId = 'u1', email = 'paulo@teste.com' } = {}) {
  const db = { perfis: [{ id: userId, nome: 'Paulo' }] };   // tabela -> linhas
  const storage = new Map();
  const st = { upserts: [], apagados: [], chamadas: [], authCb: null, rtCb: null, status: null, sessao: { user: { id: userId, email, user_metadata: { nome: 'Paulo' } } }, falhaRede: false, seq: 0 };
  const tab = (t) => (db[t] ||= []);
  const stamp = () => new Date(Date.UTC(2026, 10, 1, 12, 0, st.seq++)).toISOString();

  class Q {
    constructor(t) { this.t = t; this.op = 'select'; this.f = []; this.retornaUm = false; }
    select(c) { if (typeof c === 'string' && c.trim() !== '*') this.cols = c.split(',').map((s) => s.trim()); return this; }
    order() { return this; }
    limit(n) { this.lim = n; return this; }
    range(a, b) { this.faixa = [a, b]; return this; }
    upsert(row, opts) { this.op = 'upsert'; this.row = row; this.opts = opts || {}; return this; }
    update(v) { this.op = 'update'; this.valores = v; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(k, v) { this.f.push([k, (x) => x === v]); return this; }
    in(k, arr) { this.f.push([k, (x) => arr.includes(x)]); return this; }
    single() { this.retornaUm = true; return this; }
    then(ok, no) { return this.exec().then(ok, no); }
    async exec() {
      st.chamadas.push(this.op + ' ' + this.t);
      if (st.falhaRede) throw new Error('Failed to fetch');
      const linhas = tab(this.t);
      const casa = (x) => this.f.every(([k, fn]) => fn(x[k]));
      if (this.op === 'select') {
        let r = linhas.filter(casa);
        if (this.cols) r = r.map((x) => Object.fromEntries(this.cols.map((k) => [k, x[k]])));      // só as colunas pedidas, como o banco
        const [a, b] = this.faixa || [0, 999];
        r = this.faixa ? r.slice(a, b + 1) : r;
        if (this.lim) r = r.slice(0, this.lim);
        return { data: r, error: null };
      }
      if (this.op === 'upsert') {
        const rows = Array.isArray(this.row) ? this.row : [this.row];
        st.upserts.push({ tabela: this.t, onConflict: this.opts.onConflict });
        const porChave = this.opts.onConflict === 'chave';
        const saida = rows.map((r) => {
          const i = linhas.findIndex((x) => x.chave === r.chave && (porChave || x.user_id === r.user_id));
          const novo = { id: i >= 0 ? linhas[i].id : 'id-' + st.seq, created_at: i >= 0 ? linhas[i].created_at : stamp(), ...r, updated_at: stamp() };
          if (i >= 0) { if (porChave) novo.user_id = linhas[i].user_id; linhas[i] = novo; } else linhas.push(novo);   // como o gatilho do banco: quem criou continua sendo quem criou
          return novo;
        });
        return { data: this.retornaUm ? saida[0] : saida, error: null };
      }
      if (this.op === 'update') { linhas.filter(casa).forEach((x) => Object.assign(x, this.valores)); return { data: null, error: null }; }
      if (this.op === 'delete') {
        st.apagados.push({ tabela: this.t, filtros: this.f.map(([k]) => k) });
        db[this.t] = linhas.filter((x) => !casa(x));
        return { data: null, error: null };
      }
    }
  }

  const bucket = {
    upload: async (p, blob) => { storage.set(p, blob); return { error: null }; },
    createSignedUrl: async (p) => ({ data: { signedUrl: 'https://assinada/' + p }, error: null }),
    remove: async (ps) => { ps.forEach((p) => storage.delete(p)); return { error: null }; },
    list: async (dir) => ({ data: [...storage.keys()].filter((k) => k.startsWith(dir + '/')).map((k) => ({ name: k.slice(dir.length + 1) })), error: null }),
  };
  const client = {
    auth: {
      getSession: async () => ({ data: { session: st.logado === false ? null : st.sessao } }),
      onAuthStateChange: (cb) => { st.authCb = cb; return { data: {} }; },
      signInWithPassword: async ({ email: e, password }) => password === 'ok' ? { data: { user: st.sessao.user }, error: null } : { data: {}, error: { message: 'Invalid login credentials' } },
      signOut: async () => ({ error: null }),
    },
    from: (t) => new Q(t),
    rpc: async (nome, args) => {
      st.chamadas.push('rpc ' + nome);
      if (st.falhaRede) throw new Error('Failed to fetch');
      const lin = (db.api_tokens = db.api_tokens || []);
      if (nome === 'criar_api_token') {
        if (!args.p_nome || !args.p_nome.trim()) return { data: null, error: { message: 'Dê um nome para a chave.' } };
        const t = ('dtk_' + String(lin.length + 1).padStart(2, '0')).padEnd(68, 'f');
        const r = { id: 'k' + (lin.length + 1), user_id: userId, nome: args.p_nome.trim(), prefixo: t.slice(0, 12), token_hash: 'hash-' + t, criado_em: stamp(), ultimo_uso: null, revogado_em: null };
        lin.push(r);
        return { data: { id: r.id, nome: r.nome, prefixo: r.prefixo, token: t }, error: null };
      }
      if (nome === 'revogar_api_token') {
        const r = lin.find((x) => x.id === args.p_id && x.user_id === userId && !x.revogado_em);
        if (r) r.revogado_em = stamp();
        return { data: !!r, error: null };
      }
      return { data: null, error: { message: 'função desconhecida' } };
    },
    storage: { from: () => bucket },
    channel: () => { const ch = { on: (_a, _b, cb) => { st.rtCb = cb; return ch; }, subscribe: (cb) => { st.status = cb; cb('SUBSCRIBED'); return ch; } }; return ch; },
    removeChannel: () => {},
  };
  return { client, db, storage, st, userId };
}

/* ---------- carrega mapping.js + store.js num "navegador" novo ---------- */
function novoNavegador({ cloud = false, ls = fakeLocalStorage(), sup = null, online = true } = {}) {
  const win = {};
  const sandbox = {
    window: win, self: win, localStorage: ls, console,
    navigator: { onLine: online }, location: { hash: '', origin: 'http://x', pathname: '/' },
    setTimeout, clearTimeout, Date, JSON, Promise, Map, URL, Uint8Array,
  };
  win.window = win; win.localStorage = ls; win.navigator = sandbox.navigator;
  if (cloud) { win.DT_CONFIG = { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_ANON_KEY: 'anon' }; win.supabase = { createClient: () => sup.client }; }
  const ctx = vm.createContext({ ...sandbox, ...win, window: win });
  Object.assign(ctx, win);
  vm.runInContext(MAPPING, ctx);
  win.DTMap = ctx.DTMap || ctx.window.DTMap || win.DTMap;
  ctx.window.DTMap = win.DTMap;
  vm.runInContext(STORE, ctx);
  return { Store: ctx.window.DTStore, ls, win: ctx.window };
}

/* =========================== modo local =========================== */
test('local: salvar, ler, selo de origem e evento', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  const eventos = [];
  Store.onChange((e) => eventos.push(e));
  const r = await Store.save('dias', { data: '2026-11-05', vies: 'VENDA' }, { origem: 'claude' });
  assert.equal(r.id, '2026-11-05');
  assert.equal(r._origem, 'claude');
  assert.equal(Store.get('dias', '2026-11-05').vies, 'VENDA');
  assert.equal(Store.has('dias', '2026-11-05'), true);
  assert.deepEqual(plain(eventos), [{ tabela: 'dias', chave: '2026-11-05', tipo: 'insert', origem: 'claude', remoto: false }]);
  await Store.save('dias', { data: '2026-11-05', vies: 'COMPRA' }, { chave: '2026-11-05' });
  assert.equal(eventos[1].tipo, 'update');
  assert.equal(Store.get('dias', '2026-11-05')._origem, 'manual');
});

test('local: validações (data obrigatória, chave duplicada, tabela inválida)', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  await assert.rejects(() => Store.save('operacoes', { ativo: 'WIN' }), /Informe a data/);
  await Store.save('licoes', { data: '2026-11-05', texto: 'abc' });
  await assert.rejects(() => Store.save('licoes', { data: '2026-11-05', texto: 'abc' }, { novo: true }), /Já existe um registro/);
  await assert.rejects(() => Store.save('xyz', { data: '2026-11-05' }), /Tabela inválida/);
});

test('local: conflito de edição (updated_at mudou) e sobrescrever com force', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  const v1 = await Store.save('setups', { id: 'S1', nome: 'um' });
  await wait(3);
  await Store.save('setups', { id: 'S1', nome: 'outro lugar' }, { origem: 'claude' });   // alguém mexeu depois
  await assert.rejects(() => Store.save('setups', { id: 'S1', nome: 'minha' }, { baseUpd: v1._upd }), (e) => e.conflito === true);
  assert.equal(Store.get('setups', 'S1').nome, 'outro lugar');
  await Store.save('setups', { id: 'S1', nome: 'minha' }, { baseUpd: v1._upd, force: true });
  assert.equal(Store.get('setups', 'S1').nome, 'minha');
  const atual = Store.get('setups', 'S1');
  await Store.save('setups', { id: 'S1', nome: 'sem conflito' }, { baseUpd: atual._upd });   // baseUpd em dia: passa
});

test('local: excluir persiste (sobrevive a "recarregar a página") e emite evento', async () => {
  const ls = fakeLocalStorage();
  const a = novoNavegador({ ls });
  await a.Store.init();
  const ev = []; a.Store.onChange((e) => ev.push(e));
  await a.Store.save('operacoes', { id: '2026-11-05-01', data: '2026-11-05', ativo: 'WIN' });
  await a.Store.save('operacoes', { id: '2026-11-05-02', data: '2026-11-05', ativo: 'WDO' });
  await a.Store.remove('operacoes', '2026-11-05-01');
  await a.Store.remove('operacoes', 'nao-existe');                 // não quebra
  assert.deepEqual(plain(ev.filter((e) => e.tipo === 'delete').map((e) => e.chave)), ['2026-11-05-01', 'nao-existe']);
  const b = novoNavegador({ ls });
  await b.Store.init();
  assert.deepEqual(plain(b.Store.list('operacoes').map((o) => o.id)), ['2026-11-05-02']);
});

test('local: documentos (config) guardam sem id e sem campos internos', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  await Store.saveDoc('config', { capital_inicial: 9000, id: 'x', _lixo: 1 }, 'manual');
  assert.deepEqual(plain(Store.doc('config')), { capital_inicial: 9000 });
  assert.equal(Store.docRow('config').origem, 'manual');
  assert.ok(Store.docRow('config').updated_at);
  await assert.rejects(() => Store.saveDoc('xyz', {}), /Documento inválido/);
  assert.equal(Store.doc('curso'), null);
});

test('local: importar e exportar fazem ida e volta; o conteúdo não entra no RAW', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  const diario = {
    config: { capital_inicial: 5000 },
    dias: [{ data: '2026-11-05', vies: 'VENDA', order_blocks: [{ cor: 'laranja', de: 1, ate: 2 }] }],
    operacoes: [{ id: '2026-11-05-01', data: '2026-11-05', ativo: 'WIN', prints: [{ arquivo: 'prints/a.png' }] }],
    estudos: [{ semana: 1, tema: 'SMC' }],
  };
  const conta = await Store.importAll(JSON.stringify(diario));
  assert.equal(conta.registros, 3); assert.equal(conta.docs, 1); assert.equal(conta.semImagem, 1);
  await Store.save('conteudo', { tipo: 'youtube', titulo: 'Aula', compartilhado: true });
  const raw = Store.raw();
  assert.equal(raw.dias[0].order_blocks[0].cor, 'laranja');
  assert.equal(raw.conteudo.length, 1);
  assert.equal(Store.get('dias', '2026-11-05')._origem, 'importado');
  const volta = JSON.parse(Store.exportData());
  assert.equal(volta.operacoes[0].id, '2026-11-05-01');
  assert.equal(volta.estudos[0].semana, 1);
  assert.equal(volta.config.capital_inicial, 5000);
  assert.equal(volta.dias[0].id, undefined);                 // id igual à chave natural não polui
  await assert.rejects(() => Store.importAll('{"foo":1}'), /não parece um diário/);
  await assert.rejects(() => Store.importAll(''), /vazio/);
});

test('local: seed cria os 3 setups só uma vez', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  assert.equal(await Store.seedSeNovo(), true);
  assert.deepEqual(plain(Store.list('setups').map((s) => s.id).sort()), ['S1', 'S2', 'S3']);
  assert.equal(await Store.seedSeNovo(), false);
});

/* =========================== modo nuvem =========================== */
test('nuvem: login, carga, gravação com user_id e eco do realtime ignorado', async () => {
  const sup = fakeSupabase();
  const { Store } = novoNavegador({ cloud: true, sup });
  assert.equal(Store.mode, 'cloud');
  await Store.init();
  assert.equal(Store.user.id, 'u1');
  await Store.loadAll();
  const ev = []; Store.onChange((e) => ev.push(e));
  const r = await Store.save('operacoes', { id: '2026-11-05-01', data: '2026-11-05', ativo: 'WIN' });
  assert.equal(sup.db.operacoes[0].user_id, 'u1');
  assert.equal(sup.db.operacoes[0].chave, '2026-11-05-01');
  assert.equal(sup.db.operacoes[0].dados.id, undefined);
  assert.equal(r._origem, 'manual');
  Store.startRealtime();
  sup.st.rtCb({ table: 'operacoes', eventType: 'UPDATE', new: sup.db.operacoes[0] });     // eco idêntico: ignora
  assert.equal(ev.filter((e) => e.remoto).length, 0);
});

test('nuvem: atualização do Claude chega por realtime, avisa as telas e vira conflito se eu estava editando', async () => {
  const sup = fakeSupabase();
  const { Store } = novoNavegador({ cloud: true, sup });
  await Store.init(); await Store.loadAll(); Store.startRealtime();
  const minha = await Store.save('dias', { data: '2026-11-05', vies: 'VENDA' });
  const ev = []; Store.onChange((e) => ev.push(e));
  // o Claude (CLI) altera a mesma linha
  const linha = sup.db.dias[0];
  const nova = { ...linha, dados: { ...linha.dados, relatorio: 'fechou no zero' }, origem: 'claude', updated_at: '2026-11-05T20:00:00.000Z' };
  sup.db.dias[0] = nova;
  sup.st.rtCb({ table: 'dias', eventType: 'UPDATE', new: nova });
  assert.deepEqual(plain(ev), [{ tabela: 'dias', chave: '2026-11-05', tipo: 'update', origem: 'claude', remoto: true }]);
  assert.equal(Store.get('dias', '2026-11-05').relatorio, 'fechou no zero');
  // eu ainda tinha a ficha aberta com a versão antiga -> salvar dá conflito
  await assert.rejects(() => Store.save('dias', { data: '2026-11-05', vies: 'COMPRA' }, { chave: '2026-11-05', baseUpd: minha._upd }), (e) => e.conflito === true);
  // exclusão remota
  sup.st.rtCb({ table: 'dias', eventType: 'DELETE', old: { id: nova.id } });
  assert.equal(Store.has('dias', '2026-11-05'), false);
  assert.equal(ev.at(-1).tipo, 'delete'); assert.equal(ev.at(-1).remoto, true);
  // evento de documento de outro usuário é ignorado
  sup.st.rtCb({ table: 'documentos', eventType: 'UPDATE', new: { chave: 'config', user_id: 'outro', dados: {}, updated_at: 'x' } });
  assert.equal(Store.doc('config'), null);
});

test('nuvem: remover apaga no banco (filtrando pelo dono) e os prints', async () => {
  const sup = fakeSupabase();
  const { Store } = novoNavegador({ cloud: true, sup });
  await Store.init(); await Store.loadAll();
  await Store.save('operacoes', { id: '2026-11-05-01', data: '2026-11-05' });
  const arq = await Store.uploadPrint('2026-11-05-01', { name: 'a b.png', type: 'image/png', size: 10 });
  assert.match(arq, /^st\/2026-11-05-01\/[a-z0-9]+-a_b\.png$/);
  assert.ok(sup.storage.has('u1/' + arq.slice(3)));
  assert.equal(await Store.printUrl(arq), 'https://assinada/u1/' + arq.slice(3));
  assert.equal(await Store.printUrl('prints/antigo.png'), 'prints/antigo.png');
  await Store.remove('operacoes', '2026-11-05-01');
  await wait(10);
  assert.equal(sup.db.operacoes.length, 0);
  assert.equal(sup.storage.size, 0);
});

test('nuvem: conteúdo compartilhado por outra pessoa não colide com o meu e não sai no export', async () => {
  const sup = fakeSupabase();
  const { Store } = novoNavegador({ cloud: true, sup });
  await Store.init();
  sup.db.conteudo = [
    { id: 'a', user_id: 'u1', chave: 'x', tipo: 'link', compartilhado: false, dados: { titulo: 'meu' }, origem: 'manual', updated_at: '1' },
    { id: 'b', user_id: 'u2', chave: 'x', tipo: 'link', compartilhado: true, dados: { titulo: 'do amigo' }, origem: 'manual', updated_at: '1' },
  ];
  await Store.loadAll();
  const l = Store.list('conteudo');
  assert.equal(l.length, 2);
  assert.equal(l.find((c) => c._dono === 'u2').titulo, 'do amigo');
  assert.deepEqual(plain(JSON.parse(Store.exportData()).conteudo.map((c) => c.titulo)), ['meu']);
});

test('nuvem: sem rede mostra a última cópia (somente leitura) e bloqueia gravação', async () => {
  const sup = fakeSupabase();
  const ls = fakeLocalStorage();
  const a = novoNavegador({ cloud: true, sup, ls });
  await a.Store.init(); await a.Store.loadAll();
  await a.Store.save('dias', { data: '2026-11-05', vies: 'VENDA' });
  await wait(450);                                                    // o snapshot é gravado com atraso de 400 ms
  sup.st.falhaRede = true;
  const b = novoNavegador({ cloud: true, sup, ls });
  await b.Store.init();
  await b.Store.loadAll();
  assert.equal(b.Store.offline, true);
  assert.equal(b.Store.get('dias', '2026-11-05').vies, 'VENDA');
  await assert.rejects(() => b.Store.save('dias', { data: '2026-11-06' }), /Sem conexão/);
});

test('nuvem: sem login a gravação é recusada; sair limpa os dados da memória', async () => {
  const sup = fakeSupabase(); sup.st.logado = false;
  const { Store } = novoNavegador({ cloud: true, sup });
  await Store.init();
  assert.equal(Store.user, null);
  await assert.rejects(() => Store.save('dias', { data: '2026-11-05' }), /Entre na sua conta/);
  await assert.rejects(() => Store.signIn('a@b.c', 'errada'), /E-mail ou senha incorretos/);
  const u = await Store.signIn('a@b.c', 'ok');
  assert.equal(u.id, 'u1');
  await Store.loadAll();
  await Store.save('dias', { data: '2026-11-05' });
  await Store.signOut();
  assert.equal(Store.user, null);
  assert.equal(Store.list('dias').length, 0);
});

/* =========================== compartilhado x pessoal, histórico =========================== */
test('local: o dia é gravado em duas partes (pré-abertura x relatório do dia) e volta junto', async () => {
  const ls = fakeLocalStorage();
  const { Store } = novoNavegador({ ls });
  await Store.init();
  const r = await Store.save('dias', { data: '2026-11-05', vies: 'VENDA', plano: 'P', zonas: [{ ativo: 'WIN' }], seguiu_regras: false, licao: 'minha lição', notas: 'n' });
  assert.equal(r.vies, 'VENDA'); assert.equal(r.licao, 'minha lição');           // volta junto
  const guardado = JSON.parse(ls.getItem('dt-local-v1')).tabelas;
  assert.deepEqual(plain(Object.keys(guardado.dias[0].dados).sort()), ['data', 'plano', 'vies', 'zonas']);
  assert.deepEqual(plain(Object.keys(guardado.dias_pessoal[0].dados).sort()), ['data', 'licao', 'notas', 'seguiu_regras']);
  assert.equal(Store.raw().dias[0].seguiu_regras, false);
  assert.equal(Store.list('dias').length, 1);
  // pré-abertura sem parte pessoal: não cria linha pessoal
  await Store.save('dias', { data: '2026-11-06', vies: 'COMPRA' });
  assert.equal(JSON.parse(ls.getItem('dt-local-v1')).tabelas.dias_pessoal.length, 1);
  // excluir o dia leva as duas partes
  await Store.remove('dias', '2026-11-05');
  const depois = JSON.parse(ls.getItem('dt-local-v1')).tabelas;
  assert.equal(depois.dias.length, 1); assert.equal(depois.dias_pessoal.length, 0);
});

test('local: config e disciplina em documentos compartilhados + pessoais; RAW junta os dois', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  await Store.saveDoc('config', { feriados: ['2026-12-25'], ativos: { WIN: { contrato: 'WINZ26', ponto: 0.2 } } });
  await Store.saveDoc('config_pessoal', { capital_inicial: 9000, ativos: { WIN: { custo_contrato: 0.5 } } });
  await Store.saveDoc('disciplina', { versao: '1.0', regras: [['R1', 'x']] });
  await Store.saveDoc('disciplina_pessoal', { degrau: 1 });
  const R = Store.raw();
  assert.deepEqual(plain(R.config), { feriados: ['2026-12-25'], capital_inicial: 9000, ativos: { WIN: { contrato: 'WINZ26', ponto: 0.2, custo_contrato: 0.5 } } });
  assert.equal(R.disciplina.degrau, 1); assert.equal(R.disciplina.versao, '1.0');
  await assert.rejects(() => Store.saveDoc('xyz', {}), /Documento inválido/);
});

test('local: importar um diário antigo divide dia, config e disciplina e exporta de novo junto', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  const diario = {
    config: { capital_inicial: 5000, checklist: ['a'], ativos: { WIN: { ponto: 0.2, custo_contrato: 0.5 } } },
    dias: [{ data: '2026-11-05', vies: 'VENDA', seguiu_regras: true }],
    disciplina: { versao: '1', degrau: 2, regras: [], placar: [] }, backtests: { sessoes: [] },
  };
  const c = await Store.importAll(JSON.stringify(diario));
  assert.equal(c.docs, 5);          // config, config_pessoal, disciplina, disciplina_pessoal, backtests
  const R = Store.raw();
  assert.equal(R.config.capital_inicial, 5000); assert.equal(R.config.ativos.WIN.custo_contrato, 0.5);
  assert.equal(Store.doc('config').capital_inicial, undefined);         // compartilhado não tem o capital
  assert.equal(Store.doc('config_pessoal').capital_inicial, 5000);
  assert.equal(R.disciplina.degrau, 2);
  const volta = JSON.parse(Store.exportData());
  assert.equal(volta.dias[0].seguiu_regras, true); assert.equal(volta.config.capital_inicial, 5000); assert.deepEqual(plain(volta.backtests), { sessoes: [] });
});

test('local: histórico só registra dado compartilhado, com o que mudou, antes e depois', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  await Store.setNome('Paulo');
  await Store.save('setups', { id: 'S1', nome: 'um', status: 'em_teste' });
  await Store.save('setups', { id: 'S1', nome: 'um', status: 'validado' });
  await Store.save('setups', { id: 'S1', nome: 'um', status: 'validado' });                // sem mudança: não entra
  await Store.save('operacoes', { id: 'o1', data: '2026-11-05', ativo: 'WIN' });         // pessoal: não entra
  await Store.saveDoc('curso', { nome: 'Curso' });
  const h = await Store.historico({ limite: 10 });
  assert.deepEqual(plain(h.map((x) => x.tabela + ':' + x.chave + ':' + x.acao)), ['documentos_compartilhados:curso:criou', 'setups:S1:alterou', 'setups:S1:criou']);
  const alt = h.find((x) => x.acao === 'alterou');
  assert.deepEqual(plain([alt.campos, alt.antes, alt.depois, alt.nome]), [['status'], { status: 'em_teste' }, { status: 'validado' }, 'Paulo']);
  assert.equal(Store.ultimaEdicao(['setups']).acao, 'alterou');
  assert.equal(Store.ultimaEdicao(['operacoes']), null);
  assert.equal((await Store.historico({ tabela: 'setups', chave: 'S1' })).length, 2);
  await Store.remove('setups', 'S1');
  assert.equal((await Store.historico({ limite: 1 }))[0].acao, 'excluiu');
});

test('nuvem: compartilhado grava por "chave", pessoal por "user_id,chave"; o dia vai para duas tabelas', async () => {
  const sup = fakeSupabase();
  const { Store } = novoNavegador({ cloud: true, sup });
  await Store.init(); await Store.loadAll();
  await Store.save('dias', { data: '2026-11-05', vies: 'VENDA', seguiu_regras: true });
  await Store.save('operacoes', { id: 'o1', data: '2026-11-05' });
  await Store.saveDoc('config', { feriados: [] });
  await Store.saveDoc('config_pessoal', { capital_inicial: 1 });
  const alvo = (tabela) => sup.st.upserts.filter((u) => u.tabela === tabela).map((u) => u.onConflict);
  assert.deepEqual(plain(alvo('dias')), ['chave']);
  assert.deepEqual(plain(alvo('dias_pessoal')), ['user_id,chave']);
  assert.deepEqual(plain(alvo('operacoes')), ['user_id,chave']);
  assert.deepEqual(plain(alvo('documentos_compartilhados')), ['chave']);
  assert.deepEqual(plain(alvo('documentos')), ['user_id,chave']);
  assert.equal(sup.db.dias[0].dados.seguiu_regras, undefined);
  assert.equal(sup.db.dias_pessoal[0].dados.seguiu_regras, true);
  assert.equal(Store.get('dias', '2026-11-05').seguiu_regras, true);
  assert.equal(Store.raw().config.capital_inicial, 1);
  // excluir: o compartilhado sai sem filtrar pelo dono; o pessoal só o meu
  await Store.remove('dias', '2026-11-05');
  const ap = sup.st.apagados.map((a) => a.tabela + ':' + a.filtros.join('+'));
  assert.deepEqual(plain(ap), ['dias:chave', 'dias_pessoal:user_id+chave']);
});

test('nuvem: o amigo vê o compartilhado do Paulo, edita sem virar dono, e o histórico chega por realtime', async () => {
  const sup = fakeSupabase({ userId: 'amigo', email: 'amigo@teste.com' });
  sup.db.perfis = [{ id: 'amigo', nome: 'Marcos' }];
  sup.db.setups = [{ id: 's1', user_id: 'paulo', chave: 'S1', dados: { nome: 'um' }, origem: 'manual', updated_at: '2026-11-01T00:00:00.000Z' }];
  sup.db.documentos_compartilhados = [{ chave: 'curso', user_id: 'paulo', dados: { nome: 'Curso' }, origem: 'manual', updated_at: '2026-11-01T00:00:00.000Z' }];
  sup.db.historico = [{ id: 1, criado_em: '2026-11-01T10:00:00Z', tabela: 'setups', chave: 'S1', acao: 'criou', nome: 'Paulo', origem: 'manual', campos: ['nome'] }];
  const { Store } = novoNavegador({ cloud: true, sup });
  await Store.init(); await Store.loadAll(); Store.startRealtime();
  assert.equal(Store.user.nome, 'Marcos');                                     // nome vem do perfil
  assert.deepEqual(plain(Store.list('setups').map((s) => s.id)), ['S1']);
  assert.equal(Store.doc('curso').nome, 'Curso');
  assert.equal(Store.ultimaEdicao(['setups']).nome, 'Paulo');
  const r = await Store.save('setups', { id: 'S1', nome: 'um editado' }, { chave: 'S1' });
  assert.equal(sup.db.setups.length, 1);                                       // editou a MESMA linha, sem duplicar
  assert.equal(sup.db.setups[0].user_id, 'paulo');                             // quem criou continua sendo o Paulo
  assert.equal(r.nome, 'um editado');
  // o gatilho do banco grava o histórico e o realtime avisa
  const ev = []; Store.onChange((e) => ev.push(e));
  const nova = { id: 2, criado_em: '2026-11-01T11:00:00Z', tabela: 'setups', chave: 'S1', acao: 'alterou', nome: 'Marcos', origem: 'manual', campos: ['nome'] };
  sup.db.historico.push(nova);                                                 // (o gatilho do banco gravou a linha...)
  sup.st.rtCb({ table: 'historico', eventType: 'INSERT', new: nova });         // (...e o realtime avisou)
  assert.equal(Store.ultimaEdicao(['setups']).nome, 'Marcos');
  assert.deepEqual(plain(ev.map((e) => e.tabela + ':' + e.remoto)), ['historico:true']);
  assert.equal((await Store.historico({ tabela: 'setups' })).length, 2);
  await Store.setNome('Marcos Silva');
  assert.equal(sup.db.perfis[0].nome, 'Marcos Silva');
});

test('chaves de API: criar, listar (sem o resumo) e revogar; só na versão online', async () => {
  const sup = fakeSupabase();
  const { Store } = novoNavegador({ cloud: true, sup });
  await Store.init(); await Store.loadAll();
  const k = await Store.criarChave('  Claude Code no notebook ');
  assert.equal(k.nome, 'Claude Code no notebook');
  assert.match(k.token, /^dtk_/); assert.equal(k.prefixo, k.token.slice(0, 12));
  await Store.criarChave('Cowork');
  const lista = await Store.listarChaves();
  assert.deepEqual(plain(lista.map((x) => x.nome)).sort(), ['Claude Code no notebook', 'Cowork']);
  assert.ok(lista.every((x) => !('token_hash' in x) && !('token' in x)));                // o resumo e o texto da chave nunca voltam na listagem
  assert.ok(lista.every((x) => x.revogado_em === null));
  assert.equal(await Store.revogarChave(k.id), true);
  assert.equal(await Store.revogarChave(k.id), false);                                    // já estava revogada
  assert.ok((await Store.listarChaves()).find((x) => x.id === k.id).revogado_em);
  await assert.rejects(() => Store.criarChave('   '), /nome/i);
});

test('chaves de API: no modo local não existem, e sem rede não dá para criar', async () => {
  const { Store } = novoNavegador();
  await Store.init();
  assert.deepEqual(plain(await Store.listarChaves()), []);
  await assert.rejects(() => Store.criarChave('x'), /versão online/);
  const sup = fakeSupabase(); sup.st.logado = false;
  const nuvem = novoNavegador({ cloud: true, sup });
  await nuvem.Store.init();
  await assert.rejects(() => nuvem.Store.criarChave('x'), /Entre na sua conta/);
});
