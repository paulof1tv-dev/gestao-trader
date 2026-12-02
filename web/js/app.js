(function () {
'use strict';
/* ============ utilitários ============ */
const $ = (s, r) => (r || document).querySelector(s);
function h(tag, attrs) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'text') el.textContent = v;
    else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (let i = 2; i < arguments.length; i++) {
    const kids = [].concat(arguments[i]).flat(Infinity);
    for (const c of kids) {
      if (c == null || c === false) continue;
      el.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
  }
  return el;
}
const NS = 'http://www.w3.org/2000/svg';
function sv(tag, attrs) {
  const el = document.createElementNS(NS, tag);
  for (const k in (attrs || {})) {
    const v = attrs[k];
    if (v == null) continue;
    if (k === 'text') el.textContent = v;
    else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (let i = 2; i < arguments.length; i++) {
    const kids = [].concat(arguments[i]).flat(Infinity);
    for (const c of kids) if (c) el.append(c);
  }
  return el;
}
const fmtBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
function brl(v, signed) {
  if (v == null || isNaN(v)) return '—';
  const a = fmtBRL.format(Math.abs(v)).replace(/ /g, ' ');
  if (signed) return (v > 0.004 ? '+' : v < -0.004 ? '−' : '') + a;
  return (v < 0 ? '−' : '') + a;
}
function nf(v, d) {
  d = d == null ? 0 : d;
  if (v == null || isNaN(v)) return '—';
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
}
function pct(v, d) { return v == null || isNaN(v) || !isFinite(v) ? '—' : nf(v, d == null ? 1 : d) + '%'; }
function sgn(v, d) { return v == null || isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + nf(Math.abs(v), d == null ? 0 : d); }
function sum(a) { let t = 0; for (const x of a) t += x; return t; }
const DOW = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
function pd(s) { return new Date(s + 'T12:00:00'); }
function dmy(s) { const p = s.split('-'); return p[2] + '/' + p[1]; }
function dmyFull(s) { const p = s.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
function dow(s) { return DOW[pd(s).getDay()]; }
function iso(d) { const p = n => String(n).padStart(2, '0'); return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
function addDays(s, n) { const d = pd(s); d.setDate(d.getDate() + n); return iso(d); }
function ac(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
  if (!m) return t || '';
  return String((+m[1] - 2 + 24) % 24).padStart(2, '0') + ':' + m[2];
}
function nowIn(tz) {
  const p = {};
  new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).forEach(x => { p[x.type] = x.value; });
  return { date: p.year + '-' + p.month + '-' + p.day, time: p.hour + ':' + p.minute };
}
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* sem armazenamento */ } }

/* ============ dados ============ */
const DEFAULTS = {
  capital_inicial: 5000, risco_por_op_pct: 1, stop_diario_pct: 2.5, stop_mensal_pct: 6, meta_diaria_pct: 5, teto_diario_pct: null, max_ops_dia: 3, ops_extras_apos_meta: true,
  reinvestir_meses: 12, retiradas: 0, dias_uteis_mes: 21,
  ir_pct: 20, irrf_pct: 1,
  ativos: { WIN: { nome: 'Mini índice', ponto: 0.2, custo_contrato: 0, contrato: 'WINZ26' }, WDO: { nome: 'Mini dólar', ponto: 10, custo_contrato: 0, contrato: 'WDOZ26' } },
  criterios_real: { min_ops: 60, aderencia_pct: 90, fator_lucro: 1.3, dd_max_pct: 10, min_ops_por_setup: 20 },
  feriados: ['2026-11-20', '2026-12-24', '2026-12-25', '2026-12-31']
};
let D = null;           // dados preparados
let RAW = null;
const state = { tab: 'hoje', periodo: 'tudo', ativo: 'todos', setup: 'todos', exemplo: false, preDate: null, openOp: null, calMonth: null, theme: lsGet('dt-theme') || 'auto' };

function prepare(raw) {
  raw = raw || {};
  const cfg = Object.assign({}, DEFAULTS, raw.config || {});
  cfg.ativos = Object.assign({}, DEFAULTS.ativos, (raw.config || {}).ativos || {});
  cfg.criterios_real = Object.assign({}, DEFAULTS.criterios_real, (raw.config || {}).criterios_real || {});
  const ops = (raw.operacoes || []).map((o, i) => {
    const a = cfg.ativos[o.ativo] || { ponto: 1, custo_contrato: 0 };
    const q = o.contratos || 1;
    let pontos = o.pontos;
    if (pontos == null) pontos = (o.preco_saida != null && o.preco_entrada != null) ? (o.direcao === 'VENDA' ? o.preco_entrada - o.preco_saida : o.preco_saida - o.preco_entrada) : 0;
    const bruto = o.bruto != null ? o.bruto : pontos * a.ponto * q;
    const custos = o.custos != null ? o.custos : (a.custo_contrato || 0) * q;
    const liquido = o.liquido != null ? o.liquido : bruto - custos;
    const risco = (o.stop_inicial != null && o.preco_entrada != null) ? Math.abs(o.preco_entrada - o.stop_inicial) * a.ponto * q : null;
    const r = o.r_multiplo != null ? o.r_multiplo : (risco ? liquido / risco : null);
    const base = { id: 'op' + (i + 1), setup: 'nenhum', erros: [], prints: [], motivos_entrada: [], alvos: [], movimentos_stop: [], contratos: q };
    const op = Object.assign(base, o);
    op.pontos = pontos; op.bruto = bruto; op.custos = custos; op.liquido = liquido; op.risco = risco; op.r = r;
    op.seguiu = o.seguiu_regras != null ? !!o.seguiu_regras : !(op.erros && op.erros.length);
    return op;
  }).sort((a, b) => (a.data + (a.hora_entrada || '')).localeCompare(b.data + (b.hora_entrada || '')));
  const dias = (raw.dias || []).slice().sort((a, b) => a.data.localeCompare(b.data));
  const dates = ops.map(o => o.data).concat(dias.map(d => d.data));
  const today = nowIn('America/Rio_Branco').date;
  const ref = dates.length ? dates.slice().sort().pop() : today;
  const out = {
    meta: raw.meta || {}, cfg: cfg, ops: ops, dias: dias,
    alertas: (raw.alertas || []).slice().sort((a, b) => (a.data + (a.hora_brt || '')).localeCompare(b.data + (b.hora_brt || ''))),
    setups: raw.setups || [], estudos: raw.estudos || [], curso: raw.curso || null, videos: raw.videos || [], licoes: raw.licoes || [], agenda: raw.agenda || [],
    zonas: raw.zonas || null, refDate: ref
  };
  out.days = buildDays(out);
  return out;
}
function buildDays(d) {
  const map = {};
  d.dias.forEach(x => { map[x.data] = { data: x.data, ops: [], dia: x }; });
  d.ops.forEach(o => { (map[o.data] = map[o.data] || { data: o.data, ops: [], dia: null }).ops.push(o); });
  const arr = Object.keys(map).sort().map(k => map[k]);
  let cap = d.cfg.capital_inicial;
  arr.forEach(x => {
    x.capIni = cap;
    x.bruto = sum(x.ops.map(o => o.bruto));
    x.custos = sum(x.ops.map(o => o.custos));
    x.liquido = sum(x.ops.map(o => o.liquido));
    cap += x.liquido; x.capFim = cap;
    x.pct = x.capIni ? x.liquido / x.capIni * 100 : 0;
    x.ptsWIN = sum(x.ops.filter(o => o.ativo === 'WIN').map(o => o.pontos));
    x.ptsWDO = sum(x.ops.filter(o => o.ativo === 'WDO').map(o => o.pontos));
    const lim = x.capIni * d.cfg.stop_diario_pct / 100;
    x.lim = lim;
    x.stopHit = x.ops.length > 0 && x.liquido <= -lim;
    x.violou = (x.dia && x.dia.violou_stop_diario != null) ? !!x.dia.violou_stop_diario : (x.ops.length > 0 && x.liquido < -lim * 1.1);
    x.seguiu = (x.dia && x.dia.seguiu_regras != null) ? !!x.dia.seguiu_regras : (x.ops.length ? x.ops.every(o => o.seguiu) : null);
    const irf = d.cfg.ir_pct / 100, mx = d.cfg.max_ops_dia;
    x.posIR = x.liquido > 0 ? x.liquido * (1 - irf) : x.liquido;          // líquido após IR (estimativa: 20% sobre o ganho do dia)
    x.meta = x.capIni * d.cfg.meta_diaria_pct / 100;                      // meta diária líquida (pós custos e IR)
    x.metaHit = x.ops.length > 0 && x.posIR >= x.meta;
    x.extras = Math.max(0, x.ops.length - mx);
    const l3 = sum(x.ops.slice(0, mx).map(o => o.liquido));
    x.extrasOk = x.extras === 0 || (!!d.cfg.ops_extras_apos_meta && l3 > 0 && l3 * (1 - irf) >= x.meta);
  });
  return arr;
}

/* ============ filtros ============ */
function periodRange() {
  const ref = D.refDate;
  if (state.periodo === '7') return [addDays(ref, -6), ref];
  if (state.periodo === '30') return [addDays(ref, -29), ref];
  if (state.periodo === 'mes') return [ref.slice(0, 8) + '01', ref];
  return [null, null];
}
function inP(dt) { const r = periodRange(); return (!r[0] || dt >= r[0]) && (!r[1] || dt <= r[1]); }
function fOps(onlyPeriod) {
  return D.ops.filter(o => inP(o.data) && (onlyPeriod || ((state.ativo === 'todos' || o.ativo === state.ativo) && (state.setup === 'todos' || o.setup === state.setup))));
}
function fDays() { return D.days.filter(d => inP(d.data)); }

/* ============ estatísticas ============ */
function stats(ops, cap0) {
  const n = ops.length;
  const wins = ops.filter(o => o.liquido > 0), losses = ops.filter(o => o.liquido < 0);
  const gw = sum(wins.map(o => o.liquido)), gl = Math.abs(sum(losses.map(o => o.liquido)));
  const liquido = sum(ops.map(o => o.liquido));
  const avgW = wins.length ? gw / wins.length : null, avgL = losses.length ? gl / losses.length : null;
  const rs = ops.filter(o => o.r != null).map(o => o.r);
  let maxLoss = 0, cur = 0;
  ops.forEach(o => { if (o.liquido < 0) { cur++; maxLoss = Math.max(maxLoss, cur); } else cur = 0; });
  let eq = cap0, peak = cap0, dd = 0, ddPct = 0;
  ops.forEach(o => { eq += o.liquido; if (eq > peak) peak = eq; const x = peak - eq; if (x > dd) { dd = x; ddPct = x / peak * 100; } });
  return {
    n: n, wins: wins.length, losses: losses.length, liquido: liquido,
    winRate: n ? wins.length / n * 100 : null,
    pf: gl ? gw / gl : (gw ? Infinity : null),
    payoff: (avgW != null && avgL) ? avgW / avgL : null,
    exp: n ? liquido / n : null,
    expR: rs.length ? sum(rs) / rs.length : null,
    maxLoss: maxLoss, dd: dd, ddPct: ddPct,
    seguiu: n ? ops.filter(o => o.seguiu).length / n * 100 : null
  };
}
function criterios() {
  const c = D.cfg.criterios_real, all = D.ops, s = stats(all, D.cfg.capital_inicial);
  const last = D.refDate, from = addDays(last, -27);
  const viol = D.days.filter(d => d.data >= from && d.violou).length;
  const withPrint = all.length ? all.filter(o => o.prints && o.prints.length).length / all.length * 100 : null;
  const items = [];
  const st = (ok, started) => !started ? 'idle' : (ok ? 'good' : 'warn');
  items.push({ t: 'Operações registradas seguindo setups', meta: '≥ ' + c.min_ops, atual: String(s.n), ok: s.n >= c.min_ops, started: s.n > 0, prog: s.n / c.min_ops });
  items.push({ t: 'Aderência às regras', meta: '≥ ' + c.aderencia_pct + '%', atual: pct(s.seguiu), ok: s.seguiu != null && s.seguiu >= c.aderencia_pct, started: s.n > 0, prog: (s.seguiu || 0) / c.aderencia_pct });
  const okPF = s.pf != null && s.pf >= c.fator_lucro && s.expR != null && s.expR > 0;
  items.push({ t: 'Fator de lucro e expectância líquida positiva', meta: 'FL ≥ ' + nf(c.fator_lucro, 1) + ' e expectância > 0', atual: 'FL ' + (s.pf == null ? '—' : s.pf === Infinity ? '∞' : nf(s.pf, 2)) + ' · ' + (s.expR == null ? '—' : nf(s.expR, 2) + ' R'), ok: okPF, started: s.n > 0, prog: null });
  items.push({ t: 'Drawdown máximo', meta: '≤ ' + c.dd_max_pct + '%', atual: pct(s.ddPct), ok: s.n > 0 && s.ddPct <= c.dd_max_pct, started: s.n > 0, prog: null });
  items.push({ t: 'Sem violar o stop diário (últimas 4 semanas)', meta: '0 violações', atual: String(viol), ok: s.n > 0 && viol === 0, started: s.n > 0, prog: null });
  items.push({ t: 'Diário preenchido (operações com prints)', meta: '100%', atual: pct(withPrint, 0), ok: withPrint === 100, started: s.n > 0, prog: (withPrint || 0) / 100 });
  items.forEach(i => { i.st = st(i.ok, i.started); });
  return items;
}
function agg(ops, keyFn) {
  const m = {};
  ops.forEach(o => { const k = keyFn(o); (m[k] = m[k] || []).push(o); });
  return m;
}
/* ============ componentes ============ */
let tipEl = null;
function showTip(x, y, title, rows) {
  if (!tipEl) return;
  tipEl.textContent = '';
  if (title) tipEl.append(h('div', { class: 't', text: title }));
  rows.forEach(r => tipEl.append(h('div', { class: 'r' }, h('span', null, r.color ? h('i', { class: 'k', style: 'border-top-color:' + r.color }) : null, r.label), h('b', { text: r.value }))));
  tipEl.style.display = 'block';
  const w = tipEl.offsetWidth, hh = tipEl.offsetHeight;
  let L = x + 14, T = y + 14;
  if (L + w > window.innerWidth - 8) L = x - w - 14;
  if (T + hh > window.innerHeight - 8) T = y - hh - 14;
  tipEl.style.left = Math.max(8, L) + 'px';
  tipEl.style.top = Math.max(8, T) + 'px';
}
function hideTip() { if (tipEl) tipEl.style.display = 'none'; }
function tipAtEl(el, title, rows) { const r = el.getBoundingClientRect(); showTip(r.left + r.width / 2, r.top, title, rows); }

const ROS = [];
function clearROS() { while (ROS.length) ROS.pop().disconnect(); }

function chartBox(title, sub, draw, tableFn, legend) {
  const body = h('div');
  const tools = h('div', { class: 'tools' });
  let showTable = false, lastW = 0;
  const card = h('section', { class: 'card chartbox' }, h('div', { class: 'hd' }, h('div', null, h('h2', { text: title }), sub ? h('p', { class: 'note', text: sub }) : null), tools), legend || null, body);
  function render() {
    body.textContent = '';
    if (showTable) { body.append(tableFn()); return; }
    const w = Math.max(280, Math.floor(body.clientWidth || 600));
    draw(body, w);
  }
  if (tableFn) {
    const btn = h('button', { class: 'btn sm', type: 'button', 'aria-pressed': 'false', text: 'Tabela' });
    btn.addEventListener('click', () => { showTable = !showTable; btn.setAttribute('aria-pressed', String(showTable)); btn.textContent = showTable ? 'Gráfico' : 'Tabela'; render(); });
    tools.append(btn);
  }
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => { const w = Math.floor(body.clientWidth); if (w && w !== lastW) { lastW = w; if (!showTable) render(); } });
    ro.observe(body); ROS.push(ro);
  } else { setTimeout(render, 0); }
  return card;
}
function simpleTable(head, rows, numCols) {
  numCols = numCols || [];
  // texto longo (observações, lições…) ganha uma largura mínima legível e quebra de linha; texto curto não quebra (evita "qui / 05/11" em duas linhas)
  const tam = c => (c && c.nodeType ? (c.textContent || '') : String(c == null ? '' : c)).length;
  const cls = (c, i) => numCols.indexOf(i) >= 0 ? 'num' : tam(c) > 24 ? 'txt' : 'nw';
  // texto muito longo mostra 3 linhas e abre inteiro ao tocar (a linha da tabela não vira uma coluna de 20 linhas)
  const corpo = c => (typeof c === 'string' && c.length > 90)
    ? h('div', { class: 'clip', title: 'Toque para ver o texto todo', onclick: e => e.currentTarget.classList.toggle('open') }, c) : c;
  return h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
    h('thead', null, h('tr', null, head.map((x, i) => h('th', { class: numCols.indexOf(i) >= 0 ? 'num' : '', text: x })))),
    h('tbody', null, rows.map(r => h('tr', null, r.map((c, i) => h('td', { class: cls(c, i) }, corpo(c))))))));
}
function status(kind, label) {
  const ic = { good: '✓', warn: '!', crit: '✕', idle: '·' }[kind] || '·';
  return h('span', { class: 'st ' + kind }, h('span', { class: 'ic', 'aria-hidden': 'true', text: ic }), label);
}
function tile(label, value, note) {
  return h('div', { class: 'card tile' }, h('div', { class: 'l', text: label }), h('div', { class: 'v' }, value), note ? h('div', { class: 'd', text: note }) : null);
}
function glyph(v) { return h('span', { class: 'sg ' + (v > 0.004 ? 'up' : v < -0.004 ? 'down' : ''), 'aria-hidden': 'true', text: v > 0.004 ? '▲' : v < -0.004 ? '▼' : '•' }); }
function money(v) { return h('span', null, glyph(v), ' ', brl(v, true)); }
function empty(msg) { return h('div', { class: 'empty', text: msg }); }
function inline(s) {
  const out = []; const re = /\*\*(.+?)\*\*|`(.+?)`/g; let last = 0, m;
  while ((m = re.exec(s))) { if (m.index > last) out.push(s.slice(last, m.index)); out.push(m[1] != null ? h('b', { text: m[1] }) : h('code', { text: m[2] })); last = re.lastIndex; }
  if (last < s.length) out.push(s.slice(last));
  return out;
}
function md(text) {
  const root = h('div', { class: 'md' }); let ul = null;
  String(text || '').split('\n').forEach(line => {
    const t = line.trim(); let m;
    if (!t) { ul = null; return; }
    if ((m = /^#{1,4}\s+(.*)$/.exec(t))) { ul = null; root.append(h('h4', null, inline(m[1]))); }
    else if ((m = /^[-*]\s+(.*)$/.exec(t))) { if (!ul) { ul = h('ul'); root.append(ul); } ul.append(h('li', null, inline(m[1]))); }
    else { ul = null; root.append(h('p', null, inline(t))); }
  });
  return root;
}

/* ============ gráficos (SVG) ============ */
function niceTicks(min, max, n) {
  if (min === max) max = min + 1;
  const step0 = (max - min) / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), norm = step0 / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step, t = [];
  for (let v = lo; v <= hi + step * 0.001; v += step) t.push(+v.toFixed(10));
  return t;
}
function vbarPath(x, y0, wd, y1, r) {
  const top = Math.min(y0, y1), bot = Math.max(y0, y1), ht = bot - top;
  if (ht <= 0.3) return '';
  const rr = Math.min(r, ht, wd / 2);
  if (y1 <= y0) return 'M' + x + ',' + bot + ' V' + (top + rr) + ' Q' + x + ',' + top + ' ' + (x + rr) + ',' + top + ' H' + (x + wd - rr) + ' Q' + (x + wd) + ',' + top + ' ' + (x + wd) + ',' + (top + rr) + ' V' + bot + ' Z';
  return 'M' + x + ',' + top + ' H' + (x + wd) + ' V' + (bot - rr) + ' Q' + (x + wd) + ',' + bot + ' ' + (x + wd - rr) + ',' + bot + ' H' + (x + rr) + ' Q' + x + ',' + bot + ' ' + x + ',' + (bot - rr) + ' Z';
}
function hbarPath(x0, x1, y, th, r) {
  const left = Math.min(x0, x1), right = Math.max(x0, x1), wd = right - left;
  if (wd <= 0.3) return '';
  const rr = Math.min(r, wd, th / 2), top = y, bot = y + th;
  if (x1 >= x0) return 'M' + left + ',' + top + ' H' + (right - rr) + ' Q' + right + ',' + top + ' ' + right + ',' + (top + rr) + ' V' + (bot - rr) + ' Q' + right + ',' + bot + ' ' + (right - rr) + ',' + bot + ' H' + left + ' Z';
  return 'M' + right + ',' + top + ' H' + (left + rr) + ' Q' + left + ',' + top + ' ' + left + ',' + (top + rr) + ' V' + (bot - rr) + ' Q' + left + ',' + bot + ' ' + (left + rr) + ',' + bot + ' H' + right + ' Z';
}
function svgX(svg, e, w) { const r = svg.getBoundingClientRect(); return (e.clientX - r.left) * (w / (r.width || w)); }

function drawEquity(body, w, pts, cap0) {
  if (!pts.length) { body.append(empty('Sem operações no recorte selecionado.')); return; }
  const H = 240, m = { l: 54, r: 74, t: 14, b: 26 }, iw = w - m.l - m.r, ih = H - m.t - m.b;
  const vals = pts.map(p => p.v).concat([cap0]);
  const lo = Math.min.apply(null, vals), hi = Math.max.apply(null, vals), pad = (hi - lo) * 0.12 || cap0 * 0.01;
  const ticks = niceTicks(lo - pad, hi + pad, 4), yMin = ticks[0], yMax = ticks[ticks.length - 1];
  const y = v => m.t + ih - (v - yMin) / (yMax - yMin) * ih;
  const x = i => pts.length > 1 ? m.l + i / (pts.length - 1) * iw : m.l + iw / 2;
  const svg = sv('svg', { viewBox: '0 0 ' + w + ' ' + H, role: 'img', 'aria-label': 'Curva de capital ao longo dos pregões' });
  ticks.forEach(t => svg.append(
    sv('line', { x1: m.l, x2: w - m.r, y1: y(t), y2: y(t), stroke: 'var(--grid)', 'stroke-width': 1 }),
    sv('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--muted)', text: nf(t, 0) })));
  svg.append(sv('line', { x1: m.l, x2: w - m.r, y1: y(cap0), y2: y(cap0), stroke: 'var(--base)', 'stroke-width': 1.5 }));
  svg.append(sv('text', { x: w - m.r + 8, y: y(cap0) + 4, 'font-size': 11, fill: 'var(--muted)', text: 'início' }));
  let d = ''; pts.forEach((p, i) => { d += (i ? ' L' : 'M') + x(i) + ',' + y(p.v); });
  if (pts.length > 1) svg.append(sv('path', { d: d + ' L' + x(pts.length - 1) + ',' + (m.t + ih) + ' L' + x(0) + ',' + (m.t + ih) + ' Z', fill: 'var(--s1)', opacity: .1 }));
  svg.append(sv('path', { d: d, fill: 'none', stroke: 'var(--s1)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
  const step = Math.max(1, Math.ceil(pts.length / Math.max(2, Math.floor(iw / 70))));
  pts.forEach((p, i) => { if ((i % step === 0 && (pts.length - 1 - i) >= step * 0.7) || i === pts.length - 1) svg.append(sv('text', { x: x(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === pts.length - 1 ? 'end' : 'middle', 'font-size': 11, fill: 'var(--muted)', text: p.label })); });
  const last = pts.length - 1;
  svg.append(sv('circle', { cx: x(last), cy: y(pts[last].v), r: 6, fill: 'var(--surface)' }), sv('circle', { cx: x(last), cy: y(pts[last].v), r: 4, fill: 'var(--s1)' }));
  svg.append(sv('text', { x: x(last) + 11, y: y(pts[last].v) + 4, 'font-size': 12, 'font-weight': 600, fill: 'var(--ink)', text: 'R$ ' + nf(pts[last].v, 0) }));
  const vl = sv('line', { y1: m.t, y2: m.t + ih, stroke: 'var(--ink2)', 'stroke-width': 1, opacity: 0 });
  const dot = sv('circle', { r: 4, fill: 'var(--s1)', stroke: 'var(--surface)', 'stroke-width': 2, opacity: 0 });
  svg.append(vl, dot);
  let idx = last;
  function at(i, cx, cy) {
    idx = Math.max(0, Math.min(pts.length - 1, i));
    const p = pts[idx]; vl.setAttribute('x1', x(idx)); vl.setAttribute('x2', x(idx)); vl.setAttribute('opacity', 1);
    dot.setAttribute('cx', x(idx)); dot.setAttribute('cy', y(p.v)); dot.setAttribute('opacity', 1);
    const rows = [{ color: 'var(--s1)', label: 'Capital', value: brl(p.v) }];
    if (p.delta != null) rows.push({ label: 'Resultado do dia', value: brl(p.delta, true) });
    const r = svg.getBoundingClientRect();
    showTip(cx != null ? cx : r.left + x(idx) * (r.width / w), cy != null ? cy : r.top + y(p.v) * (r.height / H), p.full, rows);
  }
  const ov = sv('rect', { x: m.l, y: m.t, width: iw, height: ih, fill: 'transparent', tabindex: 0, 'aria-label': 'Use as setas para percorrer os dias' });
  ov.addEventListener('pointermove', e => { const px = svgX(svg, e, w); const i = pts.length > 1 ? Math.round((px - m.l) / iw * (pts.length - 1)) : 0; at(i, e.clientX, e.clientY); });
  ov.addEventListener('pointerleave', () => { vl.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); hideTip(); });
  ov.addEventListener('keydown', e => { if (e.key === 'ArrowLeft') { e.preventDefault(); at(idx - 1); } else if (e.key === 'ArrowRight') { e.preventDefault(); at(idx + 1); } });
  ov.addEventListener('focus', () => at(idx));
  ov.addEventListener('blur', () => { vl.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); hideTip(); });
  svg.append(ov);
  body.append(svg);
}

function drawDailyBars(body, w, items) {
  if (!items.length) { body.append(empty('Sem pregões no recorte selecionado.')); return; }
  const H = 220, m = { l: 54, r: 10, t: 16, b: 26 }, iw = w - m.l - m.r, ih = H - m.t - m.b;
  const vs = items.map(i => i.v).concat([0]);
  const ticks = niceTicks(Math.min.apply(null, vs) * 1.15, Math.max.apply(null, vs) * 1.15 || 1, 4), yMin = ticks[0], yMax = ticks[ticks.length - 1];
  const y = v => m.t + ih - (v - yMin) / (yMax - yMin) * ih;
  const svg = sv('svg', { viewBox: '0 0 ' + w + ' ' + H, role: 'img', 'aria-label': 'Resultado líquido por pregão' });
  ticks.forEach(t => svg.append(
    sv('line', { x1: m.l, x2: w - m.r, y1: y(t), y2: y(t), stroke: 'var(--grid)', 'stroke-width': 1 }),
    sv('text', { x: m.l - 8, y: y(t) + 4, 'text-anchor': 'end', 'font-size': 11, fill: 'var(--muted)', text: nf(t, 0) })));
  svg.append(sv('line', { x1: m.l, x2: w - m.r, y1: y(0), y2: y(0), stroke: 'var(--base)', 'stroke-width': 1.5 }));
  const band = iw / items.length, bw = Math.min(24, band * 0.7);
  const maxI = items.reduce((a, b, i) => b.v > items[a].v ? i : a, 0), minI = items.reduce((a, b, i) => b.v < items[a].v ? i : a, 0);
  const step = Math.max(1, Math.ceil(items.length / Math.max(2, Math.floor(iw / 46))));
  items.forEach((it, i) => {
    const cx = m.l + band * i + band / 2, bx = cx - bw / 2;
    const col = it.v >= 0 ? 'var(--pos)' : 'var(--neg)';
    const bar = sv('path', { d: vbarPath(bx, y(0), bw, y(it.v), 4), fill: col });
    const hit = sv('rect', { x: m.l + band * i, y: m.t, width: band, height: ih, fill: 'transparent', tabindex: 0, role: 'img', 'aria-label': it.full + ': ' + brl(it.v, true) });
    const rows = [{ label: 'Resultado líquido', value: brl(it.v, true) }, { label: 'Operações', value: String(it.n) }];
    const show = () => { bar.setAttribute('opacity', .75); const r = svg.getBoundingClientRect(); tipAtEl({ getBoundingClientRect: () => ({ left: r.left + cx * (r.width / w), top: r.top + Math.min(y(0), y(it.v)) * (r.height / H), width: 0, height: 0 }) }, it.full, rows); };
    hit.addEventListener('pointermove', e => { bar.setAttribute('opacity', .75); showTip(e.clientX, e.clientY, it.full, rows); });
    hit.addEventListener('pointerleave', () => { bar.removeAttribute('opacity'); hideTip(); });
    hit.addEventListener('focus', show); hit.addEventListener('blur', () => { bar.removeAttribute('opacity'); hideTip(); });
    svg.append(bar, hit);
    if (i % step === 0) svg.append(sv('text', { x: cx, y: H - 6, 'text-anchor': 'middle', 'font-size': 11, fill: 'var(--muted)', text: it.label }));
    if (items.length > 1 && (i === maxI || i === minI) && Math.abs(it.v) > 0.004) svg.append(sv('text', { x: cx, y: it.v >= 0 ? y(it.v) - 6 : y(it.v) + 14, 'text-anchor': 'middle', 'font-size': 11, 'font-weight': 600, fill: 'var(--ink)', text: nf(it.v, 0) }));
  });
  body.append(svg);
}

function drawHBars(body, w, rows, opts) {
  opts = opts || {};
  if (!rows.length) { body.append(empty(opts.empty || 'Sem dados no recorte selecionado.')); return; }
  const neg = rows.some(r => r.v < 0), labelW = opts.labelW || 112;
  const L = labelW + (neg ? 56 : 8), R = w - 76, iw = Math.max(60, R - L);
  const vmin = Math.min(0, Math.min.apply(null, rows.map(r => r.v))), vmax = Math.max(0, Math.max.apply(null, rows.map(r => r.v))) || 1;
  const px = v => L + (v - vmin) / ((vmax - vmin) || 1) * iw, x0 = px(0);
  const band = 30, th = 18, H = rows.length * band + 8;
  const svg = sv('svg', { viewBox: '0 0 ' + w + ' ' + H, role: 'img', 'aria-label': opts.aria || 'Gráfico de barras' });
  svg.append(sv('line', { x1: x0, x2: x0, y1: 0, y2: H - 4, stroke: 'var(--base)', 'stroke-width': 1.5 }));
  rows.forEach((r, i) => {
    const y = i * band + 6, xe = px(r.v);
    const col = r.color || (r.v >= 0 ? 'var(--pos)' : 'var(--neg)');
    svg.append(sv('text', { x: labelW - 6, y: y + th / 2 + 4, 'text-anchor': 'end', 'font-size': 12.5, fill: 'var(--ink2)', text: r.label }));
    const bar = sv('path', { d: hbarPath(x0, xe, y, th, 4), fill: col });
    const hit = sv('rect', { x: 0, y: y - 4, width: w, height: band, fill: 'transparent', tabindex: 0, role: 'img', 'aria-label': r.label + ': ' + r.text });
    hit.addEventListener('pointermove', e => { bar.setAttribute('opacity', .75); showTip(e.clientX, e.clientY, r.label, r.tip || [{ label: 'Valor', value: r.text }]); });
    hit.addEventListener('pointerleave', () => { bar.removeAttribute('opacity'); hideTip(); });
    hit.addEventListener('focus', () => { const b = hit.getBoundingClientRect(); showTip(b.left + 120, b.top, r.label, r.tip || [{ label: 'Valor', value: r.text }]); });
    hit.addEventListener('blur', hideTip);
    svg.append(bar, hit);
    const right = r.v >= 0;
    svg.append(sv('text', { x: right ? xe + 7 : xe - 7, y: y + th / 2 + 4, 'text-anchor': right ? 'start' : 'end', 'font-size': 12, 'font-weight': 600, fill: 'var(--ink)', text: r.text }));
  });
  body.append(svg);
}
/* ============ abas ============ */
const VIES_TXT = { COMPRA: 'COMPRA', VENDA: 'VENDA', INDECISAO: 'INDECISÃO', INDECISÃO: 'INDECISÃO' };
function viesBox(dia) {
  const v = dia && dia.vies ? String(dia.vies).toUpperCase() : null;
  if (!v) return h('div', { class: 'vies' }, h('div', null, h('div', { class: 'big muted', text: 'Sem viés registrado' }), h('div', { class: 'sub', text: 'Peça a análise pré-abertura para definir o viés do dia.' })));
  const kind = v === 'COMPRA' ? 'up' : v === 'VENDA' ? 'down' : '';
  const g = v === 'COMPRA' ? '▲' : v === 'VENDA' ? '▼' : '◆';
  return h('div', { class: 'vies ' + kind },
    h('div', { class: 'big' }, h('span', { 'aria-hidden': 'true', text: g + ' ' }), VIES_TXT[v] || v),
    h('div', null,
      dia.confianca ? h('span', { class: 'chip strong', text: 'confiança ' + dia.confianca }) : null,
      dia.invalidacao ? h('div', { class: 'sub', style: 'margin-top:4px' }, h('b', { text: 'Invalida se: ' }), dia.invalidacao) : null));
}
function setupLabel(id) {
  if (!id || id === 'nenhum') return 'sem setup';
  const s = D.setups.find(x => x.id === id);
  return s ? id + ' · ' + s.nome : id;
}
function marketStatus() {
  const b = nowIn('America/Sao_Paulo'), wd = pd(b.date).getDay(), hol = D.cfg.feriados || [];
  const open = wd >= 1 && wd <= 5 && hol.indexOf(b.date) < 0, t = b.time;
  if (open && t >= '08:55' && t < '09:00') return { kind: 'warn', label: 'Pré-abertura · abre 09:00 BRT / 07:00 AC' };
  if (open && t >= '09:00' && t < '18:25') return { kind: 'good', label: 'Pregão aberto até 18:25 BRT / 16:25 AC' };
  if (open && t < '08:55') return { kind: 'idle', label: 'Fechado · abre hoje 09:00 BRT / 07:00 AC' };
  let d = b.date, k = 0;
  do { d = addDays(d, 1); k++; const w = pd(d).getDay(); if (w >= 1 && w <= 5 && hol.indexOf(d) < 0) break; } while (k < 14);
  return { kind: 'idle', label: 'Fechado · abre ' + dow(d) + ' ' + dmy(d) + ' às 09:00 BRT / 07:00 AC' };
}
function zonasFor(dia) {
  if (dia && dia.zonas && dia.zonas.length) return { z: dia.zonas, data: dia.data };
  for (let i = D.dias.length - 1; i >= 0; i--) if (D.dias[i].zonas && D.dias[i].zonas.length) return { z: D.dias[i].zonas, data: D.dias[i].data };
  if (D.zonas && D.zonas.length) return { z: D.zonas, data: D.meta.zonas_data || null };
  return null;
}
function zonasTable(list) {
  const ativos = ['WIN', 'WDO'].filter(a => list.some(z => z.ativo === a));
  return h('div', null, ativos.map(a => {
    const zs = list.filter(z => z.ativo === a).sort((x, y) => y.preco - x.preco);
    return h('div', null, h('h3', { text: a + (D.cfg.ativos[a] && D.cfg.ativos[a].contrato ? ' · ' + D.cfg.ativos[a].contrato : '') }),
      h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
        h('thead', null, h('tr', null, h('th', { text: 'Tipo' }), h('th', { class: 'num', text: 'Preço' }), h('th', { text: 'Força' }), h('th', { text: 'Escala' }))),
        h('tbody', null, zs.map(z => {
          const topo = z.tipo === 'topo';
          const w = z.forca === 'forte' ? 'w3' : z.forca === 'medio' || z.forca === 'médio' ? 'w2' : 'w1';
          return h('tr', null,
            h('td', null, h('span', { class: 'sw ' + w + (z.htf ? ' dash' : ''), style: 'border-top-color:' + (topo ? 'var(--good)' : 'var(--crit)') }), topo ? '▲ Topo' : '▼ Fundo'),
            h('td', { class: 'num', text: nf(z.preco, 0) }),
            h('td', null, h('span', { class: 'chip', text: z.forca })),
            h('td', { class: 'muted', text: z.htf ? 'longo prazo' : 'intradiária' }));
        })))));
  }));
}
function agendaTable(fromDate, max) {
  const ev = D.agenda.filter(e => e.data >= fromDate).sort((a, b) => (a.data + (a.hora_brt || '')).localeCompare(b.data + (b.hora_brt || ''))).slice(0, max);
  if (!ev.length) return empty('Sem eventos cadastrados a partir de hoje.');
  return h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
    h('thead', null, h('tr', null, h('th', { text: 'Data' }), h('th', { text: 'BRT / AC' }), h('th', { text: 'Evento' }), h('th', { text: 'Peso' }))),
    h('tbody', null, ev.map(e => h('tr', null,
      h('td', { class: 'num', text: dow(e.data) + ' ' + dmy(e.data) }),
      h('td', { class: 'num', text: e.hora_brt ? e.hora_brt + ' / ' + ac(e.hora_brt) : '—' }),
      h('td', { class: 'txt', text: e.evento }),
      h('td', null, e.peso ? h('span', { class: 'chip' + (e.peso === 'Alto' ? ' strong' : ''), text: e.peso }) : null))))));
}
function opsMiniTable(ops) {
  return simpleTable(['Hora', 'Ativo', 'Dir.', 'Setup', 'Pts', 'Líquido'],
    ops.map(o => [o.hora_entrada || '—', o.ativo, o.direcao === 'VENDA' ? '▼ Venda' : '▲ Compra', o.setup, nf(o.pontos, o.ativo === 'WDO' ? 1 : 0), money(o.liquido)]), [4, 5]);
}

