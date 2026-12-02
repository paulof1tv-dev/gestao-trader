# Diário Trading B3 — decisões do projeto

Este arquivo registra o que foi decidido ao transformar o diário em aplicativo web (PWA) com banco de dados.
O que está marcado como **decisão do Claude** foi escolhido sem consulta e pode ser vetado.

## O que foi pedido (Paulo)

- Página web que também funcione como app (PWA), com banco de dados e acesso remoto.
- Uso por Paulo e por um amigo, **cada um com a sua conta**, sem ver os dados do outro.
- Campos de operações, valores etc. **editáveis** (ficha: ler primeiro, botão Editar, Salvar/Cancelar).
- Botões Adicionar e Excluir (exclusão sempre confirmada), dicas ⓘ nos termos técnicos, selo de origem.
- Paulo: o Claude grava os diários e análises direto no banco (vendo a tela dele); Paulo acompanha e corrige.
- Amigo: preenche tudo à mão.
- Mais tarde: integrações de notícias, cursos e links de YouTube.
- Contas de GitHub, Supabase e Vercel: Paulo cria quando o projeto estiver pronto.

## Arquitetura

| Peça | Escolha | Motivo |
|---|---|---|
| Front-end | HTML + JavaScript puro (sem build) | É o que o diário já usa; nada para instalar. |
| Banco / login / arquivos | Supabase (Postgres + Auth + Storage + Realtime) | Contas separadas por linha (RLS), prints em bucket privado, tela atualiza ao vivo. |
| Hospedagem | Vercel (site estático) | Gratuito, HTTPS, necessário para o PWA. |
| App instalável | `manifest.webmanifest` + `sw.js` | Instala no celular/PC; leitura offline pelo cache. |

### Modo local x modo nuvem (decisão do Claude)

As contas ainda não existem. Por isso o app tem uma camada de dados (`web/js/store.js`) com dois modos:

- **Local** (sem chaves configuradas): grava no navegador (localStorage). Funciona já, para testar e demonstrar.
- **Nuvem** (com `web/js/config.js` preenchido): login por e-mail/senha, dados no Supabase.

Trocar de um modo para o outro não muda nenhuma tela.

### Modelo de dados (decisão do Claude)

- Cada registro guarda o objeto original do diário em uma coluna `dados jsonb`.
  Assim `prepare()`, gráficos e estatísticas continuam iguais e novos campos não exigem migração.
- Colunas fixas só onde precisa filtrar/ordenar: `user_id`, `chave`, `data`, `origem`, `updated_at`.
- `origem` = `claude` | `manual` | `importado` → alimenta o selo "✦ Claude" / "✎ Manual".
- Tabelas: `documentos` (config, curso, meta), `setups`, `agenda`, `dias`, `operacoes`, `alertas`, `licoes`, `estudos`, `videos`, `conteudo`.
- Segurança: Row Level Security em todas — cada usuário só lê/escreve as próprias linhas.
  Única exceção: em `conteudo`, linhas marcadas `compartilhado` são visíveis para os demais logados.
- Prints: bucket privado `prints`, caminho `<user_id>/<chave-da-operação>/<arquivo>`.

### Como o Claude grava no banco do Paulo (decisão do Claude)

- Script `scripts/diario-cli.mjs` no PC do Paulo, sem dependências (usa `fetch` do Node).
- Entra como o Paulo, então **as mesmas regras RLS valem**: o script nunca vê dados do amigo. Hoje o jeito recomendado é a **chave pessoal** (`DIARIO_CHAVE`, criada em Config → Chaves de acesso); o e-mail e a senha ficam como alternativa. Veja "API com chaves pessoais" abaixo.
- Tudo que o script grava vai com `origem = 'claude'`.
- Com o Realtime ligado, a tela do Paulo atualiza sozinha enquanto o Claude grava.

### API com chaves pessoais (Fase 2, decisão do Claude)

Pedido: o Paulo e o amigo usarem o Claude Code e o Claude Cowork para analisar as operações do Profit e montar o diário individual de cada um.

