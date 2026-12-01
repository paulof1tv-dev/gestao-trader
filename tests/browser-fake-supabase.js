/* Cliente Supabase SIMULADO para testar o modo nuvem no navegador sem conta de verdade.
   Só é usado por:  node scripts/servir.mjs 8081 --fake   (o servidor injeta este arquivo no js/config.js).
   Login: qualquer e-mail com a senha "ok". Os dados ficam no localStorage deste navegador.
   Imita também o que o banco faz sozinho nas tabelas COMPARTILHADAS: quem criou continua sendo quem criou,
   quem editou por último, e o histórico de edições.
   Simulações para o teste:
     window.__fakeSupabase.claudeGrava('dias', {data:'2026-11-05', plano:'...'})    // o Claude grava (como o Paulo)
     window.__fakeSupabase.amigoGrava('setups', {id:'S1', status:'validado'})        // o outro usuário edita um compartilhado
     window.__fakeSupabase.offline(true)                                             // sem rede */
(function () {
  'use strict';
  var KEY = 'fake-sb-db', SES = 'fake-sb-session', seq = 0;
  var authCb = null, rtCb = null, offline = false;
  var USER = { id: 'u-paulo', email: 'paulo@teste.com', user_metadata: { nome: 'Paulo' } };
  var AMIGO = { id: 'u-amigo', nome: 'Marcos' };
  var COMP = { setups: 1, agenda: 1, dias: 1, estudos: 1, licoes: 1, documentos_compartilhados: 1 };
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
  function ts() { return new Date(Date.now() + seq++).toISOString(); }
  function rede() { if (offline) return Promise.reject(new Error('Failed to fetch')); return Promise.resolve(); }

  function perfil(db, uid) { var p = (db.perfis || []).filter(function (x) { return x.id === uid; })[0]; return p ? p.nome : null; }
  function diff(velho, novo) {
    velho = velho || {}; novo = novo || {};
    var ks = {}, campos = [], antes = {}, depois = {};
    Object.keys(velho).concat(Object.keys(novo)).forEach(function (k) { ks[k] = 1; });
    Object.keys(ks).sort().forEach(function (k) {
      if (JSON.stringify(velho[k]) === JSON.stringify(novo[k])) return;
      campos.push(k);
      var curto = function (v) { var s = JSON.stringify(v); return s && s.length > 4000 ? { _grande: true, tamanho: s.length } : v; };
      if (k in velho) antes[k] = curto(velho[k]);
      if (k in novo) depois[k] = curto(novo[k]);
    });
    return { campos: campos, antes: antes, depois: depois };
  }
  /** o gatilho do banco: registra no histórico e avisa por realtime */
  function historia(db, tabela, chave, acao, velho, novo, origem, uid) {
    var d = diff(velho, novo);
    if (acao === 'alterou' && !d.campos.length) return;
    var h = { id: 'h' + Date.now() + (seq++), criado_em: ts(), tabela: tabela, chave: chave, acao: acao, user_id: uid, nome: perfil(db, uid), origem: origem,
      campos: d.campos, antes: Object.keys(d.antes).length ? d.antes : null, depois: Object.keys(d.depois).length ? d.depois : null };
    (db.historico = db.historico || []).push(h);
    if (rtCb) setTimeout(function () { rtCb({ table: 'historico', eventType: 'INSERT', new: h }); }, 0);
  }
  /** grava uma linha como o banco faz (inclusive as regras das tabelas compartilhadas) */
  function gravaLinha(db, tabela, x, uid, porChave) {
    var lin = db[tabela] = db[tabela] || [];
    var i = lin.findIndex(function (y) { return y.chave === x.chave && (porChave || y.user_id === x.user_id); });
    var velho = i >= 0 ? lin[i] : null;
    var n = Object.assign({ id: velho ? velho.id : 'id' + Date.now() + (seq++), created_at: velho ? velho.created_at : ts() }, x, { updated_at: ts() });
    if (COMP[tabela]) { if (velho) n.user_id = velho.user_id; n.atualizado_por = uid; }
    if (i >= 0) lin[i] = n; else lin.push(n);
    if (COMP[tabela]) historia(db, tabela, n.chave, velho ? 'alterou' : 'criou', velho && velho.dados, n.dados, n.origem, uid);
    return { linha: n, velho: velho };
  }

  function Q(t) { this.t = t; this.op = 'select'; this.f = []; this.um = false; }
  Q.prototype.select = function () { return this; };
  Q.prototype.order = function () { return this; };
  Q.prototype.limit = function (n) { this.lim = n; return this; };
  Q.prototype.range = function (a, b) { this.r = [a, b]; return this; };
  Q.prototype.upsert = function (row, opts) { this.op = 'upsert'; this.row = row; this.opts = opts || {}; return this; };
  Q.prototype.update = function (v) { this.op = 'update'; this.valores = v; return this; };
  Q.prototype.delete = function () { this.op = 'delete'; return this; };
  Q.prototype.eq = function (k, v) { this.f.push([k, function (x) { return x === v; }]); return this; };
  Q.prototype.in = function (k, arr) { this.f.push([k, function (x) { return arr.indexOf(x) >= 0; }]); return this; };
  Q.prototype.single = function () { this.um = true; return this; };
  Q.prototype.then = function (ok, no) { var self = this; return rede().then(function () { return self.exec(); }).then(ok, no); };
  Q.prototype.exec = function () {
    var db = load(), lin = db[this.t] = db[this.t] || [], self = this;
    var casa = function (x) { return self.f.every(function (p) { return p[1](x[p[0]]); }); };
    if (this.op === 'select') {
      var r = lin.filter(casa);
      if (this.r) r = r.slice(this.r[0], this.r[1] + 1);
      if (this.lim) r = r.slice(0, this.lim);
      if (this.t === 'historico') r = r.slice().sort(function (a, b) { return a.criado_em < b.criado_em ? 1 : -1; });
      return { data: r, error: null };
    }
    if (this.op === 'upsert') {
      var rows = Array.isArray(this.row) ? this.row : [this.row], porChave = this.opts.onConflict === 'chave';
      var saida = rows.map(function (x) { return gravaLinha(db, self.t, x, USER.id, porChave).linha; });
      save(db);
      return { data: self.um ? saida[0] : saida, error: null };
    }
    if (this.op === 'update') { lin.filter(casa).forEach(function (x) { Object.assign(x, self.valores); }); save(db); return { data: null, error: null }; }
    var apagar = lin.filter(casa);
    apagar.forEach(function (x) { if (COMP[self.t]) historia(db, self.t, x.chave, 'excluiu', x.dados, null, x.origem, USER.id); });
    db[this.t] = lin.filter(function (x) { return !casa(x); });
    save(db);
    return { data: null, error: null };
  };

  var bucket = {
    upload: function () { return rede().then(function () { return { error: null }; }); },
    // devolve uma imagem de verdade (SVG 640x360 com o nome do arquivo), para dar para ver as miniaturas e a ampliação
    createSignedUrl: function (caminho) {
      var nome = String(caminho || '').split('/').pop().replace(/[<>&"']/g, '');
      var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#264653"/><text x="24" y="56" fill="#fff" font-size="26" font-family="sans-serif">Print de teste</text><text x="24" y="96" fill="#9fd" font-size="16" font-family="sans-serif">' + nome + '</text></svg>';
      return Promise.resolve({ data: { signedUrl: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) }, error: null });
    },
    remove: function () { return Promise.resolve({ error: null }); },
    list: function () { return Promise.resolve({ data: [], error: null }); }
  };
  var client = {
    auth: {
      getSession: function () { var s = localStorage.getItem(SES); return Promise.resolve({ data: { session: s ? { user: USER } : null } }); },
      onAuthStateChange: function (cb) { authCb = cb; return { data: {} }; },
      signInWithPassword: function (c) {
        return rede().then(function () {
          if (c.password !== 'ok') return { data: {}, error: { message: 'Invalid login credentials' } };
          localStorage.setItem(SES, '1');
          return { data: { user: Object.assign({}, USER, { email: c.email || USER.email }) }, error: null };
        });
      },
      signOut: function () { localStorage.removeItem(SES); return Promise.resolve({ error: null }); },
      resetPasswordForEmail: function () { return Promise.resolve({ error: null }); },
      updateUser: function () { return Promise.resolve({ error: null }); }
    },
    from: function (t) { return new Q(t); },
    rpc: function (nome, args) {
      return rede().then(function () {
        var db = load(), lin = db.api_tokens = db.api_tokens || [];
        if (nome === 'criar_api_token') {
          if (!args.p_nome || !args.p_nome.trim()) return { data: null, error: { message: 'Dê um nome para a chave.' } };
          var tok = 'dtk_' + (Date.now().toString(16) + Math.random().toString(16).slice(2)).padEnd(64, '0').slice(0, 64);
          var r = { id: 'k' + (lin.length + 1), user_id: USER.id, nome: args.p_nome.trim(), prefixo: tok.slice(0, 12), token_hash: 'h-' + tok, criado_em: ts(), ultimo_uso: null, revogado_em: null };
          lin.push(r); save(db);
          return { data: { id: r.id, nome: r.nome, prefixo: r.prefixo, token: tok }, error: null };
        }
        var k = lin.filter(function (x) { return x.id === args.p_id && !x.revogado_em; })[0];
        if (k) { k.revogado_em = ts(); save(db); }
        return { data: !!k, error: null };
      });
    },
    storage: { from: function () { return bucket; } },
    channel: function () { var ch = { on: function (a, b, cb) { rtCb = cb; return ch; }, subscribe: function (cb) { cb('SUBSCRIBED'); return ch; } }; return ch; },
    removeChannel: function () {}
  };

  // perfis iniciais (o gatilho de cadastro do banco cria um por conta)
  (function () { var db = load(); if (!db.perfis) { db.perfis = [{ id: USER.id, nome: 'Paulo' }, { id: AMIGO.id, nome: AMIGO.nome }]; save(db); } })();

  function simula(tabela, dados, uid, origem) {
    var db = load();
    var chave = dados.id || dados.data || dados.semana && ('s' + dados.semana);
    var antigo = (db[tabela] || []).filter(function (y) { return y.chave === chave; })[0];
    var d = Object.assign({}, antigo ? antigo.dados : {}, dados); delete d.id;
    var x = { chave: chave, dados: d, origem: origem, user_id: uid };
    if (/^(agenda|dias|operacoes|alertas|licoes)$/.test(tabela)) x.data = dados.data || (antigo && antigo.data);
    var r = gravaLinha(db, tabela, x, uid, !!COMP[tabela]);
    save(db);
    if (rtCb) rtCb({ table: tabela, eventType: r.velho ? 'UPDATE' : 'INSERT', new: r.linha });
  }
  window.__fakeSupabase = {
    offline: function (v) { offline = !!v; },
    claudeGrava: function (tabela, dados) { simula(tabela, dados, USER.id, 'claude'); },
    amigoGrava: function (tabela, dados) { simula(tabela, dados, AMIGO.id, 'manual'); }
  };
  window.supabase = { createClient: function () { return client; } };
})();
