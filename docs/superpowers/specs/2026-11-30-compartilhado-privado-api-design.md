# Diário B3 — abas compartilhadas, abas privadas, histórico de edições, sair e API

Data: 30/11/2026 · Pedido do Paulo · Estado: **aguardando aprovação** (nada disso foi construído ainda)

## 1. O que foi pedido

1. Botão **Sair** (logout) no topo da página.
2. Dois tipos de dado:
   - **Compartilhado** entre Paulo e o amigo: abas **Hoje, Pré-abertura, Estudos, Disciplina (sem resultado de operação), Setups, Curso SMC, Config**.
   - **Privado** de cada um, editável por cada um sem interferir no outro: todas as demais abas (**Diário, Estatísticas, Gerenciamento $, Vídeos, Conteúdo**).
3. Nas abas compartilhadas, um **histórico de edições**: quem foi o último, o que fez e a que horas.
4. Uma **API do site** para os dois usarem o **Claude Code** e o **Claude Cowork** para analisar as operações do dia a partir do **Profit** e criar o **diário individual** de cada um.

Respostas do Paulo às dúvidas: (a) **Config:** capital, risco, limites e meta são **pessoais**; o resto é compartilhado. (b) **Disciplina:** o protocolo é compartilhado; o **degrau atual, o aceite, o espelho (linha de base) e o placar** de cada um são pessoais.

## 2. Descoberta que muda o ponto de partida

O `index.html` original foi ampliado em 30/11 às 18:21 com as abas **Estudos** (backtests com gráficos, `tabBT`) e **Disciplina** (`tabDisciplina`), e o `data/diario.js` ganhou as chaves `backtests` (77 KB) e `disciplina` (6 KB), mais `data/estudos_candles.js` (181 KB) e `data/estudos_imgs.js` (3,5 MB de imagens). O app publicado foi feito antes e **não tem essas duas abas**, e esses dados **não estão no Supabase**. A Fase 1 começa trazendo tudo isso.

## 3. Quem enxerga o quê

| Aba | Dados | Escopo |
|---|---|---|
| Hoje | viés/plano/zonas do dia, agenda, checklist | compartilhado |
| | risco do dia, resultado, alertas e operações de hoje | **cada um vê só os seus** (calculado das próprias operações) |
| Pré-abertura | análise do dia (viés, plano, zonas, order blocks, eventos) | compartilhado |
| Estudos | `backtests` + candles + imagens dos estudos | compartilhado |
| Disciplina | protocolo: contrato, pré-voo, R1–R14, escada de degraus, como desce, tabela de veredito, padrões de elite | compartilhado |
| | degrau atual, vale desde, aceite, **"o espelho" (linha de base das operações)** e **placar diário** | **pessoal** (são resultado das operações de cada um) |
| Setups | definição (id, nome, status, resumo) | compartilhado |
| | métricas do setup (acerto, fator de lucro, expectância) | **cada um vê as suas** |
| Curso SMC | curso, semanas de estudo, lições, glossário | compartilhado |
| Config | contratos, valor do ponto, feriados, checklist, critérios | compartilhado |
| | capital, risco por operação, stop diário/mensal, meta, IR, custo por contrato | **pessoal** |
| Diário, Estatísticas, Gerenciamento $ | operações, alertas, relatório e disciplina do dia | **pessoal** |
| Vídeos, Conteúdo | vídeos e links | **pessoal** (o marcador "compartilhar" do Conteúdo continua opcional) |

Regra de ouro: **resultado de operação nunca atravessa para o outro usuário.** Nas abas compartilhadas, qualquer número de operação é calculado só com as operações de quem está olhando.

## 4. Banco de dados (migração 0002)

**Tabelas compartilhadas** (`setups`, `agenda`, `dias`, `estudos`, `licoes`) e um novo `documentos_compartilhados` (`config`, `curso`, `disciplina`, `backtests`, `backtests_candles`):
- a chave passa a ser única no grupo (`chave`), e não por usuário, para os dois editarem o **mesmo** registro sem duplicar;
- leitura e edição liberadas para qualquer conta logada. Como o cadastro está desligado, "logado" = você e o amigo; se um dia entrar uma terceira pessoa, ela entra no grupo;
- cada linha guarda `user_id` (quem criou) e **`atualizado_por`** (quem editou por último).

**Tabelas privadas** (como hoje): `operacoes`, `alertas`, `videos`, `conteudo` e o `documentos` pessoal (`meta`, **`config_pessoal`**, **`disciplina_pessoal`**), mais a nova **`dias_pessoal`** com a parte do dia que é de cada um.

**O dia (`dias`) se divide em dois:**
- **compartilhado** (pré-abertura): viés, confiança, invalidação, resumos, plano, zonas, order blocks, eventos, resultado do viés, arquivo do relatório;
- **pessoal** (`dias_pessoal`): relatório do dia, lição do dia, `seguiu_regras`, `violou_stop_diario`, motivo de não operar, notas.

