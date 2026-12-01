/* ============================================================
   main.js — liga tudo: login, carregamento dos dados, tempo real,
   aviso de offline, instalação do app e service worker.
   Depende de: config.js, mapping.js, store.js, app.js (window.DT) e forms.js.
   ============================================================ */
(function () {
  'use strict';

  var DT = window.DT, Store = window.DTStore;
  if (!DT || !Store) {
    var s0 = document.getElementById('splash-msg');
    if (s0) s0.textContent = 'Erro ao carregar o aplicativo. Recarregue a página.';
    return;
  }
  var h = DT.h;

  var started = false;         // start() já rodou nesta sessão de login
  var loginEl = null;
  var netbar = null;
  var rerenderTimer = 0;
  var pendingClaude = {};      // tabela -> contagem de gravações do Claude, agrupadas num aviso só
  var claudeTimer = 0;
  var SHELL = 'header.top, nav.tabs, main, footer';

  /* ---------------- splash e "casca" do app ---------------- */
  function splash(msg) {
    var el = document.getElementById('splash'), m = document.getElementById('splash-msg');
    if (!el) return;
    if (msg === false) { el.hidden = true; return; }
    el.hidden = false;
    if (m && msg) m.textContent = msg;
  }
  function shell(show) {
    Array.prototype.forEach.call(document.querySelectorAll(SHELL), function (el) { el.hidden = !show; });
  }

  /* ---------------- quem está logado + botão Sair (no topo) ---------------- */
  function updateUser() {
    var chip = document.getElementById('user-chip'), btn = document.getElementById('btn-sair');
    var nuvem = Store.mode === 'cloud' && !!Store.user && started;
    if (chip) {
      chip.hidden = !nuvem;
      if (nuvem) { chip.textContent = '👤 ' + (Store.user.nome || String(Store.user.email || '').split('@')[0]); chip.title = Store.user.email || ''; }
    }
    if (btn) btn.hidden = !nuvem;
  }
  function sair() {
    var F = DT.F;
    function sai() {
      Store.signOut().then(null, function (e) { DT.toast((Store.friendly ? Store.friendly(e) : (e && e.message)) || 'Não consegui sair.', 'err'); });
    }
    if (F && F.temAlteracoes && F.temAlteracoes()) {
      F.confirmar({ titulo: 'Sair sem salvar?', msg: 'Há uma ficha com alterações não salvas. Se sair agora, elas serão perdidas.', ok: 'Sair', cancel: 'Voltar', danger: true })
        .then(function (ok) { if (ok) sai(); });
    } else sai();
  }
  DT.atualizarUsuario = updateUser;

  /* ---------------- tela de login ---------------- */
  function closeLogin() {
    if (loginEl && loginEl.parentNode) loginEl.parentNode.removeChild(loginEl);
    loginEl = null;
  }

  function showLogin(opts) {
    opts = opts || {};
    closeLogin();
    splash(false);
    shell(false);

    var mode = opts.recovery ? 'nova' : 'entrar';          // entrar | esqueci | nova
    var msg = h('div', { class: 'msg', hidden: true, role: 'status' });
    var card = h('div', { class: 'login-card' });
    loginEl = h('div', { class: 'login' }, card);
    document.body.appendChild(loginEl);

    function say(text, kind) {
      msg.hidden = !text;
      msg.className = 'msg' + (kind ? ' ' + kind : '');
      msg.textContent = text || '';
    }
    function field(label, attrs) {
      var inp = h('input', Object.assign({ class: 'inp' }, attrs));
      return { inp: inp, el: h('label', { class: 'lbl' }, label, inp) };
    }
    function busy(btn, on, txt) {
      btn.disabled = on;
      if (txt) btn.textContent = on ? txt.on : txt.off;
    }

    function draw() {
      say('');
      card.textContent = '';
      var focus = null;

      if (mode === 'entrar') {
        var em = field('E-mail', { type: 'email', name: 'email', autocomplete: 'username', required: true, inputmode: 'email', placeholder: 'voce@exemplo.com' });
        var pw = field('Senha', { type: 'password', name: 'password', autocomplete: 'current-password', required: true });
        if (opts.email) em.inp.value = opts.email;
        var go = h('button', { class: 'btn save', type: 'submit', text: 'Entrar' });
        var form = h('form', {
          style: 'display:grid;gap:12px', novalidate: true,
          onsubmit: function (ev) {
            ev.preventDefault();
            var email = em.inp.value.trim(), senha = pw.inp.value;
            if (!email || !senha) { say('Informe o e-mail e a senha.', 'err'); return; }
            say(''); busy(go, true, { on: 'Entrando…', off: 'Entrar' });
            Store.signIn(email, senha).then(function () {
              closeLogin(); start();
            }, function (e) {
              busy(go, false, { on: 'Entrando…', off: 'Entrar' });
              say(Store.friendly ? Store.friendly(e) : (e && e.message) || 'Não foi possível entrar.', 'err');
              pw.inp.value = ''; pw.inp.focus();
            });
          }
        }, em.el, pw.el, go);
        card.appendChild(h('h1', { text: 'Diário de Trading B3' }));
        card.appendChild(h('p', { text: 'Entre com a sua conta. Cada pessoa tem o próprio diário, que só ela enxerga.' }));
        card.appendChild(form);
        card.appendChild(msg);
        card.appendChild(h('button', { class: 'linkbtn', type: 'button', text: 'Esqueci minha senha', onclick: function () { opts.email = em.inp.value; mode = 'esqueci'; draw(); } }));
        focus = em.inp.value ? pw.inp : em.inp;
      }

      else if (mode === 'esqueci') {
        var em2 = field('E-mail da conta', { type: 'email', autocomplete: 'username', required: true, inputmode: 'email' });
        if (opts.email) em2.inp.value = opts.email;
        var send = h('button', { class: 'btn save', type: 'submit', text: 'Enviar link' });
        card.appendChild(h('h1', { text: 'Recuperar senha' }));
        card.appendChild(h('p', { text: 'Enviaremos um link para você criar uma senha nova.' }));
        card.appendChild(h('form', {
          style: 'display:grid;gap:12px', novalidate: true,
          onsubmit: function (ev) {
            ev.preventDefault();
            var email = em2.inp.value.trim();
            if (!email) { say('Informe o e-mail.', 'err'); return; }
            busy(send, true, { on: 'Enviando…', off: 'Enviar link' });
            Store.resetPassword(email).then(function () {
              busy(send, false, { on: 'Enviando…', off: 'Enviar link' });
              say('Pronto. Se esse e-mail tiver conta, o link chega em instantes (olhe também o spam).', 'ok');
            }, function (e) {
              busy(send, false, { on: 'Enviando…', off: 'Enviar link' });
              say(Store.friendly ? Store.friendly(e) : (e && e.message) || 'Não foi possível enviar.', 'err');
            });
          }
        }, em2.el, send));
        card.appendChild(msg);
        card.appendChild(h('button', { class: 'linkbtn', type: 'button', text: '← Voltar', onclick: function () { opts.email = em2.inp.value; mode = 'entrar'; draw(); } }));
        focus = em2.inp;
      }

      else { // nova senha (link de recuperação)
        var p1 = field('Nova senha', { type: 'password', autocomplete: 'new-password', required: true, minlength: 8 });
        var p2 = field('Repita a nova senha', { type: 'password', autocomplete: 'new-password', required: true, minlength: 8 });
        var save = h('button', { class: 'btn save', type: 'submit', text: 'Salvar senha' });
        card.appendChild(h('h1', { text: 'Criar nova senha' }));
        card.appendChild(h('p', { text: 'Use pelo menos 8 caracteres.' }));
        card.appendChild(h('form', {
          style: 'display:grid;gap:12px', novalidate: true,
          onsubmit: function (ev) {
            ev.preventDefault();
            if (p1.inp.value.length < 8) { say('A senha precisa ter pelo menos 8 caracteres.', 'err'); return; }
            if (p1.inp.value !== p2.inp.value) { say('As duas senhas não são iguais.', 'err'); return; }
            busy(save, true, { on: 'Salvando…', off: 'Salvar senha' });
            Store.changePassword(p1.inp.value).then(function () {
              try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* ok */ }
              closeLogin(); start();
            }, function (e) {
              busy(save, false, { on: 'Salvando…', off: 'Salvar senha' });
              say(Store.friendly ? Store.friendly(e) : (e && e.message) || 'Não foi possível salvar.', 'err');
            });
          }
        }, p1.el, p2.el, save));
        card.appendChild(msg);
        focus = p1.inp;
      }

      if (focus) setTimeout(function () { try { focus.focus(); } catch (e) { /* ok */ } }, 30);
    }
    draw();
  }

  /* ---------------- aviso de offline ---------------- */
  function netText() {
    if (Store.mode === 'cloud' && Store.offline) return 'Sem conexão: mostrando a última cópia salva. Edição desativada.';
    if (navigator.onLine === false) return 'Você está sem internet. Alterações só serão gravadas quando a conexão voltar.';
    return '';
  }
  function updateNetbar(extra) {
    var txt = extra || netText();
    if (!txt) {
      if (netbar && netbar.parentNode) netbar.parentNode.removeChild(netbar);
      netbar = null;
      return;
    }
    if (!netbar) {
      netbar = h('div', { class: 'netbar', role: 'status' });
      var top = document.querySelector('header.top');
      if (top && top.parentNode) top.parentNode.insertBefore(netbar, top);
      else document.body.insertBefore(netbar, document.body.firstChild);
    }
    netbar.textContent = '';
    netbar.appendChild(document.createTextNode(txt));
    if (Store.mode === 'cloud' && Store.offline && navigator.onLine !== false) {
      netbar.appendChild(document.createTextNode(' '));
      netbar.appendChild(h('button', { class: 'linkbtn', type: 'button', text: 'Atualizar agora', onclick: function () { location.reload(); } }));
    }
  }

  /* ---------------- re-render e avisos ---------------- */
  function scheduleRerender() {
    clearTimeout(rerenderTimer);
    rerenderTimer = setTimeout(function () {
      // a ficha aberta fica por cima da página e cuida do próprio aviso (forms.js); a página por baixo só se atualiza
      try { DT.rerender(); } catch (e) { if (window.console) console.error(e); }
    }, 250);
  }

  var NOMES = {
    operacoes: 'operações', dias: 'pré-abertura', alertas: 'alertas', licoes: 'lições', estudos: 'estudos',
    videos: 'vídeos', conteudo: 'conteúdo', setups: 'setups', agenda: 'agenda', documentos: 'configurações',
    documentos_compartilhados: 'documentos compartilhados', dias_pessoal: 'relatório do dia'
  };
  function flushClaude() {
    var tabs = Object.keys(pendingClaude);
    pendingClaude = {};
    if (!tabs.length) return;
    var partes = tabs.map(function (t) { return NOMES[t] || t; });
    DT.toast('✦ Claude atualizou: ' + partes.join(', '), 'claude');
  }

  function onChange(evt) {
    if (!evt) return;
    if (evt.tabela === '*' || evt.remoto) {
      scheduleRerender();
      // o histórico acompanha cada edição; avisar por ele duplicaria o aviso da própria tabela
      if (evt.remoto && evt.origem === 'claude' && evt.tabela && evt.tabela !== '*' && evt.tabela !== 'historico') {
        pendingClaude[evt.tabela] = (pendingClaude[evt.tabela] || 0) + 1;
        clearTimeout(claudeTimer);
        claudeTimer = setTimeout(flushClaude, 1200);   // junta uma rajada de gravações num único aviso
      }
    }
    // gravações feitas aqui (remoto = false) já redesenham pela própria ficha
  }

  /* ---------------- início da sessão ---------------- */
  function start() {
    if (started) return Promise.resolve();
    started = true;
    splash('Carregando seus dados…');

    return Store.loadAll().then(null, function (e) {
      DT.toast((Store.friendly ? Store.friendly(e) : (e && e.message)) || 'Não foi possível carregar tudo.', 'err');
    }).then(function () {
      return Store.seedSeNovo ? Store.seedSeNovo().then(null, function () { /* conta nova sem seed: segue */ }) : null;
    }).then(function () {
      splash(false);
      shell(true);
      updateNetbar();
      DT.boot();
      DT.state.preDate = null; DT.state.openOp = null;     // outra conta pode ter entrado no mesmo navegador
      DT.rerender();
      updateUser();
      Store.startRealtime();
    });
  }

  function goLogin(email) {
    started = false;
    Store.stopRealtime();
    if (DT.F && DT.F.fecharTodas) DT.F.fecharTodas();     // fichas abertas não ficam para a próxima conta
    updateNetbar('');
    updateUser();
    showLogin({ email: email });
  }

  function init() {
    var bSair = document.getElementById('btn-sair');
    if (bSair) bSair.addEventListener('click', sair);
    Store.onChange(onChange);
    Store.onAuth(function (user, why) {
      if (!user) { goLogin(); return; }
      // entrou por outro caminho (ex.: confirmou o e-mail em outra aba)
      if (!started && !(Store.recovery)) { closeLogin(); start(); }
    });

    splash('Abrindo o diário…');
    Store.init().then(function (user) {
      if (Store.mode === 'cloud' && Store.recovery && user) { showLogin({ recovery: true }); return null; }
      if (Store.mode === 'cloud' && !user) { showLogin(); return null; }
      return start();
    }, function (e) {
      splash(false);
      showLogin();
      var m = document.querySelector('.login-card .msg');
      if (m) { m.hidden = false; m.className = 'msg err'; m.textContent = (Store.friendly ? Store.friendly(e) : (e && e.message)) || 'Não foi possível conectar.'; }
    });
  }

  /* ---------------- atualização ao voltar para o app ---------------- */
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'visible' || !started || Store.mode !== 'cloud') return;
    if (Date.now() - (Store.lastLoad || 0) < 60000) return;
    Store.loadAll().then(function () { scheduleRerender(); updateNetbar(); }, function () { /* segue com o que tem */ });
  });

  window.addEventListener('online', function () {
    updateNetbar();
    if (!started || Store.mode !== 'cloud' || Store.offline) return;   // offline de verdade: o botão "Atualizar agora" recarrega
    Store.loadAll().then(function () { scheduleRerender(); }, function () { /* segue */ });
  });
  window.addEventListener('offline', function () { updateNetbar(); });

  /* ---------------- instalar como app ---------------- */
  window.addEventListener('beforeinstallprompt', function (ev) {
    ev.preventDefault();
    window.__dtInstallPrompt = ev;
    if (/config/i.test(location.hash || '')) scheduleRerender();   // a aba Config mostra o botão "Instalar"
  });
  window.addEventListener('appinstalled', function () {
    window.__dtInstallPrompt = null;
    DT.toast('App instalado ✓');
    if (/config/i.test(location.hash || '')) scheduleRerender();
  });

  /* ---------------- service worker ---------------- */
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    var ok = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1' || location.hostname === '[::1]';
    if (!ok) return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').then(function (reg) {
        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              DT.toast('Há uma versão nova do diário. Feche e abra o app para atualizar.');
            }
          });
        });
      }, function () { /* sem SW: o app funciona do mesmo jeito, só não abre offline */ });
    });
  }

  init();
  registerSW();
})();