/** Plano do dia em texto, com o botão «📈 Gráfico» dos cenários quando o dia tem (cenarios.js). Sem texto e sem cenários: nada. */
function planoBloco(titulo, dia, style) {
  const btn = dia && window.DTCenarios ? DTCenarios.botao(dia) : null;
  if (!dia || (!dia.plano && !btn)) return null;
  return h('div', { style: style || null }, h('div', { class: 'hd cen-hd' }, h('h3', { text: titulo }), btn), dia.plano ? md(dia.plano) : null);
}

function tabHoje() {
  const root = h('div');
  const nA = nowIn('America/Rio_Branco'), nB = nowIn('America/Sao_Paulo'), ms = marketStatus();
  const useDate = state.exemplo ? D.refDate : nA.date;
  const day = D.days.find(d => d.data === useDate), dia = day && day.dia;
  root.append(h('div', { class: 'banner' }, h('b', { text: dow(useDate) + ' ' + dmyFull(useDate) }),
    h('span', { class: 'muted', text: 'Agora ' + nA.time + ' AC · ' + nB.time + ' BRT' }), status(ms.kind, ms.label)));
  // viés + risco
  const cap = D.days.length ? D.days[D.days.length - 1].capFim : D.cfg.capital_inicial;
  const capIni = day ? day.capIni : cap, lim = capIni * D.cfg.stop_diario_pct / 100;
  const liq = day ? day.liquido : 0, used = Math.max(0, -liq), ratio = lim ? used / lim : 0, nOps = day ? day.ops.length : 0;
  let rk = 'good', rl = 'Dentro das regras';
  const metaDia = capIni * D.cfg.meta_diaria_pct / 100, feitoPos = day ? day.posIR : 0;
  if (ratio >= 1) { rk = 'crit'; rl = 'Limite de perda diário atingido: parar'; }
  else if (day && day.metaHit) { rk = 'good'; rl = 'Meta de ' + nf(D.cfg.meta_diaria_pct, 1) + '% batida · sem teto de ganho: extras só com setup favorável'; }
  else if (nOps >= D.cfg.max_ops_dia) { rk = 'warn'; rl = 'Máximo de ' + D.cfg.max_ops_dia + ' operações (extras só depois da meta)'; }
  else if (ratio >= 0.5) { rk = 'warn'; rl = 'Metade do stop diário usada'; }
  root.append(h('div', { class: 'grid g2' },
    h('section', { class: 'card' }, h('div', { class: 'hd' }, h('h2', { text: 'Viés do dia' }), ed(dia ? 'Editar dia' : 'Registrar dia', f => f.dia(dia || { data: useDate }))), h('div', { style: 'margin-top:8px' }, viesBox(dia)),
      planoBloco('Plano', dia, 'margin-top:10px'),
      dia && dia.resumo_pre ? h('div', null, h('h3', { text: 'Resumo da pré-abertura' }), md(dia.resumo_pre)) : null),
    h('section', { class: 'card' }, h('h2', { text: 'Risco do dia' }),
      h('p', { class: 'note', text: 'Capital ' + brl(cap) + ' · limite de perda diário ' + brl(lim) + ' (' + nf(D.cfg.stop_diario_pct, 1) + '%) · risco por operação ' + brl(capIni * D.cfg.risco_por_op_pct / 100) + ' (' + nf(D.cfg.risco_por_op_pct, 1) + '%)' }),
      h('div', { class: 'meter ' + rk, role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(Math.min(1, ratio) * 100), 'aria-label': 'Stop diário usado' }, h('i', { style: 'width:' + Math.min(100, ratio * 100) + '%' })),
      h('div', { class: 'out' },
        h('div', null, 'Resultado de hoje: ', money(liq)),
        h('div', null, 'Meta líquida do dia (após IR): ' + brl(metaDia) + ' (' + nf(D.cfg.meta_diaria_pct, 1) + '%) · feito ' + brl(feitoPos, true)),
        h('div', null, 'Operações: ' + nOps + ' de ' + D.cfg.max_ops_dia),
        h('div', null, status(rk, rl))))));
  // zonas + agenda
  const zf = zonasFor(dia);
  root.append(h('div', { class: 'grid g2' },
    h('section', { class: 'card' }, h('h2', { text: 'Zonas vigentes' }),
      h('p', { class: 'note', text: zf ? 'Marcadas no Profit' + (zf.data ? ' · atualizadas em ' + dmyFull(zf.data) : '') + '. Níveis aproximados. Verde ▲ topo, vermelho ▼ fundo; linha mais grossa = zona mais forte; tracejada = longo prazo.' : '' }),
      zf ? zonasTable(zf.z) : empty('Nenhuma zona cadastrada.')),
    h('section', { class: 'card' }, h('h2', { text: 'Agenda · próximos eventos' }), h('p', { class: 'note', text: 'Horários em Brasília (BRT) e Acre (AC).' }), agendaTable(useDate, 9))));
  // checklist + alertas/ops
  const items = D.cfg.checklist || ['Só opero setup registrado', 'Stop sempre enviado como ordem', 'Parar após 2 stops seguidos', 'Risco por operação dentro do limite'];
  const chk = h('div');
  items.forEach((t, i) => {
    const key = 'dt-chk-' + useDate + '-' + i;
    const inp = h('input', { type: 'checkbox', id: 'chk' + i });
    inp.checked = lsGet(key) === '1';
    inp.addEventListener('change', () => lsSet(key, inp.checked ? '1' : '0'));
    chk.append(h('label', { class: 'chk', for: 'chk' + i }, inp, h('span', { text: t })));
  });
  const al = D.alertas.filter(a => a.data === useDate);
  root.append(h('div', { class: 'grid g2' },
    h('section', { class: 'card' }, h('h2', { text: 'Checklist de disciplina' }), h('p', { class: 'note', text: 'Marque antes de abrir o pregão. Fica salvo só neste navegador.' }), chk),
    h('section', { class: 'card' }, h('div', { class: 'hd' }, h('h2', { text: 'Alertas e operações de hoje' }),
      h('div', { class: 'acts' }, ed('＋ Alerta', f => f.alerta({ data: useDate })), ed('＋ Operação', f => f.op({ data: useDate })))),
      al.length ? simpleTable(['Hora', 'Setup', 'Ativo', 'Nível', 'Executado'], al.map(a => [a.hora_brt || '—', a.setup, a.ativo, a.nivel, a.executado ? 'sim' : 'não'])) : h('p', { class: 'note', text: 'Nenhum alerta registrado hoje.' }),
      nOps ? h('div', { style: 'margin-top:10px' }, opsMiniTable(day.ops)) : h('p', { class: 'note', text: 'Nenhuma operação registrada hoje.' }))));
  return root;
}