- **Cada pessoa cria a própria chave** (`dtk_` + 64 caracteres) em Config. Ela aparece uma vez; o banco guarda só o resumo (hash SHA-256). Máximo de 10 chaves ativas por pessoa; revogar é imediato.
- A chave **não é uma credencial do banco**: a função `sessao` (Supabase Edge Function) troca a chave por uma **sessão real de 1 hora** do usuário dono dela. Daí em diante vale a API normal do Supabase, com as **mesmas regras de segurança (RLS)** do site. Não existe chave de administrador, e a chave `service_role` só existe dentro da função, nunca no computador de ninguém.
- Motivo da troca por sessão (em vez de uma chave que dá acesso direto): limita o estrago se a chave vazar (1 hora de sessão, revogável) e reaproveita as regras que já foram testadas.
- A chave de uma pessoa nunca alcança os dados privados de outra.
- Uma skill (`skills/diario-b3`) ensina o Claude a fechar o dia: ler o Profit, mostrar o que vai gravar, **pedir confirmação** e gravar só no diário de quem é dono da chave.
- **(1/12/2026)** Quem fecha o dia grava, além dos números, a **análise** da operação, o **pré-voo** (✓/✗ por pergunta), os **acertos** e as **regras violadas**. Esses campos já existiam no banco mas o site não os mostrava; agora aparecem no Diário (ficha da operação) e podem ser editados lá. O comando `imagem-estudo` do script envia as imagens da aba Estudos (pasta compartilhada), só em `prints/estudos/` e sem `..`.
- **(1/12/2026)** Aba Vídeos ganhou **pastas**: o campo opcional «Pasta» da ficha de vídeo agrupa os vídeos da pessoa, e a pasta «Tutorial de instalação da skill» vem **embutida no app** (lista `VIDEOS_TUTORIAL` em `web/js/app.js`), então aparece igual para as duas contas, mesmo a tabela de vídeos sendo privada. Decisão do Paulo: os arquivos MP4 ficam na **pasta pública do site** (`web/videos/tutorial-skill/`, uns 15 MB no GitHub público, só dados fictícios), sem mudança no banco. O service worker não guarda `.mp4` nem pedidos de trecho (`Range`), e a versão do cache subiu para `dt-v3`. Narração: voz «Cristian» (PT-BR) do ElevenLabs.
- **(1/12/2026)** A pasta do tutorial ganhou **downloads**: o zip da skill e links diretos oficiais do Node.js 24 LTS (`node-v24.23.0-x64.msi`) e do Python 3.14 (`python-3.14.10-amd64.exe`). Escolhi o Node 24 (a linha em que os testes rodam) e o Python 3.14 (pandas e matplotlib já têm pacote para ele); o Node 26 (LTS atual) não foi verificado. **Decisão do Paulo, depois de avisado:** o zip fica **público** (`web/downloads/`), e ele leva o método SMC, o protocolo de disciplina e os roteiros de pré-abertura (sem nomes, e-mails ou chaves; o `.env.local` do zip só tem a URL e a chave pública `anon`). Isso contraria a regra antiga de manter o método fora do GitHub público, por escolha dele. O `.gitignore` libera só `web/downloads/*.zip`; o service worker não guarda `.zip` (cache `dt-v4`).
- **(1/12/2026)** Cartão «Ou peça ao Claude para instalar tudo» na pasta do tutorial: texto pronto, com botão Copiar, para o Claude de quem for usar instalar skill, Node, Python, pandas e matplotlib. Decisões de segurança: pede permissão a cada passo, **nunca pede nem lê a chave no chat** (a pessoa cola no `.env.local`), para quando o Node/Python é instalado (é preciso reabrir o app para o Windows enxergar `node` e `py`; ao colar de novo o texto, ele continua de onde parou) e não sobrescreve uma instalação existente. Os ids do winget (`OpenJS.NodeJS.24`, `Python.Python.3.14`) foram conferidos, mas a instalação por winget ainda não foi testada de ponta a ponta.
- **(2/12/2026)** **Gráfico dos cenários do plano.** Pedido do Paulo: um ícone ao lado do plano do dia que abre o desenho do que o preço precisa fazer para cada plano começar. **Decisão do Paulo:** o peso de cada cenário é só em palavras (principal, alternativo, improvável), sem porcentagem. **Decisões do Claude:** (1) campo novo estruturado `cenarios` no dia (`dados jsonb`, parte compartilhada, sem migração) em vez de ler os números do texto do plano, que erraria em silêncio quando a frase mudasse; (2) esquema SVG à escala, com uma raia por cenário, em `web/js/cenarios.js`, sem biblioteca; (3) o botão só aparece nos dias que têm `cenarios` (a skill de pré-abertura passa a gravá-lo; o plano de hoje precisa ser preenchido uma vez); (4) na v1 o formulário do dia não edita os cenários, mas preserva o campo ao salvar; (5) os rótulos de pontos e R$ vêm prontos do Claude. Desenho e plano em `docs/superpowers/specs/2026-12-02-grafico-cenarios-plano-design.md` e `docs/superpowers/plans/2026-12-02-grafico-cenarios-plano.md`. O cache offline subiu para `dt-v5`. **Depois, pedido do Paulo:** o gráfico deve ser criado de forma autônoma junto com a publicação da pré-abertura, sem esperar que ele peça. Por isso o `publicar_pre.py` da skill passou a recusar publicar um dia sem `cenarios` válido (escape só com `--sem-cenarios`, a pedido), e as instruções da skill e da tarefa agendada dizem que é obrigatório. O plano de 02/12 foi preenchido pelo Claude com o OK do Paulo. O zip público da skill (`web/downloads/diario-trading-b3.zip`) foi refeito com a trava: ganhou `scripts/publicar_pre.py` e `references/pre-abertura-agendada.md`, e `SKILL.md`, `LEIA-ME.md`, `api-diario.md` e `pre-abertura.md` foram atualizados; o `.env.local` do zip ficou idêntico (só URL e anon públicas, chave vazia).
- **(2/12/2026)** **Gráfico do plano com o pregão anterior e a projeção.** Pedido do Paulo (com dois prints): o gráfico da pré-abertura deve ficar como o estudo SMC, com os candles do pregão anterior como padrão de análise e, na sequência, a simulação do que precisa acontecer hoje: um gráfico para entrar **comprado**, um para entrar **vendido** e, se o preço consolidar numa região só, um para **ficar fora**; tudo gerado sozinho com a pré-abertura. **Decisões do Paulo:** candles buscados na web, sem trabalho manual; candle aproximado aceito **com selo**; três vistas. **Decisões do Claude:** (1) renderizador novo e somente leitura em SVG (`web/js/projecao.js`), pendurado no modal de `cenarios.js`, sem mexer na aba Estudos; (2) os candles viajam dentro do dia (`cenarios.base`, sem migração) e a projeção é `lista[].projecao`; (3) três degraus de base: candles exatos do estudo do dia no banco, Ibovespa do Yahoo deslocado até o fechamento do WIN (aproximado; o Yahoo não traz a primeira hora nem o fim do pregão do WIN, e o selo diz isso), ou o esquema de raias de antes; (4) quem monta a base é o script da skill, nunca o texto do modelo; (5) a trava do publicador só exige `projecao` quando há base; (6) as linhas de máxima e mínima do pregão anterior saem sozinhas dos candles. Desenho e plano em `docs/superpowers/specs/2026-12-02-grafico-projecao-pregao-anterior-design.md` e `docs/superpowers/plans/2026-12-02-grafico-projecao-pregao-anterior.md`. O cache offline subiu para `dt-v6`. Para o degrau 2 na tarefa agendada o Paulo precisa liberar `query1.finance.yahoo.com` em Configurações → Capacidades do claude.ai; sem isso o gráfico cai no esquema, sem erro. Gravar `base` e `projecao` do plano de 02/12 no banco espera o OK dele.
- Skills mais completas (método de trabalho, disciplina pessoal) **não vão para o GitHub**: o método e os números de cada pessoa ficam no computador dela. O repositório só leva a skill genérica `skills/diario-b3`.
- Arquivos: `supabase/migrations/0003_chaves_de_api.sql`, `supabase/functions/sessao/`, `docs/API.md`, `docs/api/openapi.yaml`.

