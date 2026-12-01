// Testes do scripts/diario-cli.mjs contra um Supabase de mentira.   Rodar:  node --test tests/
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { criarFake } from './fake-supabase.mjs';
import { main, importar, Api, caminhoDeEstudoValido } from '../scripts/diario-cli.mjs';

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

test('imagem-estudo: vai para a pasta compartilhada e recusa caminhos que saem da pasta dos estudos', async () => {
  const img = join(tmp, 'dia.png');
  writeFileSync(img, PNG);
  const alvo = 'prints/estudos/2026-12-01/dia_2026-12-01_WIN_estudo.png';
  const r = await rodar(['imagem-estudo', alvo, img]);
  assert.equal(r.caminho_no_estudo, alvo);
  assert.ok(fake.storage.has('compartilhado/estudos/2026-12-01/dia_2026-12-01_WIN_estudo.png'));
  await rodar(['imagem-estudo', alvo, img]);        // mandar de novo substitui, sem erro
  for (const ruim of ['prints/op/x.png', 'estudos/x.png', 'prints/estudos/../../u1/x.png', 'prints/estudos//x.png', 'prints/estudos/a\\b.png', 'prints/estudos/']) {
    await assert.rejects(() => rodar(['imagem-estudo', ruim, img]), /deve começar com prints\/estudos/, ruim);
  }
  await assert.rejects(() => rodar(['imagem-estudo', alvo, join(tmp, 'x.txt')]), /Formato não aceito|ENOENT/);
  await assert.rejects(() => rodar(['imagem-estudo', alvo]), /Uso: imagem-estudo/);
  assert.equal(caminhoDeEstudoValido(alvo), true);
  assert.equal(caminhoDeEstudoValido('prints/estudos/2026-12-01/..'), false);
  fake.storage.delete('compartilhado/estudos/2026-12-01/dia_2026-12-01_WIN_estudo.png');     // limpa: o teste de import dos estudos conta o que há na pasta compartilhada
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
  assert.equal(raw.config.capital_inicial, 7000);      // o capital pessoal (importado) prevalece sobre o do documento compartilhado
  // o que sai do export entra de volta no import sem erro
  const api = await new Api(env).login();
  const dry = await importar(api, saida, { dry: true });
  assert.ok(dry.tabelas.dias.no_arquivo >= 2);
});

test('rodando pelo terminal de verdade (processo separado) a saída sai em JSON', async () => {
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const { stdout } = await promisify(execFile)(process.execPath, [join(import.meta.dirname, '..', 'scripts', 'diario-cli.mjs'), 'list', 'dias'],
    { env: { ...process.env, ...env, DIARIO_ENV_FILE: join(import.meta.dirname, 'nao-existe.env') } });      // não deixa o teste ler o .env.local de verdade (com a chave real)
  const dias = JSON.parse(stdout);
  assert.ok(dias.length >= 1 && dias[0].id);
});

