# Como o Claude grava no seu diário

O Claude escreve direto no banco online usando `scripts/diario-cli.mjs`. Ele entra **como você** (com uma chave pessoal sua), então só enxerga e altera os **seus** dados. Tudo que ele grava aparece com o selo **✦ Claude**, e a tela que você está olhando se atualiza sozinha. Você pode corrigir qualquer coisa pelas fichas (⇒ passa a ter o selo **✎ Manual**).

Isso vale para o **Claude Code** e para o **Claude Cowork**, e cada pessoa (você e seu amigo) usa a **própria** chave no próprio computador.

**Prefere ver em vídeo?** Na aba **Vídeos** do site há a pasta **Tutorial de instalação da skill** (para todas as contas): um vídeo completo de 11 minutos e cinco capítulos (introdução, **instalar pelo Claude, a opção mais prática, com como pedir e como aprovar as permissões**, instalar a skill manualmente, criar a chave, usar no dia a dia). A mesma pasta traz os **downloads**: o zip da skill (`web/downloads/diario-trading-b3.zip`) e os instaladores oficiais do Node.js 24 e do Python 3.14 para Windows. Logo abaixo há o cartão **«Ou peça ao Claude para instalar tudo»**, com um texto pronto (botão **Copiar**) para colar na aba Code do Claude do computador da pessoa: ele confere o que já existe, instala Node e Python com o `winget`, instala `pandas` e `matplotlib`, baixa a skill, abre o `.env.local` no Bloco de Notas e testa com `whoami`, pedindo permissão a cada passo e parando no que é da pessoa (confirmar o administrador do Windows, criar e colar a chave). O texto está em `promptInstalacao()`, no `web/js/app.js`. Os vídeos ficam em `web/videos/tutorial-skill/`; as listas estão em `VIDEOS_TUTORIAL` e `DOWNLOADS_TUTORIAL`, no `web/js/app.js` (para atualizar uma versão, troque só o link e o detalhe).

## Ligar o Claude ao seu diário (uma vez)

