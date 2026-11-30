// Testes do scripts/diario-cli.mjs contra um Supabase de mentira.   Rodar:  node --test tests/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarFake } from './fake-supabase.mjs';
import { main, importar, Api } from '../scripts/diario-cli.mjs';

let fake, env, tmp;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

before(async () => {
  fake = await criarFake();
  env = { SUPABASE_URL: fake.url, SUPABASE_ANON_KEY: 'anon', DIARIO_EMAIL: fake.email, DIARIO_PASSWORD: fake.senha };
  tmp = mkdtempSync(join(tmpdir(), 'diario-cli-'));
});
after(async () => { await fake.fechar(); });

async function rodar(args, stdinTxt = '', e = env) {
  let resultado = null;
  await main(args, e, async () => stdinTxt, (x) => { resultado = x; });
  return resultado;
}
const linhas = (t) => [...(fake.tabelas[t] || new Map()).values()];

test('login: confere a conta e recusa senha errada', async () => {
  const r = await rodar(['whoami']);
  assert.equal(r.email, fake.email);
  assert.equal(r.user_id, 'u1');
  await assert.rejects(() => rodar(['whoami'], '', { ...env, DIARIO_PASSWORD: 'errada' }), /Login recusado/);
  await assert.rejects(() => rodar(['whoami'], '', {}), /Faltam no \.env\.local/);
});

test('upsert de dia: cria com origem "claude" e depois só mistura os campos enviados', async () => {
  const r1 = await rodar(['upsert', 'dias'], JSON.stringify({ data: '2026-11-05', vies: 'VENDA', plano: 'Plano A', zonas: [{ ativo: 'WIN', preco: 1 }] }));
  assert.deepEqual(r1, [{ tabela: 'dias', chave: '2026-11-05', acao: 'criado' }]);
  const r2 = await rodar(['upsert', 'dias'], JSON.stringify({ data: '2026-11-05', relatorio: 'Fechou no zero.' }));
  assert.equal(r2[0].acao, 'atualizado');
  const l = linhas('dias')[0];
  assert.equal(l.origem, 'claude');
  assert.equal(l.data, '2026-11-05');
  assert.equal(l.dados.vies, 'VENDA');             // não se perdeu
  assert.equal(l.dados.plano, 'Plano A');
  assert.equal(l.dados.relatorio, 'Fechou no zero.');
  assert.equal(l.dados.zonas.length, 1);
  assert.equal(l.dados.id, undefined);             // id nunca vai para dentro de "dados"
});

test('upsert --replace troca o registro inteiro', async () => {
  await rodar(['upsert', 'dias', '--replace'], JSON.stringify({ data: '2026-11-05', vies: 'COMPRA' }));
  const l = linhas('dias')[0];
  assert.equal(l.dados.vies, 'COMPRA');
  assert.equal(l.dados.plano, undefined);
});

test('operações novas ganham ids sequenciais do dia, inclusive várias de uma vez', async () => {
  const r = await rodar(['upsert', 'operacoes'], JSON.stringify([
    { data: '2026-11-05', ativo: 'WIN', direcao: 'COMPRA' },
    { data: '2026-11-05', ativo: 'WDO', direcao: 'VENDA' },
  ]));
  assert.deepEqual(r.map((x) => x.chave), ['2026-11-05-01', '2026-11-05-02']);
  const r2 = await rodar(['upsert', 'operacoes'], JSON.stringify({ data: '2026-11-05', ativo: 'WIN', direcao: 'VENDA' }));
  assert.equal(r2[0].chave, '2026-11-05-03');
  const r3 = await rodar(['upsert', 'operacoes'], JSON.stringify({ data: '2026-11-06', ativo: 'WIN', direcao: 'VENDA' }));
  assert.equal(r3[0].chave, '2026-11-06-01');
});

