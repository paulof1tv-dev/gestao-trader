/* ============================================================
   sw.js — service worker do Diário de Trading B3.
   - Guarda a "casca" do app para abrir sem internet (leitura).
   - Online: rede primeiro (garante que todos os arquivos sejam da mesma versão).
   - Offline (ou rede lenta): usa a última cópia guardada.
   - NUNCA toca no Supabase (dados, login, prints): isso sempre vai direto à rede.
   Para forçar atualização após um deploy, troque VERSAO.
   ============================================================ */
'use strict';

var VERSAO = 'dt-v6';
var CACHE = 'diario-b3-' + VERSAO;
var CDN_OK = ['cdn.jsdelivr.net'];      // biblioteca do Supabase (stale-while-revalidate)
var TIMEOUT_REDE = 4000;                // ms antes de cair para a cópia guardada

var CASCA = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'css/ui.css',
  'js/config.js',
  'js/mapping.js',
  'js/store.js',
  'js/app.js',
  'js/cenarios.js',
  'js/projecao.js',
  'js/estudos.js',
  'js/forms.js',
  'js/main.js',
  'data/exemplo.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon-180.png'
];

self.addEventListener('install', function (ev) {
  ev.waitUntil(
    caches.open(CACHE).then(function (cache) {
      // um arquivo ausente não pode impedir a instalação
      return Promise.all(CASCA.map(function (u) {
        return cache.add(new Request(u, { cache: 'reload' })).catch(function () { /* segue */ });
      }));
    })
  );
});

self.addEventListener('activate', function (ev) {
  ev.waitUntil(
    caches.keys().then(function (nomes) {
      return Promise.all(nomes.filter(function (n) {
        return n.indexOf('diario-b3-') === 0 && n !== CACHE;
      }).map(function (n) { return caches.delete(n); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function guardavel(res) {
  return res && (res.ok || res.type === 'opaque');
}

function redeComTimeout(req) {
  return new Promise(function (resolve, reject) {
    var feito = false;
    var t = setTimeout(function () { if (!feito) { feito = true; reject(new Error('timeout')); } }, TIMEOUT_REDE);
    fetch(req).then(function (res) {
      clearTimeout(t);
      if (feito) {                                   // chegou depois do tempo: ainda atualiza a cópia
        if (guardavel(res)) caches.open(CACHE).then(function (c) { c.put(req, res.clone()); });
        return;
      }
      feito = true; resolve(res);
    }, function (e) {
      clearTimeout(t);
      if (!feito) { feito = true; reject(e); }
    });
  });
}

function redePrimeiro(req, fallbackNavegacao) {
  return redeComTimeout(req).then(function (res) {
    if (guardavel(res) && res.type !== 'opaque') {
      var copia = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copia); });
    }
    return res;
  }, function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      if (fallbackNavegacao) return caches.match('index.html', { ignoreSearch: true });
      return new Response('', { status: 504, statusText: 'Sem conexão' });
    });
  });
}

function revalidar(req) {
  return caches.match(req).then(function (hit) {
    var rede = fetch(req).then(function (res) {
      if (guardavel(res)) {
        var copia = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copia); });
      }
      return res;
    }).catch(function () { return hit; });
    return hit || rede;
  });
}

self.addEventListener('fetch', function (ev) {
  var req = ev.request;
  if (req.method !== 'GET') return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Mesma origem: o próprio app.
  if (url.origin === self.location.origin) {
    // Sem caminhos de API aqui, mas por segurança nada de /auth ou /rest.
    if (/^\/(auth|rest|storage|realtime)\//.test(url.pathname)) return;
    // Vídeos (tocados por trechos) e downloads (zip): direto à rede, sem passar pelo cache.
    if (/\.(mp4|webm|zip)$/i.test(url.pathname) || req.headers.has('range')) return;
    ev.respondWith(redePrimeiro(req, req.mode === 'navigate'));
    return;
  }

  // Biblioteca do Supabase no CDN: serve a cópia e atualiza em segundo plano.
  if (CDN_OK.indexOf(url.hostname) !== -1) {
    ev.respondWith(revalidar(req));
    return;
  }

  // Todo o resto (Supabase, YouTube, notícias...): direto à rede, sem cache.
});

self.addEventListener('message', function (ev) {
  if (ev.data === 'skipWaiting') self.skipWaiting();
});