function tabPre() {
  const list = D.dias.filter(d => d.vies || d.pre_texto || d.relatorio || d.resumo_pre).slice().reverse();
  if (!list.length) return h('div', null, h('div', { class: 'acts', style: 'margin-bottom:10px' }, ed('＋ Novo dia', f => f.dia(null))),
    empty(F() ? 'Nenhum relatório pré-abertura registrado ainda. Use «＋ Novo dia» para cadastrar o viés, o plano e as zonas do dia.' : 'Nenhum relatório pré-abertura registrado ainda. Ele chega às 06:45 (Acre) e é salvo aqui quando você pedir «registrar pré-abertura».'));
  if (!state.preDate || !list.some(d => d.data === state.preDate)) state.preDate = list[0].data;
  const cur = list.find(d => d.data === state.preDate);
  const lst = h('div', { class: 'list card', style: 'padding:6px' }, list.map(d => h('button', { type: 'button', 'aria-current': d.data === state.preDate ? 'true' : 'false', onclick: () => { state.preDate = d.data; render(); } },
    dow(d.data) + ' ' + dmy(d.data) + ' · ', d.vies ? (VIES_TXT[String(d.vies).toUpperCase()] || d.vies) : 'sem viés')));
  const det = h('section', { class: 'card' }, h('div', { class: 'hd' }, h('h2', { text: 'Pré-abertura · ' + dow(cur.data) + ' ' + dmyFull(cur.data) }),
    h('div', { class: 'acts' }, ed('Editar', f => f.dia(cur)), ed('＋ Novo dia', f => f.dia(null)))),
    h('div', { style: 'margin:10px 0' }, viesBox(cur)),
    cur.resultado_vies ? h('p', null, h('b', { text: 'Resultado do viés: ' }), cur.resultado_vies) : null,
    planoBloco('Plano do dia', cur),
    cur.pre_texto ? h('div', null, h('h3', { text: 'Relatório' }), md(cur.pre_texto)) : (cur.resumo_pre ? h('div', null, h('h3', { text: 'Resumo' }), md(cur.resumo_pre)) : null),
    cur.eventos && cur.eventos.length ? h('div', null, h('h3', { text: 'Eventos do dia' }), simpleTable(['BRT / AC', 'Evento', 'Peso'], cur.eventos.map(e => [e.hora_brt + ' / ' + ac(e.hora_brt), e.evento, e.peso || '']))) : null,
    cur.zonas && cur.zonas.length ? h('div', null, h('h3', { text: 'Zonas do dia' }), zonasTable(cur.zonas)) : null,
    cur.licao ? h('div', null, h('h3', { text: 'Lição do dia' }), md(cur.licao)) : null,
    cur.relatorio ? h('p', { class: 'note', style: 'margin-top:10px' }, 'Arquivo: ', h('a', { href: cur.relatorio, target: '_blank', rel: 'noopener', text: cur.relatorio })) : null);
  return h('div', { class: 'split' }, lst, det);
}

