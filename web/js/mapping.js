/* ============================================================
   DTMap — conversão entre o formato do diário (window.DIARIO) e as
   linhas do banco, e a regra de o que é COMPARTILHADO x PESSOAL.
   Usado pelo navegador (store.js) e pelo script do Claude (scripts/diario-cli.mjs),
   por isso é um módulo UMD.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DTMap = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // tabelas de registros. "dias_pessoal" guarda a parte pessoal do dia e é juntada ao dia ao montar o RAW.
  var TABELAS = ['setups', 'agenda', 'dias', 'operacoes', 'alertas', 'licoes', 'estudos', 'videos', 'conteudo', 'dias_pessoal'];
  var LISTAS = ['setups', 'agenda', 'dias', 'operacoes', 'alertas', 'licoes', 'estudos', 'videos'];   // as que entram no RAW
  var COMPARTILHADAS = { setups: 1, agenda: 1, dias: 1, estudos: 1, licoes: 1 };                  // todas as contas leem e editam o mesmo registro
  var COM_DATA = { agenda: 1, dias: 1, operacoes: 1, alertas: 1, licoes: 1, dias_pessoal: 1 };

  // documentos únicos: compartilhados (um para o grupo) e pessoais (um por conta)
  var DOCS_COMP = ['config', 'curso', 'disciplina', 'backtests', 'backtests_candles'];
  var DOCS_PESS = ['meta', 'config_pessoal', 'disciplina_pessoal'];
  var DOCS = DOCS_COMP.concat(DOCS_PESS);
  var ORIGENS = ['claude', 'manual', 'importado'];
  var TIPOS_CONTEUDO = ['noticia', 'curso', 'youtube', 'link'];

  // o que é pessoal dentro de cada documento/registro misto
  var PESSOAIS_DIA = ['licao', 'seguiu_regras', 'violou_stop_diario', 'sem_operacao_motivo', 'notas'];
  var PESSOAIS_CFG = ['capital_inicial', 'risco_por_op_pct', 'stop_diario_pct', 'stop_mensal_pct', 'meta_diaria_pct', 'teto_diario_pct',
    'max_ops_dia', 'ops_extras_apos_meta', 'reinvestir_meses', 'retiradas', 'dias_uteis_mes', 'ir_pct', 'irrf_pct'];   // + ativos.*.custo_contrato
  var PESSOAIS_DISC = ['vale_desde', 'degrau', 'aceite', 'baseline', 'placar'];

  function isObj(x) { return x !== null && typeof x === 'object' && !Array.isArray(x); }
  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function deepMerge(a, b) {
    if (!isObj(a) || !isObj(b)) return b === undefined ? a : b;
    var o = {};
    Object.keys(a).forEach(function (k) { o[k] = a[k]; });
    Object.keys(b).forEach(function (k) { o[k] = (k in a) ? deepMerge(a[k], b[k]) : b[k]; });
    return o;
  }

  function ehCompartilhada(t) { return !!COMPARTILHADAS[t]; }
  function ehDocCompartilhado(k) { return DOCS_COMP.indexOf(k) >= 0; }
  /** alvo do "upsert" no banco: a chave é única no grupo (compartilhada) ou por conta (pessoal) */
  function conflito(t) { return COMPARTILHADAS[t] ? 'chave' : 'user_id,chave'; }
  function conflitoDoc(k) { return ehDocCompartilhado(k) ? 'chave' : 'user_id,chave'; }
  function tabelaDoc(k) { return ehDocCompartilhado(k) ? 'documentos_compartilhados' : 'documentos'; }

  /* ---------- divisão pessoal x compartilhado ---------- */
  function splitChaves(obj, pessoais) {
    var comp = {}, pess = {};
    Object.keys(obj || {}).forEach(function (k) { (pessoais.indexOf(k) >= 0 ? pess : comp)[k] = obj[k]; });
    return { comp: comp, pess: pess };
  }
  /** dia: pré-abertura (compartilhada) x relatório do dia (pessoal) */
  function splitDia(rec) { return splitChaves(rec, PESSOAIS_DIA); }
  function mergeDia(comp, pess) {
    var o = Object.assign({}, comp || {});
    Object.keys(pess || {}).forEach(function (k) { if (PESSOAIS_DIA.indexOf(k) >= 0) o[k] = pess[k]; });
    return o;
  }
  /** config: capital, risco, limites e custo por contrato são pessoais */
  function splitConfig(cfg) {
    var s = splitChaves(cfg, PESSOAIS_CFG), ativos = s.comp.ativos;
    if (isObj(ativos)) {
      var ativosC = {}, ativosP = {};
      Object.keys(ativos).forEach(function (a) {
        var v = ativos[a];
        if (!isObj(v)) { ativosC[a] = v; return; }
        var c = Object.assign({}, v);
        if ('custo_contrato' in c) { ativosP[a] = { custo_contrato: c.custo_contrato }; delete c.custo_contrato; }
        ativosC[a] = c;
      });
      s.comp.ativos = ativosC;
      if (Object.keys(ativosP).length) s.pess.ativos = ativosP;
    }
    return s;
  }
  function mergeConfig(comp, pess) { return deepMerge(comp || {}, pess || {}); }
  function splitDisciplina(d) { return splitChaves(d, PESSOAIS_DISC); }
  function mergeDisciplina(comp, pess) { return deepMerge(comp || {}, pess || {}); }
  /** a qual documento (e escopo) pertence um caminho "a.b.c" de config */
  function cfgPessoal(path) {
    var p = String(path).split('.');
    return PESSOAIS_CFG.indexOf(p[0]) >= 0 || (p[0] === 'ativos' && p[2] === 'custo_contrato');
  }

  function slug(s) {
    return String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function uuid() {
    var c = (typeof crypto !== 'undefined') ? crypto : null;
    if (c && c.randomUUID) return c.randomUUID();
    var b = new Uint8Array(16);
    if (c && c.getRandomValues) c.getRandomValues(b); else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    var h = Array.prototype.map.call(b, function (x) { return ('0' + x.toString(16)).slice(-2); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  /** Próximo id de operação do dia: "YYYY-MM-DD-NN". */
  function novoIdOp(data, idsExistentes) {
    var usados = {};
    (idsExistentes || []).forEach(function (i) { usados[String(i)] = 1; });
    for (var n = 1; n < 1000; n++) {
      var id = data + '-' + (n < 10 ? '0' : '') + n;
      if (!usados[id]) return id;
    }
    return data + '-' + uuid().slice(0, 6);
  }

  /** Chave natural de um registro (única dentro da conta, ou do grupo nas compartilhadas). */
  function keyFor(t, r) {
    r = r || {};
    if (r.id != null && r.id !== '') return String(r.id);
    switch (t) {
      case 'dias': case 'dias_pessoal': return r.data ? String(r.data) : uuid();
      case 'estudos': return r.semana != null ? 's' + r.semana : uuid();
      case 'agenda': return [r.data, r.hora_brt || '', slug(r.evento).slice(0, 40)].join('|');
      case 'alertas': return [r.data, r.hora_brt || '', r.setup || '', r.ativo || ''].join('|');
      case 'licoes': return r.data + '|' + slug(r.texto).slice(0, 40);
      case 'videos': return slug(r.titulo || r.url || '') || uuid();
      default: return uuid();
    }
  }

  /** Cópia do registro sem id e sem propriedades internas (_algo). */
  function limpa(rec) {
    var o = {};
    Object.keys(rec || {}).forEach(function (k) {
      if (k === 'id' || k.charAt(0) === '_') return;
      if (rec[k] === undefined) return;
      o[k] = rec[k];
    });
    return o;
  }

  /** registro do diário -> campos da linha do banco */
  function toRow(t, rec, origem, chave) {
    var dados = limpa(rec);
    var row = { chave: chave || keyFor(t, rec), dados: dados, origem: origem || 'manual' };
    if (COM_DATA[t]) row.data = rec.data;
    if (t === 'conteudo') {
      row.tipo = rec.tipo || 'link';
      row.compartilhado = !!rec.compartilhado;
      delete dados.tipo; delete dados.compartilhado;
    }
    return row;
  }

  /** linha do banco -> registro no formato do diário */
  function fromRow(t, row) {
    var r = Object.assign({}, row.dados || {});
    r.id = row.chave;
    if (COM_DATA[t] && row.data) r.data = String(row.data).slice(0, 10);
    if (t === 'conteudo') { r.tipo = row.tipo || 'link'; r.compartilhado = !!row.compartilhado; r._dono = row.user_id || null; }
    r._origem = row.origem || 'manual';
    r._upd = row.updated_at || null;
    r._id = row._id || row.id || null;
    r._por = row.atualizado_por || null;            // quem editou por último (tabelas compartilhadas)
    return r;
  }

  function dadosDoc(docs, k) { return docs && docs[k] ? (docs[k].dados || docs[k]) : null; }

  /** tabelas em memória (Map chave->linha) + documentos -> objeto RAW (formato window.DIARIO) */
  function rawFrom(tabelas, docs) {
    var raw = {};
    LISTAS.forEach(function (t) {
      raw[t] = Array.from((tabelas[t] || new Map()).values()).map(function (row) { return fromRow(t, row); });
    });
    // dia = pré-abertura (compartilhada) + relatório do dia (pessoal), juntos pela data
    var pess = {};
    Array.from((tabelas.dias_pessoal || new Map()).values()).forEach(function (row) { pess[row.chave] = fromRow('dias_pessoal', row); });
    var vistos = {};
    raw.dias = raw.dias.map(function (d) {
      vistos[d.id] = 1;
      var p = pess[d.id];
      return p ? Object.assign(mergeDia(d, p), { _updP: p._upd }) : d;
    });
    Object.keys(pess).forEach(function (k) {     // dia só com a parte pessoal (ex.: "dia sem operação") também aparece
      if (!vistos[k]) { var p = pess[k]; raw.dias.push(Object.assign({}, p, { _updP: p._upd })); }
    });
    raw.dias.sort(function (a, b) { return String(a.data) < String(b.data) ? -1 : String(a.data) > String(b.data) ? 1 : 0; });

    var cfgC = dadosDoc(docs, 'config'), cfgP = dadosDoc(docs, 'config_pessoal');
    if (cfgC || cfgP) raw.config = mergeConfig(cfgC, cfgP);
    var curso = dadosDoc(docs, 'curso'); if (curso) raw.curso = Object.assign({}, curso);
    var disc = dadosDoc(docs, 'disciplina'), discP = dadosDoc(docs, 'disciplina_pessoal');
    if (disc || discP) raw.disciplina = mergeDisciplina(disc, discP);
    var bt = dadosDoc(docs, 'backtests'); if (bt) raw.backtests = Object.assign({}, bt);
    var cand = dadosDoc(docs, 'backtests_candles'); if (cand) raw.backtests_candles = Object.assign({}, cand);
    var meta = dadosDoc(docs, 'meta'); if (meta) raw.meta = Object.assign({}, meta);
    return raw;
  }

  /**
   * objeto no formato window.DIARIO -> linhas para gravar (usado na importação).
   * docs: { chave-do-documento: dados } já dividido em compartilhado/pessoal.
   * linhas: [{tabela, row}] — o dia vira uma linha em "dias" e (se tiver parte pessoal) outra em "dias_pessoal".
   */
  function rowsFromRaw(raw, origem) {
    origem = origem || 'importado';
    raw = raw || {};
    var out = { docs: {}, linhas: [] };
    var obj = function (k) { return raw[k] && typeof raw[k] === 'object' && !Array.isArray(raw[k]); };
    if (obj('config')) { var c = splitConfig(raw.config); if (Object.keys(c.comp).length) out.docs.config = c.comp; if (Object.keys(c.pess).length) out.docs.config_pessoal = c.pess; }
    if (obj('curso')) out.docs.curso = raw.curso;
    if (obj('meta')) out.docs.meta = raw.meta;
    if (obj('disciplina')) { var d = splitDisciplina(raw.disciplina); if (Object.keys(d.comp).length) out.docs.disciplina = d.comp; if (Object.keys(d.pess).length) out.docs.disciplina_pessoal = d.pess; }
    if (obj('backtests')) out.docs.backtests = raw.backtests;
    if (obj('backtests_candles')) out.docs.backtests_candles = raw.backtests_candles;

    LISTAS.concat(['conteudo']).forEach(function (t) {
      (raw[t] || []).forEach(function (rec) {
        if (COM_DATA[t] && !rec.data) return;
        if (t === 'dias') {
          var s = splitDia(rec);
          out.linhas.push({ tabela: 'dias', row: toRow('dias', s.comp, origem, keyFor('dias', rec)) });
          if (Object.keys(s.pess).length) out.linhas.push({ tabela: 'dias_pessoal', row: toRow('dias_pessoal', Object.assign({ data: rec.data }, s.pess), origem, keyFor('dias', rec)) });
          return;
        }
        out.linhas.push({ tabela: t, row: toRow(t, rec, origem) });
      });
    });
    return out;
  }

  return {
    TABELAS: TABELAS, LISTAS: LISTAS, COMPARTILHADAS: COMPARTILHADAS, COM_DATA: COM_DATA,
    DOCS: DOCS, DOCS_COMP: DOCS_COMP, DOCS_PESS: DOCS_PESS, ORIGENS: ORIGENS, TIPOS_CONTEUDO: TIPOS_CONTEUDO,
    PESSOAIS_DIA: PESSOAIS_DIA, PESSOAIS_CFG: PESSOAIS_CFG, PESSOAIS_DISC: PESSOAIS_DISC,
    ehCompartilhada: ehCompartilhada, ehDocCompartilhado: ehDocCompartilhado, conflito: conflito, conflitoDoc: conflitoDoc, tabelaDoc: tabelaDoc,
    splitDia: splitDia, mergeDia: mergeDia, splitConfig: splitConfig, mergeConfig: mergeConfig,
    splitDisciplina: splitDisciplina, mergeDisciplina: mergeDisciplina, cfgPessoal: cfgPessoal, deepMerge: deepMerge, clone: clone,
    slug: slug, uuid: uuid, novoIdOp: novoIdOp, keyFor: keyFor, limpa: limpa, toRow: toRow, fromRow: fromRow,
    rawFrom: rawFrom, rowsFromRaw: rowsFromRaw
  };
});