A ficha do dia mostra as duas partes, bem separadas, e grava cada uma no seu lugar.

**Histórico (`historico`):** um gatilho no banco registra, em toda inclusão, alteração ou exclusão de dado compartilhado: tabela, registro, ação, **quem** (nome), **origem** (manual ou Claude), **quais campos mudaram**, valor antes e depois, e **quando**. Só o gatilho grava; ninguém edita o histórico. Aparece ao vivo para os dois.

**Dados que existem hoje** (todos em nome do Paulo) são migrados dentro de uma única transação (se algo falhar, nada muda):
- `setups`, `agenda`, `estudos`, `licoes`, `curso` e a parte compartilhada de `dias` e `config` passam a ser do grupo;
- a parte pessoal de `dias` e `config` vai para `dias_pessoal` e `config_pessoal`;
- `operacoes`, `alertas`, `meta` ficam como estão;
- a cópia de segurança `data/backup/supabase_2026-11-30.json` continua valendo como volta atrás.

**Storage:** novo bucket privado `compartilhado` para as imagens dos Estudos; o `prints` das operações continua privado por pasta.

## 5. Aplicativo

1. **Sair** no topo (com o nome de quem está logado) e campo **"Meu nome"** em Config, que aparece no histórico. Cada um troca o próprio nome em Config.
2. **Abas novas:** Estudos e Disciplina trazidas do `index.html` original (com os gráficos de candles e a exportação), lendo do Supabase em vez de arquivos locais.
3. **Histórico nas abas compartilhadas:** uma linha no topo ("Última edição: *o amigo* alterou *plano* · hoje 08:41") e um botão **Histórico** com a lista completa.
4. **Fichas:** Dia e Config separam "compartilhado" de "meu", cada um com seu aviso.
5. A conta nova do amigo **não** recebe mais os setups de exemplo, porque já enxerga os do grupo.

## 6. API do site (Fase 2)

**Princípio:** a segurança continua dentro do banco (RLS). A API só entrega uma credencial válida; quem decide o que cada um pode ler e gravar é o próprio banco.

- **Chaves pessoais:** em **Config → Chaves de acesso**, cada um cria chaves (`dtk_…`), com nome, e revoga quando quiser. A chave aparece **uma vez**; no banco guardamos só o resumo (hash). Dá para ver o último uso.
- **Troca da chave por sessão:** uma função do Supabase (`POST …/functions/v1/sessao`) recebe a chave e devolve um token de acesso de 1 hora **dessa pessoa**. Com ele, as chamadas normais do Supabase (REST e Storage) funcionam com as mesmas regras do site.
- **Ferramentas:**
  - `scripts/diario-cli.mjs` passa a aceitar `DIARIO_CHAVE` no lugar de e-mail e senha (para o **Claude Code**);
  - `docs/API.md` e `docs/api/openapi.yaml` descrevem os pontos de acesso (para o **Cowork** e qualquer cliente HTTP);
  - `skills/diario-b3/SKILL.md`: instruções para o Claude "fechar o dia": ler as operações na tela do **Profit**, conferir com você, gravar operações, prints, relatório do dia e lições **no diário de quem está usando**, e nunca no do outro.
- **Isolamento:** a chave do Paulo só acessa o que o Paulo acessa (a parte compartilhada, com histórico, mais os dados privados dele). O mesmo vale para o amigo.

## 7. Fases e aprovações

- **Fase 1:** migração 0002 (você cola no SQL Editor, ou aprova no conector), trazer `disciplina`/`backtests`/candles/imagens para o Supabase, sair, abas, histórico, fichas. Envio ao GitHub com seu OK.
- **Fase 2:** chaves, função `sessao` (publicação da função no Supabase), CLI, documentação e skill. Envio ao GitHub com seu OK.
- A cada passo: testes automáticos, teste no navegador e conferência de isolamento no banco (o amigo não vê nada privado do Paulo, e vice-versa).

## 8. Riscos e cuidados

- **Migração em produção:** transação única + backup existente. O amigo ainda não tem dados.
- **Edição simultânea** da mesma ficha compartilhada: já existe o aviso de conflito ("alterado em outro lugar"), que passa a valer para os dois.
- **Fluxo antigo (`data/diario.js` + `index.html`):** depois da migração, o banco é a **fonte da verdade**. Qualquer rotina que ainda grave em `diario.js` (ex.: `scripts/publicar_*.js`) deixa de refletir no site e precisa passar a usar o CLI/API.
- **Repositório público:** a chave `dtk_…` **nunca** vai para o repositório. Só código e documentação.
- **Decisões minhas** (podem ser vetadas): lições e semanas do Curso SMC são compartilhadas; `custo_contrato` é pessoal e `ponto`/contratos são compartilhados; o nome de cada um no histórico vem do perfil e cada um troca o seu em Config; um terceiro usuário futuro entraria no grupo compartilhado.
