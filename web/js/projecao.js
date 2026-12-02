/* ============================================================
   projecao.js — gráfico do plano com os candles do pregão anterior e a projeção de hoje.
   Dados (dentro de `cenarios` do dia, gravados pela skill da pré-abertura):
     cenarios.base                  candles de 5 min do pregão anterior ([minuto BRT, o, h, l, c])
     cenarios.lista[].projecao      passos e zonas de hoje (minuto do dia BRT: 09:00 = 540)
   Este arquivo tem duas partes:
   1) núcleo puro (normalizarBase, normalizarProjecao, preparar, selo, geometria), testado em Node (tests/projecao.test.mjs);
   2) a tela (corpo), que só usa window.DT na hora de ser chamada.
   Módulo UMD: roda no navegador (window.DTProjecao) e em Node (require). Depende de cenarios.js, achado só na hora de usar.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.DTProjecao = factory(root);
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var MIN_ABERTURA = 540;      // 09:00 BRT
  var MIN_FECHAMENTO = 1105;   // 18:25 BRT
  var MIN_VELAS = 10, MAX_VELAS = 200;
  var MAX_PASSOS = 8, MAX_ZONAS = 4, MAX_TEXTO = 40;
  var TIPOS_PASSO = ['varredura', 'choch', 'bos', 'retorno', 'entrada', 'alvo', 'invalidacao', 'nota'];
  var TIPOS_ZONA = ['ob_demanda', 'ob_oferta', 'fvg', 'faixa'];
  var ORIGENS = ['estudo', 'ibovespa'];
  var VISTAS = [
    { id: 'comprado', nome: 'Comprado', glifo: '▲', direcao: 'alta' },
    { id: 'vendido', nome: 'Vendido', glifo: '▼', direcao: 'baixa' },
    { id: 'fora', nome: 'Fora', glifo: '◆', direcao: 'neutro' }
  ];

  /* ---------- núcleo puro: validação ---------- */

  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function txt(v) { return typeof v === 'string' ? v.trim() : ''; }
  function curto(v) { var s = txt(v); return s.length > MAX_TEXTO ? s.slice(0, MAX_TEXTO - 1) + '…' : s; }
  function dentroDoPregao(t) { return t !== null && t >= MIN_ABERTURA && t <= MIN_FECHAMENTO; }
  function dois(n) { return (n < 10 ? '0' : '') + n; }
  function hhmm(t) { return dois(Math.floor(t / 60)) + ':' + dois(t % 60); }
  function milhar(n) { return String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }

  /** Uma vela [minuto, o, h, l, c] coerente, ou null. */
  function vela(v) {
    if (!Array.isArray(v) || v.length < 5) return null;
    var t = num(v[0]), o = num(v[1]), h = num(v[2]), l = num(v[3]), c = num(v[4]);
    if (t === null || o === null || h === null || l === null || c === null) return null;
    if (t < 0 || t >= 1440 || h < l || h < Math.max(o, c) || l > Math.min(o, c)) return null;
    return { t: t, o: o, h: h, l: l, c: c };
  }

  /** Candles do pregão anterior, ou null (sem base válida o gráfico volta ao esquema de raias). Nunca lança erro. */
  function normalizarBase(raw) {
    if (!isObj(raw) || !/^\d{4}-\d{2}-\d{2}$/.test(txt(raw.data)) || !Array.isArray(raw.m5)) return null;
    var origem = txt(raw.origem);
    if (ORIGENS.indexOf(origem) < 0) return null;
    var desloc = num(raw.deslocamento);
    if (origem === 'ibovespa' && desloc === null) return null;   // aproximado sem o deslocamento não dá para rotular com honestidade
    var vistos = {}, velas = [];
    raw.m5.forEach(function (r) {
      var v = vela(r);
      if (!v || vistos[v.t]) return;
      vistos[v.t] = true; velas.push(v);
    });
    if (velas.length < MIN_VELAS) return null;
    velas.sort(function (a, b) { return a.t - b.t; });
    if (velas.length > MAX_VELAS) velas = velas.slice(velas.length - MAX_VELAS);
    return { data: txt(raw.data), ativo: txt(raw.ativo) || 'WIN', origem: origem, deslocamento: origem === 'ibovespa' ? desloc : null, velas: velas };
  }

  function passo(p) {
    if (!isObj(p)) return null;
    var t = num(p.t), preco = num(p.preco);
    if (!dentroDoPregao(t) || preco === null) return null;
    var tipo = txt(p.tipo);
    return { t: t, preco: preco, tipo: TIPOS_PASSO.indexOf(tipo) >= 0 ? tipo : 'nota', texto: curto(p.texto) };
  }

  function zona(z) {
    if (!isObj(z)) return null;
    var t1 = num(z.t1), t2 = num(z.t2), de = num(z.de), ate = num(z.ate);
    if (!dentroDoPregao(t1) || !dentroDoPregao(t2) || de === null || ate === null) return null;
    var tipo = txt(z.tipo);
    return {
      t1: Math.min(t1, t2), t2: Math.max(t1, t2), de: Math.min(de, ate), ate: Math.max(de, ate),
      tipo: TIPOS_ZONA.indexOf(tipo) >= 0 ? tipo : 'faixa', texto: curto(z.texto)
    };
  }

  /** Passos (em ordem de horário) e zonas de hoje de um cenário, ou null quando não sobra nada. */
  function normalizarProjecao(raw) {
    if (!isObj(raw)) return null;
    var passos = (Array.isArray(raw.passos) ? raw.passos : []).map(passo).filter(Boolean)
      .sort(function (a, b) { return a.t - b.t; }).slice(0, MAX_PASSOS);
    var zonas = (Array.isArray(raw.zonas) ? raw.zonas : []).map(zona).filter(Boolean).slice(0, MAX_ZONAS);
    return passos.length || zonas.length ? { passos: passos, zonas: zonas } : null;
  }

  /** Entre os cenários de uma direção, o de peso «principal»; sem ele, o primeiro. */
  function escolher(lista, direcao) {
    var doLado = lista.filter(function (c) { return c.direcao === direcao; });
    var principal = doLado.filter(function (c) { return c.peso === 'principal'; });
    return principal[0] || doLado[0] || null;
  }

  /**
   * Junta o cenário normalizado (cenarios.js) com a base e monta as vistas Comprado, Vendido e Fora.
   * Devolve null sem base válida ou sem nenhuma vista: aí o modal mostra o esquema de raias.
   */
  function preparar(norm) {
    if (!norm || !Array.isArray(norm.lista)) return null;
    var base = normalizarBase(norm.base);
    if (!base) return null;
    var vistas = [];
    VISTAS.forEach(function (v) {
      var c = escolher(norm.lista, v.direcao);
      if (!c && !(v.id === 'fora' && norm.faixa)) return;   // «Fora» também nasce da faixa do plano
      vistas.push({ id: v.id, nome: v.nome, glifo: v.glifo, cenario: c, projecao: c ? normalizarProjecao(c.projecao) : null });
    });
    if (!vistas.length) return null;
    var inicial = vistas[0].id;
    for (var i = 0; i < vistas.length; i++) {
      if (vistas[i].cenario && vistas[i].cenario.peso === 'principal') { inicial = vistas[i].id; break; }
    }
    return { base: base, ativo: norm.ativo, referencia: norm.referencia, faixa: norm.faixa, vistas: vistas, inicial: inicial };
  }

  /** Texto do selo: de onde vêm os candles. O aproximado (Ibovespa) nunca se passa por exato. */
  function selo(base) {
    var d = base.data.split('-');
    var partes = [base.ativo, 'pregão ' + d[2] + '/' + d[1]];
    if (base.origem === 'estudo') {
      partes.push('candles do estudo');
    } else {
      var a = 'aproximado: Ibovespa, ' + (base.deslocamento < 0 ? '−' : '+') + milhar(base.deslocamento) + ' pts';
      var primeira = base.velas[0].t;
      if (primeira > MIN_ABERTURA) a += ', sem ' + hhmm(MIN_ABERTURA) + '–' + hhmm(primeira);
      partes.push(a);
    }
    return partes.join(' · ');
  }

  /* ---------- núcleo puro: geometria ---------- */

  var PX_VELA = 6;                                  // largura de cada vela de 5 min do pregão anterior
  var PX_MIN = 3;                                   // pixels por minuto na região de hoje (cresce quando a tela é larga)
  var GAP_SEP = 28;                                 // folga entre o fim do pregão anterior e o começo de hoje
  var MARGEM = { t: 12, r: 96, b: 28, l: 8 };       // direita: coluna dos rótulos de preço
  var JANELA = { minimo: 630, maximo: 780, sobra: 20 };   // fim da região de hoje, em minutos do dia
  var DIST_LADO = 48;                               // passos mais próximos que isso (px) trocam o lado da etiqueta

  /** Cenários.js, achado só na hora de usar: em Node por require, no navegador por window. */
  function cenarios() {
    return typeof module === 'object' && module.exports ? require('./cenarios.js') : root.DTCenarios;
  }

  /**
   * Posições (x, y) de tudo que o gráfico desenha para uma vista, à escala de preço.
   * o = {largura, altura}: a largura é a da área visível; se os candles não couberem, larguraTotal é maior (a tela rola).
   */
  function geometria(prep, vista, o) {
    var C = cenarios(), M = MARGEM, velas = prep.base.velas, n = velas.length;
    var proj = vista.projecao, cv = vista.cenario;

    var ultimo = 0;
    if (proj) {
      proj.passos.forEach(function (p) { ultimo = Math.max(ultimo, p.t); });
      proj.zonas.forEach(function (z) { ultimo = Math.max(ultimo, z.t2); });
    }
    var fimHoje = ultimo ? Math.min(JANELA.maximo, Math.max(JANELA.minimo, ultimo + JANELA.sobra)) : JANELA.minimo;

    var ant = n * PX_VELA;
    var natural = M.l + ant + GAP_SEP + (fimHoje - MIN_ABERTURA) * PX_MIN + M.r;
    var larguraTotal = Math.max(o.largura, natural);
    var pxMin = (larguraTotal - M.l - M.r - ant - GAP_SEP) / (fimHoje - MIN_ABERTURA);
    var plot = { x0: M.l, x1: larguraTotal - M.r, y0: M.t, y1: o.altura - M.b };
    var sepX = M.l + ant + GAP_SEP / 2;
    function xHoje(t) { return M.l + ant + GAP_SEP + (t - MIN_ABERTURA) * pxMin; }

    // níveis (preço -> etiquetas); o mesmo preço junta as etiquetas
    var mapa = {};
    function marca(preco, tag) {
      if (preco === null || preco === undefined) return;
      var e = mapa[preco] || (mapa[preco] = { preco: preco, tags: [] });
      if (e.tags.indexOf(tag) < 0) e.tags.push(tag);
    }
    var pdh = -Infinity, pdl = Infinity;
    velas.forEach(function (v) { pdh = Math.max(pdh, v.h); pdl = Math.min(pdl, v.l); });
    marca(pdh, 'pdh'); marca(pdl, 'pdl'); marca(prep.referencia, 'ref');
    if (prep.faixa) { marca(prep.faixa.de, 'faixa'); marca(prep.faixa.ate, 'faixa'); }
    if (cv) {
      marca(cv.nivelCondicao, 'gatilho');
      cv.alvos.forEach(function (a) { marca(a.preco, 'alvo'); });
      if (cv.invalida) marca(cv.invalida.preco, 'invalida');
    }
    var precos = Object.keys(mapa).map(function (k) { return mapa[k]; }).sort(function (a, b) { return b.preco - a.preco; });

    // eixo de preço: cabem os candles, os níveis e tudo o que a projeção toca
    var hi = pdh, lo = pdl;
    function cabe(p) { if (p !== null && p !== undefined) { hi = Math.max(hi, p); lo = Math.min(lo, p); } }
    precos.forEach(function (p) { cabe(p.preco); });
    if (proj) {
      proj.passos.forEach(function (p) { cabe(p.preco); });
      proj.zonas.forEach(function (z) { cabe(z.de); cabe(z.ate); });
    }
    var folga = hi === lo ? 50 : (hi - lo) * 0.04;
    hi += folga; lo -= folga;
    function y(preco) { return plot.y0 + (hi - preco) / (hi - lo) * (plot.y1 - plot.y0); }

    var ys = precos.map(function (p) { return y(p.preco); });
    var yRot = C.espalhar(ys, C.GAP_ROTULO, plot.y0, plot.y1);
    var niveis = precos.map(function (p, i) { return { preco: p.preco, y: ys[i], yRot: yRot[i], tags: p.tags }; });

    var larguraVela = Math.max(2, PX_VELA - 2);
    var desenhoVelas = velas.map(function (v, i) {
      return { x: M.l + i * PX_VELA + PX_VELA / 2, w: larguraVela, yo: y(v.o), yc: y(v.c), yh: y(v.h), yl: y(v.l), alta: v.c >= v.o };
    });

    var passos = [], anterior = null;
    (proj ? proj.passos : []).forEach(function (p, i) {
      var x = xHoje(p.t), lado = anterior && x - anterior.x < DIST_LADO ? (anterior.lado === 'cima' ? 'baixo' : 'cima') : 'cima';
      anterior = { n: i + 1, t: p.t, preco: p.preco, tipo: p.tipo, texto: p.texto, x: x, y: y(p.preco), lado: lado };
      passos.push(anterior);
    });
    var caminho = [];
    if (passos.length) {
      if (prep.referencia !== null && prep.referencia !== undefined) caminho.push({ x: xHoje(MIN_ABERTURA), y: y(prep.referencia) });
      passos.forEach(function (p) { caminho.push({ x: p.x, y: p.y }); });
    }

    return {
      larguraTotal: larguraTotal, altura: o.altura, plot: plot, y: y, xHoje: xHoje, sepX: sepX, fimHoje: fimHoje,
      velas: desenhoVelas, niveis: niveis,
      faixa: prep.faixa ? { x0: xHoje(MIN_ABERTURA), x1: plot.x1, ya: y(prep.faixa.ate), yb: y(prep.faixa.de), rotulo: prep.faixa.rotulo } : null,
      caminho: caminho, passos: passos,
      zonas: (proj ? proj.zonas : []).map(function (z) {
        return { x0: xHoje(z.t1), x1: xHoje(z.t2), ya: y(z.ate), yb: y(z.de), tipo: z.tipo, texto: z.texto };
      })
    };
  }

  return {
    normalizarBase: normalizarBase, normalizarProjecao: normalizarProjecao, preparar: preparar, selo: selo, geometria: geometria,
    MIN_ABERTURA: MIN_ABERTURA, MIN_FECHAMENTO: MIN_FECHAMENTO,
    PX_VELA: PX_VELA, PX_MIN: PX_MIN, GAP_SEP: GAP_SEP, MARGEM: MARGEM, JANELA: JANELA
  };
});
