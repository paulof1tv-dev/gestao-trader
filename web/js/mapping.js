/* ============================================================
   DTMap — conversão entre o formato do diário (window.DIARIO) e as
   linhas do banco. Usado pelo navegador (store.js) e pelo script do
   Claude (scripts/diario-cli.mjs), por isso é um módulo UMD.
   ============================================================ */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DTMap = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var TABELAS = ['setups', 'agenda', 'dias', 'operacoes', 'alertas', 'licoes', 'estudos', 'videos', 'conteudo'];
  var LISTAS = ['setups', 'agenda', 'dias', 'operacoes', 'alertas', 'licoes', 'estudos', 'videos'];   // as que entram no RAW
  var COM_DATA = { agenda: 1, dias: 1, operacoes: 1, alertas: 1, licoes: 1 };
  var DOCS = ['config', 'curso', 'meta'];
  var ORIGENS = ['claude', 'manual', 'importado'];
  var TIPOS_CONTEUDO = ['noticia', 'curso', 'youtube', 'link'];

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

  /** Chave natural de um registro (única dentro da conta). */
  function keyFor(t, r) {
    r = r || {};
    if (r.id != null && r.id !== '') return String(r.id);
    switch (t) {
      case 'dias': return r.data ? String(r.data) : uuid();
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
    return r;
  }

  /** tabelas em memória (Map chave->linha) + documentos -> objeto RAW */
  function rawFrom(tabelas, docs) {
    var raw = {};
    LISTAS.forEach(function (t) {
      raw[t] = Array.from((tabelas[t] || new Map()).values()).map(function (row) { return fromRow(t, row); });
    });
    DOCS.forEach(function (k) { if (docs && docs[k]) raw[k] = Object.assign({}, docs[k].dados || docs[k]); });
    return raw;
  }

  /** objeto no formato window.DIARIO -> linhas para gravar (usado na importação) */
  function rowsFromRaw(raw, origem) {
    origem = origem || 'importado';
    var out = { docs: {}, linhas: [] };
    DOCS.forEach(function (k) { if (raw && raw[k] && typeof raw[k] === 'object') out.docs[k] = raw[k]; });
    LISTAS.concat(['conteudo']).forEach(function (t) {
      ((raw && raw[t]) || []).forEach(function (rec) {
        if (COM_DATA[t] && !rec.data) return;
        var row = toRow(t, rec, origem);
        out.linhas.push({ tabela: t, row: row });
      });
    });
    return out;
  }

  return {
    TABELAS: TABELAS, LISTAS: LISTAS, COM_DATA: COM_DATA, DOCS: DOCS, ORIGENS: ORIGENS, TIPOS_CONTEUDO: TIPOS_CONTEUDO,
    slug: slug, uuid: uuid, novoIdOp: novoIdOp, keyFor: keyFor, limpa: limpa, toRow: toRow, fromRow: fromRow,
    rawFrom: rawFrom, rowsFromRaw: rowsFromRaw
  };
});