1. No site, entre em **Config → Chaves de acesso (API) → Criar chave** e copie a chave (`dtk_…`). Ela aparece **uma única vez**.
2. Copie `.env.local.example` para `.env.local` e preencha `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `DIARIO_CHAVE`. (Sem chave, ainda dá para usar `DIARIO_EMAIL` e `DIARIO_PASSWORD`, mas a chave é melhor: não expõe sua senha e pode ser revogada.)
3. Confira: `node scripts/diario-cli.mjs whoami` mostra o e-mail da conta. Tem que ser o seu.
4. Para o Claude saber **fechar o dia** sozinho a partir do Profit, instale a skill `skills/diario-b3`: no Claude Code, copie a pasta para `.claude/skills/diario-b3` (neste projeto) ou `~/.claude/skills/diario-b3` (para todos os projetos); no Cowork, adicione a pasta como skill. Depois é só pedir: "fecha o meu dia".

Detalhes técnicos (chamadas HTTP, contrato OpenAPI): `docs/API.md` e `docs/api/openapi.yaml`.

Passo a passo de publicação do site: `docs/COMO_PUBLICAR.md`.

## Comandos

```text
node scripts/diario-cli.mjs ajuda
node scripts/diario-cli.mjs whoami                       confere o login
node scripts/diario-cli.mjs list dias --de=2026-11-01    lista registros
node scripts/diario-cli.mjs get operacoes 2026-11-05-02  um registro
node scripts/diario-cli.mjs upsert dias arquivo.json     grava (cria ou atualiza)
node scripts/diario-cli.mjs delete operacoes 2026-11-05-02
node scripts/diario-cli.mjs doc get config               parâmetros / curso
node scripts/diario-cli.mjs doc set config arquivo.json
node scripts/diario-cli.mjs print 2026-11-05-02 foto.png --legenda="Entrada no OB"
node scripts/diario-cli.mjs imagem-estudo prints/estudos/2026-12-01/dia.png ./dia.png   imagem de estudo (compartilhada)
node scripts/diario-cli.mjs import data/diario.js [--dry]
node scripts/diario-cli.mjs export backup.json           cópia de segurança
```

Tabelas: `setups, agenda, dias, operacoes, alertas, licoes, estudos, videos, conteudo`.
Documentos compartilhados: `config, curso, disciplina, backtests, backtests_candles`. Documentos só seus: `meta, config_pessoal, disciplina_pessoal`.

## O que é compartilhado e o que é só seu

| | Tabelas / documentos |
|---|---|
| **Compartilhado** (as duas contas leem e editam o mesmo registro; cada mudança entra no histórico) | `setups`, `agenda`, `dias` (só a pré-abertura), `estudos`, `licoes` · `config`, `curso`, `disciplina`, `backtests`, `backtests_candles` |
| **Só seu** | `operacoes`, `alertas`, `videos`, `conteudo` · `meta`, `config_pessoal` (capital, risco, limites, custo por contrato), `disciplina_pessoal` (degrau, aceite, espelho, placar) |

- Em **`dias`** você manda tudo junto. A parte pessoal (`licao`, `seguiu_regras`, `violou_stop_diario`, `sem_operacao_motivo`, `notas`) é separada sozinha e fica só com a sua conta; o resto é a pré-abertura compartilhada.
- Escrever em dado compartilhado muda para **as duas contas**. Confira antes de mexer em `setups`, `curso`, `disciplina` e na pré-abertura.
- `delete` em tabela compartilhada apaga para todos (fica no histórico).
- O histórico mostra o nome de quem fez a edição; quando é o Claude, aparece **✦ Claude**.
- O banco é a **fonte da verdade**. Não grave mais em `data/diario.js`: o site não enxerga esse arquivo.

## Como o `upsert` funciona

- O registro tem o **mesmo formato** do `window.DIARIO` (os campos que você já conhece: `data`, `vies`, `plano`, `ativo`, `direcao`…).
- A **chave** vem de `id`; se não houver, vem de `data` (dias), `semana` (estudos) etc.
- **Operação nova sem `id`** ganha o próximo número do dia (`2026-11-05-03`).
- Por padrão ele **mistura**: só os campos enviados mudam, o resto do registro continua. Para trocar o registro inteiro use `--replace`. Para apagar um campo, envie `null`.
- Listas (`zonas`, `alvos`, `prints`…) são substituídas inteiras quando enviadas.

## Rotina "fechar o dia" (o que o Claude faz)

1. Lê a tela e o que você operou.
2. Grava o relatório e o resultado do viés no dia:
   `{"data":"2026-11-05","relatorio":"…","resultado_vies":"…","seguiu_regras":true}`
3. Grava as operações (uma por uma, com preços, motivos e erros) e anexa os prints com `print`.
4. Grava a lição do dia e os alertas.
5. Você confere na tela e corrige o que precisar.

Exemplo de operação:

```json
{
  "data": "2026-11-05", "ativo": "WIN", "direcao": "COMPRA", "setup": "S2",
  "hora_entrada": "09:41", "hora_saida": "09:58",
  "preco_entrada": 128450, "stop_inicial": 128350, "alvos": [128650], "preco_saida": 128620,
  "contratos": 1, "motivos_entrada": ["CHoCH 5m", "FVG"], "erros": [],
  "nota_execucao": "A", "seguiu_regras": true
}
```

Pontos, bruto, líquido e R **não** precisam ser enviados: o app calcula a partir dos preços, dos contratos e dos custos da configuração.

## Segurança

- `.env.local` guarda a sua chave (`DIARIO_CHAVE`): não compartilhe e não suba para o GitHub (já está no `.gitignore`).
- A chave só alcança o que **você** alcança no site. Perdeu o computador ou mostrou a chave sem querer? Em **Config → Chaves de acesso**, clique em **Revogar** e crie outra. A senha continua a mesma.
- Cada chave mostra o "último uso", então dá para perceber se alguém a usou.
- O script nunca usa a chave `service_role`; ele é uma pessoa logada como você, com as mesmas regras de segurança do site.
- Nunca use a chave do seu amigo nem peça a ele a senha dele. Cada um cria a sua.
