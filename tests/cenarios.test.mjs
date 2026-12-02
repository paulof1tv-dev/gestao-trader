// Testes do núcleo de web/js/cenarios.js (validação e geometria do gráfico dos cenários do plano).
// Rodar:  node --test tests/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const C = require('../web/js/cenarios.js');
const DTMap = require('../web/js/mapping.js');

/** O exemplo do desenho: um cenário só («Baixa»). */
const DESENHO = {
  ativo: 'WIN',
  referencia: 174700,
  faixa: { de: 174100, ate: 174695, rotulo: 'faixa 09:00–09:30 (PIB)' },
  lista: [{
    id: 'baixa', nome: 'Baixa', direcao: 'baixa', peso: 'alternativo',
    condicao: '2 fechamentos 5min abaixo de 174.100 sem recuperar',
    nivel_condicao: 174100,
    entrada: 'S1 no retorno ao OB/FVG ou S2 no reteste de 174.100 por baixo',
    alvos: [{ preco: 173825, rotulo: '−275 pts · R$ 55' }],
    invalida: { preco: 174695, texto: '5min fecha acima de 174.695' },
  }],
};

/** Os três cenários do plano de 02/12/2026 (baixa, alta, indefinido). */
const TRES = {
  ativo: 'WIN',
  referencia: 174700,
  faixa: { de: 174100, ate: 174695, rotulo: 'faixa 09:00–09:30 (PIB)' },
  lista: [
    {
      id: 'baixa', nome: 'Baixa', direcao: 'baixa', peso: 'alternativo',
      condicao: '2 fechamentos 5min abaixo de 174.100 sem recuperar', nivel_condicao: 174100,
      entrada: 'S1 no retorno ao OB/FVG', invalida: { preco: 174695, texto: '5min fecha acima de 174.695' },
      alvos: [{ preco: 173825, rotulo: '−275 pts' }, { preco: 173720, rotulo: '−380 pts' }, { preco: 172000, rotulo: '−2.100 pts' }],
    },
    {
      id: 'alta', nome: 'Alta', direcao: 'alta', peso: 'alternativo',
      condicao: '2 fechamentos 5min acima de 174.695 sem retorno', nivel_condicao: 174695,
      entrada: 'S2 no retorno ao flip 174.695', invalida: { preco: 174100, texto: 'fechamento 5min abaixo de 174.100' },
      alvos: [{ preco: 177805, rotulo: '+3.110 pts' }],
    },
    {
      id: 'indefinido', nome: 'Indefinido', direcao: 'neutro', peso: 'principal',
      condicao: 'esperar 2 velas 5min fechadas', nivel_condicao: 174100, entrada: 'só retorno com gatilho',
      alvos: [{ preco: 174695, rotulo: '2º alvo' }],
    },
  ],
};

const um = (extra) => ({ lista: [Object.assign({ nome: 'A', nivel_condicao: 100 }, extra)] });

test('normalizar devolve null quando não há cenário válido', () => {
  for (const ruim of [undefined, null, 'x', 42, {}, { lista: [] }, { lista: 'x' }, { lista: [{ nome: 'A' }] }]) {
    assert.equal(C.normalizar(ruim), null, JSON.stringify(ruim));
  }
});

test('normalizar lê o cenário do desenho', () => {
  const n = C.normalizar(DESENHO);
  assert.equal(n.ativo, 'WIN');
  assert.equal(n.referencia, 174700);
  assert.deepEqual({ de: n.faixa.de, ate: n.faixa.ate }, { de: 174100, ate: 174695 });
  const c = n.lista[0];
  assert.equal(c.direcao, 'baixa');
  assert.equal(c.peso, 'alternativo');
  assert.equal(c.nivelCondicao, 174100);
  assert.equal(c.alvos.length, 1);
  assert.equal(c.invalida.preco, 174695);
  assert.equal(c.condicao, '2 fechamentos 5min abaixo de 174.100 sem recuperar');
});

test('normalizar ignora níveis que não são números', () => {
  const n = C.normalizar(um({ alvos: [{ preco: '173.825' }, { preco: NaN }, { preco: 173720 }, null] }));
  assert.deepEqual(n.lista[0].alvos.map((a) => a.preco), [173720]);
});

test('valores desconhecidos caem no padrão seguro', () => {
  const c = C.normalizar(um({ direcao: 'diagonal', peso: 'altíssimo' })).lista[0];
  assert.equal(c.direcao, 'neutro');
  assert.equal(c.peso, null);
});

test('aceita maiúsculas e acentos em direcao e peso', () => {
  const c = C.normalizar(um({ direcao: 'BAIXA', peso: 'Improvável' })).lista[0];
  assert.equal(c.direcao, 'baixa');
  assert.equal(c.peso, 'improvavel');
});

test('descarta cenário sem nome ou sem nível e mantém os válidos', () => {
  const n = C.normalizar({ lista: [{ nome: '', nivel_condicao: 1 }, { nome: 'B' }, { nome: 'C', nivel_condicao: 5 }, null, 'x'] });
  assert.deepEqual(n.lista.map((c) => c.nome), ['C']);
});

