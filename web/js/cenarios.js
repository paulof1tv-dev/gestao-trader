/* ============================================================
   cenarios.js — gráfico dos cenários do plano do dia.
   O campo `cenarios` do dia (gravado pela skill da pré-abertura) lista os cenários
   (baixa, alta, indefinido) com gatilho, alvos, invalidação e peso em palavras.
   Este arquivo tem duas partes:
   1) núcleo puro (normalizar, espalhar, geometria), testado em Node (tests/cenarios.test.mjs);
   2) a tela (botao, abrir), que só usa window.DT na hora de ser chamada.
   Módulo UMD: roda no navegador (window.DTCenarios) e em Node (require).
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(root);
  else root.DTCenarios = factory(root);
})(typeof self !== 'undefined' ? self : this, function (root) {
  'use strict';

  var MAX_CENARIOS = 6;
  var MAX_NOME = 24;
  var DIRECOES = ['baixa', 'alta', 'neutro'];
  var PESOS = ['principal', 'alternativo', 'improvavel'];
  var MARGEM = { t: 40, r: 128, b: 16, l: 8 };   // direita: coluna dos rótulos de preço
  var GAP_ROTULO = 16;                           // distância mínima entre rótulos de preço, em px

  /* ---------- núcleo puro ---------- */

  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  /** Só número de verdade vale como nível ("174.100" em texto é ignorado de propósito: seria ambíguo). */
  function num(v) { return typeof v === 'number' && isFinite(v) ? v : null; }
  function txt(v) { return typeof v === 'string' ? v.trim() : ''; }
  /** minúsculas e sem acento, para aceitar «Improvável» e «improvavel». */
  function chave(v) { return txt(v).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }
  function nomeCurto(v) {
    var s = txt(v);
    return s.length > MAX_NOME ? s.slice(0, MAX_NOME - 1) + '…' : s;
  }

  function cenario(c, ordem) {
    if (!isObj(c)) return null;
    var nome = nomeCurto(c.nome);
    if (!nome) return null;
    var alvos = (Array.isArray(c.alvos) ? c.alvos : []).map(function (a) {
      var p = isObj(a) ? num(a.preco) : null;
      return p === null ? null : { preco: p, rotulo: txt(a.rotulo) };
    }).filter(Boolean);
    var nivel = num(c.nivel_condicao);
    var inv = isObj(c.invalida) ? { preco: num(c.invalida.preco), texto: txt(c.invalida.texto) } : null;
    if (inv && inv.preco === null && !inv.texto) inv = null;
    if (nivel === null && !alvos.length && !(inv && inv.preco !== null)) return null;   // sem nenhum nível, não há o que desenhar
    var dir = chave(c.direcao), peso = chave(c.peso);
    return {
      id: txt(c.id) || 'c' + (ordem + 1),
      nome: nome,
      direcao: DIRECOES.indexOf(dir) >= 0 ? dir : 'neutro',
      peso: PESOS.indexOf(peso) >= 0 ? peso : null,
      condicao: txt(c.condicao),
      nivelCondicao: nivel,
      entrada: txt(c.entrada),
      alvos: alvos,
      invalida: inv,
      projecao: isObj(c.projecao) ? c.projecao : null   // cru: quem valida é projecao.js
    };
  }

  /** Aceita o campo `cenarios` do dia e devolve só o que dá para desenhar, ou null (sem botão). Nunca lança erro. */
  function normalizar(raw) {
    if (!isObj(raw) || !Array.isArray(raw.lista)) return null;
    var lista = [], vistos = {};
    for (var i = 0; i < raw.lista.length && lista.length < MAX_CENARIOS; i++) {
      var c = cenario(raw.lista[i], lista.length);
      if (!c) continue;
      if (vistos[c.id]) c.id = c.id + '-' + (lista.length + 1);
      vistos[c.id] = true;
      lista.push(c);
    }
    if (!lista.length) return null;
    var faixa = null;
    if (isObj(raw.faixa)) {
      var de = num(raw.faixa.de), ate = num(raw.faixa.ate);
      if (de !== null && ate !== null) faixa = { de: Math.min(de, ate), ate: Math.max(de, ate), rotulo: txt(raw.faixa.rotulo) };
    }
    return { ativo: txt(raw.ativo), referencia: num(raw.referencia), faixa: faixa, lista: lista, base: isObj(raw.base) ? raw.base : null };   // base crua: quem valida é projecao.js
  }

  /** Afasta posições (em px, da menor para a maior) para que nenhuma fique a menos de gapMin da vizinha, sempre dentro de [min, max]. */
  function espalhar(ys, gapMin, min, max) {
    var n = ys.length;
    var out = ys.map(function (y) { return Math.min(max, Math.max(min, y)); });
    if (n < 2) return out;
    var gap = Math.min(gapMin, (max - min) / (n - 1));   // sem espaço para tudo, o afastamento encolhe em vez de sair da tela
    var i;
    for (i = 1; i < n; i++) if (out[i] < out[i - 1] + gap) out[i] = out[i - 1] + gap;
    out[n - 1] = Math.min(out[n - 1], max);
    for (i = n - 2; i >= 0; i--) if (out[i] > out[i + 1] - gap) out[i] = out[i + 1] - gap;
    return out.map(function (y) { return Math.min(max, Math.max(min, y)); });
  }

  /** Posições (x, y) de tudo que o esquema desenha, à escala de preço. */
  function geometria(norm, o) {
    var plot = { x0: MARGEM.l, x1: o.largura - MARGEM.r, y0: MARGEM.t, y1: o.altura - MARGEM.b };
    var mapa = {};
    function marca(preco, tag) {
      if (preco === null || preco === undefined) return;
      var e = mapa[preco] || (mapa[preco] = { preco: preco, tags: [] });
      if (e.tags.indexOf(tag) < 0) e.tags.push(tag);
    }
    marca(norm.referencia, 'ref');
    if (norm.faixa) { marca(norm.faixa.de, 'faixa'); marca(norm.faixa.ate, 'faixa'); }
    norm.lista.forEach(function (c) {
      marca(c.nivelCondicao, 'gatilho');
      c.alvos.forEach(function (a) { marca(a.preco, 'alvo'); });
      if (c.invalida) marca(c.invalida.preco, 'invalida');
    });
    var precos = Object.keys(mapa).map(function (k) { return mapa[k]; }).sort(function (a, b) { return b.preco - a.preco; });

    var hi = precos[0].preco, lo = precos[precos.length - 1].preco;
    var folga = hi === lo ? 50 : (hi - lo) * 0.04;
    hi += folga; lo -= folga;
    function y(preco) { return plot.y0 + (hi - preco) / (hi - lo) * (plot.y1 - plot.y0); }

    var ys = precos.map(function (p) { return y(p.preco); });
    var yRot = espalhar(ys, GAP_ROTULO, plot.y0, plot.y1);
    var niveis = precos.map(function (p, i) { return { preco: p.preco, y: ys[i], yRot: yRot[i], tags: p.tags }; });

    var larg = (plot.x1 - plot.x0) / norm.lista.length;
    var raias = norm.lista.map(function (c, i) {
      var x0 = plot.x0 + i * larg;
      return { x0: x0, x1: x0 + larg, xc: x0 + larg / 2 };
    });

    var trajetos = norm.lista.map(function (c) {
      var pontos = [];
      var inicio = c.nivelCondicao !== null ? c.nivelCondicao : norm.referencia;
      if (inicio !== null) pontos.push({ preco: inicio, y: y(inicio), tipo: 'gatilho' });
      c.alvos.forEach(function (a) { pontos.push({ preco: a.preco, y: y(a.preco), tipo: 'alvo' }); });
      return { id: c.id, pontos: pontos, invalida: c.invalida && c.invalida.preco !== null ? y(c.invalida.preco) : null };
    });

    return {
      plot: plot, y: y,
      faixa: norm.faixa ? { ya: y(norm.faixa.ate), yb: y(norm.faixa.de) } : null,
      niveis: niveis, raias: raias, trajetos: trajetos
    };
  }

  /* ---------- tela ---------- */

  var RODAPE = 'Esquema dos níveis do plano, não é gráfico de preço. O peso é o julgamento do analista a partir do viés e da confiança, não é estatística. Não é recomendação de investimento.';
  var COR = { alta: 'var(--pos)', baixa: 'var(--neg)', neutro: 'var(--violet)' };
  var GLIFO = { alta: '▲', baixa: '▼', neutro: '◆' };
  var LARG_LINHA = { principal: 3, alternativo: 2.25, improvavel: 1.5 };
  var NOME_PESO = { principal: 'principal', alternativo: 'alternativo', improvavel: 'improvável' };
  var PRIORIDADE = ['gatilho', 'alvo', 'invalida', 'ref', 'faixa'];
  var NOME_TAG = { gatilho: 'gatilho', alvo: 'alvo', invalida: 'invalida', ref: 'ref.', faixa: 'faixa' };

  /** Texto curto do rótulo de preço: a etiqueta mais importante e, se houver mais, «+n». O texto completo vai no <title>. */
  function etiquetas(tags) {
    var ord = PRIORIDADE.filter(function (t) { return tags.indexOf(t) >= 0; });
    return { curto: NOME_TAG[ord[0]] + (ord.length > 1 ? ' +' + (ord.length - 1) : ''), cheio: ord.map(function (t) { return NOME_TAG[t]; }).join(', ') };
  }

  /** Botão «📈 Gráfico» ao lado do plano; null quando o dia não tem cenários que dê para desenhar. */
  function botao(dia) {
    var DT = root.DT;
    if (!DT || !dia || !normalizar(dia.cenarios)) return null;
    var b = DT.h('button', { class: 'btn sm cen-btn', type: 'button', title: 'Ver gráfico dos cenários', 'aria-label': 'Ver gráfico dos cenários do plano', text: '📈 Gráfico' });
    b.addEventListener('click', function (e) { e.stopPropagation(); abrir(dia, b); });
    return b;
  }

  /** Abre a janela com o esquema à escala e um cartão por cenário. Todo texto entra por textContent (h/sv), nunca por innerHTML. */
  function abrir(dia, opener) {
    var DT = root.DT, norm = dia ? normalizar(dia.cenarios) : null;
    if (!DT || !norm) return;
    var h = DT.h, sv = DT.sv, nf = DT.nf, doc = root.document;
    var sel = null;                                   // id do cenário destacado (null = nenhum)
    var velha = doc.querySelector('.lb.cen'); if (velha) velha.remove();

    var quando = dia && typeof dia.data === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dia.data) ? DT.dow(dia.data) + ' ' + DT.dmyFull(dia.data) : '';
    var titulo = ['Cenários', quando, norm.ativo].filter(Boolean).join(' · ');
    var area = h('div', { class: 'cen-chart' });
    var cartoes = h('div', { class: 'cen-cards' });
    // com os candles do pregão anterior (cenarios.base), a tela é a de projecao.js; sem eles, o esquema de raias abaixo
    var proj = root.DTProjecao ? root.DTProjecao.preparar(norm) : null;
    var projTela = proj ? root.DTProjecao.corpo(proj, norm, DT) : null;
    var box = h('div', { class: 'lb cen', role: 'dialog', 'aria-modal': 'true', 'aria-label': titulo, tabindex: 0 },
      h('div', { class: 'cen-top' }, h('b', { text: titulo }), h('button', { class: 'btn sm', type: 'button', text: 'Fechar ✕', onclick: fechar })),
      h('div', { class: 'cen-body' }, projTela ? projTela.el : [area, cartoes, h('p', { class: 'cen-note', text: RODAPE })]));

    function alternar(id) { sel = sel === id ? null : id; desenhar(); montarCartoes(); }

    function desenhar() {
      var larg = Math.max(300, Math.round(area.clientWidth) || Math.min(960, (root.innerWidth || 600) - 28));
      var alt = larg < 520 ? 320 : 420;
      var g = geometria(norm, { largura: larg, altura: alt });
      var p = g.plot;
      var svg = sv('svg', { viewBox: '0 0 ' + larg + ' ' + alt, role: 'img',
        'aria-label': 'Esquema à escala dos cenários: ' + norm.lista.map(function (c) { return c.nome; }).join(', ') + '. Os detalhes estão nos cartões abaixo.' });

      if (g.faixa) {                                  // faixa do plano (ex.: 09:00–09:30)
        svg.append(sv('rect', { x: p.x0, y: g.faixa.ya, width: p.x1 - p.x0, height: Math.max(1, g.faixa.yb - g.faixa.ya), fill: 'var(--chip)' }));
        if (norm.faixa.rotulo) svg.append(sv('text', { x: p.x0 + 4, y: Math.max(p.y0 + 10, g.faixa.ya + 12), 'font-size': 10.5, fill: 'var(--muted)', text: norm.faixa.rotulo }));
      }
      g.niveis.forEach(function (n) {                 // linhas de nível e rótulos de preço à direita
        var ref = n.tags.indexOf('ref') >= 0, et = etiquetas(n.tags);
        svg.append(sv('line', { x1: p.x0, x2: p.x1, y1: n.y, y2: n.y, stroke: ref ? 'var(--ink2)' : 'var(--grid)', 'stroke-width': ref ? 1.25 : 1, 'stroke-dasharray': ref ? '6 4' : '2 4' }));
        svg.append(sv('polyline', { points: p.x1 + ',' + n.y + ' ' + (p.x1 + 8) + ',' + n.yRot, fill: 'none', stroke: 'var(--base)', 'stroke-width': 1 }));
        svg.append(sv('text', { x: p.x1 + 12, y: n.yRot + 4, 'font-size': 11, fill: 'var(--ink)' },
          sv('title', { text: nf(n.preco, 0) + ' · ' + et.cheio }),
          sv('tspan', { 'font-weight': 600, text: nf(n.preco, 0) }),
          sv('tspan', { dx: 5, fill: 'var(--muted)', text: et.curto })));
      });

      var maxCh = Math.max(4, Math.floor((g.raias[0].x1 - g.raias[0].x0 - 6) / 6.6));
      norm.lista.forEach(function (c, i) {
        var t = g.trajetos[i], r = g.raias[i], cor = COR[c.direcao], lw = LARG_LINHA[c.peso] || 2.25;
        var dim = sel !== null && sel !== c.id;
        var gr = sv('g', { opacity: dim ? 0.25 : (c.peso === 'improvavel' ? 0.7 : 1), style: 'cursor:pointer', onclick: function () { alternar(c.id); } });
        gr.append(sv('rect', { x: r.x0, y: 0, width: r.x1 - r.x0, height: alt, fill: 'transparent' }));
        if (i > 0) gr.append(sv('line', { x1: r.x0, x2: r.x0, y1: p.y0 - 8, y2: p.y1, stroke: 'var(--grid)', 'stroke-width': 1 }));
        var nome = c.nome.length > maxCh ? c.nome.slice(0, maxCh - 1) + '…' : c.nome;
        gr.append(sv('text', { x: r.xc, y: 16, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 650, fill: cor, text: GLIFO[c.direcao] + ' ' + nome }));
        if (c.peso) gr.append(sv('text', { x: r.xc, y: 30, 'text-anchor': 'middle', 'font-size': 10.5, fill: 'var(--muted)', text: NOME_PESO[c.peso] }));

        // posições dos pontos: alvos muito próximos em preço se afastam para os lados, para os círculos não se cobrirem
        var pos = [], prevY = null, prevDx = 0;
        t.pontos.forEach(function (pt) {
          var dx = 0;
          if (prevY !== null && Math.abs(pt.y - prevY) < 18) dx = prevDx === 0 ? 20 : 0;
          pos.push({ x: r.xc + dx, y: pt.y, pt: pt }); prevY = pt.y; prevDx = dx;
        });
        if (pos.length > 1) {
          gr.append(sv('polyline', { points: pos.map(function (q) { return q.x + ',' + q.y; }).join(' '), fill: 'none', stroke: cor, 'stroke-width': lw, 'stroke-linejoin': 'round', 'stroke-dasharray': c.direcao === 'neutro' ? '6 4' : null }));
          for (var k = 1; k < pos.length; k++) {      // seta no meio de cada trecho, no sentido do movimento
            var a = pos[k - 1], b = pos[k], dir = b.y > a.y ? 1 : -1, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
            if (Math.abs(b.y - a.y) >= 26) gr.append(sv('path', { d: 'M' + (mx - 5) + ' ' + (my - dir * 6) + ' L' + mx + ' ' + my + ' L' + (mx + 5) + ' ' + (my - dir * 6), fill: 'none', stroke: cor, 'stroke-width': lw, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
          }
        }
        var n = 0;
        pos.forEach(function (q) {
          if (q.pt.tipo === 'gatilho') { gr.append(sv('circle', { cx: q.x, cy: q.y, r: 6, fill: cor, stroke: 'var(--surface)', 'stroke-width': 2 })); return; }
          n++;
          gr.append(sv('circle', { cx: q.x, cy: q.y, r: 8.5, fill: 'var(--surface)', stroke: cor, 'stroke-width': 2 }));
          gr.append(sv('text', { x: q.x, y: q.y + 3.7, 'text-anchor': 'middle', 'font-size': 10.5, 'font-weight': 700, fill: cor, text: String(n) }));
        });
        if (t.invalida !== null) {                    // onde o cenário deixa de valer
          gr.append(sv('line', { x1: r.x0 + 6, x2: r.x1 - 6, y1: t.invalida, y2: t.invalida, stroke: 'var(--crit)', 'stroke-width': 2, 'stroke-dasharray': '5 3' }));
          gr.append(sv('text', { x: r.x1 - 8, y: t.invalida - 4, 'text-anchor': 'end', 'font-size': 11, 'font-weight': 700, fill: 'var(--crit)', text: '✕' }));
        }
        svg.append(gr);
      });
      area.replaceChildren(svg);
    }

    function secao(titulo, conteudo) { return conteudo ? h('div', null, h('h4', { text: titulo }), conteudo) : null; }

    function montarCartoes() {
      cartoes.replaceChildren.apply(cartoes, norm.lista.map(function (c) {
        var on = sel === c.id;
        var alvos = c.alvos.length ? h('ol', null, c.alvos.map(function (a) { return h('li', { text: nf(a.preco, 0) + (a.rotulo ? ' · ' + a.rotulo : '') }); })) : null;
        var inv = c.invalida ? h('p', { text: (c.invalida.preco !== null ? nf(c.invalida.preco, 0) + (c.invalida.texto ? ' · ' : '') : '') + c.invalida.texto }) : null;
        return h('section', { class: 'cen-card', 'data-sel': on ? '1' : null },
          h('button', { class: 'cen-card-hd', type: 'button', 'aria-pressed': on ? 'true' : 'false', title: on ? 'Mostrar todos os cenários' : 'Destacar este cenário no gráfico', onclick: function () { alternar(c.id); } },
            h('span', { class: 'cen-dot', style: 'background:' + COR[c.direcao], 'aria-hidden': 'true' }),
            h('b', { text: c.nome }),
            c.peso ? h('span', { class: 'tag cen-peso', text: NOME_PESO[c.peso] }) : null),
          h('div', { class: 'cen-card-bd' },
            secao('O que precisa acontecer', c.condicao || c.nivelCondicao !== null ? h('p', { text: [c.condicao, c.nivelCondicao !== null ? 'Nível: ' + nf(c.nivelCondicao, 0) : ''].filter(Boolean).join(' · ') }) : null),
            secao('Entrada', c.entrada ? h('p', { text: c.entrada }) : null),
            secao('Alvos', alvos),
            secao('Invalida se', inv)));
      }));
    }

    var espera = null;
    function aoRedimensionar() { root.clearTimeout(espera); espera = root.setTimeout(projTela ? projTela.redesenhar : desenhar, 120); }
    function esc(e) { if (e.key === 'Escape') fechar(); }
    function fechar() {
      box.remove();
      doc.removeEventListener('keydown', esc);
      root.removeEventListener('resize', aoRedimensionar);
      if (opener && doc.contains(opener) && opener.focus) opener.focus();
    }
    box.addEventListener('click', function (e) { if (e.target === box) fechar(); });
    doc.addEventListener('keydown', esc);
    root.addEventListener('resize', aoRedimensionar);
    doc.body.append(box);
    if (projTela) projTela.redesenhar(); else { desenhar(); montarCartoes(); }
    box.focus();
  }

  return {
    normalizar: normalizar, espalhar: espalhar, geometria: geometria, botao: botao, abrir: abrir,
    MARGEM: MARGEM, GAP_ROTULO: GAP_ROTULO
  };
});
