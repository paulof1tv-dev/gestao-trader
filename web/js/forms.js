/* ============================================================
   forms.js — fichas editáveis do Diário de Trading B3.

   Cada registro abre numa "ficha" (janela sobre a página):
   - nasce travada (só leitura); "Editar" libera os campos;
   - "Salvar" grava e trava de novo; "Cancelar" descarta e trava;
   - "＋ Novo" abre a ficha em branco já em modo de edição;
   - "Excluir" sempre pede confirmação;
   - os campos alterados ficam marcados e, se tentar fechar com alterações
     não salvas, o app pergunta antes de descartar;
   - o ⓘ ao lado dos termos técnicos explica o significado.

   Quem grava aqui é a pessoa (origem "manual"). Quando o Claude grava pelo
   banco (origem "claude"), a ficha aberta se atualiza sozinha ou avisa.

   Depende de: app.js (window.DT), store.js (window.DTStore), mapping.js (window.DTMap).
   Expõe: window.DT.F  (op, dia, alerta, licao, estudo, setup, video, conteudo, curso, config)
   ============================================================ */
(function () {
  'use strict';

  var DT = window.DT, Store = window.DTStore, M = window.DTMap;
  if (!DT || !Store || !M) {
    if (window.console) console.error('forms.js: faltam app.js, store.js ou mapping.js');
    return;
  }
  var h = DT.h;

  /* ---------- ajuda (ⓘ) ---------- */
  var AJUDA = {
    stop: ['Stop inicial', 'Preço em que a operação é encerrada com perda se o mercado for contra você. A distância entre a entrada e o stop, vezes o valor do ponto e os contratos, é o seu risco em R$.'],
    r: ['Múltiplo de R', 'R é o risco da operação (da entrada até o stop). Resultado em R = lucro ou prejuízo dividido pelo risco. +2R: ganhou o dobro do que arriscou. −1R: perdeu exatamente o risco previsto.'],
    alvos: ['Alvos', 'Preços onde você pretende realizar o lucro, parcial ou total. Digite o preço e tecle Enter.'],
    mov_stop: ['Movimentos de stop', 'Mudanças do stop depois da entrada (por exemplo, levar para o preço de entrada, o "zero a zero"). Anote o que fez e a que preço.'],
    setup: ['Setup', 'Modelo de operação do seu plano (S1, S2, S3…). "nenhum" = operação fora de um setup definido.'],
    htf: ['Contexto HTF', 'HTF = tempo gráfico maior (diário, 60 min…). Descreva a tendência e as zonas do tempo maior que sustentam a operação (análise top-down).'],
    motivos: ['Motivos de entrada', 'Os gatilhos que justificaram a entrada: BOS, CHoCH, order block, FVG, varredura de liquidez… Passe o mouse sobre um termo para ver o significado.'],
    emocional: ['Estado emocional', 'De 1 (muito mal: ansioso, vingativo, cansado) a 5 (calmo, focado e seguindo o plano).'],
    nota: ['Nota de execução', 'Avalia a execução, não o resultado. A: seguiu o plano à risca. B: pequenos desvios. C: desviou do plano, mesmo que tenha ganho.'],
    seguiu: ['Seguiu as regras?', 'Marque "Sim" só se respeitou o setup, o stop, o risco por operação e o limite de operações do dia.'],
    erros: ['Erros', 'Falhas de execução (entrar antes do sinal, mexer no stop, aumentar a mão…). Ajudam a achar o padrão que mais custa dinheiro.'],
    liquido: ['Líquido da corretora', 'Preencha só se quiser usar o valor exato da nota de corretagem. Vazio = o app calcula pontos × valor do ponto × contratos − custos.'],
    vies: ['Viés do dia', 'Direção que você espera para o dia, segundo a análise dos tempos maiores. "Indecisão" = sem leitura clara.'],
    invalidacao: ['Invalidação', 'Preço ou evento que mostra que o viés está errado e que o plano do dia deve ser abandonado.'],
    zonas: ['Zonas', 'Preços de topo ou fundo relevantes (onde costuma haver liquidez). "HTF" marca zonas vindas de tempo gráfico maior.'],
    order_blocks: ['Order blocks', 'Faixa de preço (de–até) da última vela contrária antes de um deslocamento forte. Veja "Order Block (OB)" no glossário.'],
    eventos: ['Eventos do dia', 'Agenda econômica do dia (horário de Brasília) e o peso esperado sobre o mercado.'],
    nivel: ['Nível do alerta', 'Nível de 1 a 3, conforme a escala definida no seu plano.'],
    executado: ['Executado?', '"Sim" se você de fato entrou na operação do alerta; "Não" se foi só observado.'],
    hipotetico: ['Resultado hipotético', 'Quantos pontos o alerta teria rendido se tivesse sido operado, mesmo sem ter executado. Serve para avaliar o setup.'],
    evidencia: ['Evidências', 'Quantas operações ou observações sustentam esta lição. Fica como "hipótese" até haver amostra suficiente; depois, "confirmada".'],
    compartilhado: ['Compartilhar', 'Se marcado, a outra pessoa com acesso ao app vê o título, o link e o resumo deste item. Suas operações e análises nunca são compartilhadas.'],
    capital: ['Capital inicial', 'Valor da conta no início do período. É a base dos cálculos de % de risco, meta e limites.'],
    risco_op: ['Risco por operação', 'Percentual do capital que você aceita perder em cada operação (é o seu 1R).'],
    stop_dia: ['Limite de perda do dia', 'Ao perder esse percentual do capital no dia, você para de operar.'],
    stop_mes: ['Limite de perda do mês', 'Ao perder esse percentual do capital no mês, você para de operar até o mês seguinte.'],
    meta_dia: ['Meta diária', 'Ganho que você busca por dia, em % do capital. Ao atingir, o plano diz se pode continuar (veja "operações extras").'],
    extras: ['Operações extras após a meta', 'Se "Sim", depois de bater a meta do dia você ainda pode operar além do limite de operações, só com setup favorável.'],
    reinvestir: ['Meses de reinvestimento', 'Por quantos meses o lucro é somado ao capital nas projeções.'],
    ir: ['Imposto de renda', 'Alíquota sobre o lucro mensal (day trade: 20%).'],
    irrf: ['IRRF ("dedo-duro")', 'Imposto retido na fonte sobre o lucro nas operações de day trade (1%). É antecipação do IR devido.'],
    ponto: ['Valor do ponto', 'Quanto 1 ponto vale em reais para 1 contrato (mini índice: R$ 0,20; mini dólar: R$ 10,00).'],
    custo: ['Custo por contrato', 'Corretagem + emolumentos por contrato (ida e volta). 0 = o app ignora custos.'],
    criterios: ['Critérios para conta real', 'Metas que o diário usa para dizer se você está pronto para operar valendo dinheiro de verdade.']
  };

  function ajuda(chave) {
    if (!chave) return null;
    if (AJUDA[chave]) return AJUDA[chave];
    var g = glossario(chave);
    return g ? [g[0], g[1]] : null;
  }
  function glossario(chave) {
    var lista = DT.GLOSSARIO || [], c = String(chave).toLowerCase();
    for (var i = 0; i < lista.length; i++) if (String(lista[i][0]).toLowerCase().indexOf(c) === 0) return lista[i];
    return null;
  }

  // termos do glossário reconhecidos dentro de um texto (BOS, CHoCH, OB, FVG…)
  var GL = null;
  function glIndex() {
    if (GL) return GL;
    GL = [];
    (DT.GLOSSARIO || []).forEach(function (g) {
      String(g[0]).split(/[\/,()]+/).forEach(function (t) {
        t = t.trim().toLowerCase();
        if (t.length >= 2 && t !== 'low' && t !== 'high') GL.push([t, g]);
      });
    });
    return GL;
  }
  function glossFor(txt) {
    var s = ' ' + String(txt).toLowerCase() + ' ', idx = glIndex(), w = /[a-z0-9áéíóúâêôãõç]/;
    for (var i = 0; i < idx.length; i++) {
      var t = idx[i][0], p = s.indexOf(t);
      while (p >= 0) {
        if (!w.test(s.charAt(p - 1)) && !w.test(s.charAt(p + t.length))) return idx[i][1];
        p = s.indexOf(t, p + 1);
      }
    }
    return null;
  }
  function glossHook(el, txt) {
    var g = glossFor(txt);
    if (!g) return;
    el.setAttribute('tabindex', '0');
    function on() { DT.tipAtEl(el, g[0], [{ label: g[1], value: '' }]); }
    el.addEventListener('mouseenter', on);
    el.addEventListener('focus', on);
    el.addEventListener('mouseleave', DT.hideTip);
    el.addEventListener('blur', DT.hideTip);
  }

  function infoBtn(chave) {
    var a = ajuda(chave);
    if (!a) return null;
    var b = h('button', { class: 'info', type: 'button', 'aria-label': 'O que é: ' + a[0], text: 'i' });
    function on() { DT.tipAtEl(b, a[0], [{ label: a[1], value: '' }]); }
    b.addEventListener('mouseenter', on);
    b.addEventListener('focus', on);
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); on(); });
    b.addEventListener('mouseleave', DT.hideTip);
    b.addEventListener('blur', DT.hideTip);
    return b;
  }

  /* ---------- utilitários ---------- */
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function getp(o, p) {
    var a = String(p).split('.'), c = o;
    for (var i = 0; i < a.length; i++) { if (c == null) return undefined; c = c[a[i]]; }
    return c;
  }
  function setp(o, p, v) {
    var a = String(p).split('.'), c = o;
    for (var i = 0; i < a.length - 1; i++) { if (!isObj(c[a[i]])) c[a[i]] = {}; c = c[a[i]]; }
    c[a[a.length - 1]] = v;
  }
  function canon(v) {
    if (v === undefined || v === null || v === '') return null;
    if (Array.isArray(v) && !v.length) return null;
    return v;
  }
  function same(a, b) { return JSON.stringify(canon(a)) === JSON.stringify(canon(b)); }
  function vazio(v) { return canon(typeof v === 'string' ? v.trim() : v) === null; }
  function sameTs(a, b) { return new Date(a).getTime() === new Date(b).getTime(); }
  function strip(rec) {
    var c = clone(rec) || {};
    Object.keys(c).forEach(function (k) { if (k.charAt(0) === '_') delete c[k]; });
    return c;
  }
  function hoje() { return DT.iso(new Date()); }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function stamp(ts) {
    if (!ts) return '';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return p2(d.getDate()) + '/' + p2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
  }
  function noop() {}
  function safeDel(arq) {
    try { var r = Store.deletePrint(arq); if (r && r.catch) r.catch(noop); } catch (e) { /* segue */ }
  }

  function boolVal(v) {
    if (v === true || v === 'true' || v === 'sim' || v === 'Sim' || v === 1) return true;
    if (v === false || v === 'false' || v === 'nao' || v === 'não' || v === 'Não' || v === 0) return false;
    return null;
  }

  // número no formato brasileiro: "5.432,5" "5432,5" "128.450" "128450" "0.5" "-12,5"
  function parseNum(s, int) {
    s = String(s == null ? '' : s).trim().replace(/\s/g, '').replace(/[−–]/g, '-');
    if (s === '') return { ok: true, v: null };
    if (!/^[+-]?[\d.,]+$/.test(s)) return { ok: false };
    s = s.replace(/^\+/, '');
    var t;
    if (s.indexOf(',') >= 0) {
      if ((s.match(/,/g) || []).length > 1) return { ok: false };
      t = s.replace(/\./g, '').replace(',', '.');
    } else if (/^-?[1-9]\d{0,2}(\.\d{3})+$/.test(s)) {
      t = s.replace(/\./g, '');
    } else {
      t = s;
    }
    var n = Number(t);
    if (!isFinite(n)) return { ok: false };
    if (int && Math.floor(n) !== n) return { ok: false };
    return { ok: true, v: n };
  }
  function fmtIn(v) { return v == null || v === '' ? '' : String(v).replace('.', ','); }
  function fmtView(v) {
    if (typeof v !== 'number') return String(v);
    var d = (String(v).split('.')[1] || '').length;
    return DT.nf(v, Math.min(d, 6));
  }
  function sg(v, d) {
    if (v == null || isNaN(v)) return '—';
    return (v > 0 ? '+' : v < 0 ? '−' : '') + DT.nf(Math.abs(v), d || 0);
  }

  function normOpts(c) {
    var o = typeof c.opts === 'function' ? c.opts() : (c.opts || []);
    return o.map(function (x) { return Array.isArray(x) ? x : [x, String(x)]; });
  }

  /* ---------- camadas (janelas empilhadas): Esc, foco e rolagem ---------- */
  var layers = [], uid = 0, globalOk = false;

  function pushLayer(l) {
    l.prevFocus = document.activeElement;
    layers.push(l);
    document.body.classList.add('noscroll');
  }
  function popLayer(l) {
    var i = layers.indexOf(l);
    if (i >= 0) layers.splice(i, 1);
    if (!layers.length) document.body.classList.remove('noscroll');
    var pf = l.prevFocus;
    if (pf && document.body.contains(pf) && typeof pf.focus === 'function') { try { pf.focus(); } catch (e) { /* segue */ } }
  }
  function focusables(root) {
    return Array.prototype.filter.call(root.querySelectorAll('a[href],button,input,select,textarea,[tabindex]'), function (el) {
      return !el.disabled && el.tabIndex >= 0 && el.type !== 'hidden' && (el.offsetWidth || el.offsetHeight || el.getClientRects().length);
    });
  }
  function onKey(e) {
    var top = layers[layers.length - 1];
    if (!top) return;
    if (e.key === 'Escape') {
      if (document.querySelector('.lb')) return;          // a imagem ampliada fecha primeiro
      e.preventDefault(); e.stopPropagation();
      if (top.esc) top.esc();
    } else if (e.key === 'Tab') {
      var els = focusables(top.el);
      if (!els.length) { e.preventDefault(); return; }
      var first = els[0], last = els[els.length - 1], act = document.activeElement;
      if (!top.el.contains(act)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && act === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && act === last) { e.preventDefault(); first.focus(); }
    } else if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S') && top.save) {
      e.preventDefault(); top.save();
    }
  }
  function onPaste(e) {
    var top = layers[layers.length - 1];
    if (!top || !top.paste) return;
    var arq = (e.clipboardData && e.clipboardData.files) || [];
    var imgs = Array.prototype.filter.call(arq, function (f) { return /^image\//.test(f.type); });
    if (!imgs.length) return;
    e.preventDefault();
    top.paste(imgs);
  }
  function ensureGlobal() {
    if (globalOk) return;
    globalOk = true;
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('paste', onPaste, true);
    document.addEventListener('click', function (e) {
      if (!(e.target && e.target.closest && e.target.closest('.info'))) DT.hideTip();
    });
    window.addEventListener('beforeunload', function (e) {
      for (var i = 0; i < layers.length; i++) {
        if (layers[i].dirty && layers[i].dirty()) { e.preventDefault(); e.returnValue = ''; return ''; }
      }
    });
  }

  /* ---------- confirmação ---------- */
  function confirmar(o) {
    ensureGlobal();
    return new Promise(function (resolve) {
      var n = ++uid, fim = false;
      var okBtn = h('button', { class: 'btn ' + (o.danger ? 'danger' : 'save'), type: 'button', text: o.ok || 'OK' });
      var noBtn = h('button', { class: 'btn', type: 'button', text: o.cancel || 'Cancelar' });
      var bk = h('div', { class: 'sh-bk small' },
        h('div', { class: 'sheet small', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'cf-t' + n, 'aria-describedby': 'cf-m' + n },
          h('div', { class: 'sh-hd' }, h('h2', { id: 'cf-t' + n, text: o.titulo || 'Confirmar' })),
          h('div', { class: 'sh-body' }, h('p', { id: 'cf-m' + n, class: 'cf-msg', text: o.msg || '' })),
          h('div', { class: 'sh-ft' }, h('span', { class: 'sp' }), noBtn, okBtn)));
      var layer = { el: bk, esc: function () { fecha(false); } };
      function fecha(v) {
        if (fim) return;
        fim = true; bk.remove(); popLayer(layer); resolve(v);
      }
      okBtn.addEventListener('click', function () { fecha(true); });
      noBtn.addEventListener('click', function () { fecha(false); });
      bk.addEventListener('mousedown', function (e) { if (e.target === bk) fecha(false); });
      document.body.appendChild(bk);
      pushLayer(layer);
      (o.danger ? noBtn : okBtn).focus();
    });
  }

  /* ============================================================
     A FICHA (estrutura genérica)
     cfg = {
       kind: 'registro' | 'doc',  tabela (ou chave do documento),
       rec: registro existente (ou conteúdo do documento) | null,
       novo: bool,  chave: chave do registro existente,
       base: valores iniciais de um registro novo,
       titulo(S) → texto,  tags(S) → [elementos],
       campos: [ {sec:'Título'} | {custom:fn(S)→{el,update}} | {k, label, type, ...} ],
       validar(draft, S) → mensagem | null,
       prepararSalvar(rec, S) → rec,   paraGravar(rec, S) → dados (documentos),
       garantirChave(S) → chave (prints),   carregar() → conteúdo atual (documentos),
       podeExcluir: bool,  msgExcluir: texto
     }
     tipos de campo: text date time num int url area sel bool seg rate chips lines rows prints
     ============================================================ */
  function ficha(cfg) {
    ensureGlobal();
    var n = ++uid;
    var campos = cfg.campos;
    var S = {
      cfg: cfg, n: n, kind: cfg.kind || 'registro', tabela: cfg.tabela,
      novo: !!cfg.novo, editing: !!cfg.novo, chave: cfg.novo ? null : (cfg.chave || null),
      meta: {}, orig: {}, draft: {}, bad: {}, fields: [], customs: [],
      session: [], pendDel: [], els: {}, saving: false, closed: false, deleted: false,
      dirty: false, aviso: null, printsRedraw: null
    };
    var temPrints = campos.some(function (f) { return f.type === 'prints'; });

    function metaAtual(rec) {
      if (S.kind === 'doc') {
        var r = Store.docRow(S.tabela);
        return { origem: r && r.origem, upd: r && r.updated_at };
      }
      return { origem: rec && rec._origem, upd: rec && rec._upd };
    }
    function recAtual() {
      if (S.kind === 'doc') return cfg.carregar();
      return S.chave ? Store.get(S.tabela, S.chave) : null;
    }
    function carregar(rec, meta) {
      S.pessoalUpd = rec && rec._updP;
      S.orig = strip(rec);
      S.draft = clone(S.orig);
      S.meta = meta || {};
    }
    if (S.novo) carregar(cfg.base || {}, {});
    else carregar(cfg.rec || {}, metaAtual(cfg.rec));

    /* ----- estrutura fixa ----- */
    S.els.title = h('h2', { id: 'fh-' + n });
    S.els.tags = h('div', { class: 'tags' });
    var xBtn = h('button', { class: 'sh-x', type: 'button', 'aria-label': 'Fechar', text: '×' });
    S.els.sub = h('div', { class: 'sh-sub' });
    S.els.aviso = h('div', {});
    S.els.grid = h('div', { class: 'fgrid' });
    S.els.ft = h('div', { class: 'sh-ft' });
    var bk = h('div', { class: 'sh-bk' + (cfg.small ? ' small' : '') });
    var sheet = h('div', { class: 'sheet' + (cfg.small ? ' small' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'fh-' + n, tabindex: '-1' },
      h('div', { class: 'sh-hd' }, S.els.title, S.els.tags, xBtn),
      h('div', { class: 'sh-body' }, S.els.sub, S.els.aviso, S.els.grid),
      S.els.ft);
    bk.appendChild(sheet);

    var layer = {
      el: bk, esc: pedirFechar, save: null, paste: null,
      dirty: function () { return S.editing && S.dirty; },
      forceClose: function () { fechar(); }
    };

    /* ----- dirty ----- */
    function dirtyF(f) { return !same(getp(S.draft, f.k), getp(S.orig, f.k)); }
    function updateDirty() {
      var any = false;
      S.fields.forEach(function (o) {
        var d = S.editing && dirtyF(o.f);
        if (d) any = true;
        o.wrap.classList.toggle('dirty', d);
      });
      campos.forEach(function (f) { if (f.k != null && S.editing && !any && dirtyF(f)) any = true; });
      if (S.editing && Object.keys(S.bad).length) any = true;   // texto inválido ainda digitado também conta
      S.dirty = any;
      if (S.els.dirtyTag) S.els.dirtyTag.hidden = !any;
      S.customs.forEach(function (c) { if (c.update) c.update(); });
    }
    function touch() { updateDirty(); }
    function val(f) { return getp(S.draft, f.k); }
    function put(f, v) { setp(S.draft, f.k, v); touch(); }
    function arrOf(path) {
      var a = getp(S.draft, path);
      if (!Array.isArray(a)) { a = []; setp(S.draft, path, a); }
      return a;
    }

    /* ----- valores para leitura ----- */
    function fmtVal(c, v) {
      if (v === undefined || v === null || v === '') return '';
      switch (c.type || 'text') {
        case 'date': return /^\d{4}-\d{2}-\d{2}/.test(v) ? DT.dmyFull(String(v).slice(0, 10)) : String(v);
        case 'time': {
          var a = c.ac ? DT.ac(String(v)) : '';
          return String(v) + (a && a !== v ? '  ·  ' + a + ' (Acre)' : '');
        }
        case 'num': case 'int': return fmtView(v);
        case 'sel': case 'seg': {
          var o = normOpts(c).filter(function (x) { return String(x[0]) === String(v); })[0];
          return o ? o[1] : String(v);
        }
        case 'bool': { var b = boolVal(v); return b === true ? 'Sim' : b === false ? 'Não' : String(v); }
        case 'rate': return v + ' de 5';
        case 'lines': return Array.isArray(v) ? v.join('\n') : String(v);
        default: return typeof v === 'object' ? JSON.stringify(v) : String(v);
      }
    }
    function valCell(c, x) {
      if (c.type === 'url' && canon(x) !== null) {
        var u = DT.safeUrl(x);
        if (u) return h('div', { class: 'fv' }, h('a', { class: 'ext', href: u, target: '_blank', rel: 'noopener noreferrer', text: String(x) }));
      }
      var t = fmtVal(c, x);
      return h('div', { class: 'fv' + (t === '' ? ' nil' : ''), text: t === '' ? '—' : t });
    }
    function chipTxt(x) { return x !== null && typeof x === 'object' ? JSON.stringify(x) : String(x); }

    function chipsView(f, v) {
      var arr = Array.isArray(v) ? v : [];
      if (!arr.length) return h('div', { class: 'fv nil', text: '—' });
      var row = h('div', { class: 'tagrow' });
      arr.forEach(function (x) {
        var c = h('span', { class: 'chip', text: f.num ? fmtView(x) : chipTxt(x) });
        glossHook(c, chipTxt(x));
        row.appendChild(c);
      });
      return row;
    }
    function rowsView(f, v) {
      var arr = Array.isArray(v) ? v : [];
      if (!arr.length) return h('div', { class: 'fv nil', text: '—' });
      var box = h('div', { class: 'frows' });
      arr.forEach(function (row) {
        var line = h('div', { class: 'frow' });
        f.cols.forEach(function (c) {
          line.appendChild(h('div', { class: 'lbl', style: c.w ? 'flex:' + c.w + ' 1 110px' : null },
            h('span', { text: c.label }), valCell(c, row == null ? undefined : row[c.k])));
        });
        box.appendChild(line);
      });
      return box;
    }
    function thumb(p) {
      var arq = p && p.arquivo, falhou = false;
      var img = h('img', { alt: (p && p.legenda) || 'Print', loading: 'lazy' });
      Promise.resolve(Store.printUrl(arq)).then(function (u) { img.src = u || arq; }, function () { img.src = arq; });
      img.addEventListener('error', function () {
        if (falhou) return;
        falhou = true;
        img.replaceWith(h('div', { class: 'fv nil', text: 'Imagem indisponível' }));
      });
      img.addEventListener('click', function () { if (img.src) DT.lightbox(img.src); });
      return img;
    }
    function printsView(f, v) {
      var arr = Array.isArray(v) ? v : [];
      if (!arr.length) return h('div', { class: 'fv nil', text: '—' });
      var g = h('div', { class: 'pgrid' });
      arr.forEach(function (p) {
        g.appendChild(h('div', { class: 'pitem' }, thumb(p), p.legenda ? h('div', { class: 'fnote', text: p.legenda }) : null));
      });
      return g;
    }
    function viewEl(f) {
      var v = val(f), t = f.type || 'text';
      if (t === 'chips') return chipsView(f, v);
      if (t === 'rows') return rowsView(f, v);
      if (t === 'prints') return printsView(f, v);
      return valCell(f, v);
    }

    /* ----- controles de edição ----- */
    function inputEl(c, id, cur, set, badKey) {
      var t = c.type || 'text', el;
      if (t === 'area') {
        el = h('textarea', { class: 'inp', id: id, rows: c.rows || 3, placeholder: c.ph || null });
        el.value = cur == null ? '' : String(cur);
        el.addEventListener('input', function () { set(el.value === '' ? null : el.value); });
      } else if (t === 'sel' || t === 'bool') {
        var opts = t === 'bool' ? [['true', 'Sim'], ['false', 'Não']] : normOpts(c).slice();
        var curS = t === 'bool' ? (boolVal(cur) === null ? (cur == null ? '' : String(cur)) : String(boolVal(cur))) : (cur == null ? '' : String(cur));
        var temVazio = opts.some(function (o) { return String(o[0]) === ''; });
        if (!temVazio && (curS === '' || (!c.req && !c.noEmpty))) { opts.unshift(['', '—']); temVazio = true; }
        if (curS !== '' && !opts.some(function (o) { return String(o[0]) === curS; })) opts.push([curS, curS]);
        el = h('select', { class: 'inp', id: id });
        opts.forEach(function (o) { el.appendChild(h('option', { value: String(o[0]), text: o[1] })); });
        el.value = curS;
        el.addEventListener('change', function () {
          var v = el.value;
          if (t === 'bool') set(v === 'true' ? true : v === 'false' ? false : null);
          else set(v === '' ? null : (c.coerce === 'num' ? Number(v) : v));
        });
      } else if (t === 'num' || t === 'int') {
        el = h('input', { class: 'inp', id: id, type: 'text', inputmode: t === 'int' ? 'numeric' : 'decimal', autocomplete: 'off', placeholder: c.ph || null });
        el.value = fmtIn(cur);
        el.addEventListener('input', function () {
          var r = parseNum(el.value, t === 'int');
          if (r.ok) { el.classList.remove('err'); delete S.bad[badKey]; set(r.v); }
          else { el.classList.add('err'); S.bad[badKey] = c.label || String(c.k); touch(); }
        });
        el.addEventListener('blur', function () {
          var r = parseNum(el.value, t === 'int');
          if (r.ok && r.v !== null) el.value = fmtIn(r.v);
        });
      } else {
        el = h('input', { class: 'inp', id: id, type: t === 'date' ? 'date' : t === 'time' ? 'time' : 'text', placeholder: c.ph || null, inputmode: t === 'url' ? 'url' : null, autocomplete: 'off' });
        el.value = cur == null ? '' : String(cur);
        el.addEventListener('input', function () {
          var v = el.value === '' ? null : el.value;
          if (t === 'url') el.classList.toggle('err', v !== null && !DT.safeUrl(v));
          set(v);
        });
      }
      return el;
    }

    function segCtl(f) {
      var box = h('div', { class: 'seg', role: 'group', 'aria-label': f.label });
      var opts = normOpts(f);
      var btns = opts.map(function (o) {
        var b = h('button', { type: 'button', text: o[1] });
        b.addEventListener('click', function () {
          var nv = String(val(f)) === String(o[0]) && !f.req ? null : o[0];
          put(f, nv); sync();
        });
        box.appendChild(b);
        return b;
      });
      function sync() {
        btns.forEach(function (b, i) {
          var on = val(f) != null && String(val(f)) === String(opts[i][0]);
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      sync();
      return box;
    }

    function rateCtl(f) {
      var box = h('div', { class: 'rate', role: 'group', 'aria-label': f.label });
      var btns = [1, 2, 3, 4, 5].map(function (i) {
        var b = h('button', { type: 'button', text: String(i), 'aria-label': i + ' de 5' });
        b.addEventListener('click', function () { put(f, Number(val(f)) === i ? null : i); sync(); });
        box.appendChild(b);
        return b;
      });
      function sync() {
        btns.forEach(function (b, i) {
          var on = Number(val(f)) === i + 1;
          b.classList.toggle('on', on);
          b.setAttribute('aria-pressed', on ? 'true' : 'false');
        });
      }
      sync();
      return box;
    }

    function chipsCtl(f, id) {
      var wrap = h('div', {});
      var box = h('div', { class: 'fchips' });
      var inp = h('input', { class: 'fchip-add', id: id, type: 'text', autocomplete: 'off', placeholder: f.ph || (f.num ? 'Digite o preço e tecle Enter' : 'Digite e tecle Enter') });
      var sugg = h('div', { class: 'tagrow' });
      box.appendChild(inp);
      wrap.appendChild(box);
      wrap.appendChild(sugg);
      box.addEventListener('click', function (e) { if (e.target === box) inp.focus(); });

      function redraw() {
        Array.prototype.slice.call(box.querySelectorAll('.fchip')).forEach(function (c) { c.remove(); });
        arrOf(f.k).forEach(function (x, i) {
          var t = f.num ? fmtView(x) : chipTxt(x);
          var rm = h('button', { class: 'x', type: 'button', 'aria-label': 'Remover ' + t, text: '×' });
          var c = h('span', { class: 'fchip' }, h('span', { text: t }), rm);
          rm.addEventListener('click', function () { arrOf(f.k).splice(i, 1); touch(); redraw(); inp.focus(); });
          glossHook(c, chipTxt(x));
          box.insertBefore(c, inp);
        });
        drawSugg();
      }
      function drawSugg() {
        sugg.textContent = '';
        var lista = typeof f.sugg === 'function' ? f.sugg() : (f.sugg || []);
        var atual = arrOf(f.k).map(function (x) { return chipTxt(x).toLowerCase(); });
        lista.filter(function (s) { return atual.indexOf(String(s).toLowerCase()) < 0; }).slice(0, 14).forEach(function (s) {
          var g = glossFor(s);
          var b = h('button', { class: 'chipbtn', type: 'button', text: '＋ ' + s, title: g ? g[1] : null });
          b.addEventListener('click', function () { adicionar(s); touch(); redraw(); });
          sugg.appendChild(b);
        });
      }
      function adicionar(raw) {
        var partes = String(raw).split(f.num ? /[\s;]+/ : /[,;\n]+/).map(function (s) { return s.trim(); }).filter(Boolean);
        var a = arrOf(f.k), ok = true;
        partes.forEach(function (p) {
          var v = p;
          if (f.num) {
            var r = parseNum(p);
            if (!r.ok || r.v === null) { ok = false; return; }
            v = r.v;
            if (a.indexOf(v) >= 0) return;
          } else if (a.some(function (y) { return chipTxt(y).toLowerCase() === p.toLowerCase(); })) return;
          a.push(v);
        });
        return ok;
      }
      function commit() {
        var v = inp.value;
        if (!v.trim()) return;
        if (adicionar(v)) { inp.value = ''; touch(); redraw(); }
        else DT.toast('Número inválido: ' + v, 'err');
      }
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ';' || (!f.num && e.key === ',') || (f.num && e.key === ' ')) { e.preventDefault(); commit(); }
        else if (e.key === 'Backspace' && !inp.value && arrOf(f.k).length) { arrOf(f.k).pop(); touch(); redraw(); }
      });
      inp.addEventListener('blur', commit);
      redraw();
      return wrap;
    }

    function linesCtl(f, id) {
      var el = h('textarea', { class: 'inp', id: id, rows: f.rows || 4, placeholder: f.ph || 'Uma por linha' });
      var v = val(f);
      el.value = Array.isArray(v) ? v.join('\n') : '';
      el.addEventListener('input', function () {
        put(f, el.value.split('\n').map(function (s) { return s.trim(); }).filter(Boolean));
      });
      return el;
    }

    function rowsCtl(f) {
      var box = h('div', { class: 'frows' });
      function redraw() {
        box.textContent = '';
        Object.keys(S.bad).forEach(function (k) { if (k.indexOf(f.k + '#') === 0) delete S.bad[k]; });
        var arr = arrOf(f.k);
        arr.forEach(function (row, i) {
          if (row === null || typeof row !== 'object') { row = f.arr ? [] : {}; arr[i] = row; }
          var line = h('div', { class: 'frow' });
          f.cols.forEach(function (c) {
            var ctl = inputEl(c, null, row[c.k], function (v) { row[c.k] = v; touch(); }, f.k + '#' + i + '#' + c.k);
            ctl.setAttribute('aria-label', c.label);
            line.appendChild(h('label', { class: 'lbl', style: c.w ? 'flex:' + c.w + ' 1 110px' : null }, h('span', { text: c.label }), ctl));
          });
          var rm = h('button', { class: 'rm', type: 'button', 'aria-label': 'Remover linha ' + (i + 1), text: '×' });
          rm.addEventListener('click', function () { arrOf(f.k).splice(i, 1); touch(); redraw(); });
          line.appendChild(rm);
          box.appendChild(line);
        });
        var add = h('button', { class: 'btn sm', type: 'button', text: f.addLabel || '＋ Adicionar' });
        add.addEventListener('click', function () {
          arrOf(f.k).push(f.arr ? [] : (f.novaLinha ? f.novaLinha() : {}));
          touch(); redraw();
          var ins = box.querySelectorAll('.frow'); var ult = ins[ins.length - 1];
          var p = ult && ult.querySelector('input,select,textarea');
          if (p) p.focus();
        });
        box.appendChild(add);
      }
      redraw();
      return box;
    }

    function printsCtl(f) {
      var box = h('div', {});
      var g = h('div', { class: 'pgrid' });
      var file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
      var add = h('button', { class: 'btn sm', type: 'button', text: '＋ Adicionar imagem' });
      add.addEventListener('click', function () { file.click(); });
      file.addEventListener('change', function () { addFiles(file.files); file.value = ''; });
      box.appendChild(g);
      box.appendChild(h('div', { class: 'acts' }, add, file));
      box.appendChild(h('div', { class: 'fnote', text: 'Você também pode colar um print com Ctrl+V. Imagens grandes são reduzidas automaticamente.' }));
      function redraw() {
        g.textContent = '';
        arrOf(f.k).forEach(function (p, i) {
          var leg = h('input', { class: 'inp', type: 'text', placeholder: 'Legenda', 'aria-label': 'Legenda do print ' + (i + 1) });
          leg.value = p.legenda || '';
          leg.addEventListener('input', function () { if (leg.value) p.legenda = leg.value; else delete p.legenda; touch(); });
          var rm = h('button', { class: 'btn sm danger', type: 'button', text: 'Remover' });
          rm.addEventListener('click', function () {
            var removido = arrOf(f.k).splice(i, 1)[0];
            var k = S.session.indexOf(removido.arquivo);
            if (k >= 0) { S.session.splice(k, 1); safeDel(removido.arquivo); }
            else S.pendDel.push(removido.arquivo);
            touch(); redraw();
          });
          g.appendChild(h('div', { class: 'pitem' }, thumb(p), leg, rm));
        });
      }
      S.printsRedraw = redraw;
      redraw();
      return box;
    }

    async function addFiles(lista) {
      var files = Array.prototype.filter.call(lista || [], function (x) { return /^image\//.test(x.type); });
      if (!files.length) { DT.toast('Escolha uma imagem (PNG, JPG ou WebP).', 'err'); return; }
      var chave;
      try { chave = cfg.garantirChave ? cfg.garantirChave(S) : S.chave; }
      catch (e) { DT.toast(e.message, 'err'); return; }
      if (!chave) { DT.toast('Salve a ficha antes de anexar prints.', 'err'); return; }
      var pf = campos.filter(function (f) { return f.type === 'prints'; })[0];
      var aviso = DT.toast('Enviando imagem…');
      for (var i = 0; i < files.length; i++) {
        try {
          var arq = await Store.uploadPrint(chave, files[i]);
          S.session.push(arq);
          arrOf(pf.k).push({ arquivo: arq });
        } catch (e) {
          DT.toast('Não consegui enviar a imagem: ' + ((e && e.message) || 'erro desconhecido'), 'err');
        }
      }
      if (aviso && aviso.remove) aviso.remove();
      if (S.printsRedraw) S.printsRedraw();
      touch();
    }
    layer.pasteFn = function (imgs) { addFiles(imgs); };

    function editEl(f, id) {
      switch (f.type || 'text') {
        case 'seg': return segCtl(f);
        case 'rate': return rateCtl(f);
        case 'chips': return chipsCtl(f, id);
        case 'lines': return linesCtl(f, id);
        case 'rows': return rowsCtl(f);
        case 'prints': return printsCtl(f);
      }
      return inputEl(f, id, val(f), function (v) { put(f, v); }, String(f.k));
    }

    function fieldEl(f) {
      var id = 'ff' + n + '-' + String(f.k).replace(/[^\w]+/g, '_');
      var ro = f.ro && !S.novo;
      var edit = S.editing && !ro;
      var wrap = h('div', { class: 'fld' + (f.w === 2 ? ' w2' : f.w === 3 ? ' w3' : '') });
      wrap.appendChild(h('div', { class: 'flb' },
        h('label', { for: edit ? id : null, text: f.label }),
        S.editing && f.req && !ro ? h('span', { class: 'freq', title: 'Obrigatório', text: '*' }) : null,
        f.tip ? infoBtn(f.tip) : null));
      wrap.appendChild(edit ? editEl(f, id) : viewEl(f));
      if (S.editing && ro) wrap.appendChild(h('div', { class: 'fnote', text: 'Não pode ser alterado depois de criado.' }));
      else if (edit && f.nota) wrap.appendChild(h('div', { class: 'fnote', text: f.nota }));
      S.fields.push({ f: f, wrap: wrap });
      return wrap;
    }

    /* ----- desenho ----- */
    function paintAviso() {
      var a = S.aviso, box = S.els.aviso;
      box.textContent = '';
      if (!a) return;
      var msg, acoes = [];
      if (a.tipo === 'gone') {
        msg = S.editing ? 'Este registro foi excluído em outro lugar. Se você salvar, ele será criado de novo.' : 'Este registro foi excluído em outro lugar.';
        if (!S.editing) acoes.push(['Fechar', fechar]);
      } else if (a.tipo === 'novo') {
        msg = 'Atualizado agora' + (a.quem === 'claude' ? ' pelo ✦ Claude' : ' em outro lugar') + '.';
        acoes.push(['OK', function () { S.aviso = null; paintAviso(); }]);
      } else if (a.tipo === 'remoto') {
        msg = 'Este registro foi alterado em outro lugar' + (a.meta && a.meta.origem === 'claude' ? ' (pelo ✦ Claude)' : '') + ' enquanto você edita.';
        acoes.push(['Ver a versão nova', function () {
          descartarSessao(); carregar(a.rec, a.meta); S.editing = false; S.aviso = null; paint();
        }]);
        acoes.push(['Manter minha edição', function () { S.aviso = null; paintAviso(); }]);
      }
      var row = h('div', { class: 'banner', role: 'status' }, h('span', { text: msg }));
      acoes.forEach(function (x) {
        var b = h('button', { class: 'btn sm', type: 'button', text: x[0] });
        b.addEventListener('click', x[1]);
        row.appendChild(b);
      });
      box.appendChild(row);
    }

    function btn(txt, cls, fn) {
      var b = h('button', { class: cls, type: 'button', text: txt });
      b.addEventListener('click', fn);
      return b;
    }
    /** o item do histórico desta ficha (só registros/documentos compartilhados têm) */
    function itemHist() {
      if (S.novo || !S.chave) return null;
      if (S.kind === 'doc') return M.ehDocCompartilhado(S.tabela) ? { tabela: 'documentos_compartilhados', chave: S.tabela } : null;
      return M.ehCompartilhada(S.tabela) ? { tabela: S.tabela, chave: S.chave } : null;
    }
    function paintFooter() {
      var ft = S.els.ft;
      ft.textContent = '';
      var podeDel = cfg.podeExcluir !== false && !S.novo && S.kind === 'registro';
      if (podeDel) ft.appendChild(btn('Excluir', 'btn danger', excluir));
      var ih = itemHist();
      if (ih) ft.appendChild(btn('Histórico', 'btn', function () { historico({ titulo: 'Histórico · ' + (S.els.title.textContent || ''), itens: [ih] }); }));
      ft.appendChild(h('span', { class: 'sp' }));
      if (S.editing) {
        var sv = btn(S.saving ? 'Salvando…' : 'Salvar', 'btn save', function () { salvar(); });
        sv.disabled = S.saving;
        ft.appendChild(btn('Cancelar', 'btn', cancelar));
        ft.appendChild(sv);
      } else {
        ft.appendChild(btn('Fechar', 'btn', pedirFechar));
        ft.appendChild(btn('✎ Editar', 'btn ed', entrarEdicao));
      }
    }

    function paint() {
      S.fields = []; S.customs = []; S.bad = {};
      S.els.title.textContent = cfg.titulo ? cfg.titulo(S) : 'Ficha';
      var tg = S.els.tags;
      tg.textContent = '';
      var org = S.meta.origem;
      if (S.novo) tg.appendChild(h('span', { class: 'tag manual', text: '✎ Novo' }));
      else if (org === 'claude') tg.appendChild(h('span', { class: 'tag claude', text: '✦ Claude' }));
      else if (org === 'manual') tg.appendChild(h('span', { class: 'tag manual', text: '✎ Manual' }));
      else if (org === 'importado') tg.appendChild(h('span', { class: 'tag importado', text: 'Importado' }));
      (cfg.tags ? cfg.tags(S) : []).forEach(function (t) { if (t) tg.appendChild(t); });
      if (Store.mode === 'cloud' && cfg.escopo) {
        var ESC = { c: ['👥 Compartilhado', 'Compartilhado: você e o outro usuário veem e editam o mesmo registro'], p: ['🔒 Só seu', 'Só seu: o outro usuário não vê'], m: ['👥+🔒 Parte compartilhada', 'Uma parte é compartilhada e outra é só sua (cada campo avisa qual)'] }[cfg.escopo];
        if (ESC) tg.appendChild(h('span', { class: 'tag', title: ESC[1], text: ESC[0] }));
      }
      S.els.dirtyTag = h('span', { class: 'tag dirty', text: '● alterado', hidden: true });
      tg.appendChild(S.els.dirtyTag);
      var ihs = itemHist(), ue = ihs ? Store.ultimaEdicao([ihs]) : null;
      S.els.sub.textContent = S.novo ? 'Registro novo, ainda não salvo.'
        : ue ? 'Última alteração: ' + (ue.nome || 'alguém') + ' · ' + stamp(ue.criado_em) + (ue.origem === 'claude' ? ' · ✦ Claude' : '')
        : (stamp(S.meta.upd) ? 'Última alteração: ' + stamp(S.meta.upd) : '');
      var grid = S.els.grid;
      grid.textContent = '';
      campos.forEach(function (f) {
        if (f.sec) {
          grid.appendChild(h('div', { class: 'fsec', text: f.sec }));
          if (f.nota && Store.mode === 'cloud') grid.appendChild(h('div', { class: 'fld w3' }, h('div', { class: 'fnote', text: f.nota })));
        }
        else if (f.custom) { var c = f.custom(S); S.customs.push(c); grid.appendChild(c.el); }
        else grid.appendChild(fieldEl(f));
      });
      layer.save = S.editing ? function () { salvar(); } : null;
      layer.paste = S.editing && temPrints ? layer.pasteFn : null;
      paintAviso();
      paintFooter();
      updateDirty();
    }

    function focarPrimeiro() {
      var el = S.els.grid.querySelector('input:not([type=hidden]):not([disabled]):not([hidden]), select:not([disabled]), textarea:not([disabled])');
      if (el) el.focus();
    }
    function focarCampo(f) {
      var o = S.fields.filter(function (x) { return x.f === f; })[0];
      if (!o) return;
      o.wrap.scrollIntoView({ block: 'center' });
      var el = o.wrap.querySelector('input:not([type=hidden]),select,textarea,button');
      if (el) el.focus();
    }

    /* ----- ações ----- */
    function entrarEdicao() {
      if (Store.offline) { DT.toast('Sem conexão: você pode ler, mas só dá para editar online.', 'err'); return; }
      S.editing = true;
      paint();
      focarPrimeiro();
    }
    function descartarSessao() {
      S.session.forEach(safeDel);
      S.session = []; S.pendDel = [];
    }
    async function cancelar() {
      if (S.novo) { pedirFechar(); return; }
      if (S.dirty) {
        var ok = await confirmar({ titulo: 'Descartar alterações?', msg: 'Você mexeu nesta ficha e ainda não salvou. Se cancelar, as alterações serão perdidas.', ok: 'Descartar', cancel: 'Continuar editando', danger: true });
        if (!ok) return;
      }
      descartarSessao();
      S.draft = clone(S.orig);
      S.editing = false;
      paint();
    }
    async function pedirFechar() {
      if (S.closed) return;
      if (S.editing && S.dirty) {
        var ok = await confirmar({ titulo: 'Descartar alterações?', msg: 'Você mexeu nesta ficha e ainda não salvou. Se fechar agora, as alterações serão perdidas.', ok: 'Descartar', cancel: 'Continuar editando', danger: true });
        if (!ok) return;
      }
      fechar();
    }
    function fechar() {
      if (S.closed) return;
      S.closed = true;
      if (!S.deleted) descartarSessao();
      if (S.unsub) S.unsub();
      bk.remove();
      popLayer(layer);
    }

    function podarLinhas(rec) {
      campos.forEach(function (f) {
        if (!f.k) return;
        var a = getp(rec, f.k);
        if (!Array.isArray(a)) return;
        if (f.type === 'rows') {
          setp(rec, f.k, a.filter(function (row) {
            if (row === null || typeof row !== 'object') return canon(row) !== null;
            return f.cols.some(function (c) { return !vazio(row[c.k]); });
          }));
        } else if (f.type === 'lines') {
          setp(rec, f.k, a.filter(function (s) { return !vazio(s); }));
        }
      });
    }

    function validar() {
      var erros = [], primeiro = null;
      Object.keys(S.bad).forEach(function (k) {
        erros.push('Valor inválido em: ' + S.bad[k]);
        if (!primeiro) primeiro = campos.filter(function (f) { return String(f.k) === k.split('#')[0]; })[0] || null;
      });
      campos.forEach(function (f) {
        if (!f.k || (f.ro && !S.novo)) return;
        var v = getp(S.draft, f.k);
        if (f.req && vazio(v)) { erros.push('Preencha: ' + f.label); if (!primeiro) primeiro = f; }
        else if (f.type === 'url' && canon(v) !== null && !DT.safeUrl(v)) {
          erros.push('O link precisa começar com http:// ou https://'); if (!primeiro) primeiro = f;
        }
      });
      if (!erros.length && cfg.validar) {
        var e = cfg.validar(S.draft, S);
        if (e) erros.push(e);
      }
      if (primeiro) focarCampo(primeiro);
      return erros;
    }

    async function salvar(force) {
      if (S.saving || S.closed || !S.editing) return;
      var erros = validar();
      if (erros.length) { DT.toast(erros[0], 'err'); return; }
      var rec = clone(S.draft);
      podarLinhas(rec);
      if (cfg.prepararSalvar) { var r2 = cfg.prepararSalvar(rec, S); if (r2) rec = r2; }
      S.saving = true;
      paintFooter();
      try {
        var saved;
        if (S.kind === 'doc' && cfg.gravar) {
          await cfg.gravar(rec, S, !!force);
          S.chave = S.tabela;
          DT.rerender();
          saved = recAtual();
        } else if (S.kind === 'doc') {
          var dados = cfg.paraGravar ? cfg.paraGravar(rec, S) : rec;
          var cur = Store.docRow(S.tabela);
          if (!force && S.meta.upd != null && cur && !sameTs(cur.updated_at, S.meta.upd)) {
            var ec = new Error('conflito'); ec.conflito = true; throw ec;
          }
          await Store.saveDoc(S.tabela, dados, 'manual');
          S.chave = S.tabela;
          DT.rerender();
          saved = recAtual();
        } else {
          saved = await Store.save(S.tabela, rec, { origem: 'manual', chave: S.chave || undefined, novo: S.novo, baseUpd: S.meta.upd, force: !!force });
          DT.rerender();
          S.chave = saved.id;
        }
        S.novo = false;
        S.session = [];
        var apagar = S.pendDel; S.pendDel = [];
        apagar.forEach(safeDel);
        carregar(saved, metaAtual(saved));
        S.editing = false;
        S.aviso = null;
        paint();
        DT.toast('Salvo ✓');
      } catch (e) {
        if (e && e.conflito) {
          S.saving = false; paintFooter();
          var ok = await confirmar({ titulo: 'Registro alterado em outro lugar', msg: 'Este registro foi alterado (por você em outro aparelho, ou pelo Claude) depois que você abriu a ficha. Se salvar agora, a outra versão será sobrescrita. Deseja sobrescrever?', ok: 'Sobrescrever', cancel: 'Voltar', danger: true });
          if (ok) await salvar(true);
          return;
        }
        var m = (e && e.message) || 'Não foi possível salvar.';
        if (/Já existe um registro/.test(m) && cfg.msgDuplicado) m = cfg.msgDuplicado;
        DT.toast(m, 'err');
      } finally {
        S.saving = false;
        if (!S.closed) paintFooter();
      }
    }

    async function excluir() {
      var ok = await confirmar({
        titulo: 'Excluir este registro?',
        msg: (cfg.msgExcluir || 'Ele será apagado do diário.') + ' Não dá para desfazer.',
        ok: 'Excluir', cancel: 'Cancelar', danger: true
      });
      if (!ok) return;
      try {
        await Store.remove(S.tabela, S.chave);
      } catch (e) {
        DT.toast((e && e.message) || 'Não foi possível excluir.', 'err');
        return;
      }
      S.deleted = true;
      fechar();
      DT.rerender();
      DT.toast('Excluído');
    }

    /* ----- atualização vinda de fora (Claude ou outro aparelho) ----- */
    function onRemoto(ev) {
      if (S.closed || !ev || !ev.remoto) return;
      var meu = ev.tabela === '*' ||
        (S.kind === 'doc' ? ((ev.tabela === 'documentos' || ev.tabela === 'documentos_compartilhados') && ev.chave === S.tabela)
          : ((ev.tabela === S.tabela || (S.tabela === 'dias' && ev.tabela === 'dias_pessoal')) && S.chave && ev.chave === S.chave));
      if (!meu) return;
      if (ev.tipo === 'delete') { S.aviso = { tipo: 'gone' }; paintAviso(); paintFooter(); return; }
      var rec = recAtual();
      if (!rec) return;
      var m = metaAtual(rec);
      if (S.meta.upd != null && m.upd != null && sameTs(m.upd, S.meta.upd) && !(ev.tabela === 'dias_pessoal' && rec._updP !== S.pessoalUpd)) return;
      S.pessoalUpd = rec._updP;
      if (!S.editing) {
        carregar(rec, m);
        S.aviso = { tipo: 'novo', quem: m.origem };
        paint();
      } else {
        S.aviso = { tipo: 'remoto', rec: rec, meta: m };
        paintAviso();
      }
    }

    /* ----- abre ----- */
    xBtn.addEventListener('click', pedirFechar);
    var downNoFundo = false;
    bk.addEventListener('mousedown', function (e) { downNoFundo = e.target === bk; });
    bk.addEventListener('click', function (e) { if (e.target === bk && downNoFundo) pedirFechar(); });
    document.body.appendChild(bk);
    pushLayer(layer);
    paint();
    S.unsub = Store.onChange(onRemoto);
    setTimeout(function () {
      if (S.closed) return;
      if (S.editing) focarPrimeiro();
      else { var e = S.els.ft.querySelector('.btn.ed'); (e || sheet).focus(); }
    }, 0);

    return S;
  }

  /* ============================================================
     HISTÓRICO DE EDIÇÕES (dados compartilhados)
     ============================================================ */
  var ROT_CAMPO = {
    vies: 'viés', confianca: 'confiança', invalidacao: 'invalidação', resumo_pre: 'resumo da pré-abertura', pre_texto: 'texto da pré-abertura',
    plano: 'plano', cenarios: 'cenários do plano', zonas: 'zonas', order_blocks: 'order blocks', eventos: 'eventos', resultado_vies: 'resultado do viés', relatorio: 'relatório',
    nome: 'nome', status: 'situação', resumo: 'resumo', tema: 'tema', periodo: 'período', apostila: 'apostila', conceitos: 'conceitos',
    regra_apostila: 'regra da apostila', exercicio: 'exercício', checkpoint: 'checkpoint', videos: 'vídeos', nota: 'nota', texto: 'texto',
    evidencia_n: 'evidências', evento: 'evento', peso: 'peso', hora_brt: 'hora', feriados: 'feriados', checklist: 'checklist', ativos: 'ativos',
    criterios_real: 'critérios', descricao: 'descrição', material: 'material', metodo: 'método', regras: 'regras', avisos: 'avisos',
    sessoes: 'sessões', criterios: 'critérios', mentor: 'mentor', placar_geral: 'placar geral', versao: 'versão', contrato: 'contrato',
    prevoo: 'pré-voo', degraus: 'degraus', desce: 'como desce', veredito: 'veredito', elite: 'padrões de elite', sobre: 'sobre', atualizado: 'atualizado em',
    arquivo: 'arquivo', titulo: 'título', url: 'link', data: 'data', series: 'séries', atualizado_em: 'atualizado em', ponto: 'valor do ponto'
  };
  var ROT_DOC = { config: 'as configurações', curso: 'o curso', disciplina: 'o protocolo de disciplina', backtests: 'os estudos (backtests)', backtests_candles: 'os candles dos estudos' };
  function rotuloCampo(k) { return ROT_CAMPO[k] || String(k).replace(/_/g, ' '); }
  function alvoHist(e) {
    switch (e.tabela) {
      case 'dias': return 'a pré-abertura de ' + (/^\d{4}-\d{2}-\d{2}$/.test(e.chave) ? DT.dmyFull(e.chave) : e.chave);
      case 'agenda': return 'a agenda';
      case 'setups': return 'o setup ' + e.chave;
      case 'estudos': return 'a semana ' + String(e.chave).replace(/^s/, '');
      case 'licoes': return 'uma lição';
      case 'documentos_compartilhados': return ROT_DOC[e.chave] || ('o documento ' + e.chave);
      default: return e.tabela;
    }
  }
  /** "alterou a pré-abertura de 05/11/2026 (plano, zonas)" */
  function resumoEdicao(e) {
    var verbo = e.acao === 'criou' ? 'criou' : e.acao === 'excluiu' ? 'excluiu' : 'alterou';
    var cs = (e.campos || []).slice(0, 4).map(rotuloCampo).join(', ');
    return verbo + ' ' + alvoHist(e) + (e.acao === 'alterou' && cs ? ' (' + cs + ((e.campos || []).length > 4 ? '…' : '') + ')' : '');
  }
  function valorHist(v) {
    if (v === undefined || v === null) return '—';
    if (v && typeof v === 'object' && v._grande) return '(conteúdo grande, ' + v.tamanho + ' caracteres: abra o item para ver)';
    var t = typeof v === 'string' ? v : JSON.stringify(v, null, 1);
    return t.length > 700 ? t.slice(0, 700) + '…' : t;
  }

  /** Janela com a lista de edições. opts: {titulo, itens:[{tabela, chave?}]}. Atualiza ao vivo quando alguém edita. */
  function historico(opts) {
    ensureGlobal();
    opts = opts || {};
    var n = ++uid, fim = false, unsub = null;
    var lista = h('div', {}, h('div', { class: 'hist-vazio', text: 'Carregando…' }));
    var xb = h('button', { class: 'sh-x', type: 'button', 'aria-label': 'Fechar', text: '×' });
    var fb = h('button', { class: 'btn', type: 'button', text: 'Fechar' });
    var bk = h('div', { class: 'sh-bk' });
    var sheet = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hi-' + n, tabindex: '-1' },
      h('div', { class: 'sh-hd' }, h('h2', { id: 'hi-' + n, text: opts.titulo || 'Histórico' }), xb),
      h('div', { class: 'sh-body' }, h('p', { class: 'fnote', text: 'Quem mexeu, o que mudou e quando. Só o sistema escreve aqui: ninguém consegue editar nem apagar o histórico.' }), lista),
      h('div', { class: 'sh-ft' }, h('span', { class: 'sp' }), fb));
    bk.appendChild(sheet);
    var layer = { el: bk, esc: fechar, forceClose: fechar };
    function fechar() { if (fim) return; fim = true; if (unsub) unsub(); bk.remove(); popLayer(layer); }
    function desenha(itens) {
      lista.textContent = '';
      if (!itens.length) { lista.appendChild(h('div', { class: 'hist-vazio', text: 'Nenhuma edição registrada ainda.' })); return; }
      var ul = h('ul', { class: 'hist' });
      itens.forEach(function (e) {
        var l1 = h('div', { class: 'l1' }, h('span', { class: 'quem', text: e.nome || 'alguém' }), h('span', { text: resumoEdicao(e) }));
        if (e.origem === 'claude') l1.appendChild(h('span', { class: 'tag claude', text: '✦ Claude' }));
        l1.appendChild(h('span', { class: 'quando', title: stamp(e.criado_em), text: DT.quando(e.criado_em) }));
        var li = h('li', {}, l1), cs = e.campos || [];
        if (cs.length) {
          var dif = h('div', { class: 'dif' });
          cs.forEach(function (k) {
            var a = e.antes && (k in e.antes) ? e.antes[k] : undefined, d = e.depois && (k in e.depois) ? e.depois[k] : undefined;
            var bloco = h('div', {}, h('div', { class: 'campo', text: rotuloCampo(k) }));
            if (e.acao !== 'criou') bloco.appendChild(h('div', { class: 'a' }, h('span', { text: 'antes:' }), h('pre', { text: valorHist(a) })));
            if (e.acao !== 'excluiu') bloco.appendChild(h('div', { class: 'd' }, h('span', { text: 'depois:' }), h('pre', { text: valorHist(d) })));
            dif.appendChild(bloco);
          });
          li.appendChild(h('details', {}, h('summary', { text: 'Ver o que mudou (' + cs.length + ' campo' + (cs.length > 1 ? 's' : '') + ')' }), dif));
        }
        ul.appendChild(li);
      });
      lista.appendChild(ul);
    }
    function carrega() { Store.historico({ itens: opts.itens, limite: 100 }).then(function (r) { if (!fim) desenha(r); }, function () { if (!fim) desenha([]); }); }
    xb.addEventListener('click', fechar); fb.addEventListener('click', fechar);
    bk.addEventListener('mousedown', function (e) { if (e.target === bk) fechar(); });
    document.body.appendChild(bk);
    pushLayer(layer);
    unsub = Store.onChange(function (ev) { if (ev && (ev.tabela === 'historico' || ev.tabela === '*')) carrega(); });    // edição nova chega ao vivo
    carrega();
    setTimeout(function () { try { fb.focus(); } catch (e) { /* ok */ } }, 0);
  }

  function fecharTodas() {
    layers.slice().forEach(function (l) {
      if (l.forceClose) l.forceClose(); else { try { l.el.remove(); } catch (e) { /* ok */ } popLayer(l); }
    });
  }
  function temAlteracoes() { return layers.some(function (l) { return l.dirty && l.dirty(); }); }

  /* ============================================================
     DEFINIÇÕES DE CADA FICHA
     ============================================================ */
  var ATIVOS = [['WIN', 'WIN – Mini índice'], ['WDO', 'WDO – Mini dólar']];
  var STATUS_ESTUDO = [['pendente', 'Pendente'], ['em_andamento', 'Em andamento'], ['concluida', 'Concluída']];

  function frequentes(tabela, campo, padroes) {
    var cont = {};
    Store.list(tabela).forEach(function (r) {
      (Array.isArray(r[campo]) ? r[campo] : []).forEach(function (x) {
        if (typeof x === 'string' && x.trim()) cont[x] = (cont[x] || 0) + 1;
      });
    });
    var arr = Object.keys(cont).sort(function (a, b) { return cont[b] - cont[a]; });
    (padroes || []).forEach(function (d) { if (arr.indexOf(d) < 0) arr.push(d); });
    return arr.slice(0, 16);
  }
  function setupOpts() {
    var l = (DT.D && DT.D.setups) || [];
    return [['nenhum', 'Nenhum (fora de setup)']].concat(l.map(function (s) { return [s.id, s.id + (s.nome ? ' – ' + s.nome : '')]; }));
  }
  function dowTxt(d) { try { return DT.dow(d); } catch (e) { return ''; } }

  /* ----- operação ----- */
  var PRECOS = ['preco_entrada', 'preco_saida', 'stop_inicial', 'contratos', 'ativo', 'direcao'];

  function kpisOp(S) {
    var box = h('div', { class: 'fld w3' });
    var grid = h('div', { class: 'kpis' });
    box.appendChild(h('div', { class: 'flb' }, h('span', { text: 'Resultado calculado' }), infoBtn('r')));
    box.appendChild(grid);
    function update() {
      var d = clone(S.draft) || {};
      var mexeu = PRECOS.some(function (k) { return !same(d[k], S.orig[k]); });
      if (mexeu) {
        delete d.pontos; delete d.bruto; delete d.custos; delete d.r_multiplo;
        if (same(d.liquido, S.orig.liquido)) delete d.liquido;
      }
      var o = null;
      try { o = DT.prepare({ config: (DT.RAW && DT.RAW.config) || {}, operacoes: [d] }).ops[0]; } catch (e) { o = null; }
      grid.textContent = '';
      function k(l, v, cls) {
        grid.appendChild(h('div', { class: 'kpi' }, h('div', { class: 'l', text: l }), h('div', { class: 'v' + (cls ? ' ' + cls : ''), text: v })));
      }
      var temPrecos = d.preco_entrada != null && d.preco_saida != null;
      if (!o || (!temPrecos && d.liquido == null && d.pontos == null)) {
        k('Pontos', '—'); k('Bruto', '—'); k('Custos', '—'); k('Líquido', '—'); k('Risco', o && o.risco ? DT.brl(o.risco) : '—'); k('Resultado em R', '—');
        return;
      }
      var cl = function (v) { return v > 0 ? 'pos' : v < 0 ? 'neg' : ''; };
      k('Pontos', sg(o.pontos, 0), cl(o.pontos));
      k('Bruto', DT.brl(o.bruto, true), cl(o.bruto));
      k('Custos', DT.brl(o.custos));
      k('Líquido', DT.brl(o.liquido, true), cl(o.liquido));
      k('Risco', o.risco ? DT.brl(o.risco) : '—');
      k('Resultado em R', o.r == null ? '—' : sg(o.r, 2) + 'R', cl(o.r));
    }
    return { el: box, update: update };
  }

  function op(ref) {
    var rec = ref && ref.id ? Store.get('operacoes', ref.id) : null;
    var todas = Store.list('operacoes');
    var ult = todas.slice().sort(function (a, b) {
      return (String(a.data) + (a.hora_entrada || '')) < (String(b.data) + (b.hora_entrada || '')) ? -1 : 1;
    }).pop();
    var base = {
      data: (ref && ref.data) || hoje(), ativo: (ult && ult.ativo) || 'WIN', setup: 'nenhum',
      contratos: (ult && ult.contratos) || 1, alvos: [], motivos_entrada: [], erros: [], prints: []
    };
    return ficha({
      kind: 'registro', tabela: 'operacoes', rec: rec, novo: !rec, chave: rec && rec.id, base: base,
      titulo: function (S) {
        if (S.novo) return 'Nova operação';
        var d = S.draft;
        return DT.dmyFull(d.data) + ' · ' + (d.ativo || '') + ' ' + (d.direcao || '');
      },
      tags: function (S) {
        var d = S.draft, t = [];
        if (d.direcao) t.push(h('span', { class: 'tag ' + (d.direcao === 'COMPRA' ? 'compra' : 'venda'), text: d.direcao }));
        return t;
      },
      escopo: 'p',
      msgExcluir: 'A operação e os prints dela serão apagados do diário.',
      garantirChave: function (S) {
        if (S.draft.id) return S.draft.id;
        if (vazio(S.draft.data)) throw new Error('Preencha a data antes de anexar prints.');
        S.draft.id = M.novoIdOp(S.draft.data, Store.list('operacoes').map(function (o) { return o.id; }));
        return S.draft.id;
      },
      prepararSalvar: function (rec, S) {
        var mexeu = PRECOS.some(function (k) { return !same(rec[k], S.orig[k]); });
        if (mexeu) {   // os valores calculados voltam a ser recalculados a partir dos preços novos
          delete rec.pontos; delete rec.bruto; delete rec.custos; delete rec.r_multiplo;
          if (same(rec.liquido, S.orig.liquido)) delete rec.liquido;
        }
        if (!rec.id) rec.id = M.novoIdOp(rec.data, Store.list('operacoes').map(function (o) { return o.id; }));
        return rec;
      },
      campos: [
        { sec: 'Identificação' },
        { k: 'data', label: 'Data', type: 'date', req: true },
        { k: 'ativo', label: 'Ativo', type: 'sel', opts: ATIVOS, req: true },
        { k: 'direcao', label: 'Direção', type: 'seg', opts: [['COMPRA', 'Compra'], ['VENDA', 'Venda']], req: true },
        { k: 'setup', label: 'Setup', type: 'sel', opts: setupOpts, tip: 'setup' },
        { k: 'hora_entrada', label: 'Entrada (horário de Brasília)', type: 'time', ac: true },
        { k: 'hora_saida', label: 'Saída (horário de Brasília)', type: 'time', ac: true },
        { sec: 'Prints' },       // logo no começo: o gráfico é o que se quer ver primeiro, sem rolar por campos vazios
        { k: 'prints', label: 'Prints do gráfico', type: 'prints', w: 3 },
        { sec: 'Preços' },
        { k: 'preco_entrada', label: 'Preço de entrada', type: 'num' },
        { k: 'stop_inicial', label: 'Stop inicial', type: 'num', tip: 'stop' },
        { k: 'preco_saida', label: 'Preço de saída', type: 'num' },
        { k: 'contratos', label: 'Contratos', type: 'int' },
        { k: 'alvos', label: 'Alvos', type: 'chips', num: true, tip: 'alvos', w: 2 },
        { k: 'movimentos_stop', label: 'Movimentos de stop', type: 'chips', tip: 'mov_stop', w: 3, ph: 'Ex.: stop no zero a zero 128450' },
        { custom: kpisOp },
        { k: 'liquido', label: 'Líquido da corretora (R$)', type: 'num', tip: 'liquido', nota: 'Deixe vazio para o app calcular sozinho.' },
        { sec: 'Análise' },
        { k: 'motivos_entrada', label: 'Motivos de entrada', type: 'chips', tip: 'motivos', w: 3,
          sugg: function () { return frequentes('operacoes', 'motivos_entrada', ['BOS', 'CHoCH', 'Order Block', 'FVG', 'Sweep de liquidez', 'Inducement']); } },
        { k: 'contexto_htf', label: 'Contexto no tempo maior', type: 'area', tip: 'htf', w: 3 },
        { k: 'motivo_saida', label: 'Motivo da saída', type: 'area', w: 3 },
        { k: 'estado_emocional', label: 'Estado emocional', type: 'rate', tip: 'emocional' },
        { k: 'nota_execucao', label: 'Nota de execução', type: 'seg', opts: [['A', 'A'], ['B', 'B'], ['C', 'C']], tip: 'nota' },
        { k: 'seguiu_regras', label: 'Seguiu as regras?', type: 'bool', tip: 'seguiu' },
        { k: 'erros', label: 'Erros', type: 'chips', tip: 'erros', w: 3,
          sugg: function () { return frequentes('operacoes', 'erros', ['Entrada antecipada', 'Sem confirmação', 'Stop movido', 'Aumentou a mão', 'Operou fora do horário']); } },
        { k: 'acertos', label: 'Acertos', type: 'chips', w: 3, ph: 'Ex.: stop e alvo enviados junto com a ordem' },
        { k: 'violacoes', label: 'Regras violadas', type: 'chips', w: 3, ph: 'Ex.: R9' },
        { k: 'checklist_prevoo', label: 'Pré-voo (uma pergunta por linha, ✓ ou ✗)', type: 'lines', rows: 6, w: 3 },
        { k: 'analise', label: 'Análise da operação', type: 'area', w: 3 },
        { k: 'obs', label: 'Observações', type: 'area', w: 3 }
      ]
    });
  }

  /* ----- dia (pré-abertura e relatório) ----- */
  function dia(ref) {
    var data = ref && ref.data;
    var rec = data ? Store.get('dias', data) : null;
    return ficha({
      kind: 'registro', tabela: 'dias', rec: rec, novo: !rec, chave: rec && rec.id, base: { data: data || hoje() },
      titulo: function (S) { return S.novo ? 'Novo dia' : 'Dia ' + DT.dmyFull(S.draft.data) + ' (' + dowTxt(S.draft.data) + ')'; },
      tags: function (S) {
        var v = S.draft.vies;
        return v ? [h('span', { class: 'tag ' + (v === 'COMPRA' ? 'compra' : v === 'VENDA' ? 'venda' : ''), text: v })] : [];
      },
      escopo: 'm',
      msgExcluir: 'A pré-abertura deste dia será apagada para as duas contas (fica no histórico) e o seu relatório do dia também. As operações continuam no diário.',
      validar: function (d, S) {
        if (S.novo && Store.has('dias', d.data)) return 'Já existe um dia em ' + DT.dmyFull(d.data) + '. Abra o dia existente para editar.';
        return null;
      },
      campos: [
        { sec: 'Pré-abertura · compartilhada', nota: 'Esta parte aparece para você e para o outro usuário, e as duas contas podem editar. Cada mudança entra no histórico.' },
        { k: 'data', label: 'Data', type: 'date', req: true, ro: true },
        { k: 'vies', label: 'Viés do dia', type: 'seg', opts: [['COMPRA', 'Compra'], ['VENDA', 'Venda'], ['INDECISAO', 'Indecisão']], tip: 'vies' },
        { k: 'confianca', label: 'Confiança', type: 'sel', opts: ['baixa', 'média-baixa', 'média', 'média-alta', 'alta'] },
        { k: 'invalidacao', label: 'Invalidação', type: 'area', tip: 'invalidacao', w: 3 },
        { k: 'resumo_pre', label: 'Resumo da pré-abertura', type: 'area', w: 3 },
        { k: 'pre_texto', label: 'Texto completo da pré-abertura', type: 'area', rows: 6, w: 3 },
        { k: 'plano', label: 'Plano do dia', type: 'area', rows: 5, w: 3 },
        { k: 'zonas', label: 'Zonas', type: 'rows', tip: 'zonas', w: 3, addLabel: '＋ Zona',
          cols: [
            { k: 'ativo', label: 'Ativo', type: 'sel', opts: ATIVOS },
            { k: 'preco', label: 'Preço', type: 'num' },
            { k: 'tipo', label: 'Tipo', type: 'sel', opts: [['topo', 'Topo'], ['fundo', 'Fundo']] },
            { k: 'forca', label: 'Força', type: 'sel', opts: [['forte', 'Forte'], ['medio', 'Média'], ['fraco', 'Fraca']] },
            { k: 'htf', label: 'Tempo maior?', type: 'bool' }
          ] },
        { k: 'order_blocks', label: 'Order blocks', type: 'rows', tip: 'order_blocks', w: 3, addLabel: '＋ Order block',
          cols: [
            { k: 'ativo', label: 'Ativo', type: 'sel', opts: ATIVOS },
            { k: 'tipo', label: 'Tipo', type: 'sel', opts: [['venda', 'Venda (oferta)'], ['compra', 'Compra (demanda)']] },
            { k: 'de', label: 'De', type: 'num' },
            { k: 'ate', label: 'Até', type: 'num' },
            { k: 'origem', label: 'Origem', type: 'text', w: 2 },
            { k: 'obs', label: 'Observação', type: 'text', w: 3 }
          ] },
        { k: 'eventos', label: 'Eventos do dia', type: 'rows', tip: 'eventos', w: 3, addLabel: '＋ Evento',
          cols: [
            { k: 'hora_brt', label: 'Hora (Brasília)', type: 'time' },
            { k: 'evento', label: 'Evento', type: 'text', w: 3 },
            { k: 'peso', label: 'Peso', type: 'sel', opts: ['Alto', 'Médio', 'Baixo'] }
          ] },
        { sec: 'Relatório e resultado do viés · compartilhados' },
        { k: 'relatorio', label: 'Relatório', type: 'area', rows: 6, w: 3 },
        { k: 'resultado_vies', label: 'Resultado do viés', type: 'area', w: 3 },
        { sec: 'Meu dia · só seu', nota: 'Esta parte é só sua: o outro usuário não vê o seu relatório do dia, a sua lição nem se você seguiu as regras.' },
        { k: 'seguiu_regras', label: 'Seguiu as regras no dia?', type: 'bool', tip: 'seguiu' },
        { k: 'violou_stop_diario', label: 'Violou o stop diário?', type: 'bool' },
        { k: 'sem_operacao_motivo', label: 'Por que não operou?', type: 'text', w: 2 },
        { k: 'licao', label: 'Lição do dia', type: 'area', w: 3 },
        { k: 'notas', label: 'Notas', type: 'area', w: 3 }
      ]
    });
  }

  /* ----- alerta ----- */
  function alerta(ref) {
    var rec = ref && ref.id ? Store.get('alertas', ref.id) : null;
    return ficha({
      kind: 'registro', tabela: 'alertas', rec: rec, novo: !rec, chave: rec && rec.id,
      base: { data: (ref && ref.data) || hoje(), ativo: 'WIN', executado: false },
      titulo: function (S) { return S.novo ? 'Novo alerta' : 'Alerta ' + DT.dmyFull(S.draft.data) + (S.draft.hora_brt ? ' · ' + S.draft.hora_brt : ''); },
      escopo: 'p',
      msgExcluir: 'O alerta será apagado.',
      msgDuplicado: 'Já existe um alerta com a mesma data, hora, setup e ativo.',
      campos: [
        { k: 'data', label: 'Data', type: 'date', req: true },
        { k: 'hora_brt', label: 'Hora (Brasília)', type: 'time', ac: true },
        { k: 'setup', label: 'Setup', type: 'sel', opts: setupOpts, tip: 'setup' },
        { k: 'ativo', label: 'Ativo', type: 'sel', opts: ATIVOS },
        { k: 'nivel', label: 'Nível', type: 'sel', opts: [['1', '1'], ['2', '2'], ['3', '3']], coerce: 'num', tip: 'nivel' },
        { k: 'executado', label: 'Executado?', type: 'bool', tip: 'executado' },
        { k: 'resultado_hipotetico_pontos', label: 'Resultado hipotético (pontos)', type: 'num', tip: 'hipotetico' },
        { k: 'obs', label: 'Observações', type: 'area', w: 3 }
      ]
    });
  }

  /* ----- lição ----- */
  function licao(ref) {
    var rec = ref && ref.id ? Store.get('licoes', ref.id) : null;
    return ficha({
      kind: 'registro', tabela: 'licoes', rec: rec, novo: !rec, chave: rec && rec.id,
      base: { data: hoje(), status: 'hipótese', evidencia_n: 1 },
      titulo: function (S) { return S.novo ? 'Nova lição' : 'Lição de ' + DT.dmyFull(S.draft.data); },
      escopo: 'c',
      msgExcluir: 'A lição será apagada para as duas contas (fica no histórico).',
      msgDuplicado: 'Já existe uma lição com essa data e esse texto.',
      campos: [
        { k: 'data', label: 'Data', type: 'date', req: true },
        { k: 'status', label: 'Situação', type: 'sel', opts: [['hipótese', 'Hipótese'], ['confirmada', 'Confirmada']] },
        { k: 'evidencia_n', label: 'Evidências', type: 'int', tip: 'evidencia' },
        { k: 'texto', label: 'Lição', type: 'area', rows: 5, req: true, w: 3 }
      ]
    });
  }

  /* ----- estudo (semana do curso) ----- */
  function estudo(ref) {
    var chave = ref ? (ref.id || (ref.semana != null ? 's' + ref.semana : null)) : null;
    var rec = chave ? Store.get('estudos', chave) : null;
    var prox = Store.list('estudos').reduce(function (m, e) { return Math.max(m, Number(e.semana) || 0); }, 0) + 1;
    return ficha({
      kind: 'registro', tabela: 'estudos', rec: rec, novo: !rec, chave: rec && rec.id,
      base: { semana: prox, status: 'pendente' },
      titulo: function (S) { return S.novo ? 'Nova semana de estudo' : 'Semana ' + S.draft.semana + (S.draft.tema ? ' · ' + S.draft.tema : ''); },
      escopo: 'c',
      msgExcluir: 'A semana de estudo será apagada para as duas contas (fica no histórico).',
      validar: function (d, S) {
        if (S.novo && Store.has('estudos', 's' + d.semana)) return 'Já existe a semana ' + d.semana + '.';
        return null;
      },
      campos: [
        { k: 'semana', label: 'Semana nº', type: 'int', req: true, ro: true },
        { k: 'tema', label: 'Tema', type: 'text', w: 2 },
        { k: 'periodo', label: 'Período', type: 'text', ph: 'Ex.: 04–10/11' },
        { k: 'status', label: 'Situação', type: 'sel', opts: STATUS_ESTUDO },
        { k: 'apostila', label: 'Leitura da apostila', type: 'rows', w: 3, addLabel: '＋ Capítulo',
          cols: [{ k: 'cap', label: 'Capítulo', type: 'text', w: 2 }, { k: 'pag', label: 'Páginas', type: 'text' }] },
        { k: 'conceitos', label: 'Conceitos', type: 'chips', w: 3 },
        { k: 'regra_apostila', label: 'Regra da apostila', type: 'area', w: 3 },
        { k: 'exercicio', label: 'Exercício', type: 'area', w: 3 },
        { k: 'checkpoint', label: 'Checkpoint', type: 'area', w: 3 },
        { k: 'videos', label: 'Vídeos da semana', type: 'rows', w: 3, addLabel: '＋ Vídeo',
          cols: [
            { k: 'titulo', label: 'Título', type: 'text', w: 3 },
            { k: 'canal', label: 'Canal', type: 'text', w: 2 },
            { k: 'url', label: 'Link', type: 'url', w: 3 },
            { k: 'foco', label: 'Foco', type: 'text', w: 3 },
            { k: 'conferido', label: 'Conferido?', type: 'bool' },
            { k: 'obs', label: 'Observação', type: 'text', w: 3 }
          ] },
        { k: 'nota', label: 'Nota', type: 'area', w: 3 }
      ]
    });
  }

  /* ----- setup ----- */
  function setup(ref) {
    var rec = ref && ref.id ? Store.get('setups', ref.id) : null;
    return ficha({
      kind: 'registro', tabela: 'setups', rec: rec, novo: !rec, chave: rec && rec.id,
      base: { status: 'em_teste' },
      titulo: function (S) { return S.novo ? 'Novo setup' : 'Setup ' + S.draft.id + (S.draft.nome ? ' · ' + S.draft.nome : ''); },
      escopo: 'c',
      msgExcluir: 'O setup será apagado do cadastro das duas contas (fica no histórico). Operações antigas continuam guardando o nome dele.',
      validar: function (d, S) {
        if (S.novo && Store.has('setups', String(d.id).trim())) return 'Já existe um setup com esse código.';
        return null;
      },
      prepararSalvar: function (rec) { rec.id = String(rec.id).trim(); return rec; },
      campos: [
        { k: 'id', label: 'Código', type: 'text', req: true, ro: true, ph: 'Ex.: S4' },
        { k: 'nome', label: 'Nome', type: 'text', w: 2 },
        { k: 'status', label: 'Situação', type: 'sel', opts: [['em_teste', 'Em teste'], ['validado', 'Validado'], ['pausado', 'Pausado'], ['descartado', 'Descartado']] },
        { k: 'resumo', label: 'Resumo / regras do setup', type: 'area', rows: 6, w: 3 }
      ]
    });
  }

  /* ----- vídeo ----- */
  function video(ref) {
    var rec = ref && ref.id ? Store.get('videos', ref.id) : null;
    return ficha({
      kind: 'registro', tabela: 'videos', rec: rec, novo: !rec, chave: rec && rec.id,
      base: { data: hoje() },
      titulo: function (S) { return S.novo ? 'Novo vídeo' : (S.draft.titulo || 'Vídeo'); },
      escopo: 'p',
      msgExcluir: 'O vídeo será removido da lista.',
      msgDuplicado: 'Já existe um vídeo com esse título.',
      campos: [
        { k: 'titulo', label: 'Título', type: 'text', req: true, w: 3 },
        { k: 'pasta', label: 'Pasta (opcional)', type: 'text', w: 3, ph: 'Ex.: Revisões de novembro. Vídeos com a mesma pasta ficam juntos.' },
        { k: 'url', label: 'Link', type: 'url', w: 3, ph: 'https://' },
        { k: 'data', label: 'Data', type: 'date' },
        { k: 'periodo', label: 'Período', type: 'text' },
        { k: 'recorte', label: 'Trecho', type: 'text' },
        { k: 'arquivo', label: 'Arquivo', type: 'text', w: 3 },
        { k: 'resumo', label: 'Resumo', type: 'area', rows: 5, w: 3 }
      ]
    });
  }

  /* ----- conteúdo (notícias, cursos, YouTube, links) ----- */
  function conteudo(ref) {
    var rec = ref && ref.id ? Store.get('conteudo', ref.id) : null;
    return ficha({
      kind: 'registro', tabela: 'conteudo', rec: rec, novo: !rec, chave: rec && rec.id,
      base: { tipo: 'link', data: hoje(), compartilhado: false, tags: [] },
      titulo: function (S) { return S.novo ? 'Novo conteúdo' : (S.draft.titulo || 'Conteúdo'); },
      escopo: 'p',
      msgExcluir: 'O item será removido da sua lista (e da lista de quem você compartilhou).',
      msgDuplicado: 'Já existe um item com esse título.',
      campos: [
        { k: 'tipo', label: 'Tipo', type: 'sel', opts: [['noticia', 'Notícia'], ['curso', 'Curso'], ['youtube', 'YouTube'], ['link', 'Link']], req: true },
        { k: 'titulo', label: 'Título', type: 'text', req: true, w: 2 },
        { k: 'url', label: 'Link', type: 'url', w: 3, ph: 'https://' },
        { k: 'fonte', label: 'Fonte / canal', type: 'text' },
        { k: 'data', label: 'Data', type: 'date' },
        { k: 'compartilhado', label: 'Compartilhar com o outro usuário?', type: 'bool', tip: 'compartilhado' },
        { k: 'resumo', label: 'Resumo', type: 'area', rows: 5, w: 3 },
        { k: 'tags', label: 'Etiquetas', type: 'chips', w: 3, sugg: function () { return frequentes('conteudo', 'tags', []); } }
      ]
    });
  }

  /* ----- curso (documento único) ----- */
  function curso() {
    return ficha({
      kind: 'doc', tabela: 'curso', chave: 'curso', podeExcluir: false, escopo: 'c',
      carregar: function () { return Store.doc('curso') || clone(DT.D && DT.D.curso) || {}; },
      rec: Store.doc('curso') || clone(DT.D && DT.D.curso) || {},
      titulo: function () { return 'Curso e método'; },
      prepararSalvar: function (rec) { rec.atualizado_em = hoje(); return rec; },
      campos: [
        { k: 'nome', label: 'Nome do curso', type: 'text', w: 2 },
        { k: 'descricao', label: 'Descrição', type: 'area', w: 3 },
        { sec: 'Material de estudo' },
        { k: 'material.titulo', label: 'Título', type: 'text', w: 2 },
        { k: 'material.autor', label: 'Autor', type: 'text' },
        { k: 'material.paginas', label: 'Páginas', type: 'int' },
        { k: 'material.nota', label: 'Nota', type: 'area', w: 3 },
        { sec: 'Método' },
        { k: 'metodo', label: 'Passos do método', type: 'rows', arr: true, w: 3, addLabel: '＋ Passo',
          cols: [{ k: 0, label: 'Passo', type: 'text' }, { k: 1, label: 'Descrição', type: 'text', w: 4 }] },
        { k: 'regras', label: 'Regras', type: 'lines', w: 3 },
        { k: 'avisos', label: 'Avisos', type: 'lines', w: 3 }
      ]
    });
  }

  /* ----- parâmetros (documento "config") ----- */
  function config() {
    var campos = [
      { sec: 'Capital e risco · só seu', nota: 'Só você vê e edita estes valores: eles não aparecem para o outro usuário.' },
      { k: 'capital_inicial', label: 'Capital inicial (R$)', type: 'num', tip: 'capital' },
      { k: 'risco_por_op_pct', label: 'Risco por operação (%)', type: 'num', tip: 'risco_op' },
      { k: 'stop_diario_pct', label: 'Limite de perda do dia (%)', type: 'num', tip: 'stop_dia' },
      { k: 'stop_mensal_pct', label: 'Limite de perda do mês (%)', type: 'num', tip: 'stop_mes' },
      { k: 'meta_diaria_pct', label: 'Meta diária (%)', type: 'num', tip: 'meta_dia' },
      { k: 'teto_diario_pct', label: 'Teto diário (%)', type: 'num', nota: 'Vazio = sem teto.' },
      { k: 'max_ops_dia', label: 'Máximo de operações por dia', type: 'int' },
      { k: 'ops_extras_apos_meta', label: 'Operações extras após a meta?', type: 'bool', noEmpty: true, tip: 'extras' },
      { sec: 'Projeções e impostos · só seu' },
      { k: 'reinvestir_meses', label: 'Meses de reinvestimento', type: 'int', tip: 'reinvestir' },
      { k: 'dias_uteis_mes', label: 'Dias úteis por mês', type: 'int' },
      { k: 'ir_pct', label: 'Imposto de renda (%)', type: 'num', tip: 'ir' },
      { k: 'irrf_pct', label: 'IRRF "dedo-duro" (%)', type: 'num', tip: 'irrf' },
      { sec: 'Mini índice (WIN)', nota: 'O contrato vigente e o valor do ponto valem para as duas contas. O custo por contrato (corretora) é só seu.' },
      { k: 'ativos.WIN.contrato', label: 'Contrato vigente', type: 'text', ph: 'Ex.: WINZ26' },
      { k: 'ativos.WIN.ponto', label: 'Valor do ponto (R$)', type: 'num', tip: 'ponto' },
      { k: 'ativos.WIN.custo_contrato', label: 'Custo por contrato (R$)', type: 'num', tip: 'custo' },
      { sec: 'Mini dólar (WDO)' },
      { k: 'ativos.WDO.contrato', label: 'Contrato vigente', type: 'text', ph: 'Ex.: WDOZ26' },
      { k: 'ativos.WDO.ponto', label: 'Valor do ponto (R$)', type: 'num', tip: 'ponto' },
      { k: 'ativos.WDO.custo_contrato', label: 'Custo por contrato (R$)', type: 'num', tip: 'custo' },
      { sec: 'Critérios para conta real · compartilhado' },
      { k: 'criterios_real.min_ops', label: 'Mínimo de operações', type: 'int', tip: 'criterios' },
      { k: 'criterios_real.aderencia_pct', label: 'Aderência às regras (%)', type: 'num' },
      { k: 'criterios_real.fator_lucro', label: 'Fator de lucro mínimo', type: 'num' },
      { k: 'criterios_real.dd_max_pct', label: 'Drawdown máximo (%)', type: 'num' },
      { k: 'criterios_real.min_ops_por_setup', label: 'Mínimo de operações por setup', type: 'int' },
      { sec: 'Calendário e rotina · compartilhado', nota: 'Feriados e checklist valem para as duas contas, e cada mudança entra no histórico.' },
      { k: 'feriados', label: 'Feriados (sem pregão)', type: 'chips', w: 3, ph: 'AAAA-MM-DD e Enter' },
      { k: 'checklist', label: 'Checklist antes de operar', type: 'lines', rows: 6, w: 3 }
    ];
    campos.forEach(function (f) { if (f.k && M.cfgPessoal(f.k)) f.p = true; });     // o que é pessoal é gravado em "config_pessoal"
    return ficha({
      kind: 'doc', tabela: 'config', chave: 'config', podeExcluir: false, escopo: 'm',
      carregar: function () { return clone(DT.D && DT.D.cfg) || {}; },
      rec: clone(DT.D && DT.D.cfg) || {},
      titulo: function () { return 'Parâmetros do diário'; },
      // grava só o que você mudou (os valores padrão do app continuam valendo para o resto), cada coisa no seu documento:
      // compartilhado -> "config" (as duas contas) e pessoal -> "config_pessoal" (só a sua)
      gravar: async function (rec, S, force) {
        var comp = clone(Store.doc('config')) || {}, pess = clone(Store.doc('config_pessoal')) || {}, mexeuC = false, mexeuP = false;
        campos.forEach(function (f) {
          if (!f.k || same(getp(rec, f.k), getp(S.orig, f.k))) return;
          if (f.p) { setp(pess, f.k, getp(rec, f.k)); mexeuP = true; } else { setp(comp, f.k, getp(rec, f.k)); mexeuC = true; }
        });
        if (mexeuC) {
          var cur = Store.docRow('config');
          if (!force && S.meta.upd != null && cur && !sameTs(cur.updated_at, S.meta.upd)) { var ec = new Error('conflito'); ec.conflito = true; throw ec; }
          await Store.saveDoc('config', comp, 'manual');
        }
        if (mexeuP) await Store.saveDoc('config_pessoal', pess, 'manual');
      },
      campos: campos
    });
  }

  /* ----- disciplina: o seu degrau (pessoal; o protocolo é compartilhado) ----- */
  function disciplinaPessoal() {
    return ficha({
      kind: 'doc', tabela: 'disciplina_pessoal', chave: 'disciplina_pessoal', podeExcluir: false, escopo: 'p', small: false,
      carregar: function () { return Store.doc('disciplina_pessoal') || {}; },
      rec: Store.doc('disciplina_pessoal') || {},
      titulo: function () { return 'Meu degrau de disciplina'; },
      campos: [
        { k: 'degrau', label: 'Degrau atual', type: 'int', req: true, nota: 'Quantas operações por dia você pode fazer neste degrau (veja a escada na aba Disciplina).' },
        { k: 'vale_desde', label: 'Vale desde', type: 'date' },
        { k: 'aceite', label: 'Aceite do contrato', type: 'text', w: 3, ph: 'Ex.: aceitei o contrato em 01/12/2026' }
      ]
    });
  }

  DT.F = { historico: historico, resumoEdicao: resumoEdicao, fecharTodas: fecharTodas, temAlteracoes: temAlteracoes, disciplinaPessoal: disciplinaPessoal, ficha: ficha, confirmar: confirmar, op: op, dia: dia, alerta: alerta, licao: licao, estudo: estudo, setup: setup, video: video, conteudo: conteudo, curso: curso, config: config };
})();