test('limita a 6 cenários e corta nomes em 24 caracteres', () => {
  const muitos = Array.from({ length: 8 }, (_, i) => ({ nome: 'C' + i, nivel_condicao: 100 + i }));
  assert.equal(C.normalizar({ lista: muitos }).lista.length, 6);
  const nome = C.normalizar(um({ nome: 'x'.repeat(40) })).lista[0].nome;
  assert.equal(nome.length, 24);
  assert.ok(nome.endsWith('…'));
});

test('faixa invertida é reordenada e faixa incompleta é ignorada', () => {
  const inv = C.normalizar(Object.assign(um(), { faixa: { de: 200, ate: 100 } }));
  assert.deepEqual({ de: inv.faixa.de, ate: inv.faixa.ate }, { de: 100, ate: 200 });
  assert.equal(C.normalizar(Object.assign(um(), { faixa: { de: 100 } })).faixa, null);
});

test('espalhar afasta rótulos colados dentro dos limites', () => {
  const r = C.espalhar([100, 102, 104], 16, 0, 400);
  assert.equal(r.length, 3);
  for (let i = 1; i < r.length; i++) assert.ok(r[i] - r[i - 1] >= 16 - 1e-9, 'distância ' + (r[i] - r[i - 1]));
  for (const v of r) assert.ok(v >= 0 && v <= 400, 'dentro de [0,400]: ' + v);
  assert.deepEqual(C.espalhar([], 16, 0, 10), []);
});

test('espalhar sem espaço suficiente continua finito, dentro dos limites e em ordem', () => {
  const r = C.espalhar([5, 5, 5, 5, 5, 5, 5, 5, 5, 5], 16, 0, 40);
  assert.equal(r.length, 10);
  for (let i = 0; i < r.length; i++) {
    assert.ok(Number.isFinite(r[i]) && r[i] >= 0 && r[i] <= 40, 'dentro de [0,40]: ' + r[i]);
    if (i) assert.ok(r[i] >= r[i - 1], 'ordem mantida');
  }
});

test('geometria põe o maior preço mais acima e cria um trajeto por cenário', () => {
  const g = C.geometria(C.normalizar(TRES), { largura: 600, altura: 420 });
  assert.ok(g.y(174695) < g.y(174100), 'preço maior fica mais acima');
  assert.ok(g.y(177805) < g.y(172000));
  assert.equal(g.trajetos.length, 3);
  assert.equal(g.raias.length, 3);
  assert.equal(g.trajetos[0].pontos[0].tipo, 'gatilho');
  assert.equal(g.trajetos[0].pontos[0].preco, 174100);
  assert.deepEqual(g.trajetos[0].pontos.slice(1).map((p) => p.preco), [173825, 173720, 172000]);
  assert.equal(g.trajetos[2].invalida, null);
  for (let i = 1; i < g.niveis.length; i++) assert.ok(g.niveis[i].yRot - g.niveis[i - 1].yRot >= 16 - 1e-9, 'rótulos afastados');
  assert.deepEqual(g.niveis.map((n) => n.preco), [177805, 174700, 174695, 174100, 173825, 173720, 172000]);
  const tags = (p) => g.niveis.find((n) => n.preco === p).tags;
  assert.ok(['faixa', 'gatilho', 'invalida'].every((t) => tags(174695).includes(t)));
  assert.deepEqual(tags(173825), ['alvo']);
  assert.ok(tags(174700).includes('ref'));
});

test('geometria com um único nível não divide por zero', () => {
  const g = C.geometria(C.normalizar({ lista: [{ nome: 'A', nivel_condicao: 100 }] }), { largura: 600, altura: 400 });
  assert.ok(Number.isFinite(g.y(100)));
  assert.ok(g.y(100) >= g.plot.y0 && g.y(100) <= g.plot.y1);
  assert.equal(g.niveis.length, 1);
});

test('splitDia mantém cenarios na parte compartilhada', () => {
  const { comp, pess } = DTMap.splitDia({ data: '2026-12-02', cenarios: { lista: [] }, licao: 'x' });
  assert.deepEqual(comp.cenarios, { lista: [] });
  assert.deepEqual(Object.keys(pess), ['licao']);
});

test('normalizar repassa base e projecao crus, e null quando não há', () => {
  const n = C.normalizar({ base: { x: 1 }, lista: [{ nome: 'A', nivel_condicao: 1, projecao: { y: 2 } }] });
  assert.deepEqual(n.base, { x: 1 });
  assert.deepEqual(n.lista[0].projecao, { y: 2 });
  const sem = C.normalizar({ lista: [{ nome: 'A', nivel_condicao: 1 }] });
  assert.equal(sem.base, null);
  assert.equal(sem.lista[0].projecao, null);
});

test('splitDia mantém base e projecao dentro de cenarios', () => {
  const { comp } = DTMap.splitDia({ data: '2026-12-02', cenarios: { base: { x: 1 }, lista: [{ projecao: { y: 2 } }] } });
  assert.deepEqual(comp.cenarios, { base: { x: 1 }, lista: [{ projecao: { y: 2 } }] });
});
