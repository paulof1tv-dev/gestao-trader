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
      var primeira = base.velas[0].t, fim = base.velas[base.velas.length - 1].t + 5, lacunas = [];
      if (primeira > MIN_ABERTURA) lacunas.push(hhmm(MIN_ABERTURA) + '–' + hhmm(primeira));     // o Ibovespa abre às 10:00, o WIN às 09:00
      if (fim < MIN_FECHAMENTO - 30) lacunas.push(hhmm(fim) + '–' + hhmm(MIN_FECHAMENTO));      // e fecha antes (o WIN vai até 18:25)
      if (lacunas.length) a += ', sem ' + lacunas.join(' e ');
      partes.push(a);
    }
    return partes.join(' · ');
  }

  /* ---------- núcleo puro: geometria ---------- */

  var PX_VELA = 6;                                  // largura de cada vela de 5 min do pregão anterior
  var PX_MIN = 3;                                   // pixels por minuto na região de hoje (cresce quando a tela é larga)
  var GAP_SEP = 28;                                 // folga entre o fim do pregão anterior e o começo de hoje
  var MARGEM = { t: 12, r: 124, b: 28, l: 8 };      // direita: coluna dos rótulos de preço («174.695 gatilho +1»)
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

  /* ---------- tela ---------- */

  var RODAPE = 'Hipótese de movimento para decidir, não previsão nem ordem. Os candles são do pregão anterior; o trajeto de hoje é projetado a partir do plano. Não é recomendação de investimento.';
  // painel escuro fixo, como o gráfico do estudo: não muda com o tema do site
  var COR = { fundo: '#0e1621', nivel: '#33465e', texto: '#d7dde6', suave: '#8b98ab', alta: '#26a69a', baixa: '#ef5350',
    caminho: '#ffffff', comprado: '#2ebd85', vendido: '#f0616d', fora: '#a78bfa', crit: '#ff6b6b' };
  var COR_ZONA = { ob_demanda: '#2ebd85', ob_oferta: '#f0616d', fvg: '#f5b73b', faixa: '#8b98ab' };
  var NOME_TIPO = { varredura: 'varre', choch: 'ChoCh', bos: 'BOS', retorno: 'retorno', entrada: 'entrada', alvo: 'alvo', invalidacao: 'invalida', nota: '' };
  var NOME_ZONA = { ob_demanda: 'OB', ob_oferta: 'OB', fvg: 'FVG', faixa: '' };
  var NOME_TAG = { gatilho: 'gatilho', alvo: 'alvo', invalida: 'invalida', ref: 'ref.', faixa: 'faixa', pdh: 'PDH', pdl: 'PDL' };
  var PRIORIDADE = ['gatilho', 'alvo', 'invalida', 'ref', 'pdh', 'pdl', 'faixa'];
  var NOME_PESO = { principal: 'principal', alternativo: 'alternativo', improvavel: 'improvável' };

  function etiquetas(tags) {
    var ord = PRIORIDADE.filter(function (t) { return tags.indexOf(t) >= 0; });
    return { curto: NOME_TAG[ord[0]] + (ord.length > 1 ? ' +' + (ord.length - 1) : ''), cheio: ord.map(function (t) { return NOME_TAG[t]; }).join(', ') };
  }
  function cortar(s, n) { return s.length > n ? s.slice(0, n - 1) + '…' : s; }

  /**
   * Conteúdo do modal «📈 Gráfico» quando há base: abas Comprado/Vendido/Fora, selo da origem dos candles,
   * o gráfico (SVG, rola na horizontal em tela estreita), o cartão da vista e o rodapé.
   * Todo texto entra por textContent (h/sv), nunca por innerHTML. Devolve {el, redesenhar}.
   */
  function corpo(prep, norm, DT) {
    var h = DT.h, sv = DT.sv, nf = DT.nf;
    var ativa = prep.inicial, primeiro = true;
    var abas = h('div', { class: 'proj-tabs', role: 'tablist', 'aria-label': 'Vista do plano' });
    var seloEl = h('p', { class: 'proj-selo', 'data-origem': prep.base.origem, text: selo(prep.base) });
    var area = h('div', { class: 'proj-scroll' });
    var cartao = h('div', { class: 'proj-card' });
    var el = h('div', { class: 'proj' }, abas, seloEl, area, cartao, h('p', { class: 'cen-note', text: RODAPE }));

    function vistaAtiva() { return prep.vistas.filter(function (v) { return v.id === ativa; })[0] || prep.vistas[0]; }

    function ativar(id, focar) {
      ativa = id; montarAbas(); desenhar(true); montarCartao();
      if (focar) { var b = abas.querySelector('[aria-selected="true"]'); if (b) b.focus(); }
    }

    function montarAbas() {
      abas.replaceChildren.apply(abas, prep.vistas.map(function (v, i) {
        var on = v.id === ativa, peso = v.cenario && v.cenario.peso ? NOME_PESO[v.cenario.peso] : '';
        return h('button', { class: 'proj-tab', type: 'button', role: 'tab', 'aria-selected': on ? 'true' : 'false', tabindex: on ? '0' : '-1',
          onclick: function () { ativar(v.id); },
          onkeydown: function (e) {
            var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
            if (!d) return;
            e.preventDefault(); ativar(prep.vistas[(i + d + prep.vistas.length) % prep.vistas.length].id, true);
          } },
          h('span', { class: 'proj-glifo', 'data-vista': v.id, 'aria-hidden': 'true', text: v.glifo }),
          h('span', { text: v.nome }),
          peso ? h('span', { class: 'proj-peso', text: peso }) : null);
      }));
    }

    function desenhar(rolar) {
      var vista = vistaAtiva(), corVista = COR[vista.id];
      var larg = Math.max(300, Math.round(area.clientWidth) || Math.min(960, (root.innerWidth || 600) - 28));
      var alt = larg < 520 ? 340 : 440;
      var g = geometria(prep, vista, { largura: larg, altura: alt });
      var p = g.plot, L = g.larguraTotal;
      var svg = sv('svg', { width: L, height: alt, viewBox: '0 0 ' + L + ' ' + alt, role: 'img',
        'aria-label': 'Candles do pregão anterior e projeção de hoje na vista ' + vista.nome + '. Os detalhes estão no cartão abaixo.' });
      svg.append(sv('rect', { x: 0, y: 0, width: L, height: alt, fill: COR.fundo }));

      if (g.faixa) {                                  // faixa do plano (ex.: 09:00–09:30), só na região de hoje
        svg.append(sv('rect', { x: g.faixa.x0, y: g.faixa.ya, width: g.faixa.x1 - g.faixa.x0, height: Math.max(1, g.faixa.yb - g.faixa.ya), fill: COR.fora, 'fill-opacity': 0.1 }));
        if (g.faixa.rotulo) svg.append(sv('text', { x: g.faixa.x1 - 6, y: Math.max(p.y0 + 24, g.faixa.ya + 13), 'text-anchor': 'end', 'font-size': 10.5, fill: COR.suave, text: cortar(g.faixa.rotulo, 40) }));
      }
      g.zonas.forEach(function (z) {
        var c = COR_ZONA[z.tipo], rot = z.texto || NOME_ZONA[z.tipo];
        svg.append(sv('rect', { x: z.x0, y: z.ya, width: Math.max(2, z.x1 - z.x0), height: Math.max(2, z.yb - z.ya), fill: c, 'fill-opacity': 0.2, stroke: c, 'stroke-opacity': 0.7 }));
        if (rot) svg.append(sv('text', { x: z.x0 + 4, y: z.ya + 11, 'font-size': 10, fill: c, text: cortar(rot, 18) }));
      });

      g.niveis.forEach(function (n) {                 // linhas de nível e rótulos de preço à direita
        var ref = n.tags.indexOf('ref') >= 0, inv = n.tags.indexOf('invalida') >= 0, et = etiquetas(n.tags);
        svg.append(sv('line', { x1: p.x0, x2: p.x1, y1: n.y, y2: n.y, stroke: inv ? COR.crit : COR.nivel, 'stroke-width': ref ? 1.25 : 1, 'stroke-dasharray': ref ? '6 4' : '2 4' }));
        svg.append(sv('polyline', { points: p.x1 + ',' + n.y + ' ' + (p.x1 + 8) + ',' + n.yRot, fill: 'none', stroke: COR.nivel, 'stroke-width': 1 }));
        svg.append(sv('text', { x: p.x1 + 12, y: n.yRot + 4, 'font-size': 11, fill: COR.texto },
          sv('title', { text: nf(n.preco, 0) + ' · ' + et.cheio }),
          sv('tspan', { 'font-weight': 600, text: nf(n.preco, 0) }),
          sv('tspan', { dx: 5, fill: COR.suave, text: et.curto })));
      });

      prep.base.velas.forEach(function (v, i) {       // candles do pregão anterior
        var d = g.velas[i], c = d.alta ? COR.alta : COR.baixa;
        svg.append(sv('line', { x1: d.x, x2: d.x, y1: d.yh, y2: d.yl, stroke: c, 'stroke-width': 1 }));
        svg.append(sv('rect', { x: d.x - d.w / 2, y: Math.min(d.yo, d.yc), width: d.w, height: Math.max(1, Math.abs(d.yo - d.yc)), fill: c }));
      });

      var dd = prep.base.data.split('-');             // separador entre o pregão anterior e hoje
      svg.append(sv('line', { x1: g.sepX, x2: g.sepX, y1: p.y0, y2: p.y1, stroke: COR.suave, 'stroke-width': 1, 'stroke-dasharray': '4 4' }));
      svg.append(sv('text', { x: g.sepX - 6, y: p.y0 + 10, 'text-anchor': 'end', 'font-size': 10.5, fill: COR.suave, text: 'pregão ' + dd[2] + '/' + dd[1] }));
      svg.append(sv('text', { x: g.sepX + 6, y: p.y0 + 10, 'font-size': 10.5, fill: COR.suave, text: 'hoje' }));

      if (vista.id === 'fora' && g.faixa) {           // «Fora»: o preço fica na faixa; rompeu, vale outra vista
        var meio = (g.faixa.ya + g.faixa.yb) / 2, cx = (g.faixa.x0 + g.faixa.x1) / 2;
        svg.append(sv('text', { x: cx, y: meio + 4, 'text-anchor': 'middle', 'font-size': 13, 'font-weight': 650, fill: COR.fora, text: '◆ consolidação: fora' }));
        svg.append(sv('text', { x: cx, y: Math.max(p.y0 + 24, g.faixa.ya - 6), 'text-anchor': 'middle', 'font-size': 11, fill: COR.comprado, text: '▲ rompe acima: vista Comprado' }));
        svg.append(sv('text', { x: cx, y: Math.min(p.y1 - 4, g.faixa.yb + 14), 'text-anchor': 'middle', 'font-size': 11, fill: COR.vendido, text: '▼ rompe abaixo: vista Vendido' }));
      }

      if (g.caminho.length > 1) {
        svg.append(sv('polyline', { points: g.caminho.map(function (q) { return q.x + ',' + q.y; }).join(' '), fill: 'none', stroke: COR.caminho, 'stroke-width': 2, 'stroke-dasharray': '6 4', 'stroke-linejoin': 'round' }));
      }
      g.passos.forEach(function (s) {                 // marcos da projeção, numerados
        var c = s.tipo === 'entrada' || s.tipo === 'alvo' ? corVista : s.tipo === 'invalidacao' ? COR.crit : COR.texto;
        var nome = s.tipo === 'nota' ? cortar(s.texto, 18) : NOME_TIPO[s.tipo];
        if (s.tipo === 'entrada') nome = vista.glifo + ' ' + nome;
        svg.append(sv('g', null,
          sv('title', { text: hhmm(s.t) + ' · ' + nf(s.preco, 0) + (s.texto ? ' · ' + s.texto : '') }),
          sv('circle', { cx: s.x, cy: s.y, r: 9, fill: COR.fundo, stroke: c, 'stroke-width': 2 }),
          sv('text', { x: s.x, y: s.y + 3.7, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: c, text: String(s.n) }),
          nome ? sv('text', { x: s.x, y: s.lado === 'cima' ? s.y - 15 : s.y + 24, 'text-anchor': 'middle', 'font-size': 10.5, fill: c, text: nome }) : null));
      });

      area.replaceChildren(svg);
      if (rolar || primeiro) area.scrollLeft = Math.max(0, g.sepX - area.clientWidth * 0.4);   // encontro dos dois lados à vista
      primeiro = false;
    }

    function secao(titulo, conteudo) { return conteudo ? h('div', null, h('h4', { text: titulo }), conteudo) : null; }

    function montarCartao() {
      var v = vistaAtiva(), c = v.cenario;
      if (!c) {                                       // «Fora» só com a faixa do plano
        var f = prep.faixa;
        cartao.replaceChildren(h('section', { class: 'cen-card' },
          h('div', { class: 'cen-card-hd' }, h('span', { class: 'cen-dot', style: 'background:' + COR.fora, 'aria-hidden': 'true' }), h('b', { text: 'Fora' })),
          h('div', { class: 'cen-card-bd' },
            h('p', { text: 'Fica fora enquanto o preço consolidar entre ' + nf(f.de, 0) + ' e ' + nf(f.ate, 0) + '. Rompeu acima, veja a vista Comprado; rompeu abaixo, a Vendido.' }))));
        return;
      }
      var alvos = c.alvos.length ? h('ol', null, c.alvos.map(function (a) { return h('li', { text: nf(a.preco, 0) + (a.rotulo ? ' · ' + a.rotulo : '') }); })) : null;
      var inv = c.invalida ? h('p', { text: (c.invalida.preco !== null ? nf(c.invalida.preco, 0) + (c.invalida.texto ? ' · ' : '') : '') + c.invalida.texto }) : null;
      var passos = v.projecao && v.projecao.passos.length
        ? h('ol', null, v.projecao.passos.map(function (s) { return h('li', { text: hhmm(s.t) + ' · ' + nf(s.preco, 0) + ' · ' + (s.texto || NOME_TIPO[s.tipo] || 'nota') }); })) : null;
      cartao.replaceChildren(h('section', { class: 'cen-card' },
        h('div', { class: 'cen-card-hd' },
          h('span', { class: 'cen-dot', style: 'background:' + COR[v.id], 'aria-hidden': 'true' }),
          h('b', { text: c.nome }),
          c.peso ? h('span', { class: 'tag cen-peso', text: NOME_PESO[c.peso] }) : null),
        h('div', { class: 'cen-card-bd' },
          secao('O que precisa acontecer', c.condicao || c.nivelCondicao !== null ? h('p', { text: [c.condicao, c.nivelCondicao !== null ? 'Nível: ' + nf(c.nivelCondicao, 0) : ''].filter(Boolean).join(' · ') }) : null),
          secao('Entrada', c.entrada ? h('p', { text: c.entrada }) : null),
          secao('Passo a passo de hoje', passos),
          secao('Alvos', alvos),
          secao('Invalida se', inv))));
    }

    montarAbas(); montarCartao();
    return { el: el, redesenhar: function () { desenhar(false); } };
  }

  return {
    normalizarBase: normalizarBase, normalizarProjecao: normalizarProjecao, preparar: preparar, selo: selo, geometria: geometria, corpo: corpo,
    MIN_ABERTURA: MIN_ABERTURA, MIN_FECHAMENTO: MIN_FECHAMENTO,
    PX_VELA: PX_VELA, PX_MIN: PX_MIN, GAP_SEP: GAP_SEP, MARGEM: MARGEM, JANELA: JANELA
  };
});
