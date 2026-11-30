/* Cliente Supabase SIMULADO para testar o modo nuvem no navegador sem conta de verdade.
   Só é usado por:  node scripts/servir.mjs 8081 --fake   (o servidor injeta este arquivo no js/config.js).
   Login: qualquer e-mail com a senha "ok". Os dados ficam no localStorage deste navegador.
   Para simular uma atualização feita pelo Claude:  window.__fakeSupabase.claudeGrava('dias', {data:'2026-11-05', plano:'...'}) */
(function () {
  'use strict';
  var KEY = 'fake-sb-db', SES = 'fake-sb-session', seq = 0;
  var authCb = null, rtCb = null, offline = false;
  var USER = { id: 'u-paulo', email: 'paulo@teste.com', user_metadata: { nome: 'Paulo' } };
  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(db) { localStorage.setItem(KEY, JSON.stringify(db)); }
  function ts() { return new Date(Date.now() + seq++).toISOString(); }
  function rede() { if (offline) return Promise.reject(new Error('Failed to fetch')); return Promise.resolve(); }

  function Q(t) { this.t = t; this.op = 'select'; this.f = []; this.um = false; }
  Q.prototype.select = function () { return this; };
  Q.prototype.order = function () { return this; };
  Q.prototype.range = function (a, b) { this.r = [a, b]; return this; };
  Q.prototype.upsert = function (row) { this.op = 'upsert'; this.row = row; return this; };
  Q.prototype.delete = function () { this.op = 'delete'; return this; };
  Q.prototype.eq = function (k, v) { this.f.push([k, v]); return this; };
  Q.prototype.single = function () { this.um = true; return this; };
  Q.prototype.then = function (ok, no) { var self = this; return rede().then(function () { return self.exec(); }).then(ok, no); };
  Q.prototype.exec = function () {
    var db = load(), lin = db[this.t] = db[this.t] || [], self = this;
    if (this.op === 'select') { var r = this.r || [0, 999]; return { data: lin.slice(r[0], r[1] + 1), error: null }; }
    if (this.op === 'upsert') {
      var rows = Array.isArray(this.row) ? this.row : [this.row];
      var saida = rows.map(function (x) {
        var i = lin.findIndex(function (y) { return y.user_id === x.user_id && y.chave === x.chave; });
        var n = Object.assign({ id: i >= 0 ? lin[i].id : 'id' + Date.now() + (seq++), created_at: i >= 0 ? lin[i].created_at : ts() }, x, { updated_at: ts() });
        if (i >= 0) lin[i] = n; else lin.push(n);
        return n;
      });
      save(db);
      return { data: self.um ? saida[0] : saida, error: null };
    }
    db[this.t] = lin.filter(function (x) { return !self.f.every(function (p) { return x[p[0]] === p[1]; }); });
    save(db);
    return { data: null, error: null };
  };

  var bucket = {
    upload: function (p, blob) { return rede().then(function () { return { error: null }; }); },
    createSignedUrl: function (p) { return Promise.resolve({ data: { signedUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' }, error: null }); },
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
          var u = Object.assign({}, USER, { email: c.email || USER.email });
          return { data: { user: u }, error: null };
        });
      },
      signOut: function () { localStorage.removeItem(SES); return Promise.resolve({ error: null }); },
      resetPasswordForEmail: function () { return Promise.resolve({ error: null }); },
      updateUser: function () { return Promise.resolve({ error: null }); }
    },
    from: function (t) { return new Q(t); },
    storage: { from: function () { return bucket; } },
    channel: function () { var ch = { on: function (a, b, cb) { rtCb = cb; return ch; }, subscribe: function (cb) { cb('SUBSCRIBED'); return ch; } }; return ch; },
    removeChannel: function () {}
  };

  window.__fakeSupabase = {
    offline: function (v) { offline = !!v; },
    claudeGrava: function (tabela, dados) {   // grava como o CLI faria e dispara o evento de tempo real
      var db = load(), lin = db[tabela] = db[tabela] || [];
      var chave = dados.id || dados.data;
      var i = lin.findIndex(function (y) { return y.chave === chave; });
      var d = Object.assign({}, i >= 0 ? lin[i].dados : {}, dados); delete d.id;
      var row = Object.assign({ id: 'id' + Date.now() + (seq++), user_id: USER.id, chave: chave, created_at: ts() }, i >= 0 ? lin[i] : {}, { dados: d, origem: 'claude', updated_at: ts() });
      if (tabela === 'dias' || tabela === 'operacoes' || tabela === 'alertas' || tabela === 'licoes' || tabela === 'agenda') row.data = dados.data;
      if (i >= 0) lin[i] = row; else lin.push(row);
      save(db);
      if (rtCb) rtCb({ table: tabela, eventType: i >= 0 ? 'UPDATE' : 'INSERT', new: row });
    }
  };
  window.supabase = { createClient: function () { return client; } };
})();