test('dia: pré-abertura (compartilhada) e relatório do dia (pessoal) vão para tabelas diferentes, e voltam juntos', async () => {
  const r = await rodar(['upsert', 'dias'], JSON.stringify({ data: '2026-12-01', vies: 'VENDA', plano: 'P', seguiu_regras: false, licao: 'minha lição', notas: 'n' }));
  assert.deepEqual(r.map((x) => x.chave), ['2026-12-01']);
  const comp = fake.tabelas.dias.get('2026-12-01'), pess = fake.tabelas.dias_pessoal.get('2026-12-01');
  assert.deepEqual(Object.keys(comp.dados).sort(), ['data', 'plano', 'vies']);
  assert.deepEqual(Object.keys(pess.dados).sort(), ['data', 'licao', 'notas', 'seguiu_regras']);
  assert.equal(pess.data, '2026-12-01');
  const junto = await rodar(['get', 'dias', '2026-12-01']);
  assert.equal(junto.vies, 'VENDA'); assert.equal(junto.licao, 'minha lição'); assert.equal(junto.seguiu_regras, false);
  assert.equal((await rodar(['list', 'dias', '--de=2026-12-01']))[0].licao, 'minha lição');
  // atualizar só a parte pessoal de um dia que já existe (sem reenviar a data)
  await rodar(['upsert', 'dias'], JSON.stringify({ id: '2026-12-01', violou_stop_diario: true }));
  assert.equal(fake.tabelas.dias_pessoal.get('2026-12-01').dados.violou_stop_diario, true);
  assert.equal(fake.tabelas.dias_pessoal.get('2026-12-01').dados.licao, 'minha lição');     // o resto continua
  assert.equal(fake.tabelas.dias.get('2026-12-01').dados.vies, 'VENDA');
  // um dia só com a parte pessoal (sem pré-abertura) não cria linha compartilhada
  await rodar(['upsert', 'dias'], JSON.stringify({ data: '2026-12-02', sem_operacao_motivo: 'feriado local' }));
  assert.equal(fake.tabelas.dias.has('2026-12-02'), false);
  assert.equal(fake.tabelas.dias_pessoal.get('2026-12-02').dados.sem_operacao_motivo, 'feriado local');
  assert.equal((await rodar(['get', 'dias', '2026-12-02'])).sem_operacao_motivo, 'feriado local');
  // excluir o dia leva as duas partes e avisa que o compartilhado some para todos
  const del = await rodar(['delete', 'dias', '2026-12-01']);
  assert.match(del.aviso, /compartilhado/);
  assert.equal(fake.tabelas.dias.has('2026-12-01'), false); assert.equal(fake.tabelas.dias_pessoal.has('2026-12-01'), false);
  await assert.rejects(() => rodar(['upsert', 'dias_pessoal'], '{}'), /Tabela desconhecida/);
});

test('documentos: compartilhados e pessoais vão para a tabela certa', async () => {
  const c = await rodar(['doc', 'set', 'disciplina'], JSON.stringify({ versao: '1', regras: [] }));
  assert.equal(c.escopo, 'compartilhado');
  assert.ok(fake.tabelas.documentos_compartilhados.has('disciplina'));
  const p = await rodar(['doc', 'set', 'disciplina_pessoal'], JSON.stringify({ degrau: 1 }));
  assert.equal(p.escopo, 'pessoal');
  assert.ok(fake.tabelas.documentos.has('disciplina_pessoal'));
  assert.deepEqual(await rodar(['doc', 'get', 'disciplina_pessoal']), { degrau: 1 });
  await rodar(['doc', 'set', 'backtests'], JSON.stringify({ sessoes: [{ data: '2026-11-23' }] }));
  await rodar(['doc', 'set', 'backtests'], JSON.stringify({ placar_geral: { n: 1 } }));
  assert.deepEqual(await rodar(['doc', 'get', 'backtests']), { sessoes: [{ data: '2026-11-23' }], placar_geral: { n: 1 } });
});

test('import: divide dia, config e disciplina (compartilhado x pessoal) e o export junta de novo', async () => {
  const arq = join(tmp, 'diario2.json');
  writeFileSync(arq, JSON.stringify({
    config: { capital_inicial: 3000, checklist: ['a'], ativos: { WIN: { ponto: 0.2, custo_contrato: 0.4 } } },
    dias: [{ data: '2026-10-10', vies: 'COMPRA', seguiu_regras: true }],
    disciplina: { versao: '1', degrau: 2, regras: [['R1']], baseline: { periodo: 'x' }, placar: [] },
    backtests: { sessoes: [] },
  }));
  const r = await rodar(['import', arq, '--sobrescrever']);
  const tabs = Object.fromEntries(r.docs.map((d) => [d.chave, d.tabela]));
  assert.deepEqual(tabs, { config: 'documentos_compartilhados', config_pessoal: 'documentos', disciplina: 'documentos_compartilhados', disciplina_pessoal: 'documentos', backtests: 'documentos_compartilhados' });
  assert.equal(fake.tabelas.dias.get('2026-10-10').dados.seguiu_regras, undefined);
  assert.equal(fake.tabelas.dias_pessoal.get('2026-10-10').dados.seguiu_regras, true);
  assert.deepEqual(fake.tabelas.documentos.get('config_pessoal').dados, { capital_inicial: 3000, ativos: { WIN: { custo_contrato: 0.4 } } });
  assert.deepEqual(fake.tabelas.documentos_compartilhados.get('config').dados, { checklist: ['a'], ativos: { WIN: { ponto: 0.2 } } });
  assert.deepEqual(Object.keys(fake.tabelas.documentos.get('disciplina_pessoal').dados).sort(), ['baseline', 'degrau', 'placar']);
  const saida = join(tmp, 'volta.json');
  await rodar(['export', saida]);
  const raw = JSON.parse(readFileSync(saida, 'utf8'));
  assert.equal(raw.config.capital_inicial, 3000); assert.equal(raw.config.ativos.WIN.custo_contrato, 0.4); assert.equal(raw.config.ativos.WIN.ponto, 0.2);
  assert.equal(raw.disciplina.degrau, 2); assert.equal(raw.disciplina.regras.length, 1);
  assert.equal(raw.dias.find((d) => d.data === '2026-10-10').seguiu_regras, true);
});