function lightbox(src) {
  const lb = h('div', { class: 'lb', role: 'dialog', 'aria-label': 'Print ampliado', tabindex: 0 }, h('img', { src: src, alt: 'Print ampliado' }));
  const close = () => { lb.remove(); document.removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape') close(); };
  lb.addEventListener('click', close); document.addEventListener('keydown', esc);
  document.body.append(lb); lb.focus();
}
function printsGallery(prints) {
  if (!prints || !prints.length) return h('p', { class: 'note', text: 'Sem prints neste registro.' });
  return h('div', { class: 'prints' }, prints.map(p => {
    const fig = h('figure');
    const img = h('img', { alt: p.legenda || 'print', loading: 'lazy' });
    let url = p.arquivo;
    img.addEventListener('error', () => { img.replaceWith(h('div', { class: 'miss', text: 'Arquivo não encontrado: ' + p.arquivo })); });
    img.addEventListener('click', () => lightbox(url));
    printSrc(p.arquivo).then(u => { url = u || p.arquivo; img.src = url; });
    fig.append(img, h('figcaption', { text: p.legenda || p.arquivo }));
    return fig;
  }));
}
/** Botão "🖼 n" da tabela do Diário: abre todos os prints da operação, grandes e um embaixo do outro (bom no celular). */
function btnPrints(o) {
  const n = (o.prints || []).length;
  if (!n) return h('span', { class: 'muted', text: '—', title: 'Sem prints' });
  return h('button', { class: 'btn sm', type: 'button', text: '🖼 ' + n, title: 'Ver os prints desta operação', 'aria-label': 'Ver ' + n + (n === 1 ? ' print' : ' prints') + ' desta operação',
    onclick: e => { e.stopPropagation(); galeriaPrints(o); } });
}
function galeriaPrints(o) {
  const box = h('div', { class: 'lb gal', role: 'dialog', 'aria-label': 'Prints da operação', tabindex: 0 });
  const close = () => { box.remove(); document.removeEventListener('keydown', esc); };
  const esc = e => { if (e.key === 'Escape' && !document.querySelector('.lb:not(.gal)')) close(); };
  const titulo = dow(o.data) + ' ' + dmy(o.data) + ' · ' + o.ativo + ' ' + (o.direcao === 'VENDA' ? 'venda' : 'compra') + (o.hora_entrada ? ' · ' + o.hora_entrada : '');
  const corpo = h('div', { class: 'gal-body' }, (o.prints || []).map(p => {
    const img = h('img', { alt: p.legenda || 'print', loading: 'lazy' });
    let url = p.arquivo;
    img.addEventListener('error', () => { img.replaceWith(h('div', { class: 'miss', text: 'Imagem não encontrada: ' + p.arquivo })); });
    img.addEventListener('click', () => lightbox(url));
    printSrc(p.arquivo).then(u => { url = u || p.arquivo; img.src = url; });
    return h('figure', null, img, p.legenda ? h('figcaption', { text: p.legenda }) : null);
  }));
  box.append(h('div', { class: 'gal-top' }, h('b', { text: 'Prints · ' + titulo }), h('button', { class: 'btn sm', type: 'button', text: 'Fechar ✕', onclick: close })), corpo);
  box.addEventListener('click', e => { if (e.target === box) close(); });
  document.addEventListener('keydown', esc);
  document.body.append(box); box.focus();
}
/** Endereço para mostrar um print: no modo exemplo é o caminho direto; no resto, o store resolve (URL assinada / blob local). */
function printSrc(arq) {
  if (state.exemplo || !window.DTStore) return Promise.resolve(arq);
  return DTStore.printUrl(arq).then(u => u || arq, () => arq);
}
/* ---- ligação com as fichas (forms.js) e com o banco (store.js) ---- */
function F() { return state.exemplo ? null : (window.DT && window.DT.F) || null; }
function ed(label, fn, cls) {
  const f = F();
  if (!f) return null;
  return h('button', { class: 'btn sm ed ' + (cls || ''), type: 'button', onclick: e => { e.stopPropagation(); fn(f); }, text: label });
}
function refresh() {
  RAW = (window.DTStore ? DTStore.raw() : null) || {};
  D = prepare(RAW);
}
/** Lista de textos (campo que pode vir como lista, texto solto ou vazio). */
function listaTxt(v) { return Array.isArray(v) ? v.map(String).filter(Boolean) : (v ? [String(v)] : []); }
function opDetail(o) {
  const a = D.cfg.ativos[o.ativo] || {};
  const chipsDe = (v, vazio) => v.length ? h('div', { class: 'chips' }, v.map(e => h('span', { class: 'chip', text: e }))) : vazio;
  const prevoo = listaTxt(o.checklist_prevoo), acertos = listaTxt(o.acertos), erros = listaTxt(o.erros), viol = listaTxt(o.violacoes);
  const kv = [
    ['Contrato', (a.contrato || '') + ' · ' + o.contratos + ' contrato(s)'],
    ['Horário (BRT / AC)', (o.hora_entrada || '—') + ' → ' + (o.hora_saida || '—') + '  /  ' + (o.hora_entrada ? ac(o.hora_entrada) : '—') + ' → ' + (o.hora_saida ? ac(o.hora_saida) : '—')],
    ['Alvos', (o.alvos || []).length ? o.alvos.join(' · ') : '—'],
    ['Movimentos do stop', (o.movimentos_stop || []).length ? o.movimentos_stop.join(' → ') : '—'],
    ['Resultado', 'bruto ' + brl(o.bruto) + ' − custos ' + brl(o.custos) + ' = líquido ' + brl(o.liquido, true) + (o.r != null ? '  (' + sgn(o.r, 2) + ' R)' : '')],
    ['Análise', o.analise ? h('div', { style: 'white-space:pre-wrap;overflow-wrap:anywhere', text: String(o.analise) }) : '—'],
    ['Pré-voo', prevoo.length ? h('ul', { style: 'margin:0;padding:0;list-style:none' }, prevoo.map(m => h('li', { style: /^\s*[✗✕×]/.test(m) ? 'color:var(--crit)' : '', text: m }))) : '—'],
    ['Motivos da entrada', (o.motivos_entrada || []).length ? h('ul', { style: 'margin:0;padding-left:18px' }, o.motivos_entrada.map(m => h('li', { text: m }))) : '—'],
    ['Motivo da saída', o.motivo_saida || '—'],
    ['Contexto HTF', o.contexto_htf || '—'],
    ['Estado emocional', o.estado_emocional != null ? o.estado_emocional + ' / 5' : '—'],
    ['Acertos', chipsDe(acertos, '—')],
    ['Erros', chipsDe(erros, 'nenhum')],
    ['Violações das regras', chipsDe(viol, '—')],
    ['Nota de execução', o.nota_execucao || '—'],
    ['Observações', o.obs || '—']
  ];
  return h('div', null, h('dl', { class: 'kv' }, kv.map(r => [h('dt', { text: r[0] }), h('dd', null, r[1])])), printsGallery(o.prints));
}
function tabDiario() {
  const ops = fOps().slice().reverse();
  const root = h('div');
  const card = h('section', { class: 'card' }, h('div', { class: 'hd' }, h('div', null, h('h2', { text: 'Diário de operações' }), h('p', { class: 'note', text: ops.length + ' operação(ões) no recorte. ' + (F() ? 'Clique em uma linha para abrir a ficha da operação (motivos, erros, prints) e editar.' : 'Clique em uma linha para ver motivos, erros e prints.') })),
    h('div', { class: 'acts' }, ed('＋ Nova operação', f => f.op(null)))));
  if (!ops.length) card.append(empty('Nenhuma operação registrada neste recorte. Use «Ver exemplo» no topo para ver como o diário fica preenchido.'));
  else {
    const tb = h('tbody');
    ops.forEach(o => {
      const open = state.openOp === o.id;
      const tr = h('tr', Object.assign({ class: 'click' + (open ? ' open' : ''), tabindex: 0 }, F() ? {} : { 'aria-expanded': String(open) }),
        h('td', { class: 'nw', text: dow(o.data) + ' ' + dmy(o.data) }), h('td', { class: 'nw' }, btnPrints(o)), h('td', { class: 'num', text: o.hora_entrada || '—' }), h('td', { class: 'nw', text: o.ativo }),
        h('td', { class: 'nw', text: o.direcao === 'VENDA' ? '▼ Venda' : '▲ Compra' }), h('td', null, h('span', { class: 'chip', text: o.setup })),
        h('td', { class: 'num', text: o.preco_entrada != null ? nf(o.preco_entrada, o.ativo === 'WDO' ? 1 : 0) : '—' }),
        h('td', { class: 'num', text: o.stop_inicial != null ? nf(o.stop_inicial, o.ativo === 'WDO' ? 1 : 0) : '—' }),
        h('td', { class: 'num', text: o.preco_saida != null ? nf(o.preco_saida, o.ativo === 'WDO' ? 1 : 0) : '—' }),
        h('td', { class: 'num', text: nf(o.pontos, o.ativo === 'WDO' ? 1 : 0) }), h('td', { class: 'num' }, money(o.liquido)),
        h('td', { class: 'num', text: o.r != null ? sgn(o.r, 2) : '—' }));
      const tog = () => { if (F()) { F().op(o); return; } state.openOp = open ? null : o.id; render(); };
      tr.addEventListener('click', tog); tr.addEventListener('keydown', e => { if (e.target !== tr) return; if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); tog(); } });
      tb.append(tr);
      if (open) tb.append(h('tr', null, h('td', { colspan: 12, style: 'background:var(--hover)' }, opDetail(o))));
    });
    card.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, ['Data', 'Prints', 'Hora', 'Ativo', 'Direção', 'Setup', 'Entrada', 'Stop', 'Saída', 'Pontos', 'Líquido', 'R'].map((x, i) => h('th', { class: [2, 6, 7, 8, 9, 10, 11].indexOf(i) >= 0 ? 'num' : '', text: x })))), tb)));
  }
  root.append(card);
  const al = D.alertas.filter(a => inP(a.data) && !a.executado && (state.ativo === 'todos' || a.ativo === state.ativo) && (state.setup === 'todos' || a.setup === state.setup)).slice().reverse();
  root.append(h('section', { class: 'card', style: 'margin-top:14px' },
    h('div', { class: 'hd' }, h('div', null, h('h2', { text: 'Setups alertados e não executados' }),
      h('p', { class: 'note', text: 'Também ensinam: veja o que teria acontecido e por que ficou de fora.' })),
      h('div', { class: 'acts' }, ed('＋ Alerta', f => f.alerta(null)))),
    al.length ? simpleTable(['Data', 'Hora (BRT)', 'Setup', 'Ativo', 'Resultado hipotético (pts)', 'Observação'].concat(F() ? [''] : []),
      al.map(a => [dmy(a.data), a.hora_brt || '—', a.setup, a.ativo, a.resultado_hipotetico_pontos != null ? sgn(a.resultado_hipotetico_pontos, 0) : '—', a.obs || ''].concat(F() ? [ed('Editar', f => f.alerta(a))] : [])), [4]) : h('p', { class: 'note', text: 'Nenhum no recorte.' })));
  const semOp = fDays().filter(d => !d.ops.length && d.dia).slice().reverse();
  root.append(h('section', { class: 'card', style: 'margin-top:14px' }, h('h2', { text: 'Dias sem operação' }),
    semOp.length ? simpleTable(['Data', 'Motivo'].concat(F() ? [''] : []), semOp.map(d => [dow(d.data) + ' ' + dmy(d.data), d.dia.sem_operacao_motivo || '—'].concat(F() ? [ed('Editar dia', f => f.dia(d.dia))] : []))) : h('p', { class: 'note', text: 'Nenhum registrado.' })));
  return root;
}

