/* ============================================================
   DTStore — camada de dados do app.

   Dois modos, escolhidos por web/js/config.js:
     • local  (sem chaves)  → tudo fica neste navegador (localStorage + IndexedDB)
     • nuvem  (com chaves)  → login + dados no Supabase (Postgres, Storage, Realtime)

   O resto do app só conversa com esta API; trocar de modo não muda nenhuma tela.
   Esta camada nunca mexe no DOM: avisa as telas pelo onChange()/onAuth().
   ============================================================ */
(function () {
  'use strict';

  var M = window.DTMap;
  var CFG = window.DT_CONFIG || {};
  var cloud = !!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY);
  var LIB_URL = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
  var LS_LOCAL = 'dt-local-v1';
  var LS_LAST = 'dt-lastuser';
  var SNAP = 'dt-snap-v1-';
  var BUCKET = 'prints';

  var sb = null;              // cliente supabase
  var user = null;            // {id, email, nome}
  var offline = false;        // true = mostrando a última cópia salva (somente leitura)
  var recovery = false;       // chegou por link de "esqueci a senha"
  var channel = null;
  var lastLoad = 0;
  var tabelas = {};           // t -> Map(chave -> linha)
  var docs = {};              // chave -> linha {chave, dados, origem, updated_at}
  var changeCbs = [];
  var authCbs = [];

  /* ---------------- utilidades ---------------- */
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { /* ignora */ } }
  function online() { return typeof navigator === 'undefined' || navigator.onLine !== false; }
  function nowIso() { return new Date().toISOString(); }
  function sameTs(a, b) {
    if (a === b) return true;
    if (!a || !b) return false;
    var x = Date.parse(a), y = Date.parse(b);
    return !isNaN(x) && x === y;
  }

  function friendly(e) {
    var m = (e && (e.message || e.error_description || e.msg)) || String(e || 'Erro');
    var code = e && e.code;
    if (/Invalid login credentials/i.test(m)) return 'E-mail ou senha incorretos.';
    if (/Email not confirmed/i.test(m)) return 'O e-mail ainda não foi confirmado.';
    if (/Failed to fetch|NetworkError|Load failed|network request failed|fetch failed/i.test(m)) return 'Sem conexão com o servidor.';
    if (/row-level security/i.test(m)) return 'Sem permissão para gravar este registro.';
    if (code === '23505' || /duplicate key/i.test(m)) return 'Já existe um registro com essa chave.';
    if (code === 'PGRST205' || /Could not find the table|does not exist/i.test(m)) return 'O banco ainda não foi preparado: rode supabase/migrations/0001_schema.sql no SQL Editor do Supabase.';
    if (/JWT expired/i.test(m)) return 'Sessão expirada. Entre de novo.';
    if (/Password should be at least/i.test(m)) return 'A senha precisa ter pelo menos 6 caracteres.';
    if (/different from the old|same password/i.test(m)) return 'A nova senha precisa ser diferente da atual.';
    if (/rate limit|too many/i.test(m)) return 'Muitas tentativas. Espere um pouco e tente de novo.';
    return m;
  }
  function fail(e) {
    var err = new Error(friendly(e));
    err.cause = e;
    if (e && e.conflito) err.conflito = true;
    return err;
  }
  function isNet(e) {
    var m = (e && e.message) || '';
    return !online() || /Failed to fetch|NetworkError|Load failed|fetch failed|timeout/i.test(m);
  }

  function emptyCache() {
    tabelas = {};
    M.TABELAS.forEach(function (t) { tabelas[t] = new Map(); });
    docs = {};
  }
  emptyCache();

  /** chave de cache: conteúdo compartilhado por OUTRO usuário ganha prefixo para não colidir com o meu */
  function ck(t, row) {
    if (t === 'conteudo' && row.user_id && user && row.user_id !== user.id) return row.user_id + '/' + row.chave;
    return row.chave;
  }

  function emit(evt) {
    changeCbs.slice().forEach(function (cb) { try { cb(evt); } catch (e) { if (typeof console !== 'undefined') console.error(e); } });
  }
  function emitAuth(u, why) {
    authCbs.slice().forEach(function (cb) { try { cb(u, why); } catch (e) { if (typeof console !== 'undefined') console.error(e); } });
  }

  /* ---------------- cópia local (modo local) e snapshot (offline) ---------------- */
  function dump() {
    var o = { v: 1, tabelas: {}, docs: docs };
    M.TABELAS.forEach(function (t) { o.tabelas[t] = Array.from(tabelas[t].values()); });
    return o;
  }
  function restore(o) {
    emptyCache();
    if (!o || typeof o !== 'object') return false;
    M.TABELAS.forEach(function (t) {
      ((o.tabelas && o.tabelas[t]) || []).forEach(function (row) { tabelas[t].set(ck(t, row), row); });
    });
    docs = (o.docs && typeof o.docs === 'object') ? o.docs : {};
    return true;
  }
  function persistLocal() {
    if (!lsSet(LS_LOCAL, JSON.stringify(dump()))) {
      throw new Error('Não foi possível gravar no navegador (armazenamento cheio ou bloqueado).');
    }
  }
  function restoreLocal() {
    var s = lsGet(LS_LOCAL);
    if (!s) { emptyCache(); return; }
    try { restore(JSON.parse(s)); } catch (e) { emptyCache(); }
  }
  var snapTimer = null;
  function saveSnap() {
    if (!cloud || !user || offline) return;
    clearTimeout(snapTimer);
    var uid = user.id;
    snapTimer = setTimeout(function () {
      if (user && user.id === uid && !offline) lsSet(SNAP + uid, JSON.stringify(dump()));   // quem saiu nesse meio tempo não deixa cópia
    }, 400);
  }
  function restoreSnap() {
    if (!user) return false;
    var s = lsGet(SNAP + user.id);
    if (!s) return false;
    try { return restore(JSON.parse(s)); } catch (e) { return false; }
  }
  function saveLastUser() { if (user) lsSet(LS_LAST, JSON.stringify({ id: user.id, email: user.email, nome: user.nome || null })); }
  function lastUser() { try { return JSON.parse(lsGet(LS_LAST) || 'null'); } catch (e) { return null; } }
  function pickUser(u) {
    return { id: u.id, email: u.email || '', nome: (u.user_metadata && u.user_metadata.nome) || null };
  }

  /* ---------------- biblioteca e sessão ---------------- */
  function loadLib() {
    if (window.supabase && window.supabase.createClient) return Promise.resolve();
    return new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = LIB_URL; s.async = true;
      s.onload = function () { (window.supabase && window.supabase.createClient) ? res() : rej(new Error('Failed to fetch')); };
      s.onerror = function () { rej(new Error('Failed to fetch')); };
      document.head.appendChild(s);
    });
  }

  function offlineInit() {
    var lu = lastUser();
    if (lu && lu.id) { user = lu; offline = true; return user; }
    user = null;
    return null;
  }

  function handleAuth(evt, session) {
    if (evt === 'SIGNED_OUT') {
      if (user) { user = null; emptyCache(); stopRealtime(); emitAuth(null, evt); }
      return;
    }
    if (evt === 'PASSWORD_RECOVERY') recovery = true;
    var u = session && session.user ? pickUser(session.user) : null;
    if (u && (!user || user.id !== u.id)) {
      user = u; saveLastUser(); emitAuth(user, evt);
    }
  }

  function init() {
    if (!cloud) {
      user = { id: 'local', email: 'modo local', nome: null };
      restoreLocal();
      return Promise.resolve(user);
    }
    recovery = (typeof location !== 'undefined') && /type=recovery/.test(location.hash || '');
    return loadLib().then(function () {
      sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      return sb.auth.getSession();
    }).then(function (r) {
      var sess = r && r.data && r.data.session;
      if (sess && sess.user) { user = pickUser(sess.user); saveLastUser(); }
      else if (!online()) offlineInit();
      // não use await dentro deste callback: o supabase-js trava (deadlock)
      sb.auth.onAuthStateChange(function (evt, session) { setTimeout(function () { handleAuth(evt, session); }, 0); });
      return user;
    }, function () {
      return offlineInit();
    });
  }

  function signIn(email, password) {
    if (!cloud) return Promise.resolve(user);
    if (!sb) return Promise.reject(new Error('Sem conexão com o servidor.'));
    return sb.auth.signInWithPassword({ email: String(email || '').trim(), password: password }).then(function (r) {
      if (r.error) throw fail(r.error);
      user = pickUser(r.data.user); offline = false; saveLastUser();
      return user;
    }, function (e) { throw fail(e); });
  }

  function signOut() {
    if (!cloud) return Promise.resolve();
    var uid = user && user.id;
    clearTimeout(snapTimer);
    stopRealtime();
    var p = sb ? sb.auth.signOut().catch(function () { /* sem rede: segue e limpa localmente */ }) : Promise.resolve();
    return p.then(function () {
      user = null; offline = false; emptyCache();
      lsDel(LS_LAST);
      if (uid) lsDel(SNAP + uid);
      emitAuth(null, 'SIGNED_OUT');
    });
  }

  function resetPassword(email) {
    if (!sb) return Promise.reject(new Error('Sem conexão com o servidor.'));
    var back = (typeof location !== 'undefined') ? location.origin + location.pathname : undefined;
    return sb.auth.resetPasswordForEmail(String(email || '').trim(), { redirectTo: back }).then(function (r) {
      if (r.error) throw fail(r.error);
    }, function (e) { throw fail(e); });
  }

  function changePassword(pw) {
    if (!sb) return Promise.reject(new Error('Sem conexão com o servidor.'));
    return sb.auth.updateUser({ password: pw }).then(function (r) {
      if (r.error) throw fail(r.error);
      recovery = false;
    }, function (e) { throw fail(e); });
  }

  /* ---------------- leitura ---------------- */
  function loadAll() {
    if (!cloud) { restoreLocal(); lastLoad = Date.now(); return Promise.resolve(); }
    if (!user) return Promise.reject(new Error('Sem sessão.'));
    if (offline && !online()) { restoreSnap(); return Promise.resolve(); }
    if (!sb) { restoreSnap(); return Promise.resolve(); }

    var nt = {}, nd = {};
    M.TABELAS.forEach(function (t) { nt[t] = new Map(); });

    function pagina(t) {
      var from = 0;
      function passo() {
        return sb.from(t).select('*').order('id').range(from, from + 999).then(function (r) {
          if (r.error) throw r.error;
          var lin = r.data || [];
          lin.forEach(function (row) { nt[t].set(ck(t, row), row); });
          if (lin.length >= 1000) { from += 1000; return passo(); }
        });
      }
      return passo();
    }
    var jobs = M.TABELAS.map(pagina);
    jobs.push(sb.from('documentos').select('*').order('chave').then(function (r) {
      if (r.error) throw r.error;
      (r.data || []).forEach(function (row) { nd[row.chave] = row; });
    }));

    return Promise.all(jobs).then(function () {
      tabelas = nt; docs = nd; offline = false; lastLoad = Date.now();
      saveSnap();
    }, function (e) {
      if (isNet(e) && restoreSnap()) { offline = true; lastLoad = Date.now(); return; }
      throw fail(e);
    });
  }

  function get(t, chave) {
    var row = tabelas[t] && tabelas[t].get(chave);
    return row ? M.fromRow(t, row) : null;
  }
  function has(t, chave) { return !!(tabelas[t] && tabelas[t].has(chave)); }
  function list(t) {
    return tabelas[t] ? Array.from(tabelas[t].values()).map(function (row) { return M.fromRow(t, row); }) : [];
  }
  function doc(k) { return docs[k] ? Object.assign({}, docs[k].dados || {}) : null; }
  function docRow(k) { return docs[k] || null; }
  function raw() {
    var r = M.rawFrom(tabelas, docs);
    r.conteudo = list('conteudo');
    return r;
  }

  /* ---------------- escrita ---------------- */
  function guardaEscrita() {
    if (cloud && !user) throw new Error('Entre na sua conta para salvar.');
    if (offline) throw new Error('Sem conexão. Você está vendo a última cópia salva; só dá para editar online.');
  }

  /**
   * Grava (insere ou atualiza) um registro.
   * opts: origem ('manual'|'claude'|'importado'), chave, novo (recusa se já existir),
   *       baseUpd (updated_at que a tela viu; se mudou, lança erro .conflito), force
   */
  function save(t, rec, opts) {
    opts = opts || {};
    return new Promise(function (resolve, reject) {
      try {
        if (M.TABELAS.indexOf(t) < 0) throw new Error('Tabela inválida: ' + t);
        guardaEscrita();
        if (M.COM_DATA[t] && !rec.data) throw new Error('Informe a data.');
        var chave = opts.chave || M.keyFor(t, rec);
        var cur = tabelas[t].get(chave);
        if (opts.novo && cur) throw new Error('Já existe um registro com essa chave.');
        if (!opts.force && opts.baseUpd != null && cur && !sameTs(cur.updated_at, opts.baseUpd)) {
          var c = new Error('Este registro foi alterado em outro lugar depois que você abriu a ficha.');
          c.conflito = true;
          throw c;
        }
        var row = M.toRow(t, rec, opts.origem || 'manual', chave);
        row.user_id = user ? user.id : 'local';

        if (!cloud) {
          row.id = cur ? cur.id : M.uuid();
          row.created_at = cur ? cur.created_at : nowIso();
          row.updated_at = nowIso();
          var antes = cur;
          tabelas[t].set(chave, row);
          try { persistLocal(); } catch (e) {
            if (antes) tabelas[t].set(chave, antes); else tabelas[t].delete(chave);
            throw e;
          }
          emit({ tabela: t, chave: chave, tipo: cur ? 'update' : 'insert', origem: row.origem, remoto: false });
          resolve(M.fromRow(t, row));
          return;
        }

        sb.from(t).upsert(row, { onConflict: 'user_id,chave' }).select().single().then(function (r) {
          if (r.error) throw fail(r.error);
          tabelas[t].set(chave, r.data);
          saveSnap();
          emit({ tabela: t, chave: chave, tipo: cur ? 'update' : 'insert', origem: r.data.origem, remoto: false });
          resolve(M.fromRow(t, r.data));
        }).then(null, function (e) { reject(e instanceof Error && e.cause ? e : fail(e)); });
      } catch (e) { reject(e); }
    });
  }

  function remove(t, chave) {
    return new Promise(function (resolve, reject) {
      try {
        if (M.TABELAS.indexOf(t) < 0) throw new Error('Tabela inválida: ' + t);
        guardaEscrita();
        var cur = tabelas[t].get(chave);
        var fim = function () {
          tabelas[t].delete(chave);
          saveSnap();
          emit({ tabela: t, chave: chave, tipo: 'delete', remoto: false });
          if (t === 'operacoes') removePrints(chave);
          resolve();
        };
        if (!cloud) {
          tabelas[t].delete(chave);
          try { persistLocal(); } catch (e) { if (cur) tabelas[t].set(chave, cur); throw e; }
          fim();
          return;
        }
        sb.from(t).delete().eq('user_id', user.id).eq('chave', chave).then(function (r) {
          if (r.error) throw fail(r.error);
          fim();
        }).then(null, function (e) { reject(e instanceof Error && e.cause ? e : fail(e)); });
      } catch (e) { reject(e); }
    });
  }

  /** Grava um documento único (config, curso, meta). */
  function saveDoc(k, dados, origem) {
    return new Promise(function (resolve, reject) {
      try {
        if (M.DOCS.indexOf(k) < 0) throw new Error('Documento inválido: ' + k);
        guardaEscrita();
        var row = { chave: k, dados: M.limpa(dados), origem: origem || 'manual', user_id: user ? user.id : 'local' };
        if (!cloud) {
          var antes = docs[k];
          row.updated_at = nowIso();
          docs[k] = row;
          try { persistLocal(); } catch (e) { if (antes) docs[k] = antes; else delete docs[k]; throw e; }
          emit({ tabela: 'documentos', chave: k, tipo: 'update', origem: row.origem, remoto: false });
          resolve(Object.assign({}, row.dados));
          return;
        }
        sb.from('documentos').upsert(row, { onConflict: 'user_id,chave' }).select().single().then(function (r) {
          if (r.error) throw fail(r.error);
          docs[k] = r.data;
          saveSnap();
          emit({ tabela: 'documentos', chave: k, tipo: 'update', origem: r.data.origem, remoto: false });
          resolve(Object.assign({}, r.data.dados || {}));
        }).then(null, function (e) { reject(e instanceof Error && e.cause ? e : fail(e)); });
      } catch (e) { reject(e); }
    });
  }

  /* ---------------- eventos e tempo real ---------------- */
  function onChange(cb) {
    changeCbs.push(cb);
    return function () { var i = changeCbs.indexOf(cb); if (i >= 0) changeCbs.splice(i, 1); };
  }
  function onAuth(cb) {
    authCbs.push(cb);
    return function () { var i = authCbs.indexOf(cb); if (i >= 0) authCbs.splice(i, 1); };
  }

  function onRt(p) {
    if (!user || !p) return;
    var t = p.table, ev = p.eventType;
    if (t !== 'documentos' && !tabelas[t]) return;

    if (ev === 'DELETE') {
      var old = p.old || {};
      if (t === 'documentos') {
        if (old.user_id && old.user_id !== user.id) return;
        if (docs[old.chave]) { delete docs[old.chave]; saveSnap(); emit({ tabela: t, chave: old.chave, tipo: 'delete', remoto: true }); }
        return;
      }
      var achou = null;
      tabelas[t].forEach(function (row, k) { if (row.id === old.id) achou = { k: k, row: row }; });
      if (achou) { tabelas[t].delete(achou.k); saveSnap(); emit({ tabela: t, chave: achou.row.chave, tipo: 'delete', remoto: true }); }
      return;
    }

    var row = p.new;
    if (!row) return;
    if (t === 'documentos') {
      if (row.user_id && row.user_id !== user.id) return;
      var cd = docs[row.chave];
      if (cd && sameTs(cd.updated_at, row.updated_at)) return;       // eco da minha própria gravação
      docs[row.chave] = row;
      saveSnap();
      emit({ tabela: t, chave: row.chave, tipo: 'update', origem: row.origem, remoto: true });
      return;
    }
    var key = ck(t, row);
    var cur = tabelas[t].get(key);
    if (cur && sameTs(cur.updated_at, row.updated_at)) return;       // eco
    tabelas[t].set(key, row);
    saveSnap();
    emit({ tabela: t, chave: row.chave, tipo: ev === 'INSERT' ? 'insert' : 'update', origem: row.origem, remoto: true });
  }

  function startRealtime() {
    if (!cloud || !sb || !user || channel || offline) return;
    var primeira = true;
    channel = sb.channel('dt-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public' }, onRt)
      .subscribe(function (status) {
        if (status !== 'SUBSCRIBED') return;
        if (!primeira) {
          // reconectou: pode ter perdido eventos; recarrega tudo em silêncio
          loadAll().then(function () { emit({ tabela: '*', tipo: 'reload', remoto: true }); }, function () { /* segue */ });
        }
        primeira = false;
      });
  }
  function stopRealtime() {
    if (channel && sb) { try { sb.removeChannel(channel); } catch (e) { /* ignora */ } }
    channel = null;
  }

  /* ---------------- prints (imagens) ---------------- */
  var idbp = null;
  function idb() {
    if (idbp) return idbp;
    idbp = new Promise(function (res, rej) {
      if (typeof indexedDB === 'undefined') return rej(new Error('Este navegador não consegue guardar imagens.'));
      var rq = indexedDB.open('dt-prints', 1);
      rq.onupgradeneeded = function () { rq.result.createObjectStore('files'); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { idbp = null; rej(rq.error); };
    });
    return idbp;
  }
  function idbDo(mode, fn) {
    return idb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction('files', mode);
        var out = fn(tx.objectStore('files'));
        tx.oncomplete = function () { res(out && out.result); };
        tx.onerror = tx.onabort = function () { rej(tx.error); };
      });
    });
  }
  function idbPut(k, blob) { return idbDo('readwrite', function (st) { return st.put(blob, k); }); }
  function idbGet(k) { return idbDo('readonly', function (st) { return st.get(k); }); }
  function idbDel(k) { return idbDo('readwrite', function (st) { return st.delete(k); }); }
  function idbDelPrefix(prefix) {
    return idbDo('readwrite', function (st) {
      var rq = st.openCursor(IDBKeyRange.bound(prefix, prefix + '￿'));
      rq.onsuccess = function () { var c = rq.result; if (c) { c.delete(); c.continue(); } };
      return rq;
    });
  }

  function seg(s) { return String(s).replace(/[^A-Za-z0-9._-]+/g, '_'); }
  function isStored(a) { return typeof a === 'string' && a.indexOf('st/') === 0; }
  function cloudPath(arquivo) { return user.id + '/' + arquivo.slice(3); }

  function nomeSeguro(nome, tipo) {
    var n = String(nome || 'print').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]+/g, '_');
    n = n.slice(-60) || 'print';
    var ext = { 'image/webp': 'webp', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif' }[tipo];
    if (ext && !new RegExp('\\.' + ext + '$', 'i').test(n)) n = n.replace(/\.[A-Za-z0-9]+$/, '') + '.' + ext;
    return n;
  }

  /** Reduz imagens grandes (> ~2 MB ou > 2000 px) antes de enviar. Em qualquer falha, devolve o original. */
  function reduz(file) {
    try {
      if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type || '') || typeof createImageBitmap === 'undefined' || typeof document === 'undefined') return Promise.resolve(file);
      return createImageBitmap(file).then(function (bmp) {
        var grande = file.size > 2 * 1024 * 1024, larga = bmp.width > 2000;
        if (!grande && !larga) { if (bmp.close) bmp.close(); return file; }
        var k = Math.min(1, 2000 / bmp.width);
        var cv = document.createElement('canvas');
        cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k);
        cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
        if (bmp.close) bmp.close();
        return new Promise(function (res) {
          cv.toBlob(function (b) { res(b && b.size < file.size ? b : file); }, 'image/webp', 0.85);
        });
      }).then(null, function () { return file; });
    } catch (e) { return Promise.resolve(file); }
  }

  /** Envia uma imagem; devolve o texto "arquivo" que fica guardado na operação. */
  function uploadPrint(opChave, file) {
    return Promise.resolve().then(function () {
      guardaEscrita();
      if (!file) throw new Error('Nenhum arquivo escolhido.');
      return reduz(file);
    }).then(function (blob) {
      var arquivo = 'st/' + seg(opChave) + '/' + Date.now().toString(36) + '-' + nomeSeguro(file.name, blob.type);
      if (!cloud) return idbPut(arquivo, blob).then(function () { return arquivo; });
      return sb.storage.from(BUCKET).upload(cloudPath(arquivo), blob, { contentType: blob.type || 'application/octet-stream', upsert: false }).then(function (r) {
        if (r.error) throw fail(r.error);
        return arquivo;
      });
    });
  }

  var signed = {};      // caminho -> {url, exp}
  var objUrls = {};     // arquivo -> object URL (modo local)

  /** URL para exibir um print. Aceita data:, http(s), caminho antigo e "st/…" (guardado). */
  function printUrl(arquivo) {
    if (!arquivo) return Promise.resolve('');
    if (!isStored(arquivo)) return Promise.resolve(arquivo);
    if (!cloud) {
      if (objUrls[arquivo]) return Promise.resolve(objUrls[arquivo]);
      return idbGet(arquivo).then(function (b) {
        if (!b) return '';
        objUrls[arquivo] = URL.createObjectURL(b);
        return objUrls[arquivo];
      }, function () { return ''; });
    }
    if (!user || !sb) return Promise.resolve('');
    var p = cloudPath(arquivo), c = signed[p];
    if (c && c.exp > Date.now()) return Promise.resolve(c.url);
    return sb.storage.from(BUCKET).createSignedUrl(p, 3600).then(function (r) {
      if (r.error || !r.data) return '';
      signed[p] = { url: r.data.signedUrl, exp: Date.now() + 55 * 60 * 1000 };
      return r.data.signedUrl;
    }, function () { return ''; });
  }

  function deletePrint(arquivo) {
    if (!isStored(arquivo)) return Promise.resolve();
    if (!cloud) {
      if (objUrls[arquivo]) { URL.revokeObjectURL(objUrls[arquivo]); delete objUrls[arquivo]; }
      return idbDel(arquivo).then(null, function () { /* ignora */ });
    }
    if (!sb || !user) return Promise.resolve();
    delete signed[cloudPath(arquivo)];
    return sb.storage.from(BUCKET).remove([cloudPath(arquivo)]).then(null, function () { /* melhor esforço */ });
  }

  /** Apaga todos os prints de uma operação (chamado ao excluí-la). */
  function removePrints(opChave) {
    var pre = 'st/' + seg(opChave) + '/';
    if (!cloud) return idbDelPrefix(pre).then(null, function () { /* ignora */ });
    if (!sb || !user) return Promise.resolve();
    var dir = user.id + '/' + seg(opChave);
    return sb.storage.from(BUCKET).list(dir, { limit: 1000 }).then(function (r) {
      if (r.error || !r.data || !r.data.length) return;
      return sb.storage.from(BUCKET).remove(r.data.map(function (f) { return dir + '/' + f.name; }));
    }).then(null, function () { /* melhor esforço */ });
  }

  /* ---------------- importar / exportar ---------------- */
  function parseInput(input) {
    if (input && typeof input === 'object') return input;
    var s = String(input || '').replace(/^﻿/, '').trim();
    if (!s) throw new Error('O arquivo está vazio.');
    try { return JSON.parse(s); } catch (e) { /* tenta como diario.js */ }
    var i = s.indexOf('{'), j = s.lastIndexOf('}');
    if (i >= 0 && j > i) {
      try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { /* tenta executar */ }
    }
    var w = {};
    try { new Function('window', s + '\n;')(w); } catch (e) { throw new Error('Não consegui ler o arquivo (esperado: diario.js ou JSON do diário).'); }
    return w.DIARIO || w.DIARIO_EX;
  }

  /**
   * Importa o diário inteiro (formato window.DIARIO).
   * opts.imagens: array de File; casados pelo nome do arquivo com os caminhos antigos "prints/…".
   * Reimportar sobrescreve registros de mesma chave.
   */
  function importAll(input, opts) {
    opts = opts || {};
    var rawIn;
    return Promise.resolve().then(function () {
      guardaEscrita();
      rawIn = parseInput(input);
      if (!rawIn || typeof rawIn !== 'object' || !(rawIn.operacoes || rawIn.dias || rawIn.config || rawIn.setups || rawIn.licoes)) {
        throw new Error('O arquivo não parece um diário (faltam operações, dias, config…).');
      }
      var parts = M.rowsFromRaw(rawIn, 'importado');
      var conta = { docs: 0, registros: 0, prints: 0, semImagem: 0, porTabela: {} };
      var imgs = {};
      (opts.imagens || []).forEach(function (f) { imgs[String(f.name || '').toLowerCase()] = f; });

      // 1) prints das operações
      var envios = Promise.resolve();
      parts.linhas.forEach(function (l) {
        if (l.tabela !== 'operacoes' || !Array.isArray(l.row.dados.prints)) return;
        l.row.dados.prints = l.row.dados.prints.map(function (p) { return Object.assign({}, p); });
        l.row.dados.prints.forEach(function (p) {
          if (!p.arquivo || isStored(p.arquivo)) return;
          var base = String(p.arquivo).split(/[\\/]/).pop().toLowerCase();
          var f = imgs[base];
          if (!f) { conta.semImagem++; return; }
          envios = envios.then(function () { return uploadPrint(l.row.chave, f); }).then(function (a) { p.arquivo = a; conta.prints++; });
        });
      });

      return envios.then(function () {
        // 2) documentos (config, curso, meta)
        var ks = Object.keys(parts.docs);
        return ks.reduce(function (pr, k) {
          return pr.then(function () { return saveDoc(k, parts.docs[k], 'importado'); }).then(function () { conta.docs++; });
        }, Promise.resolve());
      }).then(function () {
        // 3) registros, em lotes
        var por = {};
        parts.linhas.forEach(function (l) { (por[l.tabela] = por[l.tabela] || []).push(l.row); });
        var tarefas = [];
        Object.keys(por).forEach(function (t) {
          var rows = por[t];
          for (var i = 0; i < rows.length; i += 200) tarefas.push({ t: t, rows: rows.slice(i, i + 200) });
          conta.porTabela[t] = rows.length;
          conta.registros += rows.length;
        });
        if (!cloud) {
          tarefas.forEach(function (x) {
            x.rows.forEach(function (row) {
              var cur = tabelas[x.t].get(row.chave);
              row.user_id = 'local';
              row.id = cur ? cur.id : M.uuid();
              row.created_at = cur ? cur.created_at : nowIso();
              row.updated_at = nowIso();
              tabelas[x.t].set(row.chave, row);
            });
          });
          persistLocal();
          return;
        }
        return tarefas.reduce(function (pr, x) {
          return pr.then(function () {
            var rows = x.rows.map(function (r) { return Object.assign({ user_id: user.id }, r); });
            return sb.from(x.t).upsert(rows, { onConflict: 'user_id,chave' }).select();
          }).then(function (r) {
            if (r.error) throw fail(r.error);
            (r.data || []).forEach(function (row) { tabelas[x.t].set(ck(x.t, row), row); });
          });
        }, Promise.resolve()).then(saveSnap);
      }).then(function () {
        emit({ tabela: '*', tipo: 'import', remoto: false });
        return conta;
      });
    });
  }

  /** Tudo da conta no formato window.DIARIO (texto JSON), sem campos internos. */
  function exportData() {
    var out = {};
    function limpo(t, r) {
      var c = M.limpa(r);
      if (r.id !== M.keyFor(t, c)) c = Object.assign({ id: r.id }, c);
      return c;
    }
    M.LISTAS.forEach(function (t) { out[t] = list(t).map(function (r) { return limpo(t, r); }); });
    out.conteudo = list('conteudo').filter(function (r) { return r._dono === (user && user.id); }).map(function (r) { return limpo('conteudo', r); });
    M.DOCS.forEach(function (k) { if (docs[k]) out[k] = Object.assign({}, docs[k].dados || {}); });
    return JSON.stringify(out, null, 2);
  }

  /* ---------------- conta nova ---------------- */
  var SETUPS_SEED = [
    { id: 'S1', nome: 'Varredura + CHoCH + retorno', status: 'em_teste',
      resumo: 'Reversão: o preço varre liquidez (PDH/PDL, EQH/EQL, extremo da abertura ou zona HTF), perde a força, dá CHoCH no 5min com displacement e retorna ao FVG/OB. Stop além do extremo da varredura. Alvo: liquidez interna e depois o outro lado do range.' },
    { id: 'S2', nome: 'BOS + pullback em OB/FVG', status: 'em_teste',
      resumo: 'Continuação a favor do viés HTF: BOS no 5min, pullback ao OB/FVG que originou o movimento, em desconto (compra) ou premium (venda). Stop além da zona. Alvo: topo/fundo anterior e depois a zona HTF.' },
    { id: 'S3', nome: 'Faixa de abertura (09:00–09:30)', status: 'em_teste',
      resumo: 'Rompimento da faixa de abertura com reteste da borda, ou falso rompimento que volta para dentro da faixa. Stop do outro lado do reteste (ou além do pavio da varredura). Alvo: múltiplos da faixa ou zona HTF.' }
  ];

  /** Conta vazia recebe os 3 setups da metodologia. Roda só uma vez (marca o documento "meta"). */
  function seedSeNovo() {
    if (offline || !user) return Promise.resolve(false);
    if (tabelas.setups.size > 0 || docs.meta) return Promise.resolve(false);
    return SETUPS_SEED.reduce(function (pr, s) {
      return pr.then(function () { return save('setups', s, { origem: 'importado', novo: true }); });
    }, Promise.resolve()).then(function () {
      return saveDoc('meta', { versao: 1, criado_em: nowIso(), seed: true }, 'importado');
    }).then(function () { return true; });
  }

  /** Só no modo local: apaga tudo que está neste navegador. */
  function resetLocal() {
    if (cloud) return Promise.reject(new Error('Só no modo local.'));
    lsDel(LS_LOCAL);
    emptyCache();
    Object.keys(objUrls).forEach(function (k) { URL.revokeObjectURL(objUrls[k]); });
    objUrls = {};
    var fechar = idbp ? idbp.then(function (db) { db.close(); }, function () { }) : Promise.resolve();
    idbp = null;
    return fechar.then(function () {
      return new Promise(function (res) {
        if (typeof indexedDB === 'undefined') return res();
        var rq = indexedDB.deleteDatabase('dt-prints');
        rq.onsuccess = rq.onerror = rq.onblocked = function () { res(); };
      });
    }).then(function () { emit({ tabela: '*', tipo: 'reload', remoto: false }); });
  }

  window.DTStore = {
    get mode() { return cloud ? 'cloud' : 'local'; },
    get offline() { return offline; },
    get user() { return user; },
    get recovery() { return recovery; },
    get lastLoad() { return lastLoad; },
    init: init, signIn: signIn, signOut: signOut, resetPassword: resetPassword, changePassword: changePassword, onAuth: onAuth,
    loadAll: loadAll, raw: raw, get: get, has: has, list: list, doc: doc, docRow: docRow,
    save: save, remove: remove, saveDoc: saveDoc,
    onChange: onChange, startRealtime: startRealtime, stopRealtime: stopRealtime,
    uploadPrint: uploadPrint, printUrl: printUrl, deletePrint: deletePrint, removePrints: removePrints,
    importAll: importAll, exportData: exportData, seedSeNovo: seedSeNovo, resetLocal: resetLocal,
    friendly: friendly, SETUPS_SEED: SETUPS_SEED
  };
})();