test('import dos estudos: candles ao lado do diário e imagens para a pasta compartilhada (sem reenviar na segunda vez)', async () => {
  const proj = join(tmp, 'proj-estudos');
  mkdirSync(join(proj, 'prints', 'estudos', '2026-11-23'), { recursive: true });
  writeFileSync(join(proj, 'prints', 'estudos', '2026-11-23', 'a.png'), PNG);
  writeFileSync(join(proj, 'prints', 'estudos', '2026-11-23', 'b.png'), PNG);
  const bt = { sessoes: [{ data: '2026-11-23', ativo: 'WIN', imagem: 'prints/estudos/2026-11-23/a.png', imagem_profit: 'prints/estudos/2026-11-23/nao-existe.png',
    ops: [{ n: 1, imagem: 'prints/estudos/2026-11-23/b.png' }, { n: 2, imagem: 'prints/estudos/2026-11-23/a.png' }] }] };
  const arq = join(proj, 'diario.js');
  writeFileSync(arq, 'window.DIARIO = ' + JSON.stringify({ backtests: bt }) + ';');
  writeFileSync(join(proj, 'estudos_candles.js'), 'window.ESTUDOS_CANDLES = ' + JSON.stringify({ '2026-11-23|WIN': [[1, 2, 3, 4, 5]] }) + ';');

  const seco = await rodar(['import', arq, '--prints=' + proj, '--dry']);
  assert.equal(seco.estudos.imagens_enviadas, 2); assert.equal(seco.estudos.sem_imagem, 1);         // a.png e b.png existem (a.png citada 2x conta 1 vez)
  assert.equal([...fake.storage.keys()].filter((k) => k.startsWith('compartilhado/')).length, 0);

  const r = await rodar(['import', arq, '--prints=' + proj, '--sobrescrever']);     // (um teste anterior já criou o documento backtests)
  assert.deepEqual(r.docs.map((d) => d.chave + ':' + d.tabela).sort(), ['backtests:documentos_compartilhados', 'backtests_candles:documentos_compartilhados']);
  assert.deepEqual(Object.keys(fake.tabelas.documentos_compartilhados.get('backtests_candles').dados), ['2026-11-23|WIN']);
  assert.deepEqual([...fake.storage.keys()].filter((k) => k.startsWith('compartilhado/')).sort(), ['compartilhado/estudos/2026-11-23/a.png', 'compartilhado/estudos/2026-11-23/b.png']);
  assert.equal(r.estudos.imagens_enviadas, 2);

  const antes = fake.log.filter((l) => l.includes('/storage/v1/object/compartilhado')).length;
  const r2 = await rodar(['import', arq, '--prints=' + proj]);
  assert.ok(r2.docs.every((d) => /ignorado/.test(d.acao)));
  assert.equal(fake.log.filter((l) => l.includes('/storage/v1/object/compartilhado')).length, antes);     // não reenviou nada
});