function tabSetups() {
  const ops = fOps(true), root = h('div'), minOps = D.cfg.criterios_real.min_ops_por_setup;
  root.append(h('p', { class: 'sub', style: 'margin:0 0 12px', text: 'Um setup só vira «oficial» com pelo menos ' + minOps + ' ocorrências registradas e expectância líquida positiva. Até lá, está em teste.' }));
  const grid = h('div', { class: 'grid g3' });
  const list = D.setups.concat(ops.some(o => o.setup === 'nenhum') ? [{ id: 'nenhum', nome: 'Operações sem setup', status: 'fora do plano', resumo: 'Entradas fora dos setups registrados.' }] : []);
  list.forEach(s => {
    const so = ops.filter(o => o.setup === s.id), st = stats(so, D.cfg.capital_inicial);
    const al = D.alertas.filter(a => a.setup === s.id && inP(a.data)), ex = al.filter(a => a.executado).length;
    const prog = Math.min(1, st.n / minOps);
    grid.append(h('section', { class: 'card' },
      h('div', { class: 'hd' }, h('div', null, h('h2', { text: s.id === 'nenhum' ? s.nome : s.id + ' · ' + s.nome }), h('span', { class: 'chip', text: String(s.status || 'em teste').replace('_', ' ') })),
        s.id !== 'nenhum' ? h('div', { class: 'acts' }, ed('Editar', f => f.setup(s))) : null),
      s.resumo ? h('p', { class: 'note', text: s.resumo }) : null,
      h('div', { class: 'meter', role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': minOps, 'aria-valuenow': st.n, 'aria-label': 'Ocorrências registradas' }, h('i', { style: 'width:' + prog * 100 + '%' })),
      h('p', { class: 'note', style: 'margin-top:4px', text: st.n + ' de ' + minOps + ' ocorrências' }),
      simpleTable(['Métrica', 'Valor'], [
        ['Taxa de acerto', pct(st.n ? st.wins / st.n * 100 : null)], ['Fator de lucro', st.pf == null ? '—' : st.pf === Infinity ? '∞' : nf(st.pf, 2)],
        ['Payoff', st.payoff == null ? '—' : nf(st.payoff, 2)], ['Expectância (R)', st.expR == null ? '—' : sgn(st.expR, 2) + ' R'],
        ['Resultado líquido', money(st.liquido)], ['Alertas / executados', al.length + ' / ' + ex]], [1])));
  });
  root.append(grid.children.length ? grid : empty('Nenhum setup cadastrado.'));
  if (F()) root.append(h('div', { class: 'acts', style: 'margin-top:12px' }, ed('＋ Novo setup', f => f.setup(null))));
  return root;
}

function tabStats() {
  const ops = fOps(), root = h('div'), cap0 = D.cfg.capital_inicial, st = stats(ops, cap0);
  root.append(h('div', { class: 'grid tiles' },
    tile('Resultado líquido', st.n ? money(st.liquido) : '—', st.n ? pct(st.liquido / cap0 * 100, 2) + ' do capital inicial' : 'sem operações'),
    tile('Operações', String(st.n), st.n ? st.wins + ' ganhos · ' + st.losses + ' perdas' : ''),
    tile('Taxa de acerto', pct(st.winRate), st.payoff != null ? 'payoff ' + nf(st.payoff, 2) : ''),
    tile('Fator de lucro', st.pf == null ? '—' : st.pf === Infinity ? '∞' : nf(st.pf, 2), 'meta ≥ ' + nf(D.cfg.criterios_real.fator_lucro, 1)),
    tile('Expectância', st.expR == null ? '—' : sgn(st.expR, 2) + ' R', st.exp != null ? brl(st.exp, true) + ' por operação' : ''),
    tile('Drawdown máx.', pct(st.ddPct), brl(st.dd) + ' · maior sequência de perdas: ' + st.maxLoss)));
  if (!st.n) { root.append(empty('Ainda não há operações neste recorte. Use «Ver exemplo» no topo para ver os gráficos preenchidos.')); }
  // curva
  const byDay = agg(ops, o => o.data), keys = Object.keys(byDay).sort();
  let cap = cap0; const pts = [{ label: 'início', full: 'Capital inicial', v: cap0 }];
  keys.forEach(k => { const dl = sum(byDay[k].map(o => o.liquido)); cap += dl; pts.push({ label: dmy(k), full: dow(k) + ' ' + dmyFull(k), v: cap, delta: dl }); });
  const dailyItems = keys.map(k => ({ label: dmy(k), full: dow(k) + ' ' + dmyFull(k), v: sum(byDay[k].map(o => o.liquido)), n: byDay[k].length }));
  root.append(h('div', { class: 'grid g2' },
    chartBox('Curva de capital', 'Capital ao fim de cada pregão (recorte selecionado). Linha de base = capital inicial.', (b, w) => drawEquity(b, w, st.n ? pts : [], cap0),
      () => simpleTable(['Data', 'Capital', 'Resultado do dia'], pts.map(p => [p.full, brl(p.v), p.delta != null ? brl(p.delta, true) : '—']), [1, 2])),
    chartBox('Resultado por pregão', 'Líquido (após custos). Barra para cima = ganho; para baixo = perda.', (b, w) => drawDailyBars(b, w, dailyItems),
      () => simpleTable(['Data', 'Operações', 'Líquido'], dailyItems.map(i => [i.full, String(i.n), brl(i.v, true)]), [1, 2]))));
  // por hora
  const byH = agg(ops.filter(o => o.hora_entrada), o => o.hora_entrada.slice(0, 2));
  const hourRows = Object.keys(byH).sort().map(k => { const g = byH[k], s2 = stats(g, cap0); return { label: k + 'h BRT', v: s2.liquido, text: nf(s2.liquido, 0), tip: [{ label: 'Líquido', value: brl(s2.liquido, true) }, { label: 'Operações', value: String(g.length) }, { label: 'Acerto', value: pct(s2.winRate, 0) }] }; });
  // erros
  const errM = {}; ops.forEach(o => (o.erros || []).forEach(e => { const x = errM[e] = errM[e] || { n: 0, perda: 0 }; x.n++; if (o.liquido < 0) x.perda += o.liquido; }));
  const errRows = Object.keys(errM).sort((a, b) => errM[b].n - errM[a].n).map(k => ({ label: k, v: errM[k].n, text: String(errM[k].n), color: 'var(--violet)', tip: [{ label: 'Ocorrências', value: String(errM[k].n) }, { label: 'Perda associada', value: brl(errM[k].perda, true) }] }));
  // por setup
  const bySetup = agg(ops, o => o.setup);
  const setupRows = Object.keys(bySetup).sort().map(k => { const g = bySetup[k], s2 = stats(g, cap0), v = s2.expR != null ? s2.expR : 0; return { label: k + ' (n=' + g.length + ')', v: v, text: sgn(v, 2) + ' R', tip: [{ label: 'Expectância', value: sgn(v, 2) + ' R' }, { label: 'Resultado líquido', value: brl(s2.liquido, true) }, { label: 'Acerto', value: pct(s2.winRate, 0) }] }; });
  root.append(h('div', { class: 'grid g3' },
    chartBox('Resultado por horário de entrada', 'Soma do líquido por hora (BRT). Hipóteses de janela só valem com amostra.', (b, w) => drawHBars(b, w, hourRows, { labelW: 70, aria: 'Resultado por horário' }), () => simpleTable(['Hora', 'Líquido'], hourRows.map(r => [r.label, brl(r.v, true)]), [1])),
    chartBox('Expectância por setup', 'Média em múltiplos de risco (R) por operação.', (b, w) => drawHBars(b, w, setupRows, { labelW: 96, aria: 'Expectância por setup' }), () => simpleTable(['Setup', 'Expectância (R)'], setupRows.map(r => [r.label, r.text]), [1])),
    chartBox('Erros mais frequentes', 'Quantas vezes cada erro apareceu.', (b, w) => drawHBars(b, w, errRows, { labelW: 130, aria: 'Erros mais frequentes', empty: 'Nenhum erro registrado no recorte.' }), () => simpleTable(['Erro', 'Ocorrências'], errRows.map(r => [r.label, r.text]), [1]))));
  root.append(calendarCard());
  return root;
}
function calendarCard() {
  const ref = state.calMonth || D.refDate.slice(0, 7);
  const y = +ref.slice(0, 4), m = +ref.slice(5, 7) - 1;
  const first = new Date(y, m, 1, 12), last = new Date(y, m + 1, 0, 12);
  const map = {}; D.days.forEach(d => { map[d.data] = d; });
  const maxAbs = Math.max.apply(null, [1].concat(D.days.filter(d => d.data.slice(0, 7) === ref).map(d => Math.abs(d.liquido))));
  const cal = h('div', { class: 'cal' }, ['seg', 'ter', 'qua', 'qui', 'sex'].map(x => h('div', { class: 'h', text: x })));
  let startOff = (first.getDay() + 6) % 7; // seg=0
  if (startOff > 4) startOff = 0;
  for (let i = 0; i < startOff; i++) cal.append(h('div'));
  for (let d = 1; d <= last.getDate(); d++) {
    const dt = new Date(y, m, d, 12), wd = dt.getDay();
    if (wd === 0 || wd === 6) continue;
    const key = iso(dt), rec = map[key], hol = (D.cfg.feriados || []).indexOf(key) >= 0;
    const c = h('div', { class: 'c' + (hol ? ' off' : ''), tabindex: rec && rec.ops.length ? 0 : null }, h('span', { text: String(d) }));
    if (hol) c.append(h('b', { class: 'muted', text: 'B3 fechada' }));
    else if (rec && rec.ops.length) {
      const k = Math.min(60, 12 + Math.abs(rec.liquido) / maxAbs * 48);
      c.style.background = 'color-mix(in oklab, ' + (rec.liquido >= 0 ? 'var(--pos)' : 'var(--neg)') + ' ' + k + '%, var(--neutral))';
      c.append(h('b', { text: (rec.liquido >= 0 ? '▲ ' : '▼ ') + nf(Math.abs(rec.liquido), 0) }));
      const rows = [{ label: 'Líquido', value: brl(rec.liquido, true) }, { label: 'Operações', value: String(rec.ops.length) }];
      if (rec.dia && rec.dia.vies) rows.push({ label: 'Viés', value: rec.dia.vies + (rec.dia.resultado_vies ? ' · ' + rec.dia.resultado_vies : '') });
      c.addEventListener('pointermove', e => showTip(e.clientX, e.clientY, dow(key) + ' ' + dmyFull(key), rows));
      c.addEventListener('pointerleave', hideTip); c.addEventListener('focus', () => tipAtEl(c, dow(key) + ' ' + dmyFull(key), rows)); c.addEventListener('blur', hideTip);
    } else if (rec && rec.dia) c.append(h('b', { class: 'muted', text: 'sem op.' }));
    cal.append(c);
  }
  const go = n => { const dd = new Date(y, m + n, 1, 12); state.calMonth = dd.getFullYear() + '-' + String(dd.getMonth() + 1).padStart(2, '0'); render(); };
  return h('section', { class: 'card' }, h('div', { class: 'hd' }, h('div', null, h('h2', { text: 'Calendário de resultados · ' + MONTHS[m] + ' ' + y }), h('p', { class: 'note', text: 'Cada dia mostra o líquido (▲ ganho, ▼ perda). Cor mais forte = resultado maior em módulo.' })),
    h('div', { class: 'tools', style: 'display:flex;gap:6px' }, h('button', { class: 'btn sm', type: 'button', onclick: () => go(-1), 'aria-label': 'Mês anterior', text: '‹' }), h('button', { class: 'btn sm', type: 'button', onclick: () => go(1), 'aria-label': 'Próximo mês', text: '›' }))), cal);
}
function tabGer() {
  const root = h('div'), cfg = D.cfg, cap0 = cfg.capital_inicial;
  const days = D.days.filter(d => inP(d.data));
  const months = Array.from(new Set(D.days.map(d => d.data.slice(0, 7)))).sort();
  const mKey = (state.gerMonth && months.indexOf(state.gerMonth) >= 0) ? state.gerMonth : (months.length ? months[months.length - 1] : D.refDate.slice(0, 7));
  const capNow = D.days.length ? D.days[D.days.length - 1].capFim : cap0;
  // parâmetros
  const A = cfg.ativos;
  root.append(h('section', { class: 'card', style: 'margin-bottom:14px' }, h('h2', { text: 'Parâmetros de risco' }),
    h('p', { class: 'note', text: 'Valores de partida (editáveis em data/diario.js). Servem para a demo e, se aprovada, para o início da conta real.' }),
    h('div', { class: 'grid tiles', style: 'margin:0' },
      tile('Capital inicial', brl(cap0), 'atual: ' + brl(capNow) + ' · reinvestido ' + cfg.reinvestir_meses + ' meses, sem retiradas'),
      tile('Meta diária líquida', nf(cfg.meta_diaria_pct, 1) + '%', brl(capNow * cfg.meta_diaria_pct / 100) + ' · após corretagem, taxas, IR e IRRF'),
      tile('Limite de perda diário', nf(cfg.stop_diario_pct, 1) + '%', brl(capNow * cfg.stop_diario_pct / 100) + ' · atingiu, para o dia'),
      tile('Stop mensal', nf(cfg.stop_mensal_pct, 1) + '%', brl(capNow * cfg.stop_mensal_pct / 100) + ' · voltar à demo'),
      tile('Risco por operação', nf(cfg.risco_por_op_pct, 1) + '%', brl(capNow * cfg.risco_por_op_pct / 100) + ' (1 R)'),
      tile('Máx. operações/dia', String(cfg.max_ops_dia), 'sem teto de ganho · extras só após a meta, com setup favorável'),
      tile('Custo por contrato', brl(A.WIN.custo_contrato) + ' / ' + brl(A.WDO.custo_contrato), 'WIN / WDO · ponto ' + brl(A.WIN.ponto) + ' / ' + brl(A.WDO.ponto)))));
  // o que a meta exige
  const irfr = cfg.ir_pct / 100, metaLiq = capNow * cfg.meta_diaria_pct / 100, brutoNec = metaLiq / (1 - irfr), r1 = capNow * cfg.risco_por_op_pct / 100;
  const reqRows = [];
  [['WIN', [1, 2, 5, 10]], ['WDO', [1, 2]]].forEach(g => g[1].forEach(n => {
    const a = A[g[0]], custoDia = (a.custo_contrato || 0) * n * cfg.max_ops_dia, ptsDia = (brutoNec + custoDia) / (a.ponto * n), stopPts = (r1 - (a.custo_contrato || 0) * n) / (a.ponto * n);
    reqRows.push([g[0], String(n), nf(ptsDia, g[0] === 'WDO' ? 1 : 0) + ' pts', stopPts > 0 ? nf(stopPts, g[0] === 'WDO' ? 1 : 0) + ' pts' : 'não cabe']);
  }));
  root.append(h('section', { class: 'card', style: 'margin-bottom:14px' }, h('h2', { text: 'O que a meta diária exige' }),
    h('p', { class: 'note', text: 'Meta líquida ' + brl(metaLiq) + '/dia (' + nf(cfg.meta_diaria_pct, 1) + '% de ' + brl(capNow) + '). Com IR de ' + nf(cfg.ir_pct, 0) + '% sobre o ganho (o IRRF de ' + nf(cfg.irrf_pct, 0) + '% é antecipação do IR, não custo extra), o bruto após custos precisa ser ' + brl(brutoNec) + ' = ' + nf(brutoNec / r1, 1) + ' R por dia (1 R = ' + brl(r1) + '). Pontos por dia já somam ' + cfg.max_ops_dia + ' operações de custo.' }),
    simpleTable(['Ativo', 'Contratos', 'Pontos/dia necessários (bruto)', 'Stop que cabe em 1 R'], reqRows, [1, 2, 3])));
  // mês
  const sel = h('select', { 'aria-label': 'Mês', onchange: e => { state.gerMonth = e.target.value; render(); } }, (months.length ? months : [mKey]).map(k => h('option', { value: k, selected: k === mKey, text: MONTHS[+k.slice(5) - 1] + ' ' + k.slice(0, 4) })));
  const md2 = D.days.filter(d => d.data.slice(0, 7) === mKey);
  const mOps = [].concat.apply([], md2.map(d => d.ops));
  const capIniM = md2.length ? md2[0].capIni : cap0;
  const sm = stats(mOps, capIniM);
  const lossM = sm.liquido < 0 ? -sm.liquido / capIniM * 100 : 0;
  const irrf = cfg.irrf_pct / 100 * sum(md2.map(d => Math.max(0, d.liquido))), ir = cfg.ir_pct / 100 * Math.max(0, sm.liquido), darf = Math.max(0, ir - irrf);
  const stopM = lossM >= cfg.stop_mensal_pct;
  root.append(h('section', { class: 'card', style: 'margin-bottom:14px' },
    h('div', { class: 'hd' }, h('div', null, h('h2', { text: 'Relatório mensal' }), h('p', { class: 'note', text: 'Um pregão por linha. Capital sequencial a partir do capital inicial.' })), sel),
    md2.length ? h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, ['Data', 'Capital inicial', 'Ops', 'Pts WIN', 'Pts WDO', 'Bruto', 'Custos', 'Líquido', '% capital', 'Capital final', 'Meta ' + nf(cfg.meta_diaria_pct, 1) + '%', 'Limite de perda', 'Regras', 'Obs.'].map((x, i) => h('th', { class: i > 0 && i < 10 ? 'num' : '', text: x })))),
      h('tbody', null, md2.map(d => h('tr', null,
        h('td', { text: dow(d.data) + ' ' + dmy(d.data) }), h('td', { class: 'num', text: brl(d.capIni) }), h('td', { class: 'num' }, d.extras > 0 ? status(d.extrasOk ? 'good' : 'crit', d.ops.length + ' (+' + d.extras + ')') : String(d.ops.length)),
        h('td', { class: 'num', text: d.ops.length ? nf(d.ptsWIN, 0) : '—' }), h('td', { class: 'num', text: d.ops.length ? nf(d.ptsWDO, 1) : '—' }),
        h('td', { class: 'num', text: d.ops.length ? brl(d.bruto) : '—' }), h('td', { class: 'num', text: d.ops.length ? brl(d.custos) : '—' }),
        h('td', { class: 'num' }, d.ops.length ? money(d.liquido) : '—'), h('td', { class: 'num', text: d.ops.length ? sgn(d.pct, 2) + '%' : '—' }), h('td', { class: 'num', text: brl(d.capFim) }),
        h('td', null, !d.ops.length ? h('span', { class: 'muted', text: '—' }) : d.metaHit ? status('good', 'batida') : status('warn', sgn(d.posIR / d.capIni * 100, 1) + '%')),
        h('td', null, !d.ops.length ? h('span', { class: 'muted', text: '—' }) : d.violou ? status('crit', 'violou') : d.stopHit ? status('warn', 'atingido') : status('good', 'ok')),
        h('td', null, d.seguiu == null ? h('span', { class: 'muted', text: '—' }) : d.seguiu ? status('good', 'sim') : status('crit', 'não')),
        h('td', { class: 'txt', text: (d.dia && d.dia.notas) || '' })))))) : empty('Sem pregões neste mês ainda.'),
    h('div', { class: 'grid tiles', style: 'margin:14px 0 0' },
      tile('Lucro líquido do mês', mOps.length ? money(sm.liquido) : '—', mOps.length ? pct(sm.liquido / capIniM * 100, 2) + ' do capital do mês' : ''),
      tile('Acerto · payoff', mOps.length ? pct(sm.winRate, 0) + ' · ' + (sm.payoff == null ? '—' : nf(sm.payoff, 2)) : '—', mOps.length ? sm.wins + ' ganhos · ' + sm.losses + ' perdas' : ''),
      tile('Fator de lucro', sm.pf == null ? '—' : sm.pf === Infinity ? '∞' : nf(sm.pf, 2), sm.expR != null ? 'expectância ' + sgn(sm.expR, 2) + ' R' : ''),
      tile('Drawdown máx.', mOps.length ? pct(sm.ddPct) : '—', 'sequência de perdas: ' + sm.maxLoss),
      tile('Dias no limite de perda', String(md2.filter(d => d.stopHit).length), md2.filter(d => d.violou).length + ' violação(ões)'),
      tile('Dias com meta batida', mOps.length ? md2.filter(d => d.metaHit).length + ' de ' + md2.filter(d => d.ops.length).length : '—', 'meta líquida de ' + nf(cfg.meta_diaria_pct, 1) + '% ao dia'),
      tile('Líquido pós-IR (est.)', mOps.length ? money(sm.liquido > 0 ? sm.liquido - ir : sm.liquido) : '—', 'após custos e IR de ' + nf(cfg.ir_pct, 0) + '%'),
      tile('Aderência', mOps.length ? pct(sm.seguiu, 0) : '—', 'meta ≥ ' + cfg.criterios_real.aderencia_pct + '%'),
      tile('Custos do mês', brl(sum(mOps.map(o => o.custos))), 'corretagem + taxas'),
      tile('IR estimado (day trade)', mOps.length ? brl(darf) : '—', 'simplificado: 20% do líquido − IRRF ' + brl(irrf) + '; sem compensar meses anteriores')),
    h('div', { class: 'out' }, mOps.length ? (stopM ? status('crit', 'Stop mensal de ' + nf(cfg.stop_mensal_pct, 1) + '% atingido: voltar à demo e revisar') : status('good', 'Stop mensal respeitado (perda ' + nf(lossM, 1) + '% de ' + nf(cfg.stop_mensal_pct, 1) + '%)')) : null)));
  // curva
  const pts = [{ label: 'início', full: 'Capital inicial', v: cap0 }];
  days.filter(d => d.ops.length).forEach(d => pts.push({ label: dmy(d.data), full: dow(d.data) + ' ' + dmyFull(d.data), v: d.capFim, delta: d.liquido }));
  const hasOps = pts.length > 1;
  root.append(h('div', { class: 'grid g2' },
    chartBox('Curva de capital', 'Todos os ativos e setups (esta aba ignora esses dois filtros).', (b, w) => drawEquity(b, w, hasOps ? pts : [], cap0), () => simpleTable(['Data', 'Capital', 'Resultado do dia'], pts.map(p => [p.full, brl(p.v), p.delta != null ? brl(p.delta, true) : '—']), [1, 2])),
    calcCard(capNow)));
  // projeção com reinvestimento
  const dm = cfg.dias_uteis_mes || 21, meses = [1, 2, 3, 6, 12], rates = [cfg.meta_diaria_pct, 1, 0.5, 0.25].filter((r, i, arr) => arr.indexOf(r) === i);
  const big = v => v >= 1e9 ? 'R$ ' + nf(v / 1e9, 1) + ' bi' : v >= 1e6 ? 'R$ ' + nf(v / 1e6, 1) + ' mi' : brl(v);
  root.append(h('section', { class: 'card', style: 'margin-bottom:14px' }, h('h2', { text: 'Projeção com reinvestimento (não é promessa)' }),
    h('p', { class: 'note', text: 'Capital atual ' + brl(capNow) + ', resultado líquido diário constante × ' + dm + ' pregões por mês, todo o capital reaproveitado e sem retiradas durante ' + cfg.reinvestir_meses + ' meses. A primeira linha é a meta do projeto em números: mostra o que ela exige, não o que se espera. Na prática, margem, liquidez e tamanho do contrato limitam o crescimento muito antes.' }),
    simpleTable(['Líquido por dia'].concat(meses.map(n => 'Mês ' + n)), rates.map(r => [nf(r, r % 1 ? 2 : 1).replace(',0', '') + '%' + (r === cfg.meta_diaria_pct ? ' (meta)' : '')].concat(meses.map(n => big(capNow * Math.pow(1 + r / 100, dm * n))))), [1, 2, 3, 4, 5])));
  // critérios
  const cr = criterios();
  root.append(h('section', { class: 'card' }, h('h2', { text: 'Critérios para abrir a conta real' }),
    h('p', { class: 'note', text: 'Todos precisam estar ✓ ao fim da demo. Se não estiverem, adiar a conta real é um bom resultado, não um fracasso.' }),
    h('div', { class: 'scroll' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, h('th', { text: 'Critério' }), h('th', { text: 'Meta' }), h('th', { text: 'Atual' }), h('th', { text: 'Situação' }))),
      h('tbody', null, cr.map(c => h('tr', null, h('td', { text: c.t }), h('td', { text: c.meta }), h('td', { text: c.atual }), h('td', null, c.st === 'idle' ? status('idle', 'sem dados') : c.ok ? status('good', 'atendido') : status('warn', 'em andamento')))))))));
  return root;
}
function calcCard(capNow) {
  const cfg = D.cfg, out = h('div', { class: 'out', 'aria-live': 'polite' });
  const selA = h('select', { id: 'c-ativo' }, h('option', { value: 'WIN', text: 'WIN' }), h('option', { value: 'WDO', text: 'WDO' }));
  const inE = h('input', { type: 'number', id: 'c-ent', value: '169000', step: 'any', inputmode: 'decimal' });
  const inS = h('input', { type: 'number', id: 'c-stop', value: '168850', step: 'any', inputmode: 'decimal' });
  const inQ = h('input', { type: 'number', id: 'c-q', value: '1', min: '1', step: '1', inputmode: 'numeric' });
  function calc() {
    const a = cfg.ativos[selA.value], ent = parseFloat(inE.value), stp = parseFloat(inS.value), q = Math.max(1, parseInt(inQ.value, 10) || 1);
    out.textContent = '';
    if (!isFinite(ent) || !isFinite(stp) || ent === stp) { out.append(h('div', { class: 'muted', text: 'Informe entrada e stop diferentes.' })); return; }
    const pts = Math.abs(ent - stp), perC = pts * a.ponto + a.custo_contrato, risco = perC * q, lim = capNow * cfg.risco_por_op_pct / 100;
    const maxC = Math.floor(lim / perC);
    let k = 'good', l = 'Dentro do limite de risco';
    if (risco > lim * 1.5) { k = 'crit'; l = 'Acima do limite: reduza contratos ou não opere'; } else if (risco > lim) { k = 'warn'; l = 'Um pouco acima do limite'; }
    out.append(
      h('div', null, 'Stop: ', h('b', { text: nf(pts, selA.value === 'WDO' ? 1 : 0) + ' pontos' }), ' · risco ', h('b', { text: brl(risco) }), ' (' + nf(risco / capNow * 100, 2) + '% do capital)'),
      h('div', null, 'Limite por operação: ' + brl(lim) + ' (' + nf(cfg.risco_por_op_pct, 1) + '%)'),
      h('div', null, maxC >= 1 ? 'Contratos máximos dentro do limite: ' + maxC : 'Com 1 contrato o risco já passa do limite: o stop lógico não cabe, então não opera.'),
      h('div', null, 'Alvo de 2R: ' + nf(pts * 2, selA.value === 'WDO' ? 1 : 0) + ' pontos → ' + brl(pts * 2 * a.ponto * q - a.custo_contrato * q, true) + ' líquido'),
      h('div', null, status(k, l)));
  }
  [selA, inE, inS, inQ].forEach(el => el.addEventListener('input', calc));
  selA.addEventListener('change', () => { if (selA.value === 'WDO') { inE.value = '5500'; inS.value = '5497'; } else { inE.value = '169000'; inS.value = '168850'; } calc(); });
  calc();
  return h('section', { class: 'card' }, h('h2', { text: 'Calculadora de posição' }), h('p', { class: 'note', text: 'O stop vem da estrutura; o tamanho vem do stop. Se não cabe, não opera.' }),
    h('div', { class: 'calc' }, h('label', null, 'Ativo', selA), h('label', null, 'Entrada', inE), h('label', null, 'Stop', inS), h('label', null, 'Contratos', inQ)), out);
}

