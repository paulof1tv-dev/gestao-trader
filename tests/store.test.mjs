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
  const db = {};                     // tabela -> linhas
  const storage = new Map();
  const st = { chamadas: [], authCb: null, rtCb: null, status: null, sessao: { user: { id: userId, email, user_metadata: { nome: 'Paulo' } } }, falhaRede: false, seq: 0 };
  const tab = (t) => (db[t] ||= []);
  const stamp = () => new Date(Date.UTC(2026, 10, 1, 12, 0, st.seq++)).toISOString();

  class Q {
    constructor(t) { this.t = t; this.op = 'select'; this.filtros = []; this.retornaUm = false; }
    select() { if (this.op === 'select') this.op = 'select'; this.quer = true; return this; }
    order() { return this; }
    range(a, b) { this.faixa = [a, b]; return this; }
    upsert(row, opts) { this.op = 'upsert'; this.row = row; this.opts = opts; return this; }
    delete() { this.op = 'delete'; return this; }
    eq(k, v) { this.filtros.push([k, v]); return this; }
    single() { this.retornaUm = true; return this; }
    then(ok, no) { return this.exec().then(ok, no); }
    async exec() {
      st.chamadas.push(`${this.op} ${this.t}`);
      if (st.falhaRede) throw new Error('Failed to fetch');
      const linhas = tab(this.t);
      if (this.op === 'select') {
        const [a, b] = this.faixa || [0, 999];
        return { data: linhas.slice(a, b + 1), error: null };
      }
      if (this.op === 'upsert') {
        const rows = Array.isArray(this.row) ? this.row : [this.row];
        const saida = rows.map((r) => {
          const i = linhas.findIndex((x) => x.user_id === r.user_id && x.chave === r.chave);
          const novo = { id: i >= 0 ? linhas[i].id : `id-${st.seq}`, created_at: i >= 0 ? linhas[i].created_at : stamp(), ...r, updated_at: stamp() };
          if (i >= 0) linhas[i] = novo; else linhas.push(novo);
          return novo;
        });
        return { data: this.retornaUm ? saida[0] : saida, error: null };
      }
      if (this.op === 'delete') {
        db[this.t] = linhas.filter((x) => !this.filtros.every(([k, v]) => x[k] === v));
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