## Decisões do Claude para o Paulo vetar

1. **(Atualizado em 30/11/2026)** Parte do diário é **compartilhada** entre as contas (Hoje, Pré-abertura, Estudos, Disciplina, Setups, Curso SMC e Config, com histórico de edições) e parte é **privada** de cada conta (Diário, Estatísticas, Gerenciamento $, Vídeos, Conteúdo e os números de operação). O desenho completo está em `docs/superpowers/specs/2026-11-30-compartilhado-privado-api-design.md` e a migração em `supabase/migrations/0002_compartilhado_historico.sql`.
2. O amigo usa a mesma metodologia (SMC, setups S1/S2/S3), com configuração de risco própria.
3. Integrações da v1 = listas e links curados (notícias, cursos, YouTube). Feeds automáticos ficam para depois.
4. PWA instalável, pensado primeiro para celular, leitura offline.
5. Prints em bucket privado do Supabase (não públicos).
6. Selo de origem em todo registro; o que o Claude grava continua editável pelo Paulo.
7. Exclusão sempre pede confirmação; aviso ao sair com alterações não salvas.
8. O modo "exemplo" (dados fictícios) continua somente leitura.

## O que o Paulo precisa fazer

1. Criar a conta no Supabase → novo projeto.
2. Supabase → SQL Editor → colar `supabase/migrations/0001_schema.sql` → Run.
3. Supabase → Authentication → criar os dois usuários (Paulo e amigo); desligar "Allow new users to sign up" depois.
4. Copiar `Project URL` e `anon key` para `web/js/config.js`.
5. Criar `.env.local` (modelo em `.env.local.example`) para o script do Claude.
6. Rodar o importador para levar o diário atual e os prints para a conta do Paulo.
7. Criar o repositório no GitHub e o projeto na Vercel apontando para a pasta `web/`.
8. Conferir que `.env.local` não aparece no GitHub (o `.gitignore` do projeto já exclui `.env.local` e `.superpowers/`).