const GLOSSARIO = [
  ['Swing high / low', 'Topo ou fundo local: vela cuja máxima (mínima) supera as 2–3 velas de cada lado. Base da leitura de estrutura.'],
  ['BOS (Break of Structure)', 'Fechamento além do último swing a favor da tendência. Só o pavio além do swing é sweep, não BOS.'],
  ['CHoCH / MSS', 'Primeiro fechamento além do último swing contra a tendência: sinal de possível mudança de caráter.'],
  ['Liquidez (BSL / SSL)', 'Ordens acumuladas acima de topos (buy-side) e abaixo de fundos (sell-side). O preço tende a buscá-las.'],
  ['EQH / EQL, PDH / PDL, PWH / PWL', 'Topos e fundos iguais; máxima/mínima do dia anterior; máxima/mínima da semana anterior.'],
  ['Sweep de liquidez', 'Pavio além de uma liquidez e fechamento de volta dentro em 1–3 velas.'],
  ['Inducement', 'Movimento que atrai participantes para o lado errado antes da ação principal.'],
  ['Displacement', 'Movimento impulsivo (corpo grande, pouco pavio), geralmente deixando FVG.'],
  ['Order Block (OB)', 'Última vela contrária antes do displacement que quebrou a estrutura. Zona de possível reação.'],
  ['FVG / Imbalance', 'Três velas em que a máxima da 1ª fica abaixo da mínima da 3ª (alta), ou o inverso. O 50% do intervalo costuma reagir.'],
  ['Breaker', 'Order block que falhou e foi rompido; passa a agir como zona do outro lado.'],
  ['Premium / Discount', 'Acima / abaixo de 50% do range relevante. Compras buscam discount; vendas, premium.'],
  ['Mitigação', 'Retorno do preço a uma zona (OB/FVG) para equilibrar ordens. A zona é considerada mitigada quando o preço fecha através dela.'],
  ['Top-down', 'Diário/60min definem viés e zonas; 15min a estrutura; 5min a execução.']
];
/* só http(s): conteúdo compartilhado entre contas não pode trazer "javascript:" etc. */
function safeUrl(u) {
  try {
    const x = new URL(String(u || '').trim());
    return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : '';
  } catch (e) { return ''; }
}
function extLink(href, text) {
  const ok = safeUrl(href);
  return ok ? h('a', { class: 'ext', href: ok, target: '_blank', rel: 'noopener noreferrer', text: text }) : h('span', { text: text });
}
function toast(msg, kind) {
  let box = $('#toasts');
  if (!box) { box = h('div', { id: 'toasts', class: 'toasts', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: 'toast ' + (kind || ''), role: kind === 'err' ? 'alert' : 'status', text: msg });
  box.append(t);
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, kind === 'err' ? 7000 : 3800);
  return t;
}
function videoRow(v) {
  return h('li', { class: 'vid' }, extLink(v.url, v.titulo),
    h('div', { class: 'sub' }, [v.canal, v.foco].filter(Boolean).join(' · ')),
    v.conferido === false ? h('div', { class: 'sub' }, h('span', { class: 'chip warn', text: 'link não conferido' }), ' ', v.obs || '') : (v.obs ? h('div', { class: 'sub', text: v.obs }) : null));
}
function cursoCard(C) {
  const done = D.estudos.filter(e => e.status === 'concluida').length;
  return h('section', { class: 'card' },
    h('div', { class: 'hd', style: 'flex-wrap:wrap' }, h('div', { style: 'flex:1 1 260px;min-width:0' }, h('h2', { text: C.nome || 'Curso SMC' }), h('p', { class: 'note', text: C.descricao || '' })),
      h('div', { class: 'acts' }, h('span', { class: 'chip strong', text: done + ' de ' + D.estudos.length + ' semanas concluídas' }), ed('Editar curso', f => f.curso()))),
    C.material ? h('p', { class: 'sub' }, h('b', { text: 'Material: ' }), (C.material.titulo || '') + ' · ' + (C.material.autor || '') + (C.material.paginas ? ' · ' + C.material.paginas + ' págs.' : '') + (C.material.nota ? ' ' + C.material.nota : '')) : null,
    (C.metodo || []).length ? [h('h3', { text: 'Ciclo de cada semana' }), h('ul', { class: 'steps' }, C.metodo.map(m => h('li', null, h('b', { text: m[0] }), m[1])))] : null,
    (C.regras || []).length ? [h('h3', { text: 'Regras do curso' }), h('ul', { class: 'notes' }, C.regras.map(r => h('li', { text: r })))] : null,
    (C.avisos || []).length ? h('details', { class: 'gl' }, h('summary', { text: 'Avisos sobre a apostila e os vídeos (' + C.avisos.length + ')' }), h('ul', { class: 'notes' }, C.avisos.map(a => h('li', { text: a })))) : null,
    (C.series || []).length ? h('details', { class: 'gl' }, h('summary', { text: 'Séries completas para consulta (' + C.series.length + ')' }), h('ul', { class: 'vids', style: 'margin-top:8px' }, C.series.map(videoRow))) : null);
}
function weekBlock(e) {
  const icon = s => s === 'concluida' ? '✓' : s === 'em_andamento' ? '▶' : '';
  const sttxt = s => s === 'concluida' ? 'concluída' : s === 'em_andamento' ? 'em andamento' : 'pendente';
  const vids = e.videos || [];
  const body = h('div', { class: 'body' });
  if (e.regra_apostila) body.append(h('p', { class: 'rule' }, h('b', { text: 'Da apostila: ' }), e.regra_apostila));
  if ((e.apostila || []).length) body.append(h('h4', { text: 'Ler na apostila' }), h('div', { class: 'pg' }, e.apostila.map(a => [h('span', { class: 'chip strong', text: 'p. ' + a.pag }), h('span', { text: a.cap })])));
  if ((e.conceitos || []).length) body.append(h('h4', { text: 'Conceitos' }), h('div', { class: 'chips' }, e.conceitos.map(c => h('span', { class: 'chip', text: c }))));
  if (vids.length) body.append(h('h4', { text: 'Vídeos de reforço' }), h('ul', { class: 'vids' }, vids.map(videoRow)));
  if (e.exercicio) body.append(h('h4', { text: 'Exercício no Profit' }), h('div', { text: e.exercicio }));
  if (e.checkpoint) body.append(h('h4', { text: 'Checkpoint (responda antes de avançar)' }), h('div', { text: e.checkpoint }));
  if (e.nota || e.notas) body.append(h('p', { class: 'sub', style: 'margin-top:10px', text: e.nota || e.notas }));
  if (F()) body.append(h('div', { class: 'acts', style: 'margin-top:10px' }, ed('Editar semana', f => f.estudo(e))));
  const sub = [e.periodo, vids.length ? vids.length + (vids.length === 1 ? ' vídeo' : ' vídeos') : null].filter(Boolean).join(' · ');
  return h('details', { class: 'wk' + (e.status === 'concluida' ? ' done' : e.status === 'em_andamento' ? ' doing' : ''), open: e.status === 'em_andamento' },
    h('summary', null, h('div', { class: 'n', text: icon(e.status) || String(e.semana) }),
      h('div', null, h('div', null, h('b', { text: e.tema }), ' ', h('span', { class: 'chip', text: sttxt(e.status) })), h('div', { class: 'sub', text: sub }))),
    body);
}
function tabEstudos() {
  const root = h('div');
  if (D.curso && Object.keys(D.curso).length) root.append(cursoCard(D.curso));
  else if (F()) root.append(h('div', { class: 'acts', style: 'margin-bottom:12px' }, ed('＋ Cadastrar o curso', f => f.curso())));
  root.append(h('section', { class: 'card' },
    h('div', { class: 'hd' }, h('h2', { text: 'Trilha de estudos SMC' }), F() ? h('div', { class: 'acts' }, ed('＋ Semana', f => f.estudo(null))) : null),
    h('p', { class: 'note', text: 'Uma semana por tema. Abra a semana para ver páginas, vídeos, exercício e checkpoint.' }),
    D.estudos.length ? D.estudos.map(weekBlock) : empty('Trilha não cadastrada.')));
  const licHead = ['Data', 'Lição', 'Casos', 'Status'].concat(F() ? [''] : []);
  root.append(h('section', { class: 'card' },
    h('div', { class: 'hd' }, h('h2', { text: 'Lições (memória técnica)' }), F() ? h('div', { class: 'acts' }, ed('＋ Lição', f => f.licao(null))) : null),
    h('p', { class: 'note', text: 'Hipótese: menos de 10 casos. Confirmada: 10 ou mais.' }),
    D.licoes.length ? simpleTable(licHead, D.licoes.slice().reverse().map(l => [dmy(l.data), l.texto, String(l.evidencia_n == null ? '—' : l.evidencia_n), l.status || 'hipótese'].concat(F() ? [ed('Editar', f => f.licao(l))] : [])), [2]) : empty('Nenhuma lição registrada ainda. Elas surgem da revisão dos erros e acertos.')));
  root.append(h('section', { class: 'card' }, h('h2', { text: 'Glossário SMC' }), GLOSSARIO.map(g => h('details', { class: 'gl' }, h('summary', { text: g[0] }), h('p', { text: g[1] })))));
  return root;
}
/* ---- aba Vídeos: pastas ----
   A pasta «Tutorial de instalação da skill» vem com o app: aparece para todas as contas (os arquivos ficam em web/videos/tutorial-skill/).
   Vídeos da pessoa que tenham o campo «Pasta» preenchido também são agrupados em pastas; os demais ficam soltos. */
const PASTA_TUTORIAL = 'Tutorial de instalação da skill';
const VIDEOS_TUTORIAL = [
  { titulo: 'Tutorial completo', dur: '11:35', arq: '00-tutorial-completo', resumo: 'Do zero ao diário preenchido: instalar a skill (pelo Claude ou na mão), criar a sua chave e pedir ao Claude para fechar o dia. Se preferir, veja por capítulos abaixo.' },
  { titulo: '1 · Introdução', dur: '1:17', arq: '01-introducao', resumo: 'O que são a skill e a chave, e o que você precisa ter antes de começar.' },
  { titulo: '2 · Instalar pelo Claude (opção mais prática)', dur: '3:02', arq: '02-instalar-pelo-claude', resumo: 'Copie o texto pronto desta pasta, cole no Claude (aba Code) e aprove os pedidos de permissão um a um: ele instala o Node.js, o Python, o pandas, o matplotlib e a skill.' },
  { titulo: '3 · Instalar a skill manualmente', dur: '2:03', arq: '03-instalar-a-skill', resumo: 'O caminho passo a passo, sem o Claude: Node.js e Python, extrair o zip, copiar a pasta para .claude\\skills e mostrar o arquivo oculto .env.local.' },
  { titulo: '4 · Criar a sua chave', dur: '2:06', arq: '04-criar-a-chave', resumo: 'Conferir os números em Config, aceitar a disciplina, criar a chave no site e colar no .env.local. Vale para os dois caminhos de instalação.' },
  { titulo: '5 · Usar no dia a dia', dur: '3:06', arq: '05-usar-no-dia-a-dia', resumo: 'Testar a conta, preparar o Profit, pedir «registre as operações do dia» e ler o resultado no Diário (prints, pré-voo e análise).' }
].map(v => ({ titulo: v.titulo, resumo: v.resumo, periodo: 'Duração ' + v.dur, arquivo: 'videos/tutorial-skill/' + v.arq + '.mp4', poster: 'videos/tutorial-skill/' + v.arq + '.jpg' }));
/* Arquivos para baixar, dentro da pasta do tutorial. Os instaladores são links diretos oficiais (nodejs.org e python.org, versões fixas e
   conferidas); o zip da skill fica no próprio site, em web/downloads/. Para trocar a versão, mude só o href e o detalhe. */
const DOWNLOADS_TUTORIAL = [
  { icone: '📦', titulo: 'Skill do diário (arquivo .zip)', detalhe: 'diario-trading-b3.zip · 55 KB', href: 'downloads/diario-trading-b3.zip', local: true, botao: 'Baixar a skill',
    nota: 'Já vem com os dados do site. Falta só colar a sua chave no arquivo .env.local (veja o capítulo «Criar a sua chave»).' },
  { icone: '🟩', titulo: 'Node.js 24 (LTS) para Windows 64 bits', detalhe: 'node-v24.23.0-x64.msi · 32 MB', href: 'https://nodejs.org/dist/v24.23.0/node-v24.23.0-x64.msi', botao: 'Baixar o Node.js',
    nota: 'Abra o arquivo baixado e clique em Avançar até o fim.', oficial: ['https://nodejs.org/en/download', 'Outras versões e sistemas'] },
  { icone: '🐍', titulo: 'Python 3.14 para Windows 64 bits', detalhe: 'python-3.14.10-amd64.exe · 32 MB', href: 'https://www.python.org/ftp/python/3.14.10/python-3.14.10-amd64.exe', botao: 'Baixar o Python',
    nota: 'Na primeira tela da instalação, marque «Add python.exe to PATH» antes de instalar. Depois, no PowerShell: py -m pip install pandas matplotlib', oficial: ['https://www.python.org/downloads/windows/', 'Outras versões'] }
];
/* Texto para colar no Claude (aba Code) do computador da pessoa: ele instala um passo de cada vez, pede permissão e para nos passos que são da pessoa.
   Os nomes do winget (OpenJS.NodeJS.24, Python.Python.3.14) existem; a instalação por winget ainda não foi testada de ponta a ponta. */
