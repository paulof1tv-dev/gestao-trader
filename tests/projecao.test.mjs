// Testes do núcleo de web/js/projecao.js (base de candles do pregão anterior, projeção de hoje e geometria do gráfico).
// Rodar:  node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const C = require('../web/js/cenarios.js');
const P = require('../web/js/projecao.js');

/** n velas de 5 min [minuto, o, h, l, c], sempre coerentes (h >= max(o,c), l <= min(o,c)). */
const velas = (n, t0 = 600, preco = 175000) => Array.from({ length: n }, (_, i) => {
  const o = preco + i * 10, c = o + (i % 2 ? -20 : 25);
  return [t0 + i * 5, o, Math.max(o, c) + 15, Math.min(o, c) - 15, c];
});
const BASE = { data: '2026-12-01', ativo: 'WIN', origem: 'estudo', m5: velas(84) };
const passo = (t, preco, tipo = 'nota', texto = '') => ({ t, preco, tipo, texto });
const cen = (id, direcao, peso, extra) => Object.assign({ id, nome: id, direcao, peso, nivel_condicao: 174000, alvos: [{ preco: 173000 }] }, extra);
const prep = (lista, extra) => P.preparar(C.normalizar(Object.assign({ referencia: 174700, base: BASE, lista }, extra)));

/* ---------- normalizarBase ---------- */

test('normalizarBase aceita os candles do estudo, ordenados por minuto', () => {
  const b = P.normalizarBase(Object.assign({}, BASE, { m5: velas(12).reverse() }));
  assert.equal(b.origem, 'estudo');
  assert.equal(b.deslocamento, null);
  assert.equal(b.velas.length, 12);
  assert.deepEqual(b.velas.map((v) => v.t), b.velas.map((v) => v.t).slice().sort((a, c) => a - c));
  assert.deepEqual(Object.keys(b.velas[0]), ['t', 'o', 'h', 'l', 'c']);
});

test('normalizarBase descarta vela ruim ou repetida e mantém o resto', () => {
  const ruins = [[1000, 10, 5, 8, 9], [9999, 1, 2, 0, 1], [610, NaN, 1, 1, 1], null, 'a', [600, 1, 2, 0, 1]];
  const b = P.normalizarBase(Object.assign({}, BASE, { m5: velas(12).concat(ruins) }));
  assert.equal(b.velas.length, 12);
  assert.equal(b.velas[0].c, velas(12)[0][4], 'a vela repetida não substitui a primeira');
});

test('normalizarBase recusa base fraca', () => {
  const com = (extra) => Object.assign({}, BASE, extra);
  for (const ruim of [null, 'x', {}, com({ m5: velas(9) }), com({ data: '01/12/2026' }), com({ origem: 'chute' }),
    com({ origem: 'ibovespa' }), com({ origem: 'ibovespa', deslocamento: 'mil' })]) {
    assert.equal(P.normalizarBase(ruim), null, JSON.stringify(ruim));
  }
  assert.equal(P.normalizarBase(com({ origem: 'ibovespa', deslocamento: 1402 })).deslocamento, 1402);
});

/* ---------- normalizarProjecao ---------- */

test('normalizarProjecao limita passos e zonas e corta o texto', () => {
  const passos = Array.from({ length: 12 }, (_, i) => passo(545 + i * 5, 174000 + i, 'bos', 'x'.repeat(60)));
  const zonas = Array.from({ length: 6 }, (_, i) => ({ t1: 550, t2: 600, de: 174100 + i, ate: 174200, tipo: 'fvg', texto: 'FVG' }));
  const p = P.normalizarProjecao({ passos, zonas });
  assert.equal(p.passos.length, 8);
  assert.equal(p.zonas.length, 4);
  assert.equal(p.passos[0].texto.length, 40);
  assert.ok(p.passos[0].texto.endsWith('…'));
});

