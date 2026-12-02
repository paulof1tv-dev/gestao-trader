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

  return {
    normalizarBase: normalizarBase, normalizarProjecao: normalizarProjecao, preparar: preparar, selo: selo,
    MIN_ABERTURA: MIN_ABERTURA, MIN_FECHAMENTO: MIN_FECHAMENTO
  };
});
