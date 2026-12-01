/* ============================================================
   estudos.js — abas "Estudos" (backtests com gráfico interativo SMC) e "Disciplina".
   Trazidas do index.html original. Os dados vêm do Supabase:
     DT.RAW.backtests (compartilhado) + DT.RAW.backtests_candles (compartilhado) + imagens na pasta "compartilhado";
     DT.RAW.disciplina = protocolo (compartilhado) + degrau/aceite/espelho/placar (pessoais).
   Expõe: window.DTEstudos = { tabBT, tabDisciplina }
   ============================================================ */
(function () {
  var DT = window.DT;
  if (!DT) return;
  var h = DT.h, nf = DT.nf, brl = DT.brl, dmyFull = DT.dmyFull, ac = DT.ac, status = DT.status, empty = DT.empty,
    simpleTable = DT.simpleTable, tile = DT.tile, lightbox = DT.lightbox, download = DT.download, lsSet = DT.lsSet;
  var state = DT.state;
  function render() { DT.render(); }
  function ed(label, fn) {
    if (state.exemplo || !DT.F) return null;
    return h('button', { class: 'btn sm ed', type: 'button', onclick: function (e) { e.stopPropagation(); fn(DT.F); }, text: label });
  }


/* ---------- gráfico interativo SMC (original) ---------- */
function SMCChartLib() {
  'use strict';
  var PAL = [['#22c55e', 'verde'], ['#ef4444', 'vermelho'], ['#f59e0b', 'laranja'], ['#a855f7', 'roxo'], ['#38bdf8', 'azul'], ['#facc15', 'amarelo'], ['#e5e7eb', 'branco'], ['#94a3b8', 'cinza']];
  var PRESETS = [
    { k: 'cursor', ic: '↖', tt: 'Selecionar e mover (Esc)' },
    { k: 'hline', ic: '―', tt: 'Linha horizontal (topo/fundo)', base: 'hline', color: '#e5e7eb', dash: false },
    { k: 'line', ic: '╱', tt: 'Linha livre (Shift = horizontal)', base: 'line', color: '#e5e7eb', dash: false },
    { k: 'arrow', ic: '➜', tt: 'Seta', base: 'arrow', color: '#e5e7eb', dash: false },
    { k: 'rect', ic: '▭', tt: 'Caixa', base: 'rect', color: '#94a3b8', fill: true },
    { k: 'text', ic: 'T', tt: 'Texto', base: 'text', color: '#e5e7eb', text: 'Texto' },
    { k: 'bosu', ic: 'BOS↑', tt: 'BOS de alta (arraste da origem até a quebra)', base: 'line', color: '#4ade80', dash: true, horiz: true, text: 'BOS ↑' },
    { k: 'bosd', ic: 'BOS↓', tt: 'BOS de baixa', base: 'line', color: '#f87171', dash: true, horiz: true, text: 'BOS ↓' },
    { k: 'choch', ic: 'ChoCh', tt: 'ChoCh (mudança de caráter)', base: 'line', color: '#f59e0b', dash: true, horiz: true, text: 'ChoCh' },
    { k: 'obd', ic: 'OB+', tt: 'OB de demanda (compra)', base: 'rect', color: '#a855f7', fill: true, text: 'OB (Demanda)' },
    { k: 'obs', ic: 'OB−', tt: 'OB de oferta (venda)', base: 'rect', color: '#dc2626', fill: true, text: 'OB (Oferta)' },
    { k: 'fvg', ic: 'FVG', tt: 'FVG (gap de valor justo)', base: 'rect', color: '#38bdf8', fill: true, text: 'FVG' },
    { k: 'liq', ic: '$$$', tt: 'Liquidez (EQH/EQL, topos/fundos iguais)', base: 'line', color: '#facc15', dash: true, horiz: true, text: 'EQH $$$' }];
  var CSS = '.smc{background:#131722;color:#d1d4dc;border:1px solid #2a2e39;border-radius:10px;overflow:hidden;margin:0 0 12px;font:13px/1.35 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;outline:none}' +
    '.smc-bar{display:flex;flex-wrap:wrap;gap:6px;padding:7px 8px;border-bottom:1px solid #2a2e39;align-items:center}' +
    '.smc-g{display:flex;gap:2px;flex-wrap:wrap;align-items:center;padding-right:6px;border-right:1px solid #2a2e39}.smc-g:last-child{border-right:0}' +
    '.smc button{background:#1e222d;color:#d1d4dc;border:1px solid #2a2e39;border-radius:6px;min-width:32px;height:30px;padding:0 7px;font:inherit;font-size:12.5px;cursor:pointer;white-space:nowrap}' +
    '.smc button:hover{background:#2a2e39}.smc button[aria-pressed="true"]{background:#2962ff;border-color:#2962ff;color:#fff}' +
    '.smc .sw{width:22px;min-width:22px;height:22px;padding:0;border-radius:50%;border:2px solid #131722}.smc .sw[aria-pressed="true"]{outline:2px solid #fff}' +
    '.smc-cv{position:relative;height:clamp(320px,64vh,640px);touch-action:none;cursor:crosshair}.smc-cv canvas{position:absolute;inset:0;width:100%;height:100%}' +
    '.smc-props{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:7px 8px;border-top:1px solid #2a2e39;background:#171b26}' +
    '.smc-props input[type=text]{background:#0b0e15;color:#fff;border:1px solid #2a2e39;border-radius:6px;height:30px;padding:0 8px;font:inherit;min-width:160px;flex:1 1 180px}' +
    '.smc-props label{display:flex;gap:4px;align-items:center;font-size:12.5px}' +
    '.smc-help{padding:5px 9px;font-size:11.5px;color:#8b93a7;border-top:1px solid #2a2e39}' +
    '@media (max-width:640px){.smc-bar{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}.smc-g{flex-wrap:nowrap}.smc-cv{height:clamp(300px,58vh,560px)}}' +
    '@media (orientation:landscape) and (max-height:520px){.smc-bar{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}.smc-g{flex-wrap:nowrap}.smc-cv{height:clamp(220px,68vh,420px)}}' +
    '@media (pointer:coarse){.smc button{height:36px;min-width:36px}.smc .sw{width:26px;min-width:26px;height:26px}}';
  function css() { if (document.getElementById('smc-css')) return; var s = document.createElement('style'); s.id = 'smc-css'; s.textContent = CSS; document.head.appendChild(s); }
  function el(tag, attrs, kids) {
    var e = document.createElement(tag); attrs = attrs || {};
    for (var k in attrs) { var v = attrs[k]; if (v == null || v === false) continue; if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v); }
    (kids || []).forEach(function (c) { if (c) e.appendChild(c); });
    return e;
  }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function hhmm(m) { m = Math.round(m); var h = Math.floor(m / 60), mm = m % 60; return (h < 10 ? '0' : '') + h + ':' + (mm < 10 ? '0' : '') + mm; }

  function mount(root, cfg) {
    css();
    var isWDO = cfg.ativo === 'WDO', tick = isWDO ? 0.5 : 5;
    function fmt(p) {
      if (!isFinite(p)) return '';
      if (isWDO) { var s = (Math.round(p * 2) / 2).toFixed(1).split('.'); return s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + s[1]; }
      return String(Math.round(p)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    }
    function snapP(p) { return Math.round(p / tick) * tick; }
    var SRC = cfg.candles || {};
    var tf = cfg.tf || 5, bars = [], st = { x0: 0, bw: 6, yAuto: true, y0: 0, y1: 1 };
    var hid = {}, D = null, sel = null, tool = 'cursor', curColor = null, undo = [], hover = null, drag = null, ptrs = {}, pinch = null;
    var defaults = clone(cfg.defaults || []);
    D = cfg.saved ? clone(cfg.saved) : clone(defaults);
    D.forEach(function (d, i) { if (!d.id) d.id = 'd' + i + '_' + Math.random().toString(36).slice(2, 7); });

    function build(t) {
      var b = [];
      if (t === 5 && SRC.m5) SRC.m5.forEach(function (r) { b.push({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4] }); });
      else {
        var src = SRC.m1 || [];
        if (t === 1) src.forEach(function (r) { b.push({ t: r[0], o: r[1], h: r[2], l: r[3], c: r[4] }); });
        else src.forEach(function (r) {
          var k = Math.floor(r[0] / t) * t, last = b[b.length - 1];
          if (last && last.t === k) { last.h = Math.max(last.h, r[2]); last.l = Math.min(last.l, r[3]); last.c = r[4]; }
          else b.push({ t: k, o: r[1], h: r[2], l: r[3], c: r[4] });
        });
      }
      return b;
    }
    // ---------- DOM ----------
    var cv = el('canvas'), box = el('div', { class: 'smc-cv' }, [cv]);
    var bTF = {}, bTool = {}, bSw = {};
    var gTF = el('div', { class: 'smc-g', role: 'group', 'aria-label': 'Tempo gráfico' }, [1, 2, 5].map(function (t) {
      return (bTF[t] = el('button', { type: 'button', title: t + ' minuto(s)', text: t + ' min', onclick: function () { setTF(t); } }));
    }));
    var gTool = el('div', { class: 'smc-g', role: 'group', 'aria-label': 'Ferramentas' }, PRESETS.map(function (p) {
      return (bTool[p.k] = el('button', { type: 'button', title: p.tt, text: p.ic, onclick: function () { setTool(p.k); } }));
    }));
    var gCol = el('div', { class: 'smc-g', role: 'group', 'aria-label': 'Cor' }, PAL.map(function (c) {
      return (bSw[c[0]] = el('button', { type: 'button', class: 'sw', title: c[1], style: 'background:' + c[0], onclick: function () { pickColor(c[0]); } }));
    }));
    var bLay = {};
    var gLay = el('div', { class: 'smc-g', role: 'group', 'aria-label': 'Camadas' }, [['smc', 'Estrutura', 'Mostrar/ocultar as marcações SMC do estudo'], ['ops', 'Operações', 'Mostrar/ocultar as operações do estudo'], ['user', 'Minhas', 'Mostrar/ocultar as suas marcações']].map(function (g) {
      var b = el('button', { type: 'button', title: g[2], text: g[1], 'aria-pressed': 'true', onclick: function () { hid[g[0]] = !hid[g[0]]; b.setAttribute('aria-pressed', String(!hid[g[0]])); if (sel && vis(sel) === false) { sel = null; syncProps(); } draw(); } });
      return (bLay[g[0]] = b);
    }));
    var gAct = el('div', { class: 'smc-g' }, [
      el('button', { type: 'button', title: 'Desfazer (Ctrl+Z)', text: '↶', onclick: doUndo }),
      el('button', { type: 'button', title: 'Apagar selecionado (Delete)', text: '🗑', onclick: function () { delSel(); } }),
      el('button', { type: 'button', title: 'Voltar às marcações originais do estudo', text: 'Original', onclick: function () { if (confirm('Voltar às marcações originais do estudo? As suas mudanças neste gráfico serão descartadas.')) { push(); D = clone(defaults); sel = null; changed(); } } }),
      el('button', { type: 'button', title: 'Ajustar o dia inteiro na tela', text: '⤢', onclick: function () { fit(); draw(); } })]);
    var inTxt = el('input', { type: 'text', placeholder: 'Rótulo', 'aria-label': 'Rótulo do objeto' });
    var bW = [1, 2, 3].map(function (w) { return el('button', { type: 'button', title: 'Espessura ' + w, text: w + 'px', onclick: function () { setProp('w', w); } }); });
    var cbDash = el('input', { type: 'checkbox' }), cbFill = el('input', { type: 'checkbox' });
    var lFill = el('label', null, [cbFill, document.createTextNode('Preenchida')]);
    var props = el('div', { class: 'smc-props', style: 'display:none' }, [inTxt].concat(bW, [el('label', null, [cbDash, document.createTextNode('Tracejada')]), lFill,
      el('button', { type: 'button', text: 'Apagar', onclick: function () { delSel(); } })]));
    var msg = el('div', { class: 'smc-help' });
    root.textContent = '';
    var wrap = el('div', { class: 'smc', tabindex: '0' }, [el('div', { class: 'smc-bar' }, [gTF, gTool, gCol, gLay, gAct]), box, props, msg]);
    root.appendChild(wrap);
    inTxt.addEventListener('focus', function () { if (sel) push(); });
    inTxt.addEventListener('input', function () { if (sel) { sel.text = inTxt.value; changed(true); } });
    cbDash.addEventListener('change', function () { setProp('dash', cbDash.checked); });
    cbFill.addEventListener('change', function () { setProp('fill', cbFill.checked); });
    function helpText() {
      var s = tool === 'cursor' ? 'Arraste o gráfico para mover · roda do mouse = zoom · arraste o eixo de preço para esticar (duplo clique volta ao automático) · clique num objeto para editar.'
        : 'Ferramenta «' + PRESETS.filter(function (p) { return p.k === tool; })[0].tt + '»: ' + ({ hline: 'clique na altura do preço.', text: 'clique onde quer o texto.', rect: 'arraste de um canto ao outro.' }[PRESETS.filter(function (p) { return p.k === tool; })[0].base] || 'arraste do início ao fim.') + ' Os preços grudam na máxima/mínima do candle quando perto. Esc cancela.';
      if (cfg.nota) s += ' · ' + cfg.nota;
      msg.textContent = s;
    }
    // ---------- coordenadas ----------
    var W = 0, H = 0, AX = 70, AY = 22, dpr = 1, ctx = cv.getContext('2d');
    function pw() { return W - AX; } function ph() { return H - AY; }
    function x2px(x) { return (x - st.x0) * st.bw; } function px2x(px) { return px / st.bw + st.x0; }
    function p2py(p) { return ph() * (st.y1 - p) / (st.y1 - st.y0); } function py2p(py) { return st.y1 - py * (st.y1 - st.y0) / ph(); }
    function idxOf(t) { // maior i com bars[i].t <= t
      var lo = 0, hi = bars.length - 1; if (!bars.length) return 0; if (t < bars[0].t) return -1;
      while (lo < hi) { var m = (lo + hi + 1) >> 1; if (bars[m].t <= t) lo = m; else hi = m - 1; } return lo;
    }
    function t2x(t) {
      if (!bars.length) return 0;
      var i = idxOf(t);
      if (i < 0) return (t - bars[0].t) / tf - 0.5;
      var b = bars[i];
      if (i === bars.length - 1 || t < b.t + tf) return i - 0.5 + Math.min(1, (t - b.t) / tf);
      return i + 0.5 + 0; // dentro de um buraco de dados: cola no fim do candle
    }
    function x2t(x) {
      if (!bars.length) return 0;
      var i = Math.floor(x + 0.5);
      if (i < 0) return bars[0].t + (x + 0.5) * tf;
      if (i >= bars.length) return bars[bars.length - 1].t + (x - (bars.length - 1) + 0.5) * tf;
      return bars[i].t + (x - i + 0.5) * tf;
    }
    function tx(t) { return x2px(t2x(t)); }
    function fit() {
      measure();
      var n = bars.length || 1; st.bw = Math.max(0.5, pw() / (n + 4)); st.x0 = -2; st.yAuto = true;
    }
    function autoY() {
      if (!st.yAuto || !bars.length) return;
      var a = Math.max(0, Math.floor(px2x(0))), b = Math.min(bars.length - 1, Math.ceil(px2x(pw())));
      var lo = Infinity, hi = -Infinity;
      for (var i = a; i <= b; i++) { lo = Math.min(lo, bars[i].l); hi = Math.max(hi, bars[i].h); }
      if (!isFinite(lo)) { lo = bars[0].l; hi = bars[0].h; }
      var pad = (hi - lo) * 0.08 || tick * 10; st.y0 = lo - pad; st.y1 = hi + pad * 1.6;
    }
    // ---------- desenho ----------
    function niceStep(range, px) { var raw = range / Math.max(2, px / 55), e = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / e; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e; }
    function label(x, y, txt, col, align, base, bg) {
      ctx.font = 'bold 11.5px system-ui,sans-serif'; var w = ctx.measureText(txt).width;
      var lx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
      lx = Math.max(3, Math.min(lx, pw() - w - 3));
      var ly = base === 'top' ? y : base === 'middle' ? y - 7 : y - 14;
      if (bg !== false) { ctx.fillStyle = 'rgba(19,23,34,.78)'; ctx.fillRect(lx - 3, ly - 1, w + 6, 16); }
      ctx.fillStyle = col; ctx.textBaseline = 'top'; ctx.textAlign = 'left'; ctx.fillText(txt, lx, ly + 1);
      return { x: lx - 3, y: ly - 1, w: w + 6, h: 16 };
    }
    function shape(d) {
      var o = { d: d };
      if (d.type === 'hline') { o.y = p2py(d.p1); }
      else if (d.type === 'text') { o.x = tx(d.t1); o.y = p2py(d.p1); }
      else { o.x1 = tx(d.t1); o.y1 = p2py(d.p1); o.x2 = tx(d.t2); o.y2 = p2py(d.p2); }
      return o;
    }
    function drawD(d, isSel) {
      var s = shape(d), col = d.color || '#e5e7eb', w = d.w || (d.type === 'rect' ? 1 : 1.5);
      ctx.save(); ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = w + (isSel ? 1 : 0);
      ctx.setLineDash(d.dash ? [6, 4] : []);
      var lab = null;
      if (d.type !== 'hline' && d.type !== 'text' && (Math.max(s.x1, s.x2) < -2 || Math.min(s.x1, s.x2) > pw() + 2)) { ctx.restore(); d._lab = null; return; }
      if (d.type === 'hline') {
        ctx.beginPath(); ctx.moveTo(0, s.y); ctx.lineTo(pw(), s.y); ctx.stroke();
        if (d.text) lab = label(6, s.y, d.text, col, 'left', 'bottom');
        ctx.setLineDash([]); ctx.fillStyle = col; ctx.fillRect(pw(), s.y - 9, AX, 18); ctx.fillStyle = '#0b0e15';
        ctx.font = 'bold 11px system-ui,sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText(fmt(d.p1), pw() + 5, s.y);
      } else if (d.type === 'rect') {
        var x = Math.min(s.x1, s.x2), y = Math.min(s.y1, s.y2), ww = Math.abs(s.x2 - s.x1), hh = Math.abs(s.y2 - s.y1);
        if (d.fill !== false) { ctx.globalAlpha = 0.2; ctx.fillRect(x, y, ww, hh); ctx.globalAlpha = 1; }
        ctx.strokeRect(x, y, ww, hh);
        if (d.text) { ctx.save(); ctx.beginPath(); ctx.rect(x, y - 18, Math.max(ww, 10), hh + 18); ctx.clip(); lab = label(ww > 70 ? x + ww / 2 : x + 2, hh > 20 ? y + hh / 2 : y, d.text, '#fff', ww > 70 ? 'center' : 'left', hh > 20 ? 'middle' : 'bottom', false); ctx.restore(); }
      } else if (d.type === 'line' || d.type === 'arrow') {
        ctx.beginPath(); ctx.moveTo(s.x1, s.y1); ctx.lineTo(s.x2, s.y2); ctx.stroke();
        if (d.type === 'arrow') {
          var a = Math.atan2(s.y2 - s.y1, s.x2 - s.x1), L = 10 + w * 2; ctx.setLineDash([]);
          ctx.beginPath(); ctx.moveTo(s.x2, s.y2); ctx.lineTo(s.x2 - L * Math.cos(a - 0.4), s.y2 - L * Math.sin(a - 0.4)); ctx.lineTo(s.x2 - L * Math.cos(a + 0.4), s.y2 - L * Math.sin(a + 0.4)); ctx.closePath(); ctx.fill();
        }
        if (d.text) {
          if (d.type === 'arrow') lab = label(s.x1 + 4, s.y1 + (s.y2 > s.y1 ? -4 : 4), d.text, col, 'left', s.y2 > s.y1 ? 'bottom' : 'top');
          else { var up = d.below ? false : true; lab = d.lpos === 'end' ? label(Math.max(s.x1, s.x2) - 2, s.y2 + (up ? -3 : 3), d.text, col, 'right', up ? 'bottom' : 'top') : label((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2 + (up ? -3 : 3), d.text, col, 'center', up ? 'bottom' : 'top'); }
        }
      } else if (d.type === 'text') {
        ctx.font = 'bold ' + (d.size || 12) + 'px system-ui,sans-serif';
        var lines = String(d.text || '').split('\n'), lh = (d.size || 12) + 4, mw = 0;
        lines.forEach(function (l) { mw = Math.max(mw, ctx.measureText(l).width); });
        var bx = s.x, by = s.y, bw = mw + 12, bh = lines.length * lh + 8;
        ctx.setLineDash([]); ctx.fillStyle = 'rgba(11,18,32,.92)'; ctx.fillRect(bx, by, bw, bh); ctx.strokeStyle = col; ctx.lineWidth = isSel ? 2.5 : 1.5; ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#fff'; ctx.textBaseline = 'top'; lines.forEach(function (l, i) { ctx.fillText(l, bx + 6, by + 5 + i * lh); });
        lab = { x: bx, y: by, w: bw, h: bh };
      }
      ctx.restore();
      d._lab = lab;
      if (isSel) handles(d).forEach(function (h) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2962ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(h.x, h.y, 5, 0, 7); ctx.fill(); ctx.stroke(); });
    }
    function vis(d) { return !hid[d.g || 'user']; }
    function handles(d) {
      var s = shape(d);
      if (d.type === 'line' || d.type === 'arrow') return [{ k: 1, x: s.x1, y: s.y1 }, { k: 2, x: s.x2, y: s.y2 }];
      if (d.type === 'rect') return [{ k: 'a', x: s.x1, y: s.y1 }, { k: 'b', x: s.x2, y: s.y1 }, { k: 'c', x: s.x2, y: s.y2 }, { k: 'd', x: s.x1, y: s.y2 }];
      return [];
    }
    function measure() {
      var r = box.getBoundingClientRect(); dpr = window.devicePixelRatio || 1;
      if (r.width !== W || r.height !== H) { W = r.width; H = r.height; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); return true; }
      return false;
    }
    function draw() {
      measure();
      if (!W || !H) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      autoY();
      ctx.fillStyle = '#131722'; ctx.fillRect(0, 0, W, H);
      // grade
      var step = niceStep(st.y1 - st.y0, ph()); ctx.strokeStyle = '#1f2430'; ctx.lineWidth = 1; ctx.font = '11px system-ui,sans-serif'; ctx.fillStyle = '#9aa3b5'; ctx.textBaseline = 'middle';
      for (var p = Math.ceil(st.y0 / step) * step; p < st.y1; p += step) { var y = Math.round(p2py(p)) + 0.5; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(pw(), y); ctx.stroke(); ctx.fillText(fmt(p), pw() + 6, y); }
      var every = Math.max(1, Math.ceil(70 / st.bw)), nice = [1, 2, 3, 5, 6, 10, 12, 15, 20, 30, 60, 120]; for (var q = 0; q < nice.length; q++) if (nice[q] * tf >= every * tf) { every = nice[q]; break; }
      ctx.textAlign = 'center';
      var a0 = Math.max(0, Math.floor(px2x(0))), a1 = Math.min(bars.length - 1, Math.ceil(px2x(pw())));
      for (var i = a0; i <= a1; i++) if ((bars[i].t / tf) % every === 0 || (every > 60 && bars[i].t % 60 === 0)) {
        var xx = Math.round(x2px(i)) + 0.5; ctx.beginPath(); ctx.moveTo(xx, 0); ctx.lineTo(xx, ph()); ctx.stroke(); ctx.fillText(hhmm(bars[i].t), xx, ph() + 11);
      }
      ctx.textAlign = 'left';
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw(), ph()); ctx.clip();
      // caixas primeiro, depois candles, depois linhas
      D.forEach(function (d) { if (d.type === 'rect' && vis(d)) drawD(d, d === sel); });
      var bwid = Math.max(1, st.bw * 0.68);
      for (var j = a0; j <= a1; j++) {
        var b = bars[j], x = x2px(j), up = b.c >= b.o; ctx.strokeStyle = ctx.fillStyle = up ? '#26c281' : '#ef4444';
        ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, p2py(b.h)); ctx.lineTo(Math.round(x) + 0.5, p2py(b.l)); ctx.stroke();
        var y1 = p2py(Math.max(b.o, b.c)), y2 = p2py(Math.min(b.o, b.c)); ctx.fillRect(x - bwid / 2, y1, bwid, Math.max(1, y2 - y1));
      }
      D.forEach(function (d) { if (d.type !== 'rect' && d.type !== 'text' && vis(d)) drawD(d, d === sel); });
      D.forEach(function (d) { if (d.type === 'text' && vis(d)) drawD(d, d === sel); });
      // desenho em andamento
      if (drag && drag.mode === 'new' && drag.tmp) drawD(drag.tmp, true);
      ctx.restore();
      // eixos
      ctx.strokeStyle = '#2a2e39'; ctx.beginPath(); ctx.moveTo(pw() + 0.5, 0); ctx.lineTo(pw() + 0.5, H); ctx.moveTo(0, ph() + 0.5); ctx.lineTo(W, ph() + 0.5); ctx.stroke();
      D.forEach(function (d) { if (d.type === 'hline' && vis(d)) { var yy = p2py(d.p1); if (yy > 0 && yy < ph()) { ctx.fillStyle = d.color; ctx.fillRect(pw(), yy - 9, AX, 18); ctx.fillStyle = '#0b0e15'; ctx.font = 'bold 11px system-ui,sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText(fmt(d.p1), pw() + 5, yy); } } });
      // cruz + OHLC
      if (hover && hover.px < pw() && hover.py < ph()) {
        ctx.setLineDash([4, 4]); ctx.strokeStyle = '#6b7385'; ctx.beginPath(); ctx.moveTo(hover.px, 0); ctx.lineTo(hover.px, ph()); ctx.moveTo(0, hover.py); ctx.lineTo(pw(), hover.py); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#363c4e'; ctx.fillRect(pw(), hover.py - 9, AX, 18); ctx.fillStyle = '#fff'; ctx.font = '11px system-ui,sans-serif'; ctx.textBaseline = 'middle'; ctx.fillText(fmt(py2p(hover.py)), pw() + 5, hover.py);
        var k = Math.round(px2x(hover.px));
        if (k >= 0 && k < bars.length) {
          var bb = bars[k]; ctx.fillStyle = '#363c4e'; ctx.fillRect(hover.px - 24, ph() + 2, 48, 18); ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.fillText(hhmm(bb.t), hover.px, ph() + 11); ctx.textAlign = 'left';
          var info = (cfg.titulo || '') + '  ' + tf + 'min  ' + hhmm(bb.t) + '   A ' + fmt(bb.o) + '  Máx ' + fmt(bb.h) + '  Mín ' + fmt(bb.l) + '  F ' + fmt(bb.c) + '  (' + (bb.c - bb.o >= 0 ? '+' : '−') + fmt(Math.abs(bb.c - bb.o)) + ')';
          ctx.font = '12px system-ui,sans-serif'; ctx.fillStyle = 'rgba(19,23,34,.85)'; ctx.fillRect(4, 4, ctx.measureText(info).width + 10, 20); ctx.fillStyle = bb.c >= bb.o ? '#4ade80' : '#f87171'; ctx.textBaseline = 'top'; ctx.fillText(info, 9, 8);
        }
      } else if (cfg.titulo) { ctx.font = '12px system-ui,sans-serif'; ctx.fillStyle = '#9aa3b5'; ctx.textBaseline = 'top'; ctx.fillText(cfg.titulo + '  ·  ' + tf + ' min', 9, 8); }
    }
    // ---------- edição ----------
    function push() { undo.push(JSON.stringify(D)); if (undo.length > 60) undo.shift(); }
    function doUndo() { if (!undo.length) return; D = JSON.parse(undo.pop()); sel = null; changed(); }
    function changed(keepProps) {
      if (!keepProps) syncProps();
      draw();
      var out = D.map(function (d) { var c = {}; for (var k in d) if (k[0] !== '_') c[k] = d[k]; return c; });
      if (cfg.onChange) cfg.onChange(out);
    }
    function delSel() { if (!sel) return; push(); D = D.filter(function (d) { return d !== sel; }); sel = null; changed(); }
    function setProp(k, v) { if (!sel) return; push(); sel[k] = v; changed(); }
    function pickColor(c) { curColor = c; Object.keys(bSw).forEach(function (k) { bSw[k].setAttribute('aria-pressed', String(k === c)); }); if (sel) { push(); sel.color = c; changed(); } }
    function syncProps() {
      props.style.display = sel ? 'flex' : 'none';
      if (!sel) return;
      inTxt.value = sel.text || ''; cbDash.checked = !!sel.dash; cbFill.checked = sel.fill !== false; lFill.style.display = sel.type === 'rect' ? '' : 'none';
      bW.forEach(function (b, i) { b.setAttribute('aria-pressed', String((sel.w || (sel.type === 'rect' ? 1 : 1.5)) === i + 1)); });
      Object.keys(bSw).forEach(function (k) { bSw[k].setAttribute('aria-pressed', String(k === sel.color)); });
    }
    function setTool(k) {
      tool = k; Object.keys(bTool).forEach(function (x) { bTool[x].setAttribute('aria-pressed', String(x === k)); });
      box.style.cursor = k === 'cursor' ? 'default' : 'crosshair'; helpText();
    }
    function setTF(t, keep) {
      if (cfg.onTF && keep !== false) cfg.onTF(t);
      var c = null, span = null;
      measure();
      if (bars.length && keep !== false && W) { c = x2t(px2x(pw() / 2)); span = pw() / st.bw * tf; }
      tf = t; bars = build(t);
      Object.keys(bTF).forEach(function (x) { bTF[x].setAttribute('aria-pressed', String(+x === t)); });
      if (c == null) fit(); else { st.bw = Math.max(0.5, pw() / (span / tf)); st.x0 = t2x(c) - pw() / st.bw / 2; }
      draw();
    }
    function focus(tA, tB) { var a = t2x(tA), b = t2x(tB), n = Math.max(8, b - a); st.bw = pw() / (n * 1.3); st.x0 = a - n * 0.15; st.yAuto = true; draw(); }
    // ---------- ponteiro ----------
    function pos(e) { var r = cv.getBoundingClientRect(); return { px: e.clientX - r.left, py: e.clientY - r.top }; }
    function magnet(px, py) {
      var p = py2p(py), k = Math.round(px2x(px));
      if (k >= 0 && k < bars.length) { var b = bars[k], best = null; [b.h, b.l, b.o, b.c].forEach(function (v) { var d = Math.abs(p2py(v) - py); if (d < 9 && (!best || d < best.d)) best = { d: d, v: v }; }); if (best) return best.v; }
      return snapP(p);
    }
    function distSeg(px, py, x1, y1, x2, y2) { var dx = x2 - x1, dy = y2 - y1, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / L)) : 0; return Math.hypot(px - x1 - t * dx, py - y1 - t * dy); }
    function hit(px, py) {
      if (sel) { var hs = handles(sel); for (var i = 0; i < hs.length; i++) if (Math.hypot(hs[i].x - px, hs[i].y - py) < 9) return { d: sel, h: hs[i].k }; }
      var order = D.filter(vis).sort(function (a, b) { var r = function (d) { return d.type === 'text' ? 3 : d.type === 'rect' ? 0 : 2; }; return r(b) - r(a); });
      for (var j = 0; j < order.length; j++) {
        var d = order[j], s = shape(d), L = d._lab;
        if (L && px >= L.x && px <= L.x + L.w && py >= L.y && py <= L.y + L.h) return { d: d };
        if (d.type === 'hline' && Math.abs(py - s.y) < 6) return { d: d };
        if ((d.type === 'line' || d.type === 'arrow') && distSeg(px, py, s.x1, s.y1, s.x2, s.y2) < 6) return { d: d };
        if (d.type === 'rect') { var x = Math.min(s.x1, s.x2), y = Math.min(s.y1, s.y2), w = Math.abs(s.x2 - s.x1), hh = Math.abs(s.y2 - s.y1); if (px >= x - 4 && px <= x + w + 4 && py >= y - 4 && py <= y + hh + 4) return { d: d }; }
      }
      return null;
    }
    function down(e) {
      e.preventDefault(); wrap.focus({ preventScroll: true });
      ptrs[e.pointerId] = pos(e); cv.setPointerCapture(e.pointerId);
      var ids = Object.keys(ptrs);
      if (ids.length === 2) { var a = ptrs[ids[0]], b = ptrs[ids[1]]; pinch = { d: Math.hypot(a.px - b.px, a.py - b.py), bw: st.bw, cx: px2x((a.px + b.px) / 2), cpx: (a.px + b.px) / 2 }; drag = null; return; }
      var P = ptrs[e.pointerId];
      if (P.px > pw()) { drag = { mode: 'yscale', py: P.py, y0: st.y0, y1: st.y1 }; st.yAuto = false; return; }
      if (P.py > ph()) { drag = { mode: 'xscale', px: P.px, bw: st.bw, cx: px2x(pw() / 2) }; return; }
      if (tool !== 'cursor') {
        var pr = PRESETS.filter(function (p) { return p.k === tool; })[0], t = x2t(px2x(P.px)), p = magnet(P.px, P.py);
        var nd = { id: 'u' + Date.now().toString(36), type: pr.base, t1: t, p1: p, t2: t, p2: p, color: curColor || pr.color, dash: !!pr.dash, text: pr.text || '' };
        if (pr.base === 'rect') nd.fill = true;
        if (pr.base === 'hline' || pr.base === 'text') { push(); delete nd.t2; delete nd.p2; if (pr.base === 'hline') delete nd.t1; D.push(nd); sel = nd; setTool('cursor'); changed(); if (pr.base === 'text') setTimeout(function () { inTxt.focus(); inTxt.select(); }, 0); return; }
        drag = { mode: 'new', tmp: nd, horiz: !!pr.horiz }; return;
      }
      var HT = hit(P.px, P.py);
      if (HT) { sel = HT.d; syncProps(); push(); drag = { mode: HT.h ? 'handle' : 'move', h: HT.h, d: HT.d, start: P, orig: clone(HT.d), t0: x2t(px2x(P.px)), p0: py2p(P.py) }; draw(); return; }
      if (sel) { sel = null; syncProps(); }
      drag = { mode: 'pan', start: P, x0: st.x0, y0: st.y0, y1: st.y1 }; draw();
    }
    function move(e) {
      var P = pos(e); hover = e.pointerType === 'mouse' ? P : null;
      if (ptrs[e.pointerId]) ptrs[e.pointerId] = P;
      if (pinch) { var ids = Object.keys(ptrs); if (ids.length === 2) { var a = ptrs[ids[0]], b = ptrs[ids[1]], d = Math.hypot(a.px - b.px, a.py - b.py); st.bw = Math.max(0.4, Math.min(60, pinch.bw * d / pinch.d)); st.x0 = pinch.cx - pinch.cpx / st.bw; draw(); } return; }
      if (!drag) { if (tool === 'cursor') { var HT = hit(P.px, P.py); box.style.cursor = HT ? (HT.h ? 'grab' : 'move') : (P.px > pw() ? 'ns-resize' : 'default'); } draw(); return; }
      if (drag.mode === 'pan') { st.x0 = drag.x0 - (P.px - drag.start.px) / st.bw; if (!st.yAuto) { var dp = (P.py - drag.start.py) * (drag.y1 - drag.y0) / ph(); st.y0 = drag.y0 + dp; st.y1 = drag.y1 + dp; } }
      else if (drag.mode === 'yscale') { var f = Math.exp((P.py - drag.py) / 150), mid = (drag.y0 + drag.y1) / 2, half = (drag.y1 - drag.y0) / 2 * f; st.y0 = mid - half; st.y1 = mid + half; }
      else if (drag.mode === 'xscale') { st.bw = Math.max(0.4, Math.min(60, drag.bw * Math.exp((P.px - drag.px) / 150))); st.x0 = drag.cx - pw() / 2 / st.bw; }
      else if (drag.mode === 'new') { var t = drag.tmp; t.t2 = x2t(px2x(P.px)); t.p2 = drag.horiz || e.shiftKey ? t.p1 : magnet(P.px, P.py); }
      else {
        var dd = drag.d, o = drag.orig, dt = x2t(px2x(P.px)) - drag.t0, dpp = snapP(py2p(P.py) - drag.p0);
        if (drag.mode === 'move') { if (o.t1 != null) dd.t1 = o.t1 + dt; if (o.t2 != null) dd.t2 = o.t2 + dt; dd.p1 = o.p1 + dpp; if (o.p2 != null) dd.p2 = o.p2 + dpp; }
        else {
          var tt = x2t(px2x(P.px)), pp = magnet(P.px, P.py);
          if (drag.h === 1) { dd.t1 = tt; dd.p1 = pp; } else if (drag.h === 2) { dd.t2 = tt; dd.p2 = pp; }
          else if (drag.h === 'a') { dd.t1 = tt; dd.p1 = pp; } else if (drag.h === 'b') { dd.t2 = tt; dd.p1 = pp; } else if (drag.h === 'c') { dd.t2 = tt; dd.p2 = pp; } else if (drag.h === 'd') { dd.t1 = tt; dd.p2 = pp; }
        }
        drag.moved = true;
      }
      draw();
    }
    function up(e) {
      delete ptrs[e.pointerId]; if (Object.keys(ptrs).length < 2) pinch = null;
      if (!drag) return;
      var dr = drag; drag = null;
      if (dr.mode === 'new') {
        var t = dr.tmp, s = shape(t);
        if (Math.hypot(s.x2 - s.x1, s.y2 - s.y1) < 6) { if (t.type === 'rect') { t.t2 = t.t1 + tf * 6; t.p2 = t.p1 + (isWDO ? 4 : 80); } else { t.t2 = t.t1 + tf * 8; } }
        push(); D.push(t); sel = t; setTool('cursor'); changed();
      } else if (dr.mode === 'move' || dr.mode === 'handle') { if (dr.moved) changed(); else { undo.pop(); syncProps(); draw(); } }
      else draw();
    }
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('pointerleave', function () { hover = null; draw(); });
    cv.addEventListener('dblclick', function (e) { var P = pos(e); if (P.px > pw()) { st.yAuto = true; draw(); } else { var HT = hit(P.px, P.py); if (HT) { sel = HT.d; syncProps(); inTxt.focus(); inTxt.select(); } } });
    cv.addEventListener('wheel', function (e) {
      e.preventDefault(); var P = pos(e);
      if (e.shiftKey) { st.x0 += (e.deltaY || e.deltaX) / st.bw * 0.5; draw(); return; }
      if (P.px > pw()) { st.yAuto = false; var f = Math.exp(e.deltaY / 400), mid = (st.y0 + st.y1) / 2, half = (st.y1 - st.y0) / 2 * f; st.y0 = mid - half; st.y1 = mid + half; draw(); return; }
      var cx = px2x(P.px); st.bw = Math.max(0.4, Math.min(60, st.bw * Math.exp(-e.deltaY / 500))); st.x0 = cx - P.px / st.bw; draw();
    }, { passive: false });
    wrap.addEventListener('keydown', function (e) {
      if (e.target === inTxt) { if (e.key === 'Enter' || e.key === 'Escape') { inTxt.blur(); wrap.focus(); } return; }
      if ((e.key === 'Delete' || e.key === 'Backspace') && sel) { e.preventDefault(); delSel(); }
      else if (e.key === 'Escape') { sel = null; setTool('cursor'); syncProps(); draw(); }
      else if ((e.ctrlKey || e.metaKey) && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); doUndo(); }
    });
    if (window.ResizeObserver) { var ro = new ResizeObserver(function () {
      if (!document.body.contains(box)) { ro.disconnect(); return; }
      var had = W > 0, opw = pw(); if (measure()) { if (!had) fit(); else if (opw > 0 && pw() > 0) st.bw = st.bw * pw() / opw; } draw(); }); ro.observe(box); }
    else window.addEventListener('resize', draw);
    setTool('cursor'); setTF(tf, false);
    return {
      focus: focus, setTF: setTF,
      drawings: function () { return D.map(function (d) { var c = {}; for (var k in d) if (k[0] !== '_') c[k] = d[k]; return c; }); },
      el: wrap
    };
  }
  return { mount: mount };
}