test('erros claros: sem data, tipo inválido, tabela inexistente', async () => {
  await assert.rejects(() => rodar(['upsert', 'alertas'], JSON.stringify({ hora_brt: '10:00' })), /sem "data" válida/);
  await assert.rejects(() => rodar(['upsert', 'operacoes'], JSON.stringify({ ativo: 'WIN' })), /precisa de "data"/);
  await assert.rejects(() => rodar(['upsert', 'conteudo'], JSON.stringify({ titulo: 'x', tipo: 'foo' })), /tipo" inválido/);
  await assert.rejects(() => rodar(['list', 'nada']), /Tabela desconhecida/);
  await assert.rejects(() => rodar(['upsert', 'dias'], '{ quebrado'), /JSON inválido/);
});

test('list com filtro de datas e get', async () => {
  const todas = await rodar(['list', 'operacoes']);
  assert.equal(todas.length, 4);
  const so6 = await rodar(['list', 'operacoes', '--de=2026-11-06']);
  assert.deepEqual(so6.map((o) => o.id), ['2026-11-06-01']);
  const um = await rodar(['get', 'operacoes', '2026-11-05-02']);
  assert.equal(um.ativo, 'WDO');
  assert.equal(um._origem, 'claude');
  await assert.rejects(() => rodar(['get', 'operacoes', 'nao-existe']), /Não achei/);
});

test('conteúdo: tipo e compartilhado ficam nas colunas e sobrevivem a uma atualização parcial', async () => {
  await rodar(['upsert', 'conteudo'], JSON.stringify({ id: 'c1', tipo: 'youtube', titulo: 'Aula', compartilhado: true }));
  await rodar(['upsert', 'conteudo'], JSON.stringify({ id: 'c1', resumo: 'bom' }));
  const l = linhas('conteudo')[0];
  assert.equal(l.tipo, 'youtube');
  assert.equal(l.compartilhado, true);
  assert.equal(l.dados.titulo, 'Aula');
  assert.equal(l.dados.tipo, undefined);
});

test('print: envia a imagem para <user>/<operação>/ e anexa na operação', async () => {
  const img = join(tmp, 'Gráfico 1.png');
  writeFileSync(img, PNG);
  const r = await rodar(['print', '2026-11-05-01', img, '--legenda=Entrada no OB']);
  assert.match(r.print.arquivo, /^st\/2026-11-05-01\/[a-z0-9]+-Grafico_1\.png$/);
  assert.equal(r.print.legenda, 'Entrada no OB');
  assert.ok(fake.storage.has('u1/' + r.print.arquivo.slice(3)));
  const op = linhas('operacoes').find((o) => o.chave === '2026-11-05-01');
  assert.equal(op.dados.prints.length, 1);
  assert.equal(op.dados.ativo, 'WIN');             // o resto da operação continua igual
  await assert.rejects(() => rodar(['print', '2026-11-05-01', join(tmp, 'x.txt')]), /Formato não aceito|ENOENT/);
  await assert.rejects(() => rodar(['print', 'nao-existe', img]), /Não achei a operação/);
});

test('delete de operação apaga também os prints do storage', async () => {
  assert.ok([...fake.storage.keys()].some((k) => k.startsWith('u1/2026-11-05-01/')));
  const r = await rodar(['delete', 'operacoes', '2026-11-05-01']);
  assert.equal(r.prints_apagados, 1);
  assert.ok(![...fake.storage.keys()].some((k) => k.startsWith('u1/2026-11-05-01/')));
  await assert.rejects(() => rodar(['delete', 'operacoes', '2026-11-05-01']), /Não achei/);
});

test('doc set mistura em profundidade; --replace troca tudo', async () => {
  await rodar(['doc', 'set', 'config'], JSON.stringify({ capital_inicial: 5000, ativos: { WIN: { ponto: 0.2, contrato: 'WINZ26' } } }));
  await rodar(['doc', 'set', 'config'], JSON.stringify({ ativos: { WIN: { contrato: 'WING27' } } }));
  const c = await rodar(['doc', 'get', 'config']);
  assert.deepEqual(c, { capital_inicial: 5000, ativos: { WIN: { ponto: 0.2, contrato: 'WING27' } } });
  await rodar(['doc', 'set', 'config', '--replace'], JSON.stringify({ capital_inicial: 1 }));
  assert.deepEqual(await rodar(['doc', 'get', 'config']), { capital_inicial: 1 });
  await assert.rejects(() => rodar(['doc', 'get', 'curso']), /ainda não existe/);
  await assert.rejects(() => rodar(['doc', 'get', 'xyz']), /Documento desconhecido/);
});

test('import: sobe registros e prints, não pisa no que já existe, e --dry não grava nada', async () => {
  const pasta = join(tmp, 'projeto');
  mkdirSync(join(pasta, 'prints', '2026-10-01'), { recursive: true });
  writeFileSync(join(pasta, 'prints', '2026-10-01', 'a.png'), PNG);
  const diario = {
    config: { capital_inicial: 7000 },
    dias: [{ data: '2026-10-01', vies: 'COMPRA', order_blocks: [{ ativo: 'WIN', cor: 'laranja', de: 1, ate: 2 }] }],
    operacoes: [{ id: '2026-10-01-01', data: '2026-10-01', ativo: 'WIN', direcao: 'COMPRA',
      prints: [{ arquivo: 'prints/2026-10-01/a.png', legenda: 'L' }, { arquivo: 'prints/2026-10-01/sumiu.png' }] }],
    licoes: [{ data: '2026-10-01', texto: 'Esperar o fechamento do candle', status: 'hipótese' }],
  };
  const arq = join(tmp, 'diario.js');
  writeFileSync(arq, 'window.DIARIO = ' + JSON.stringify(diario) + ';\n');

  const seco = await rodar(['import', arq, '--prints=' + pasta, '--dry']);
  assert.equal(seco.dry, true);
  assert.equal(seco.prints.enviados, 1); assert.equal(seco.prints.semImagem, 1);
  assert.equal(linhas('licoes').length, 0);

  const r = await rodar(['import', arq, '--prints=' + pasta]);
  assert.equal(r.tabelas.operacoes.gravados, 1);
  assert.equal(r.prints.enviados, 1); assert.equal(r.prints.semImagem, 1);
  const op = linhas('operacoes').find((o) => o.chave === '2026-10-01-01');
  assert.equal(op.origem, 'importado');
  assert.match(op.dados.prints[0].arquivo, /^st\/2026-10-01-01\//);
  assert.equal(op.dados.prints[1].arquivo, 'prints/2026-10-01/sumiu.png');   // sem imagem: mantém o caminho antigo
  assert.ok(fake.storage.has('u1/' + op.dados.prints[0].arquivo.slice(3)));
  const dia = linhas('dias').find((d) => d.chave === '2026-10-01');
  assert.equal(dia.dados.order_blocks[0].cor, 'laranja');
  assert.equal(linhas('licoes').length, 1);

  const antes = fake.storage.size;
  const r2 = await rodar(['import', arq, '--prints=' + pasta]);
  assert.equal(r2.tabelas.operacoes.gravados, 0);
  assert.equal(r2.tabelas.operacoes.ignorados_ja_existem, 1);
  assert.equal(fake.storage.size, antes);                                    // não reenviou as imagens
  assert.equal(r2.docs[0].acao, 'ignorado (já existe)');
});

test('export devolve o formato do diário, sem campos internos', async () => {
  const saida = join(tmp, 'backup.json');
  await rodar(['export', saida]);
  const raw = JSON.parse(readFileSync(saida, 'utf8'));
  assert.ok(Array.isArray(raw.operacoes) && Array.isArray(raw.dias) && Array.isArray(raw.conteudo));
  assert.ok(raw.operacoes.every((o) => !Object.keys(o).some((k) => k.startsWith('_'))));
  assert.equal(raw.config.capital_inicial, 1);
  // o que sai do export entra de volta no import sem erro
  const api = await new Api(env).login();
  const dry = await importar(api, saida, { dry: true });
  assert.ok(dry.tabelas.dias.no_arquivo >= 2);
});

test('rodando pelo terminal de verdade (processo separado) a saída sai em JSON', async () => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const { stdout } = await promisify(execFile)(process.execPath, [join(import.meta.dirname, '..', 'scripts', 'diario-cli.mjs'), 'list', 'dias'], { env: { ...process.env, ...env } });
  const dias = JSON.parse(stdout);
  assert.ok(dias.length >= 1 && dias[0].id);
});