function promptInstalacao() {
  const zip = new URL('downloads/diario-trading-b3.zip', location.href).href;
  return [
    'Instale no meu computador (Windows) a skill do Diário Trading B3 e o que ela precisa. Faça um passo de cada vez e peça a minha permissão antes de cada instalação.',
    '',
    '1. Veja o que já existe: rode `node --version`, `py --version` e `winget --version`. Instale só o que faltar.',
    '2. Instale com o winget: `winget install --id OpenJS.NodeJS.24 -e` (Node.js 24) e `winget install --id Python.Python.3.14 -e` (Python 3.14). O Windows pode pedir confirmação de administrador: eu clico em Sim. Se não houver winget, me diga para baixar pelos links da pasta «Tutorial de instalação da skill» (aba Vídeos do site).',
    '3. Se você instalou o Node ou o Python agora, PARE aqui: me peça para fechar e abrir de novo o app do Claude e colar este mesmo texto numa conversa nova (senão o Windows não reconhece `node` e `py`). Ao colar de novo, confira o que já está feito e continue dali.',
    '4. Instale as bibliotecas das imagens: `py -m pip install pandas matplotlib`.',
    '5. Baixe a skill em ' + zip + ' e extraia para `%USERPROFILE%\\.claude\\skills`, de modo que exista `%USERPROFILE%\\.claude\\skills\\diario-trading-b3\\SKILL.md`. Se essa pasta já existir, não apague nem sobrescreva: me pergunte.',
    '6. Abra o arquivo `%USERPROFILE%\\.claude\\skills\\diario-trading-b3\\.env.local` no Bloco de Notas e me explique: no site do diário, em Config → Chaves de acesso → Criar chave, copio a chave (começa com dtk_) e colo depois de `DIARIO_CHAVE=`, sem espaço e sem aspas, e salvo. NÃO peça a minha chave no chat e NÃO leia nem mostre a linha da chave.',
    '7. Quando eu disser que colei a chave, rode na pasta da skill `node scripts/diario-cli.mjs whoami` e confirme se o e-mail que aparece é o meu. Por fim, me diga para abrir uma conversa nova, para a skill aparecer.'
  ].join('\n');
}
function copiarTexto(texto, pre) {
  const selecionar = () => {
    const sel = window.getSelection(), r = document.createRange();
    r.selectNodeContents(pre); sel.removeAllRanges(); sel.addRange(r);
    toast('Selecionei o texto: use Ctrl+C.');
  };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texto).then(() => toast('Texto copiado. Cole na conversa do Claude.'), selecionar);
  else selecionar();
}
function downloadsTutorial() {
  const texto = promptInstalacao();
  const pre = h('pre', { class: 'dl-pre', tabindex: 0, 'aria-label': 'Texto para colar no Claude', text: texto });
  return h('div', { class: 'dl-box' },
    h('h3', { text: 'Arquivos para baixar' }),
    h('div', { class: 'dl-grid' }, DOWNLOADS_TUTORIAL.map(d => h('section', { class: 'card dl' },
      h('div', { class: 'dl-ic', 'aria-hidden': 'true', text: d.icone }),
      h('h4', { text: d.titulo }),
      h('p', { class: 'note', text: d.detalhe }),
      h('a', Object.assign({ class: 'btn primary dl-btn', href: d.href }, d.local ? { download: '' } : { rel: 'noopener noreferrer' }), '⬇ ' + d.botao),
      h('p', { class: 'dl-nota', text: d.nota }),
      d.oficial ? h('p', { class: 'note' }, extLink(d.oficial[0], d.oficial[1])) : null))),
    h('h3', { style: 'margin-top:18px', text: 'Ou peça ao Claude para instalar tudo' }),
    h('section', { class: 'card dl-prompt' },
      h('p', { class: 'dl-nota', text: 'Cole este texto numa conversa do Claude (aba Code) no seu computador. Ele instala um passo de cada vez, pede a sua permissão e para nos passos que são seus: confirmar o Windows, criar a chave e colar no arquivo.' }),
      pre,
      h('button', { class: 'btn primary dl-btn', type: 'button', text: '📋 Copiar o texto', onclick: () => copiarTexto(texto, pre) })));
}
function videoCard(v, meu) {
  return h('section', { class: 'card' },
    h('div', { class: 'hd' }, h('h2', { text: v.titulo || 'Vídeo' }), meu && F() ? h('div', { class: 'acts' }, ed('Editar', f => f.video(v))) : null),
    h('p', { class: 'note', text: [v.data ? dmyFull(v.data) : '', v.periodo || '', v.recorte || ''].filter(Boolean).join(' · ') }),
    v.url ? h('p', null, extLink(v.url, 'Abrir vídeo')) : null,
    v.arquivo ? h('video', Object.assign({ controls: true, preload: 'none', playsinline: true, src: v.arquivo, style: 'width:100%;border-radius:8px;background:#000' }, v.poster ? { poster: v.poster } : {})) : null,
    v.resumo ? md(v.resumo) : null);
}
function pastaVideos(nome, lista, meu, abertaPadrao, extra, nExtra) {
  state.vpastas = state.vpastas || {};
  const aberta = nome in state.vpastas ? state.vpastas[nome] : abertaPadrao;
  const det = h('details', { class: 'pasta' },
    h('summary', null, h('span', { class: 'pasta-ic', 'aria-hidden': 'true', text: aberta ? '📂' : '📁' }), h('span', { text: nome }),
      h('span', { class: 'chip', text: lista.length + (lista.length === 1 ? ' vídeo' : ' vídeos') + (nExtra ? ' · ' + nExtra + ' downloads' : '') })),
    extra ? h('div', { style: 'margin-top:12px' }, extra) : null,
    h('div', { class: 'grid g2', style: 'margin-top:12px' }, lista.map(v => videoCard(v, meu))));
  det.open = aberta;
  det.addEventListener('toggle', () => { state.vpastas[nome] = det.open; det.querySelector('.pasta-ic').textContent = det.open ? '📂' : '📁'; });
  return det;
}
function tabVideos() {
  const add = F() ? h('div', { class: 'acts', style: 'margin-bottom:12px' }, ed('＋ Vídeo', f => f.video(null))) : null;
  const meus = D.videos.slice().reverse();
  const soltos = meus.filter(v => !String(v.pasta || '').trim());
  const nomes = [];
  meus.forEach(v => { const p = String(v.pasta || '').trim(); if (p && p !== PASTA_TUTORIAL && !nomes.includes(p)) nomes.push(p); });
  return h('div', null, add,
    pastaVideos(PASTA_TUTORIAL, VIDEOS_TUTORIAL, false, true, downloadsTutorial(), DOWNLOADS_TUTORIAL.length),
    nomes.map(p => pastaVideos(p, meus.filter(v => String(v.pasta || '').trim() === p), true, false)),
    soltos.length ? h('div', { class: 'grid g2' }, soltos.map(v => videoCard(v, true)))
      : (nomes.length ? null : empty('Nenhum vídeo seu ainda. Peça «vídeo»; o Claude pergunta o período e o recorte (perdas, ganhos, setup, WIN, WDO) antes de criar.')));
}

/* ---- aba Conteúdo: notícias, cursos, vídeos do YouTube e links (podem ser compartilhados entre contas) ---- */
const TIPOS_CT = [['todos', 'Todos'], ['noticia', 'Notícias'], ['curso', 'Cursos'], ['youtube', 'YouTube'], ['link', 'Links']];
const TIPO_NOME = { noticia: 'Notícia', curso: 'Curso', youtube: 'YouTube', link: 'Link' };
function tabConteudo() {
  const S = window.DTStore;
  if (state.exemplo || !S) return empty('A aba Conteúdo guarda notícias, cursos, vídeos do YouTube e links seus. Ela não faz parte do exemplo: volte aos seus dados para usá-la.');
  const eu = S.user ? S.user.id : null;
  const todos = S.list('conteudo').slice().sort((a, b) => String(b.data || b._upd || '').localeCompare(String(a.data || a._upd || '')));
  const tipo = state.ctipo || 'todos';
  const lista = tipo === 'todos' ? todos : todos.filter(c => c.tipo === tipo);
  const add = F() ? h('div', { class: 'acts' }, ed('＋ Conteúdo', f => f.conteudo(null))) : null;
  const filtros = h('div', { class: 'chips', role: 'group', 'aria-label': 'Filtrar por tipo' }, TIPOS_CT.map(t =>
    h('button', {
      class: 'chipbtn' + (t[0] === tipo ? ' on' : ''), type: 'button', 'aria-pressed': t[0] === tipo ? 'true' : 'false',
      text: t[1] + (t[0] === 'todos' ? '' : ' (' + todos.filter(c => c.tipo === t[0]).length + ')'),
      onclick: () => { state.ctipo = t[0]; render(); }
    })));
  const card = c => {
    const meu = !c._dono || !eu || c._dono === eu;
    const link = safeUrl(c.url);
    return h('section', { class: 'card ct' },
      h('div', { class: 'hd' },
        h('div', { style: 'min-width:0;flex:1 1 200px' },
          h('div', { class: 'sub' }, h('span', { class: 'chip', text: TIPO_NOME[c.tipo] || 'Link' }), ' ', c.fonte || '', c.data ? ' · ' + dmyFull(c.data) : ''),
          h('h2', null, link ? extLink(link, c.titulo || link) : (c.titulo || 'Sem título'))),
        meu ? (F() ? h('div', { class: 'acts' }, ed('Editar', f => f.conteudo(c))) : null) : null),
      c.resumo ? h('p', { class: 'ctres', text: c.resumo }) : null,       // texto simples: conteúdo compartilhado nunca vira HTML
      h('div', { class: 'tagrow' },
        (c.tags || []).map(t => h('span', { class: 'chip', text: '#' + t })),
        meu ? (c.compartilhado ? h('span', { class: 'chip strong', text: 'compartilhado' }) : null) : h('span', { class: 'chip warn', text: 'compartilhado por outro usuário' })));
  };
  return h('div', null,
    h('div', { class: 'hd', style: 'margin-bottom:12px;flex-wrap:wrap;gap:8px' }, filtros, add),
    lista.length ? h('div', { class: 'grid g2' }, lista.map(card)) : empty(todos.length ? 'Nada deste tipo ainda.' : 'Nada por aqui ainda. Guarde notícias, aulas de curso, vídeos do YouTube e links úteis; marque «compartilhar» para o outro usuário também ver.'));
}
function download(name, text, type) {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type: type })), download: name });
  document.body.append(a); a.click(); a.remove();
}
function tabConfig() {
  const c = D.cfg, A = c.ativos;
  const rows = [
    ['Capital inicial', brl(c.capital_inicial)], ['Risco por operação', nf(c.risco_por_op_pct, 1) + '%'], ['Limite de perda diário', nf(c.stop_diario_pct, 1) + '%'], ['Stop mensal', nf(c.stop_mensal_pct, 1) + '%'],
    ['Meta diária líquida (após custos e IR)', nf(c.meta_diaria_pct, 1) + '%'], ['Teto de ganho', 'sem teto'], ['Máx. operações por dia', c.max_ops_dia + (c.ops_extras_apos_meta ? ' (extras liberadas após a meta)' : '')], ['Reinvestimento', c.reinvestir_meses + ' meses, sem retiradas'], ['IR day trade', nf(c.ir_pct, 0) + '% (IRRF ' + nf(c.irrf_pct, 0) + '%)'],
    ['WIN', A.WIN.contrato + ' · ponto ' + brl(A.WIN.ponto) + ' · custo/contrato ' + brl(A.WIN.custo_contrato)], ['WDO', A.WDO.contrato + ' · ponto ' + brl(A.WDO.ponto) + ' · custo/contrato ' + brl(A.WDO.custo_contrato)],
    ['Feriados B3 cadastrados', (c.feriados || []).map(dmyFull).join(' · ')]];
  const S = window.DTStore, real = !!S && !state.exemplo, nuvem = real && S.mode === 'cloud';
  const falha = e => toast(S && S.friendly ? S.friendly(e) : (e && e.message) || 'Erro', 'err');

  /* importar diario.js / backup .json (e, se quiser, a pasta de prints) */
  const inArq = h('input', { type: 'file', accept: '.js,.json,application/json', 'aria-label': 'Arquivo do diário (diario.js ou backup .json)' });
  const inImg = h('input', { type: 'file', multiple: true, webkitdirectory: true, 'aria-label': 'Pasta de prints (opcional)' });
  const importar = () => {
    const arq = inArq.files && inArq.files[0];
    if (!arq) { toast('Escolha primeiro o arquivo diario.js (ou um backup .json).', 'err'); return; }
    if (!confirm('Importar «' + arq.name + '»?\n\nRegistros com a mesma chave serão sobrescritos; o que não estiver no arquivo continua como está.')) return;
    const aviso = toast('Importando… pode levar alguns segundos se houver prints.');
    arq.text().then(txt => S.importAll(txt, { imagens: Array.from(inImg.files || []) })).then(r => {
      aviso.remove(); refresh(); render();
      toast('Importado: ' + r.registros + ' registros, ' + r.docs + ' documentos, ' + r.prints + ' prints' + (r.semImagem ? ' (' + r.semImagem + ' prints sem a imagem na pasta escolhida)' : '') + '.');
    }).catch(e => { aviso.remove(); falha(e); });
  };

  /* conta */
  const pw = h('input', { type: 'password', class: 'inp', autocomplete: 'new-password', minlength: 6, placeholder: 'Nova senha (mín. 6 caracteres)', 'aria-label': 'Nova senha' });
  const trocarSenha = () => {
    if (pw.value.length < 6) { toast('A senha precisa ter pelo menos 6 caracteres.', 'err'); return; }
    S.changePassword(pw.value).then(() => { pw.value = ''; toast('Senha alterada.'); }).catch(falha);
  };
  const apagarLocal = () => {
    if (!confirm('Apagar TODOS os dados deste navegador (operações, dias, prints)?\n\nIsso não pode ser desfeito. Exporte um backup antes.')) return;
    Promise.resolve(S.resetLocal()).then(() => { refresh(); render(); toast('Dados locais apagados.'); }).catch(falha);
  };
  const instalar = h('button', {
    class: 'btn', type: 'button', hidden: !window.__dtInstallPrompt, text: 'Instalar app',
    onclick: () => {
      const p = window.__dtInstallPrompt; if (!p) return;
      p.prompt();
      Promise.resolve(p.userChoice).catch(() => null).then(() => { window.__dtInstallPrompt = null; instalar.hidden = true; });
    }
  });

  const nomeIn = h('input', { class: 'inp', type: 'text', maxlength: '40', placeholder: 'Como você quer aparecer', value: (S && S.user && S.user.nome) || '' });
  const conta = !real ? null : h('div', null,
    h('dl', { class: 'kv' },
      h('dt', { text: 'Modo' }), h('dd', { text: nuvem ? 'Nuvem (Supabase)' + (S.offline ? ' · sem conexão: mostrando a última cópia' : '') : 'Local: os dados ficam só neste navegador' }),
      nuvem && S.user ? h('dt', { text: 'Conta' }) : null, nuvem && S.user ? h('dd', { text: S.user.email || '—' }) : null),
    nuvem && S.user && S.setNome ? h('div', { style: 'margin-top:10px' },
      h('label', { class: 'lbl' }, 'Meu nome (aparece no histórico das abas compartilhadas)', nomeIn),
      h('div', { class: 'acts', style: 'margin-top:6px' }, h('button', { class: 'btn sm', type: 'button', text: 'Salvar nome', onclick: () => S.setNome(nomeIn.value).then(() => { toast('Nome salvo ✓'); rerender(); if (window.DT && window.DT.atualizarUsuario) window.DT.atualizarUsuario(); }).catch(falha) }))) : null,
    nuvem ? h('div', { class: 'acts', style: 'margin-top:10px' }, pw, h('button', { class: 'btn', type: 'button', onclick: trocarSenha, text: 'Trocar senha' }), h('button', { class: 'btn', type: 'button', onclick: () => S.signOut().catch(falha), text: 'Sair' }))
      : h('p', { class: 'note', text: 'Para ter contas, banco online e acesso pelo celular, preencha web/js/config.js com os dados do seu projeto Supabase (passo a passo em docs/COMO_PUBLICAR.md).' }));

  const importBox = !real ? null : h('div', { class: 'imp' },
    h('h3', { text: 'Importar dados' }),
    h('p', { class: 'note', text: 'Traz o seu diario.js (ou um backup .json) para cá. Para levar também as imagens, escolha a pasta «prints» do diário; sem ela, só os textos são importados.' }),
    h('label', { class: 'lbl' }, 'Arquivo do diário', inArq),
    h('label', { class: 'lbl' }, 'Pasta de prints (opcional)', inImg),
    h('div', { class: 'acts', style: 'margin-top:8px' }, h('button', { class: 'btn', type: 'button', onclick: importar, text: 'Importar' })));

  const editParams = ed('Editar parâmetros', f => f.config());
  const gridCfg = h('div', { class: 'grid g2' },
    h('section', { class: 'card' },
      h('div', { class: 'hd' }, h('h2', { text: 'Parâmetros em uso' }), editParams ? h('div', { class: 'acts' }, editParams) : null),
      h('p', { class: 'note', text: state.exemplo ? 'Valores fictícios do modo exemplo (somente leitura).' : editParams ? 'Contratos, feriados e checklist são do grupo (o outro usuário também edita). Capital, risco, limites, meta e custos são só seus.' : 'Somente leitura.' }),
      simpleTable(['Parâmetro', 'Valor'], rows)),
    h('section', { class: 'card' },
      h('h2', { text: 'Conta e dados' }),
      h('p', { class: 'note', text: 'Versão ' + (D.meta.versao || '1.0') + (D.meta.atualizado_em ? ' · dados atualizados em ' + D.meta.atualizado_em : '') + (state.exemplo ? ' · MODO EXEMPLO' : '') }),
      conta,
      h('div', { class: 'acts', style: 'margin-top:14px' },
        h('button', { class: 'btn', type: 'button', text: 'Exportar dados (JSON)', onclick: () => {
          try { download('diario_backup_' + iso(new Date()) + '.json', real ? S.exportData() : JSON.stringify(RAW, null, 2), 'application/json'); }
          catch (e) { falha(e); }
        } }),
        h('button', { class: 'btn', type: 'button', onclick: () => window.print(), text: 'Imprimir / salvar em PDF' }),
        instalar,
        real && !nuvem ? h('button', { class: 'btn danger', type: 'button', onclick: apagarLocal, text: 'Apagar dados locais' }) : null),
      importBox));
  return h('div', null, gridCfg, cardChaves());
}

