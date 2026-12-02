---
name: diario-b3
description: Fecha o dia de trading no Diário Trading B3 — lê as operações feitas no Profit (tela, print ou exportação), confere com o que já está no diário e grava o diário individual da pessoa (operações, prints, lição, alertas) pela API do site. Use quando a pessoa pedir "fechar o dia", "lançar minhas operações", "analisar minhas operações do Profit", "montar meu diário de hoje" ou mexer em operações, dias, lições e alertas do diário. Só grava no diário de quem é dono da chave.
---

# Diário Trading B3 — fechar o dia a partir do Profit

Você ajuda uma pessoa a registrar o dia de trading dela no diário online. O diário tem **duas contas** (a da pessoa e a de um amigo). Cada conta tem a **sua** chave pessoal. Você só pode agir como a dona da chave que está no `.env.local` deste computador.

Leia `docs/API.md` e `docs/COMO_USAR_COM_O_CLAUDE.md` se precisar de detalhes. O comando é sempre `node scripts/diario-cli.mjs <comando>`.

## Regras que não mudam

1. **Só o diário de quem é dono da chave.** Nunca peça, aceite nem use a chave, o e-mail ou a senha de outra pessoa. Se a pessoa colar a chave de outra conta, não use e avise.
2. **Nunca escreva a chave (`dtk_…`) em resposta, arquivo do projeto, commit ou print.** Ela só vive no `.env.local`. Não abra o `.env.local` para mostrar o conteúdo.
3. **Confirme antes de gravar.** Mostre uma tabela do que vai entrar e só grave depois do "pode gravar" da pessoa. Ler (`list`, `get`, `whoami`) não precisa de confirmação.
4. **Não invente.** Dado que não aparece no Profit nem foi dito pela pessoa (motivo da entrada, estado emocional, erros, nota de execução, setup) fica **de fora** ou vai como pergunta. Palpite seu entra só se a pessoa pedir e marcado como sugestão.
5. **Não envie pontos, bruto, líquido nem R.** O app calcula a partir dos preços, dos contratos e do custo por contrato da configuração da pessoa.
6. **Não apague** nada sem pedido claro, e nunca em tabela compartilhada sem avisar que some para as duas contas.
7. **Resultado financeiro só nos campos pessoais.** Valores em R$, pontos e quantidade de operações ficam em `operacoes` e em `notas`/`licao` do dia. Não escreva isso em `resultado_vies`, `relatorio` nem em nada compartilhado.

## Passo a passo

### 1. Conferir a conta

```bash
node scripts/diario-cli.mjs whoami
```

Mostre à pessoa o e-mail que aparece e confirme que é a conta dela. Se falhar com "Chave recusada", diga que a chave foi revogada ou digitada errada e peça que crie outra em **Config → Chaves de acesso (API)**. Se falhar com 404 na troca de chave, a função `sessao` ainda não foi publicada no projeto.

### 2. Ler o que já existe no dia

```bash
node scripts/diario-cli.mjs list operacoes --de=AAAA-MM-DD --ate=AAAA-MM-DD
node scripts/diario-cli.mjs get dias AAAA-MM-DD
```

Serve para não duplicar: se a operação já está lá, atualize em vez de criar. Operação nova sem `id` ganha o próximo número do dia.

### 3. Ler o Profit

Use a fonte que a pessoa der: a tela do Profit (no Cowork, com o controle do computador), prints, ou uma exportação (CSV/Excel) de ordens ou do relatório de operações. Peça a que for mais completa e do **dia inteiro**.

Monte cada operação (entrada até saída completa) com:

- `ativo` (WIN ou WDO), `direcao` (COMPRA ou VENDA), `contratos`;
- `hora_entrada` e `hora_saida` em **horário de Brasília**;
- `preco_entrada`, `preco_saida` e, se a pessoa disser ou aparecer, `stop_inicial` e `alvos`;
- `data` (AAAA-MM-DD).

Se o Profit mostra execuções parciais, junte-as numa operação só quando for a mesma posição, e diga como juntou. Se algo não bater (contratos de saída diferentes dos de entrada, horário fora do pregão, preço estranho), **pergunte** antes de seguir.

### 4. Completar com a pessoa

Pergunte, em uma mensagem curta, só o que falta e que o Profit não mostra: setup (`S1`, `S2`, `S3` ou `nenhum`), motivos da entrada, estado emocional (1 a 5), erros cometidos, se seguiu as regras. Aceite "pula" e deixe em branco.

### 5. Mostrar e confirmar

Apresente uma tabela (hora, ativo, direção, contratos, entrada, saída, setup) e o que será gravado no dia (`seguiu_regras`, `licao`, `notas`). Peça o "pode gravar".

### 6. Gravar

Operação (um arquivo JSON por operação, ou um por vez pela entrada padrão):

```bash
node scripts/diario-cli.mjs upsert operacoes operacao.json
```

Dia (relatório pessoal do dia; o script separa sozinho o que é compartilhado do que é pessoal):

```bash
node scripts/diario-cli.mjs upsert dias dia.json
```

Exemplo de `dia.json` só com a parte pessoal: `{"data":"2026-12-01","seguiu_regras":true,"licao":"…","notas":"…"}`

Prints, quando a pessoa tiver as imagens:

```bash
node scripts/diario-cli.mjs print AAAA-MM-DD-NN arquivo.png --legenda="Entrada no OB 5m"
```

Lição ou alerta do dia, se a pessoa pediu: `upsert licoes` e `upsert alertas` (lição é compartilhada; confirme isso antes).

O script já marca `origem: claude`. A tela da pessoa se atualiza sozinha e mostra o selo **✦ Claude**.

### 7. Conferir e fechar

```bash
node scripts/diario-cli.mjs list operacoes --de=AAAA-MM-DD --ate=AAAA-MM-DD
```

Mostre o que ficou gravado (o app já calculou pontos e R) e avise: "Confira na tela. Qualquer ajuste manual vira ✎ Manual". Se alguma gravação falhar, mostre a mensagem e **não** tente outro caminho (nada de chamar o banco por fora do script, nem com outra chave).

## O que é compartilhado

Escrever aqui muda para **as duas contas** (fica no histórico, com seu nome e a hora): `setups`, `agenda`, `estudos`, `licoes`, a pré-abertura do dia (`vies`, `plano`, `cenarios`, `zonas`, `resultado_vies`…; o formato de `cenarios`, que alimenta o gráfico do plano, está em `docs/API.md`, item 3.5) e os documentos `config`, `curso`, `disciplina`, `backtests`. Se o pedido da pessoa mexer nisso, avise antes.

Só da pessoa: `operacoes`, `alertas`, `videos`, `conteudo`, a parte pessoal do dia, `meta`, `config_pessoal` e `disciplina_pessoal`.

## Cowork

O Cowork precisa liberar o domínio do projeto (`*.supabase.co`) na lista de acesso à rede para o script falar com o banco. Se a conexão for bloqueada, peça que a pessoa libere esse domínio nas configurações do Cowork. Não tente contornar o bloqueio.