test('chave pessoal (DIARIO_CHAVE): entra sem e-mail nem senha e grava como a pessoa dona da chave', async () => {
  const chave = 'dtk_' + 'c0ffee12'.repeat(8);
  const f2 = await criarFake({ chaves: { [chave]: { revogada: false } } });
  const envChave = { SUPABASE_URL: f2.url, SUPABASE_ANON_KEY: 'anon', DIARIO_CHAVE: chave };       // sem DIARIO_EMAIL nem DIARIO_PASSWORD
  try {
    const w = await rodar(['whoami'], '', envChave);
    assert.deepEqual(w, { email: f2.email, user_id: f2.uid, projeto: f2.url, acesso: 'chave' });
    await rodar(['upsert', 'dias'], JSON.stringify({ data: '2026-12-02', vies: 'COMPRA', licao: 'por chave' }), envChave);
    assert.ok(f2.tabelas.dias.has('2026-12-02') && f2.tabelas.dias_pessoal.has('2026-12-02'));
    assert.ok(f2.log.some((l) => l.includes('/functions/v1/sessao')));
    assert.ok(!f2.log.some((l) => l.includes('/auth/v1/token')), 'não pediu login por senha');
    // a chave tem prioridade sobre e-mail e senha
    const w2 = await rodar(['whoami'], '', { ...envChave, DIARIO_EMAIL: 'outro@x.com', DIARIO_PASSWORD: 'errada' });
    assert.equal(w2.acesso, 'chave');
  } finally { await f2.fechar(); }
});

test('chave pessoal: .env.local com os dados do Supabase mas sem a chave pede a DIARIO_CHAVE (e não e-mail e senha)', async () => {
  const soDadosDoSupabase = { SUPABASE_URL: fake.url, SUPABASE_ANON_KEY: 'anon', DIARIO_CHAVE: '' };
  await assert.rejects(() => rodar(['whoami'], '', soDadosDoSupabase), /Faltam no \.env\.local: DIARIO_CHAVE\. Crie a sua no site em Config/);
  await assert.rejects(() => rodar(['whoami'], '', { ...soDadosDoSupabase, DIARIO_EMAIL: fake.email }), /Faltam no \.env\.local: DIARIO_PASSWORD/);     // e-mail sem senha: mensagem antiga
});

test('chave pessoal: revogada, inventada ou função ainda não publicada dão mensagens claras', async () => {
  const chave = 'dtk_' + 'ab'.repeat(32);
  const f2 = await criarFake({ chaves: { [chave]: { revogada: true } } });
  try {
    const base = { SUPABASE_URL: f2.url, SUPABASE_ANON_KEY: 'anon' };
    await assert.rejects(() => rodar(['whoami'], '', { ...base, DIARIO_CHAVE: chave }), /Chave recusada.*revogada/);
    await assert.rejects(() => rodar(['whoami'], '', { ...base, DIARIO_CHAVE: 'dtk_' + 'ff'.repeat(32) }), /Chave recusada/);
    await assert.rejects(() => rodar(['whoami'], '', { SUPABASE_ANON_KEY: 'anon', DIARIO_CHAVE: chave }), /Faltam.*SUPABASE_URL/);
  } finally { await f2.fechar(); }
  await assert.rejects(() => rodar(['whoami'], '', {}), /DIARIO_CHAVE no lugar de e-mail e senha/);
});

test('chave pessoal: quando a sessão de 1 hora vence, o script renova sozinho e repete a chamada', async () => {
  const chave = 'dtk_' + '12'.repeat(32);
  const f2 = await criarFake({ chaves: { [chave]: { revogada: false } } });
  const envChave = { SUPABASE_URL: f2.url, SUPABASE_ANON_KEY: 'anon', DIARIO_CHAVE: chave };
  try {
    const api = new Api(envChave);
    await api.login();
    await api.json('POST', '/rest/v1/setups?on_conflict=chave', [{ chave: 'S1', dados: { nome: 'a' }, origem: 'claude' }]);
    f2.expirar();                                                   // a sessão atual deixa de valer
    await api.json('POST', '/rest/v1/setups?on_conflict=chave', [{ chave: 'S2', dados: { nome: 'b' }, origem: 'claude' }]);
    assert.ok(f2.tabelas.setups.has('S2'), 'a segunda gravação passou depois da renovação');
    assert.equal(f2.log.filter((l) => l.includes('/functions/v1/sessao')).length, 2);     // entrou duas vezes
  } finally { await f2.fechar(); }
});