/** Chaves pessoais de API (para o Claude Code e o Cowork). A chave aparece uma vez, na criação; no banco fica só o resumo dela. */
function cardChaves() {
  const S = window.DTStore;
  if (state.exemplo || !S || S.mode !== 'cloud' || !S.user || !S.criarChave) return null;
  const erro = e => toast((e && e.message) || 'Algo deu errado.', 'err');
  const lista = h('div', { style: 'margin-top:12px' }), novaBox = h('div');
  const nomeIn = h('input', { class: 'inp', type: 'text', maxlength: '60', placeholder: 'Ex.: Claude Code no notebook', 'aria-label': 'Nome da chave' });
  function desenha(rows) {
    lista.textContent = '';
    if (!rows.length) { lista.append(h('p', { class: 'note', text: 'Você ainda não criou nenhuma chave.' })); return; }
    lista.append(h('div', { class: 'scroll' }, h('table', { class: 'tbl' },
      h('thead', null, h('tr', null, ['Nome', 'Chave', 'Criada', 'Último uso', 'Estado', ''].map(x => h('th', { text: x })))),
      h('tbody', null, rows.map(k => h('tr', null,
        h('td', { text: k.nome }), h('td', null, h('code', { text: k.prefixo + '…' })), h('td', { text: quando(k.criado_em) }),
        h('td', { text: k.ultimo_uso ? quando(k.ultimo_uso) : 'nunca' }),
        h('td', null, k.revogado_em ? h('span', { class: 'chip', text: 'revogada' }) : h('span', { class: 'chip strong', text: 'ativa' })),
        h('td', null, k.revogado_em ? null : h('button', { class: 'btn sm danger', type: 'button', text: 'Revogar', onclick: () => {
          const f = F(), msg = 'Quem usa essa chave perde o acesso na hora. Não dá para desfazer.';
          (f ? f.confirmar({ titulo: 'Revogar a chave «' + k.nome + '»?', msg: msg, ok: 'Revogar', cancel: 'Cancelar', danger: true }) : Promise.resolve(confirm(msg)))
            .then(ok => ok ? S.revogarChave(k.id).then(() => { toast('Chave revogada.'); carrega(); }, erro) : null);
        } }))))))));
  }
  function carrega() { S.listarChaves().then(desenha, e => { lista.textContent = ''; lista.append(h('p', { class: 'note', text: 'Não consegui carregar as chaves: ' + ((e && e.message) || 'erro') })); }); }
  function mostra(r) {
    novaBox.textContent = '';
    const campo = h('input', { class: 'inp', type: 'text', readonly: true, value: r.token, 'aria-label': 'Chave criada', style: 'font-family:ui-monospace,Consolas,monospace;font-size:12.5px' });
    campo.addEventListener('focus', () => campo.select());
    novaBox.append(h('div', { class: 'banner', role: 'status', style: 'display:block;margin-top:12px' },
      h('b', { text: 'Chave «' + r.nome + '» criada. Copie agora: ela não será mostrada de novo.' }),
      h('div', { class: 'acts', style: 'margin-top:8px;flex-wrap:nowrap' }, campo,
        h('button', { class: 'btn sm', type: 'button', text: 'Copiar', onclick: () => {
          const ok = () => toast('Chave copiada.');
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(r.token).then(ok, () => { campo.select(); toast('Selecionei a chave: use Ctrl+C.'); });
          else { campo.select(); toast('Selecionei a chave: use Ctrl+C.'); }
        } }),
        h('button', { class: 'btn sm', type: 'button', text: 'Já guardei', onclick: () => { novaBox.textContent = ''; } })),
      h('p', { class: 'note', style: 'margin:8px 0 0', text: 'Cole no arquivo .env.local do seu computador (DIARIO_CHAVE=...). Trate como uma senha: quem tem a chave acessa o seu diário.' })));
  }
  const criar = () => {
    const nome = nomeIn.value.trim();
    if (!nome) { toast('Dê um nome para a chave.', 'err'); nomeIn.focus(); return; }
    S.criarChave(nome).then(r => { nomeIn.value = ''; mostra(r); carrega(); }, erro);
  };
  nomeIn.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); criar(); } });
  carrega();
  return h('section', { class: 'card', style: 'margin-top:14px' },
    h('h2', { text: 'Chaves de acesso (API)' }),
    h('p', { class: 'note', text: 'Para o Claude Code, o Cowork e outros programas gravarem no SEU diário sem usar a sua senha. Cada chave dá acesso só ao que você mesmo já acessa aqui (o seu diário privado e as abas compartilhadas). Revogue a chave a qualquer momento.' }),
    h('div', { class: 'acts', style: 'align-items:flex-end;flex-wrap:nowrap' }, h('label', { class: 'lbl', style: 'flex:1 1 auto' }, 'Nome da nova chave', nomeIn), h('button', { class: 'btn save', type: 'button', text: 'Criar chave', onclick: criar })),
    novaBox, lista);
}

/* ============ cabeçalho, filtros e rota ============ */
const TABS = [['hoje', 'Hoje', 'c'], ['pre', 'Pré-abertura', 'c'], ['diario', 'Diário', 'p'], ['bt', 'Estudos', 'c'], ['disc', 'Disciplina', 'c'], ['setups', 'Setups', 'c'], ['stats', 'Estatísticas', 'p'], ['ger', 'Gerenciamento $', 'p'], ['estudos', 'Curso SMC', 'c'], ['videos', 'Vídeos', 'p'], ['conteudo', 'Conteúdo', 'p'], ['config', 'Config', 'c']];
/* o que cada aba compartilhada mostra de histórico de edições (tabela e, nos documentos, a chave) */
const DOCC = 'documentos_compartilhados';
const HIST_ABA = {
  hoje: [{ tabela: 'dias' }, { tabela: 'agenda' }, { tabela: DOCC, chave: 'config' }],
  pre: [{ tabela: 'dias' }],
  bt: [{ tabela: DOCC, chave: 'backtests' }, { tabela: DOCC, chave: 'backtests_candles' }],
  disc: [{ tabela: DOCC, chave: 'disciplina' }],
  setups: [{ tabela: 'setups' }],
  estudos: [{ tabela: DOCC, chave: 'curso' }, { tabela: 'estudos' }, { tabela: 'licoes' }],
  config: [{ tabela: DOCC, chave: 'config' }]
};
const NOTA_ESCOPO = {
  hoje: 'Viés, zonas, agenda e checklist são do grupo. Risco do dia, resultado e operações de hoje são só seus.',
  pre: 'A pré-abertura é do grupo. O seu relatório do dia (lição, seguiu as regras…) é só seu.',
  bt: 'Os estudos (backtests) são do grupo.',
  disc: 'O protocolo é do grupo. O degrau, o aceite, o espelho e o placar são só seus.',
  setups: 'As definições dos setups são do grupo. As métricas de cada setup usam só as suas operações.',
  estudos: 'Curso, semanas de estudo e lições são do grupo.',
  config: 'Contratos, feriados, checklist e critérios são do grupo. Capital, risco, limites e meta são só seus.',
  diario: 'Suas operações, alertas e relatórios.', stats: 'Calculadas só com as suas operações.', ger: 'Calculado só com as suas operações.',
  videos: 'Seus vídeos. A pasta «Tutorial de instalação da skill» vem com o app e aparece igual para todas as contas.', conteudo: 'Suas notícias, cursos e links. Só aparecem para o outro se você marcar «compartilhar» em cada item.'
};
/** "hoje 08:41", "ontem 18:20", "03/11 09:10" */
function quando(ts) {
  const d = new Date(ts); if (isNaN(d.getTime())) return '';
  const agora = new Date(), p2 = n => (n < 10 ? '0' : '') + n, hm = p2(d.getHours()) + ':' + p2(d.getMinutes());
  if (d.toDateString() === agora.toDateString()) return 'hoje ' + hm;
  if (d.toDateString() === new Date(agora.getTime() - 864e5).toDateString()) return 'ontem ' + hm;
  return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + (d.getFullYear() !== agora.getFullYear() ? '/' + d.getFullYear() : '') + ' ' + hm;
}
/** faixa no topo de cada aba: 👥 compartilhada (com a última edição e o histórico) ou 🔒 só sua */
function escopoBar() {
  if (state.exemplo || !window.DTStore || DTStore.mode !== 'cloud') return null;
  const t = TABS.find(x => x[0] === state.tab);
  if (!t) return null;
  const nota = NOTA_ESCOPO[state.tab] || '';
  if (t[2] === 'p') return h('div', { class: 'escopo p' }, h('span', { class: 'ic', 'aria-hidden': 'true', text: '🔒' }), h('div', { class: 'tx' }, h('b', { text: 'Só sua. ' }), nota));
  const itens = HIST_ABA[state.tab] || [], u = itens.length ? DTStore.ultimaEdicao(itens) : null, fm = window.DT && window.DT.F;
  const ult = u
    ? h('div', { class: 'ult' }, 'Última edição: ', h('b', { text: u.nome || 'alguém' }), ' ', fm && fm.resumoEdicao ? fm.resumoEdicao(u) : u.acao, ' · ', quando(u.criado_em), u.origem === 'claude' ? ' · ✦ Claude' : '')
    : h('div', { class: 'ult', text: 'Ainda sem edições registradas.' });
  const btn = itens.length && fm && fm.historico ? h('button', { class: 'btn sm', type: 'button', text: 'Histórico', onclick: () => fm.historico({ titulo: 'Histórico · ' + t[1], itens: itens }) }) : null;
  return h('div', { class: 'escopo c' }, h('span', { class: 'ic', 'aria-hidden': 'true', text: '👥' }), h('div', { class: 'tx' }, h('div', null, h('b', { text: 'Compartilhada. ' }), nota), ult), btn);
}
const FILTER_TABS = { diario: 3, setups: 1, stats: 3, ger: 1 };
/* botão flutuante "＋" por aba: [rótulo, ação] */
const FAB_ACT = {
  hoje: ['＋ Nova operação', f => f.op(null)], diario: ['＋ Nova operação', f => f.op(null)],
  pre: ['＋ Novo dia', f => f.dia(null)], setups: ['＋ Alerta', f => f.alerta(null)],
  estudos: ['＋ Lição', f => f.licao(null)], videos: ['＋ Vídeo', f => f.video(null)],
  conteudo: ['＋ Adicionar', f => f.conteudo(null)]
};
function updateFab() {
  const b = $('#fab'); if (!b) return;
  const a = FAB_ACT[state.tab], f = F();
  if (!a || !f) { b.hidden = true; return; }
  b.hidden = false; b.textContent = a[0]; b.onclick = () => a[1](f);
}
function filtersBar() {
  const n = FILTER_TABS[state.tab];
  if (!n) return null;
  const mk = (label, key, opts) => h('label', null, label, h('select', { onchange: e => { state[key] = e.target.value; render(); } }, opts.map(o => h('option', { value: o[0], selected: state[key] === o[0], text: o[1] }))));
  const bar = h('div', { class: 'filters', role: 'group', 'aria-label': 'Filtros' }, mk('Período', 'periodo', [['tudo', 'Tudo'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['mes', 'Mês atual']]));
  if (n > 1) {
    bar.append(mk('Ativo', 'ativo', [['todos', 'Todos'], ['WIN', 'WIN'], ['WDO', 'WDO']]));
    bar.append(mk('Setup', 'setup', [['todos', 'Todos']].concat(D.setups.map(s => [s.id, s.id + ' · ' + s.nome]), [['nenhum', 'Sem setup']])));
  }
  return bar;
}
function render() {
  if (!D) return;
  hideTip(); clearROS();
  const view = $('#view'); view.textContent = '';
  const banner = h('div');
  if (state.exemplo) banner.append(h('div', { class: 'banner' }, h('b', { text: 'MODO EXEMPLO' }), 'Dados fictícios só para mostrar como o diário fica preenchido. Nada aqui é resultado real.', h('button', { class: 'btn sm', type: 'button', onclick: () => setExemplo(false), text: 'Voltar aos meus dados' })));
  const f = filtersBar();
  const ext = nome => () => (window.DTEstudos && window.DTEstudos[nome]) ? window.DTEstudos[nome]() : empty('Esta aba ainda está carregando. Atualize a página.');
  const fn = { hoje: tabHoje, pre: tabPre, diario: tabDiario, bt: ext('tabBT'), disc: ext('tabDisciplina'), setups: tabSetups, stats: tabStats, ger: tabGer, estudos: tabEstudos, videos: tabVideos, conteudo: tabConteudo, config: tabConfig }[state.tab] || tabHoje;
  [banner, f, escopoBar(), fn()].filter(Boolean).forEach(x => view.append(x));
  document.querySelectorAll('nav.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
  $('#sub').textContent = (D.meta.conta || (state.exemplo ? 'Conta demo · Profit Pro' : 'Diário de Trading')) + ' · WIN e WDO' + (D.meta.atualizado_em ? ' · atualizado ' + D.meta.atualizado_em : '');
  $('#btn-ex').textContent = state.exemplo ? 'Sair do exemplo' : 'Ver exemplo';
  updateFab();
}
function route() {
  const t = (location.hash || '').replace('#', '');
  state.tab = TABS.some(x => x[0] === t) ? t : 'hoje';
  render();
}
function applyTheme() {
  const r = document.documentElement;
  if (state.theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', state.theme);
  const b = $('#btn-theme'); if (b) b.textContent = 'Tema: ' + (state.theme === 'auto' ? 'automático' : state.theme === 'light' ? 'claro' : 'escuro');
}
function setExemplo(on) {
  const apply = () => {
    state.exemplo = on;
    if (on) { RAW = window.DIARIO_EX || {}; D = prepare(RAW); } else refresh();
    state.openOp = null; state.calMonth = null; state.gerMonth = null; state.preDate = null; render();
  };
  if (on && !window.DIARIO_EX) {
    const s = document.createElement('script'); s.src = 'data/exemplo.js';
    s.onload = apply; s.onerror = () => alert('Arquivo data/exemplo.js não encontrado.');
    document.head.append(s);
  } else apply();
}
let booted = false;
function boot() {
  if (booted) return; booted = true;
  tipEl = h('div', { id: 'tip', role: 'tooltip' }); document.body.append(tipEl);
  const nav = $('nav.tabs .wrap');
  TABS.forEach(t => nav.append(h('button', { type: 'button', role: 'tab', 'data-tab': t[0], title: t[2] === 'c' ? 'Compartilhada com o outro usuário' : 'Só sua', onclick: () => { location.hash = t[0]; } }, t[1], h('span', { class: 'tsc ' + t[2], 'aria-hidden': 'true', text: t[2] === 'c' ? '👥' : '🔒' }))));
  $('#btn-ex').addEventListener('click', () => setExemplo(!state.exemplo));
  $('#btn-theme').addEventListener('click', () => { state.theme = state.theme === 'auto' ? 'light' : state.theme === 'light' ? 'dark' : 'auto'; lsSet('dt-theme', state.theme); applyTheme(); });
  document.body.append(h('button', { id: 'fab', class: 'fab', type: 'button', hidden: true }));
  applyTheme();
  window.addEventListener('hashchange', route);
  window.addEventListener('scroll', hideTip, { passive: true });
  refresh();
  if (/[?&]exemplo\b/.test(location.search)) setExemplo(true); else route();
}
/** Recarrega os dados do banco e redesenha (usado pelo realtime e depois de salvar). */
function rerender() {
  if (!booted) return;
  if (!state.exemplo) refresh();
  render();
}

/* API usada por forms.js e main.js */
window.DT = {
  h, $, sv, brl, nf, pct, sgn, dmy, dmyFull, dow, iso, ac, sum, lsGet, lsSet, md, empty, status, simpleTable, lightbox, tile, quando,
  showTip, hideTip, tipAtEl, GLOSSARIO, TABS, DEFAULTS, prepare,
  state, boot, render, rerender, refresh, setExemplo, download, toast, safeUrl, extLink,
  get D() { return D; }, get RAW() { return RAW; }
};
})();