test('normalizarProjecao troca tipo desconhecido, ordena e descarta hora fora do pregão', () => {
  const p = P.normalizarProjecao({ passos: [passo(600, 2, 'chute'), passo(539, 1), passo(1106, 3), passo(560, 4, 'entrada'), passo(570, 'x')] });
  assert.deepEqual(p.passos.map((s) => [s.t, s.tipo]), [[560, 'entrada'], [600, 'nota']]);
});

test('normalizarProjecao arruma zona invertida e devolve null sem nada válido', () => {
  const p = P.normalizarProjecao({ zonas: [{ t1: 600, t2: 550, de: 174300, ate: 174100, tipo: 'xx' }] });
  assert.deepEqual(p.zonas[0], { t1: 550, t2: 600, de: 174100, ate: 174300, tipo: 'faixa', texto: '' });
  for (const nada of [{}, { passos: [] }, null, 'x', { passos: [{ t: 'a' }] }]) assert.equal(P.normalizarProjecao(nada), null, JSON.stringify(nada));
});

/* ---------- preparar ---------- */

test('preparar monta as vistas pelo mapa de direção', () => {
  const p = prep([cen('baixa', 'baixa'), cen('alta', 'alta'), cen('indef', 'neutro', 'principal')]);
  assert.deepEqual(p.vistas.map((v) => v.id), ['comprado', 'vendido', 'fora']);
  assert.deepEqual(p.vistas.map((v) => v.cenario.id), ['alta', 'baixa', 'indef']);
  assert.equal(p.inicial, 'fora');
});

test('preparar prefere o cenário principal da mesma direção; sem principal abre a primeira aba', () => {
  const dois = prep([cen('a1', 'alta'), cen('a2', 'alta', 'principal')]);
  assert.equal(dois.vistas[0].cenario.id, 'a2');
  assert.equal(dois.inicial, 'comprado');
  const sem = prep([cen('b', 'baixa'), cen('a', 'alta')]);
  assert.equal(sem.inicial, 'comprado');
});

test('preparar cria Fora só com a faixa e não cria sem nada', () => {
  const faixa = { de: 174100, ate: 174695, rotulo: 'faixa' };
  const so = prep([cen('a', 'alta')], { faixa });
  const fora = so.vistas.find((v) => v.id === 'fora');
  assert.ok(fora);
  assert.equal(fora.cenario, null);
  assert.equal(prep([cen('a', 'alta')]).vistas.some((v) => v.id === 'fora'), false);
});

test('preparar devolve null sem base válida', () => {
  assert.equal(prep([cen('a', 'alta')], { base: null }), null);
  assert.equal(prep([cen('a', 'alta')], { base: Object.assign({}, BASE, { m5: velas(9) }) }), null);
  assert.equal(P.preparar(null), null);
});

test('preparar liga a projeção normalizada à vista', () => {
  const com = prep([cen('a', 'alta', null, { projecao: { passos: [passo(560, 174100, 'entrada'), passo(600, 173825, 'alvo')] } })]);
  assert.equal(com.vistas[0].projecao.passos.length, 2);
  assert.equal(prep([cen('a', 'alta')]).vistas[0].projecao, null);
});

/* ---------- selo ---------- */

test('selo descreve a origem dos candles', () => {
  const estudo = P.normalizarBase(BASE);
  assert.equal(P.selo(estudo), 'WIN · pregão 01/12 · candles do estudo');
  const ibov = P.normalizarBase(Object.assign({}, BASE, { origem: 'ibovespa', deslocamento: 1402 }));
  assert.ok(P.selo(ibov).includes('aproximado: Ibovespa, +1.402 pts, sem 09:00–10:00'), P.selo(ibov));
  const neg = P.normalizarBase(Object.assign({}, BASE, { origem: 'ibovespa', deslocamento: -350 }));
  assert.ok(P.selo(neg).includes('−350 pts'), P.selo(neg));
});