Passo a passo completo: `docs/COMO_PUBLICAR.md`. Uso do script do Claude: `docs/COMO_USAR_COM_O_CLAUDE.md`.

## Privacidade do site publicado

- A pasta `web/` é **pública** na Vercel (qualquer pessoa com o link baixa os arquivos). Por isso ela só contém código e `data/exemplo.js` (dados fictícios).
- `data/diario.js`, prints pessoais e `.env.local` **nunca** são copiados para `web/`.
- `web/js/config.js` leva só a URL do projeto e a chave `anon` (feita para ser pública). A chave `service_role` não entra em lugar nenhum.
- Os dados reais só aparecem para quem entrar com e-mail e senha; o banco entrega a cada pessoa apenas as próprias linhas.

## O que foi verificado

- `0001_schema.sql` roda sem erro duas vezes seguidas num Postgres de teste (PGlite) com stubs do Supabase:
  31 verificações passaram (isolamento entre usuários, constraints, trigger de cadastro, storage por pasta, realtime, cascata).
- `node --test tests/*.test.mjs` → 26 testes passam:
  - script do Claude (`scripts/diario-cli.mjs`) contra um Supabase de mentira: login, gravar/mesclar, ids de operação, prints, excluir, importar (sem pisar no que existe), exportar;
  - camada de dados (`web/js/store.js`) em modo local e em modo nuvem simulado: conflito de edição, tempo real (Claude gravando por fora), offline somente leitura, conteúdo compartilhado, logout.
- No navegador (modo local e modo nuvem simulado), pelo painel do Claude: fichas de operação, dia, alerta, lição, estudo, setup, vídeo, conteúdo, curso e parâmetros; salvar, cancelar, excluir com confirmação, aviso ao sair com alterações, ⓘ, upload de print, atualização ao vivo, login, celular (375 px) e tema claro/escuro.
- A lógica do `sw.js` (cache offline) foi simulada em Node. O painel de teste **não permite registrar nenhum** service worker, então o registro em navegador real e a instalação como app ainda precisam ser conferidos depois da publicação.
- **Supabase real (30/11/2026):** o esquema foi aplicado no projeto `gestao-trader` e conferido (11 tabelas com RLS, bucket `prints` privado, 10 tabelas no tempo real, nenhum alerta do verificador de segurança). O login real funciona, o cadastro aberto foi desligado, o diário atual foi importado (33 operações, 13 dias, 33 prints etc.) e o isolamento foi testado no banco: a conta do amigo enxerga 0 registros e 0 prints da conta do Paulo.
- **API com chaves pessoais no Supabase real (01/12/2026):** a migração `0003` foi aplicada e conferida (RLS ligado, ninguém lê o `token_hash` pela API, `service_role` só lê e atualiza `ultimo_uso`); a função `sessao` foi publicada e recusa chave inventada com 401. Com uma chave real, `diario-cli whoami` devolveu a conta certa (`acesso: chave`), leu as operações, dias, setups e a configuração, e o banco registrou o `ultimo_uso`. Ainda falta o seu amigo criar e testar a chave dele (a separação entre as contas vale pelas regras de segurança já testadas, mas não foi exercitada com uma chave dele).
- **Ainda não verificado em navegador real:** o registro do service worker e a instalação como app (o painel de teste não registra service worker), e o fluxo "esqueci minha senha" (depende do Site URL configurado no Supabase).
- Limitação conhecida: em modo nuvem, o aviso de "alterado em outro lugar" compara com a cópia que o navegador tem; se o tempo real estiver fora do ar, uma gravação do Claude pode não ser percebida antes de salvar. O app recarrega tudo ao voltar para a aba depois de 1 minuto e ao reconectar.