const SMC = SMCChartLib();

/* ---------- exportar os estudos em um HTML único ---------- */
/** Busca as imagens dos estudos no Storage e as converte em dados embutidos (para o HTML exportado abrir em qualquer lugar). */
function btLoadImgs(B, cb) {
  const paths = [];
  (B.sessoes || []).forEach(s => [s.imagem, s.imagem_profit].concat((s.ops || []).map(o => o.imagem)).forEach(p => { if (p && paths.indexOf(p) < 0) paths.push(p); }));
  const IMG = {};
  const store = window.DTStore;
  if (!store || !store.imagemEstudo) return cb(null);
  Promise.all(paths.map(p => Promise.resolve(store.imagemEstudo(p)).then(u => fetch(u)).then(r => r.ok ? r.blob() : Promise.reject(new Error('imagem'))).then(b => new Promise(res => {
    const fr = new FileReader(); fr.onload = () => { IMG[p] = fr.result; res(); }; fr.onerror = () => res(); fr.readAsDataURL(b);
  })).catch(() => { /* esta imagem fica de fora */ }))).then(() => cb(Object.keys(IMG).length ? IMG : null));
}
function cssTexto() {
  let t = '';
  Array.from(document.styleSheets).forEach(ss => { try { t += Array.from(ss.cssRules).map(r => r.cssText).join('\n') + '\n'; } catch (e) { /* folha de outro domínio */ } });
  Array.from(document.querySelectorAll('style')).forEach(s => { t += s.textContent + '\n'; });
  return t;
}
function btStatic(B, IMG) {
  const src = p => (IMG && IMG[p]) || p;
  const fig = (p, cap) => h('figure', { class: 'opchart' }, h('img', { src: src(p), alt: cap }), h('figcaption', { text: cap }));
  const G = B.placar_geral || {};
  const root = h('div');
  root.append(h('div', { class: 'grid g3' },
    tile('Gatilhos dentro do operacional', String(G.gatilhos || 0), (G.gain || 0) + ' gain · ' + (G.loss || 0) + ' loss · ' + (G.zerada || 0) + ' zerada'),
    tile('Taxa de acerto', nf(100 * (G.gain || 0) / Math.max(1, (G.gain || 0) + (G.loss || 0)), 0) + '%', 'gains ÷ (gains + losses)'),
    tile('Pontos (1 contrato, sem custos)', 'WIN ' + btPts('WIN', G.win_pts || 0), 'WDO ' + btPts('WDO', G.wdo_pts || 0) + ' · total ' + brl(G.rs, true))));
  root.append(h('div', { class: 'grid g2' },
    h('section', { class: 'card' }, h('h2', { text: 'Como o estudo é feito' }), h('p', { class: 'note', text: B.sobre }),
      h('ul', { class: 'md' }, (B.criterios || []).map(c => h('li', { text: c })))),
    h('section', { class: 'card' }, h('h2', { text: 'Mentor · o que levar para o próximo pregão' }),
      (B.mentor || []).map(m => h('details', { class: 'gl', open: true }, h('summary', { text: m[0] }), h('p', { text: m[1] }))))));
  root.append(h('nav', { class: 'chips bx-idx', 'aria-label': 'Estudos' }, B.sessoes.map(s => h('a', {
    class: 'chip', href: '#s-' + s.data + '-' + s.ativo, text: dmyFull(s.data) + ' · ' + s.ativo + ' · ' + s.placar.gain + 'G/' + s.placar.loss + 'L · ' + btPts(s.ativo, s.placar.pontos) }))));
  B.sessoes.forEach(s => {
    root.append(h('section', { class: 'card bx-sess', id: 's-' + s.data + '-' + s.ativo },
      h('div', { class: 'hd' }, h('h2', { text: 'Estudo de ' + dmyFull(s.data) + ' · ' + s.contrato + ' 5min' }),
        h('span', { class: 'chip strong', text: 'Dentro do operacional: ' + btPts(s.ativo, s.placar.pontos) + ' · ' + brl(s.placar.rs, true) + '/contrato' })),
      h('h3', { text: 'Gráfico interativo (1, 2 e 5 min · marcações editáveis)' }),
      h('div', { class: 'bx-chart', 'data-k': s.data + '|' + s.ativo, contenteditable: 'false' }),
      h('h3', { text: 'Imagem fixa do estudo (registro)' }),
      fig(s.imagem, 'Gráfico do dia com as marcações SMC e as operações. Clique para ampliar.'),
      s.imagem_profit ? h('h3', { text: 'Print real do Profit (2 min) · todas as entradas possíveis do dia' }) : null,
      s.imagem_profit ? fig(s.imagem_profit, s.legenda_profit || '') : null,
      h('h3', { text: 'Leitura do dia' }), h('p', { text: s.resumo }),
      h('h3', { text: 'Operações' }),
      simpleTable(['#', 'Operação', 'Entrada → saída (BRT)', 'Preços', 'Stop · alvo', 'R:R', 'Resultado'], s.ops.map(o => [
        String(o.n), o.direcao.toLowerCase() + ' ' + o.setup, o.hora_entrada + ' → ' + o.hora_saida, o.entrada + ' → ' + o.saida, o.stop + ' · ' + o.alvo,
        '1:' + nf(o.rr, 1), h('span', null, btTag(o), ' ', btPts(s.ativo, o.pontos))])),
      h('h3', { text: 'Gatilhos que o operacional filtrou (não entram no placar)' }),
      h('ul', { class: 'md' }, s.filtradas.map(f => h('li', { text: f }))),
      h('h3', { text: 'Lição do dia' }), h('p', null, h('b', { text: s.licao })),
      s.ops.map((o, i) => {
        const kv = [['Resultado', h('span', null, btTag(o), ' ', btPts(s.ativo, o.pontos) + ' · ' + brl(o.rs, true) + ' por contrato')],
          ['Horário (BRT / AC)', o.hora_entrada + ' → ' + o.hora_saida + '  /  ' + ac(o.hora_entrada) + ' → ' + ac(o.hora_saida)],
          ['Risco', btPts(s.ativo, o.risco_pts).replace('+', '') + ' · ' + brl(o.risco_rs) + ' por contrato · R:R 1:' + nf(o.rr, 1)],
          ['Excursão', 'máx. a favor ' + btPts(s.ativo, o.mfe).replace('+', '') + ' · máx. contra ' + btPts(s.ativo, o.mae).replace('+', '')],
          ['Contexto', o.contexto], ['Gatilho', o.gatilho], ['Entrada', o.entrada_txt], ['Stop', o.stop_txt], ['Alvo', o.alvo_txt], ['O que aconteceu', o.resultado_txt]];
        if (o.surf) kv.push(['Surfar o movimento', h('div', null, h('ul', { class: 'md' }, o.surf.etapas.map((e, j) => h('li', { text: 'P' + (j + 1) + ' · ' + e.hora + ' · stop ' + e.stop + ' — ' + e.motivo }))),
          h('p', { text: 'Saída surfando: ' + o.surf.saida + ' · ' + btPts(s.ativo, o.surf.pontos) + '. ' + o.surf.texto }))]);
        return h('details', { class: 'bx-op', open: i === 0 },
          h('summary', { text: o.titulo + ' · ' + o.hora_entrada + ' · ' + btPts(s.ativo, o.pontos) }),
          h('button', { class: 'btn bx-focus', type: 'button', contenteditable: 'false', 'data-k': s.data + '|' + s.ativo, 'data-t1': btMin(o.hora_entrada) - 45, 'data-t2': btMin(o.hora_saida) + 30, style: 'margin-bottom:10px', text: 'Ver no gráfico interativo' }),
          fig(o.imagem, 'Operação ' + o.n + ': entrada, stop, alvo, saída e proteção. Clique para ampliar.'),
          h('dl', { class: 'kv' }, kv.map(r => [h('dt', { text: r[0] }), h('dd', null, r[1])])),
          h('div', { class: 'banner', style: 'margin-top:12px' }, h('b', { text: 'Mentor:' }), o.mentor));
      })));
  });
  return root;
}
/* código que roda dentro do HTML exportado (sem dependências) */
function btRuntime() {
  var doc = document, main = doc.getElementById('estudos');
  var bEd = doc.getElementById('bx-edit'), bSv = doc.getElementById('bx-save'), bTh = doc.getElementById('bx-theme');
  var cdata = JSON.parse(doc.getElementById('bx-chartdata').textContent), draws = JSON.parse(doc.getElementById('bx-draw').textContent);
  var EXP = doc.documentElement.getAttribute('data-bx-id') || 'x', SMC = SMCChartLib(), APIS = {};
  Array.prototype.forEach.call(doc.querySelectorAll('.bx-chart'), function (box) {
    var k = box.getAttribute('data-k'); if (!cdata.candles[k]) { box.textContent = 'Sem candles para este estudo.'; return; }
    var saved = null; try { saved = JSON.parse(localStorage.getItem('bx:' + EXP + ':' + k)); } catch (e) { saved = null; }
    APIS[k] = SMC.mount(box, { candles: cdata.candles[k], ativo: cdata.ativos[k], tf: 5, defaults: cdata.defaults[k] || [], saved: saved || draws[k] || null, titulo: cdata.titulos[k], nota: cdata.notas[k] || '',
      onChange: function (d) { draws[k] = d; try { localStorage.setItem('bx:' + EXP + ':' + k, JSON.stringify(d)); } catch (e) { } } });
  });
  main.addEventListener('click', function (e) {
    var b = e.target.closest('.bx-focus'); if (!b) return; var api = APIS[b.getAttribute('data-k')]; if (!api) return;
    api.focus(+b.getAttribute('data-t1'), +b.getAttribute('data-t2')); api.el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  function setEdit(on) {
    main.contentEditable = on ? 'true' : 'false';
    Array.prototype.forEach.call(doc.querySelectorAll('.bx-chart,.bx-focus'), function (x) { x.contentEditable = 'false'; });
    doc.body.classList.toggle('bx-editing', on);
    bEd.textContent = on ? 'Concluir edição' : 'Editar textos';
    bEd.setAttribute('aria-pressed', String(on));
  }
  bEd.addEventListener('click', function () { setEdit(main.contentEditable !== 'true'); });
  bSv.addEventListener('click', function () {
    setEdit(false);
    var lb = doc.querySelector('.lb'); if (lb) lb.remove();
    doc.getElementById('bx-draw').textContent = JSON.stringify(draws).replace(/</g, '\\u003c');
    doc.documentElement.setAttribute('data-bx-id', 'e' + Date.now().toString(36));
    var html = '<!doctype html>\n' + doc.documentElement.outerHTML;
    var a = doc.createElement('a');
    a.href = URL.createObjectURL(new Blob([html], { type: 'text/html' }));
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    a.download = 'estudos_SMC_editado_' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '.html';
    doc.body.appendChild(a); a.click(); a.remove();
  });
  bTh.addEventListener('click', function () {
    var r = doc.documentElement, t = r.getAttribute('data-theme');
    r.setAttribute('data-theme', t === 'dark' ? 'light' : 'dark');
  });
  main.addEventListener('click', function (e) {
    if (main.contentEditable === 'true') return;
    var img = e.target.closest && e.target.closest('figure.opchart img'); if (!img) return;
    var lb = doc.createElement('div'); lb.className = 'lb'; var im = doc.createElement('img'); im.src = img.src; lb.appendChild(im);
    lb.addEventListener('click', function () { lb.remove(); }); doc.body.appendChild(lb);
  });
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') { var lb = doc.querySelector('.lb'); if (lb) lb.remove(); } });
  setEdit(false);
}
const BX_CSS = 'header.bx-top{position:sticky;top:0;z-index:20;background:var(--page);border-bottom:1px solid var(--border);padding:12px 0}' +
  '.bx-top .row{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap}' +
  '.btn{background:var(--surface);border:1px solid var(--border);border-radius:8px;color:var(--ink);font:inherit;font-size:13.5px;padding:6px 12px;cursor:pointer}.btn:hover{background:var(--hover)}' +
  'main{padding:16px 0 40px}.bx-idx{margin:0 0 14px}.bx-idx a{text-decoration:none;color:var(--ink);padding:5px 12px;font-size:13px}' +
  '.bx-sess{margin-bottom:16px;scroll-margin-top:70px}.bx-op{border-top:1px solid var(--border);padding:10px 0}.bx-op>summary{cursor:pointer;font-weight:650;font-size:15px;margin-bottom:8px}' +
  'body.bx-editing #estudos [contenteditable],body.bx-editing #estudos{outline:none}body.bx-editing #estudos p,body.bx-editing #estudos li,body.bx-editing #estudos dd,body.bx-editing #estudos h2,body.bx-editing #estudos h3,body.bx-editing #estudos .banner,body.bx-editing #estudos summary{background:rgba(250,178,25,.10);border-radius:4px}' +
  '.bt-chart,.bx-chart{margin:0 0 6px}.bx-note{color:var(--ink2);font-size:12.5px}footer{color:var(--muted);font-size:12px;padding:20px 0}';
function exportEstudos(btn) {
  const B = DT.RAW && DT.RAW.backtests; if (!B) return;
  const label = btn.textContent; btn.disabled = true; btn.textContent = 'Gerando…';
  btLoadImgs(B, IMG => {
    try {
      if (!IMG && !confirm('Não consegui carregar as imagens dos estudos: o arquivo vai sair sem elas. Continuar?')) return;
      const css = cssTexto() + '\n' + BX_CSS;
      const body = btStatic(B, IMG);
      const json = JSON.stringify(B).replace(/</g, '\\u003c');
      const CC = DT.RAW.backtests_candles || {}, cd = { candles: {}, ativos: {}, titulos: {}, notas: {}, defaults: {} }, dr = {};
      B.sessoes.forEach(s => { const k = s.data + '|' + s.ativo; if (CC[k]) cd.candles[k] = CC[k]; cd.ativos[k] = s.ativo; cd.titulos[k] = s.contrato + ' · ' + dmyFull(s.data); cd.notas[k] = s.nota_dados || ''; cd.defaults[k] = s.desenhos || []; dr[k] = btSaved(k) || s.desenhos || []; });
      const js = o => JSON.stringify(o).replace(/</g, '\\u003c');
      const th = document.documentElement.getAttribute('data-theme');
      const hoje = new Date().toISOString().slice(0, 10);
      const html = '<!doctype html>\n<html lang="pt-BR" data-bx-id="e' + Date.now().toString(36) + '"' + (th ? ' data-theme="' + th + '"' : '') + '><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
        '<title>Estudos SMC · Diário de Trading B3</title><style>' + css + '</style></head><body>' +
        '<header class="bx-top"><div class="wrap"><div class="row"><div><h1>Estudos SMC · Diário de Trading B3</h1><div class="sub">Exportado em ' + dmyFull(hoje) + ' · ' + B.sessoes.length + ' estudos · arquivo único, abre em qualquer navegador</div></div>' +
        '<div class="right"><button class="btn" id="bx-edit" type="button" aria-pressed="false">Editar textos</button><button class="btn" id="bx-save" type="button">Salvar cópia editada</button><button class="btn" id="bx-theme" type="button">Tema</button></div></div></div></header>' +
        '<main><div class="wrap" id="estudos">' + body.outerHTML + '</div></main>' +
        '<footer><div class="wrap">Material educacional e de organização do estudo. Não é recomendação de investimento. Os dados originais do estudo estão embutidos neste arquivo (bloco «estudos-dados»).</div></footer>' +
        '<script type="application/json" id="estudos-dados">' + json + '<\/script>' +
        '<script type="application/json" id="bx-chartdata">' + js(cd) + '<\/script>' +
        '<script type="application/json" id="bx-draw">' + js(dr) + '<\/script>' +
        '<script>' + SMCChartLib.toString() + '\n(' + btRuntime.toString() + ')();<\/script></body></html>';
      download('estudos_SMC_' + hoje + '.html', html, 'text/html');
    } finally { btn.disabled = false; btn.textContent = label; }
  });
}

/* ---------- aba Estudos (backtests do mentor) ---------- */
function btPts(s, v) { const a = Math.abs(v); const t = s === 'WDO' ? nf(a, a % 1 ? 1 : 0) : nf(a, 0); return (v > 0 ? '+' : v < 0 ? '−' : '') + t + ' pts'; }
function btTag(o) {
  const k = o.categoria === 'ARMADILHA' ? 'crit' : o.resultado === 'GAIN' ? 'good' : o.resultado === 'LOSS' ? 'crit' : 'idle';
  return status(k, o.resultado + (o.categoria === 'ALTERNATIVA' ? ' · alternativa' : o.categoria === 'ARMADILHA' ? ' · fora do viés' : ''));
}
function btFig(src, cap) {
  const img = h('img', { alt: cap, loading: 'lazy' });
  let url = src, falhou = false;
  const store = window.DTStore;
  Promise.resolve(store && store.imagemEstudo ? store.imagemEstudo(src) : src).then(u => { url = u || src; img.src = url; }, () => { img.src = src; });
  img.addEventListener('error', () => { if (falhou) return; falhou = true; img.replaceWith(h('div', { class: 'miss', text: 'Imagem não encontrada: ' + src })); });
  img.addEventListener('click', () => lightbox(url));
  return h('figure', { class: 'opchart' }, img, h('figcaption', { text: cap }));
}
function btMin(s) { const p = String(s).split(':'); return +p[0] * 60 + +p[1]; }
function btSaved(k) { try { const v = localStorage.getItem('dt-bt-draw:' + k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
function tabBT() {
  const B = (DT.RAW && DT.RAW.backtests) || null;
  if (!B || !B.sessoes || !B.sessoes.length) return empty('Nenhum estudo ainda. Peça ao Claude um backtest de um pregão («estudo do dia»).');
  const S = B.sessoes, key = s => s.data + '|' + s.ativo;
  if (!state.btSel || !S.some(s => key(s) === state.btSel)) state.btSel = key(S[S.length - 1]);
  const sel = S.find(s => key(s) === state.btSel);
  const G = B.placar_geral || {};
  const out = h('div');
  out.append(h('div', { class: 'banner' }, h('b', { text: 'Exportar' }), 'Gera um HTML único com todos os estudos (gráficos interativos e imagens embutidos), que abre em qualquer computador e tem textos e marcações editáveis.',
    h('button', { class: 'btn sm', type: 'button', onclick: e => exportEstudos(e.currentTarget), text: 'Exportar estudos (HTML)' })));
  out.append(h('div', { class: 'grid g3' },
    tile('Gatilhos dentro do operacional', String(G.gatilhos || 0), (G.gain || 0) + ' gain · ' + (G.loss || 0) + ' loss · ' + (G.zerada || 0) + ' zerada'),
    tile('Taxa de acerto', nf(100 * (G.gain || 0) / Math.max(1, (G.gain || 0) + (G.loss || 0)), 0) + '%', 'gains ÷ (gains + losses)'),
    tile('Pontos (1 contrato, sem custos)', 'WIN ' + btPts('WIN', G.win_pts || 0), 'WDO ' + btPts('WDO', G.wdo_pts || 0) + ' · total ' + brl(G.rs, true))));
  out.append(h('div', { class: 'grid g2' },
    h('section', { class: 'card' }, h('h2', { text: 'Como o estudo é feito' }), h('p', { class: 'note', text: B.sobre }),
      h('ul', { class: 'md' }, (B.criterios || []).map(c => h('li', { text: c })))),
    h('section', { class: 'card' }, h('h2', { text: 'Mentor · o que levar para o próximo pregão' }),
      (B.mentor || []).map((m, i) => h('details', { class: 'gl', open: i < 2 }, h('summary', { text: m[0] }), h('p', { text: m[1] }))))));
  out.append(h('div', { class: 'chips', style: 'margin:4px 0 14px' }, S.map(s => h('button', {
    type: 'button', class: 'chip' + (key(s) === state.btSel ? ' strong' : ''), style: 'cursor:pointer;padding:5px 12px;font-size:13px' + (key(s) === state.btSel ? ';border-color:var(--ink)' : ''),
    onclick: () => { state.btSel = key(s); render(); },
    text: dmyFull(s.data) + ' · ' + s.ativo + ' · ' + s.placar.gain + 'G/' + s.placar.loss + 'L · ' + btPts(s.ativo, s.placar.pontos)
  }))));
  const s = sel, k = key(s), chartBox = h('div', { class: 'bt-chart' }), CD = (DT.RAW.backtests_candles || {})[k];
  if (CD) setTimeout(() => {
    if (!document.body.contains(chartBox)) return;
    state.btApi = SMC.mount(chartBox, { candles: CD, ativo: s.ativo, tf: state.btTF || 5, defaults: s.desenhos || [], saved: btSaved(k), titulo: s.contrato + ' · ' + dmyFull(s.data), nota: s.nota_dados || '',
      onTF: t => { state.btTF = t; }, onChange: d => { lsSet('dt-bt-draw:' + k, JSON.stringify(d)); } });
  }, 0);
  out.append(h('section', { class: 'card', style: 'margin-bottom:14px' },
    h('div', { class: 'hd' }, h('h2', { text: 'Estudo de ' + dmyFull(s.data) + ' · ' + s.contrato }),
      h('span', { class: 'chip strong', text: 'Dentro do operacional: ' + btPts(s.ativo, s.placar.pontos) + ' · ' + brl(s.placar.rs, true) + '/contrato' })),
    h('h3', { text: 'Gráfico interativo (1, 2 e 5 min · suas marcações ficam salvas só neste navegador)' }),
    CD ? chartBox : h('p', { class: 'note', text: 'Os candles deste estudo ainda não foram enviados. Peça ao Claude para gerar.' }),
    h('h3', { text: 'Imagem fixa do estudo (registro)' }),
    btFig(s.imagem, 'Gráfico do dia com as marcações SMC (BOS, ChoCh, OB, FVG, liquidez) e as operações. Clique para ampliar.'),
    s.imagem_profit ? h('h3', { text: 'Print real do Profit (2 min) · todas as entradas possíveis do dia' }) : null,
    s.imagem_profit ? btFig(s.imagem_profit, s.legenda_profit || '') : null,
    h('h3', { text: 'Leitura do dia' }), h('p', { text: s.resumo }),
    h('h3', { text: 'Operações' }),
    simpleTable(['#', 'Operação', 'Entrada → saída (BRT)', 'Preços', 'Stop · alvo', 'R:R', 'Resultado'], s.ops.map(o => [
      String(o.n), o.direcao.toLowerCase() + ' ' + o.setup, o.hora_entrada + ' → ' + o.hora_saida, o.entrada + ' → ' + o.saida, o.stop + ' · ' + o.alvo,
      '1:' + nf(o.rr, 1), h('span', null, btTag(o), ' ', btPts(s.ativo, o.pontos))])),
    h('h3', { text: 'Gatilhos que o operacional filtrou (não entram no placar)' }),
    h('ul', { class: 'md' }, s.filtradas.map(f => h('li', { text: f }))),
    h('h3', { text: 'Lição do dia' }), h('p', null, h('b', { text: s.licao }))));
  s.ops.forEach((o, i) => {
    const kv = [['Resultado', h('span', null, btTag(o), ' ', btPts(s.ativo, o.pontos) + ' · ' + brl(o.rs, true) + ' por contrato')],
      ['Horário (BRT / AC)', o.hora_entrada + ' → ' + o.hora_saida + '  /  ' + ac(o.hora_entrada) + ' → ' + ac(o.hora_saida)],
      ['Risco', btPts(s.ativo, o.risco_pts).replace('+', '') + ' · ' + brl(o.risco_rs) + ' por contrato · R:R 1:' + nf(o.rr, 1)],
      ['Excursão', 'máx. a favor ' + btPts(s.ativo, o.mfe).replace('+', '') + ' · máx. contra ' + btPts(s.ativo, o.mae).replace('+', '')],
      ['Contexto', o.contexto], ['Gatilho', o.gatilho], ['Entrada', o.entrada_txt], ['Stop', o.stop_txt], ['Alvo', o.alvo_txt], ['O que aconteceu', o.resultado_txt]];
    if (o.surf) kv.push(['Surfar o movimento', h('div', null, h('ul', { class: 'md' }, o.surf.etapas.map((e, j) => h('li', { text: 'P' + (j + 1) + ' · ' + e.hora + ' · stop ' + e.stop + ' — ' + e.motivo }))),
      h('p', { text: 'Saída surfando: ' + o.surf.saida + ' · ' + btPts(s.ativo, o.surf.pontos) + '. ' + o.surf.texto }))]);
    out.append(h('details', { class: 'card', style: 'margin-bottom:12px', open: i === 0 },
      h('summary', { style: 'cursor:pointer;font-weight:650;font-size:15px' }, o.titulo + ' · ' + o.hora_entrada + ' · ' + btPts(s.ativo, o.pontos)),
      h('div', { style: 'margin-top:10px' }, CD ? h('button', { class: 'btn sm', type: 'button', style: 'margin-bottom:10px', text: 'Ver no gráfico interativo',
          onclick: () => { if (state.btApi) { state.btApi.focus(btMin(o.hora_entrada) - 45, btMin(o.hora_saida) + 30); chartBox.scrollIntoView({ behavior: 'smooth', block: 'start' }); } } }) : null,
        btFig(o.imagem, 'Operação ' + o.n + ': entrada, stop, alvo, saída e proteção. Clique para ampliar.'),
        h('dl', { class: 'kv' }, kv.map(r => [h('dt', { text: r[0] }), h('dd', null, r[1])])),
        h('div', { class: 'banner', style: 'margin-top:12px' }, h('b', { text: 'Mentor:' }), o.mentor))));
  });
  return out;
}

/* ---------- aba Disciplina ---------- */
function tabDisciplina() {
  const X = (DT.RAW && DT.RAW.disciplina) || null;
  if (!X || !X.regras) return h('section', { class: 'card' }, h('h2', { text: 'Disciplina' }), h('p', { class: 'note', text: state.exemplo ? 'O modo exemplo não traz o protocolo de disciplina. Saia do exemplo para ver.' : 'O protocolo de disciplina ainda não foi enviado. Peça ao Claude para registrar a disciplina.' }));
  const grav = g => h('span', { class: 'chip strong' + (String(g).indexOf('G') === 0 ? ' warn' : ''), text: g });
  const lim = DT.D && DT.D.cfg ? DT.D.cfg.capital_inicial * DT.D.cfg.stop_diario_pct / 100 : null;
  const root = h('div');
  // o degrau, o aceite, o espelho e o placar são pessoais: cada conta vê os seus
  root.append(h('div', { class: 'banner' },
    X.degrau != null
      ? [h('b', { text: 'Seu degrau atual: ' + X.degrau }), 'máx. ' + X.degrau + ' operação(ões) por dia · 1 contrato · limite ' + (lim != null ? brl(lim) : '—') + ' · 2 perdas seguidas encerram o dia · vale desde ' + (X.vale_desde ? dmyFull(X.vale_desde) : '—') + ' · aceite: ' + (X.aceite || '—')]
      : [h('b', { text: 'Você ainda não definiu o seu degrau.' }), 'Escolha o degrau em que vai começar e registre o seu aceite do contrato.'],
    ed('Editar o meu degrau', f => f.disciplinaPessoal())));
  root.append(h('p', { class: 'note', style: 'margin:0 0 10px' }, 'O protocolo abaixo é compartilhado entre as contas. O degrau, o espelho e o placar são só seus.'));
  root.append(h('div', { class: 'grid g2' },
    h('section', { class: 'card' }, h('h2', { text: 'Contrato' }), h('p', { class: 'note', text: 'Protocolo v' + (X.versao || '—') + (X.arquivo ? ' (' + X.arquivo + ')' : '') + '. Em conflito sobre disciplina, limites e tom do feedback, ele manda.' }),
      h('ul', null, (X.contrato || []).map(t => h('li', { text: t })))),
    h('section', { class: 'card' }, h('h2', { text: 'Pré-voo · 60 segundos antes de todo clique' }), h('p', { class: 'note', text: 'Sete perguntas, todas «sim». Um «não» = não clica.' }),
      h('ol', null, (X.prevoo || []).map(t => h('li', { text: t }))))));
  root.append(h('section', { class: 'card', style: 'margin-top:14px' }, h('h2', { text: 'Regras de Ferro (R1–R14)' }),
    h('p', { class: 'note', text: 'G = grosseira (erro bobo: não depende de leitura de mercado, só de obedecer); G+ = gravíssima; E = execução.' }),
    simpleTable(['#', 'Regra', 'Teste (sim/não)', 'Grav.'], X.regras.map(r => [r[0], r[1], r[2], grav(r[3])]))));
  root.append(h('div', { class: 'grid g2', style: 'margin-top:14px' },
    h('section', { class: 'card' }, h('h2', { text: 'Escada de Disciplina' }), simpleTable(['Degrau', 'Operações/dia', 'Contratos', 'Como sobe'], X.degraus || []),
      h('h3', { text: 'Como desce' }), h('ul', null, (X.desce || []).map(t => h('li', { text: t })))),
    h('section', { class: 'card' }, h('h2', { text: 'Veredito de cada operação' }), h('p', { class: 'note', text: 'O processo manda; o resultado só confirma ou não a hipótese de mercado.' }),
      simpleTable(['', 'Ganho', 'Perda'], X.veredito || []),
      (X.elite && X.elite.length) ? h('h3', { text: 'Padrões de elite (hipótese até n ≥ 10)' }) : null,
      (X.elite && X.elite.length) ? h('dl', { class: 'kv' }, X.elite.map(e => [h('dt', { text: e[0] }), h('dd', { text: e[1] })])) : null)));
  const B = X.baseline;
  root.append(h('section', { class: 'card', style: 'margin-top:14px' }, h('h2', { text: 'O espelho · linha de base (só seu)' }),
    B ? h('div', null, h('p', { class: 'note', text: B.periodo }), simpleTable(['Fato', 'Número', 'Regra'], B.itens || []), h('p', { style: 'margin-top:10px', text: B.leitura || '' }))
      : h('p', { class: 'note', text: 'Ainda não existe a sua linha de base. Ela é calculada com as suas operações: peça ao Claude para gerar o seu espelho.' })));
  root.append(h('section', { class: 'card', style: 'margin-top:14px' }, h('h2', { text: 'Placar (só seu)' }),
    (X.placar && X.placar.length)
      ? simpleTable(['Data', 'Degrau', 'Violações', 'Nota (0–100)'], X.placar.map(p => [dmyFull(p.data), String(p.degrau), (p.violacoes || []).join(', ') || 'nenhuma', String(p.nota)]), [3])
      : h('p', { class: 'note', text: 'Nenhum dia registrado ainda. Nota diária: começa em 100; −10 por violação E; −25 por G; −50 por G+. Meta: 5 de 5 dias limpos.' })));
  return root;
}

window.DTEstudos = { tabBT: tabBT, tabDisciplina: tabDisciplina };
})();
