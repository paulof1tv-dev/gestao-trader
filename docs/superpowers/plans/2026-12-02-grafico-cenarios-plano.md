# Gráfico dos cenários do plano — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Botão «📈 Gráfico» ao lado do plano do dia que abre um esquema à escala dos cenários (baixa, alta, indefinido) com gatilho, alvos, invalidação e peso em palavras.

**Architecture:** Campo novo `cenarios` no dia (jsonb, parte compartilhada, sem migração). Um módulo novo `web/js/cenarios.js` em formato UMD: o núcleo puro (validar e calcular geometria) roda em Node nos testes; a parte de tela usa `window.DT` só na hora de chamar. `app.js` só coloca o botão nas duas abas.

**Tech Stack:** JavaScript puro sem build, SVG feito à mão (como os outros gráficos do app), `node:test`.

**Spec:** `docs/superpowers/specs/2026-12-02-grafico-cenarios-plano-design.md`

## Global Constraints

- Peso só em palavras: `principal`, `alternativo`, `improvavel`. Nenhuma porcentagem, em lugar nenhum.
- Nenhuma biblioteca nova; textos vindos do banco entram na tela **só** por `textContent` (a função `h()` de `DT`), nunca `innerHTML`.
- Sem migração no banco e sem escrever no Supabase nesta entrega (o plano de hoje fica de fora).
- Rodapé fixo do gráfico, texto exato: «Esquema dos níveis do plano, não é gráfico de preço. O peso é o julgamento do analista a partir do viés e da confiança, não é estatística. Não é recomendação de investimento.»
- Cache offline sobe para `dt-v5` e `js/cenarios.js` entra em `CASCA` (`web/sw.js`).
- Commits terminam com `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Antes de enviar: procurar segredos no diff (`dtk_`, `eyJ`, `service_role`) e rodar `node --test tests/*.test.mjs`.

## Review Focus

- Dia sem `cenarios`, ou com ele malformado (texto, lista vazia, níveis não numéricos): nenhum botão e nenhum erro na tela.
- `direcao` ou `peso` com valor desconhecido: cai no padrão seguro (`neutro` / sem etiqueta de peso), nunca quebra.
- Níveis muito próximos (173.825 e 173.720) ou todos iguais: rótulos não se sobrepõem; um único nível não divide por zero.
- Texto com HTML escrito pela outra conta (`<img onerror=…>`): aparece como texto, não executa.
- Editar e salvar o dia pelo formulário não apaga `cenarios`; tela de 375 px e tema escuro continuam legíveis.

## Estrutura de arquivos

- Criar `web/js/cenarios.js` — núcleo puro (`normalizar`, `espalhar`, `geometria`) e tela (`botao`, `abrir`).
- Criar `tests/cenarios.test.mjs`.
- Modificar `web/css/ui.css` (estilos `.cen-*`), `web/js/app.js` (2 botões), `web/index.html` (script), `web/sw.js`, `web/js/forms.js` (nome do campo no histórico), `web/data/exemplo.js` (dia de exemplo), `skills/diario-b3/SKILL.md`, `docs/API.md`, `docs/DECISOES.md`.
- Fora do repositório (skill local do Paulo): `%USERPROFILE%\.claude\skills\diario-trading-b3\scripts\publicar_pre.py` e `references\pre-abertura.md`, `references\pre-abertura-agendada.md`.

---

### Task 1: Núcleo puro (validar e calcular geometria)

**Files:**
- Create: `web/js/cenarios.js` (só a parte pura; o módulo é UMD como `web/js/mapping.js`)
- Test: `tests/cenarios.test.mjs` (carrega o módulo com `createRequire(import.meta.url)('../web/js/cenarios.js')`)

**Interfaces:**
- Produces:
  - `normalizar(raw: unknown) -> Norm | null` onde
    `Norm = { ativo: string, referencia: number|null, faixa: {de:number, ate:number, rotulo:string}|null, lista: Cenario[] }` e
    `Cenario = { id: string, nome: string, direcao: 'baixa'|'alta'|'neutro', peso: 'principal'|'alternativo'|'improvavel'|null, condicao: string, nivelCondicao: number|null, entrada: string, alvos: {preco:number, rotulo:string}[], invalida: {preco:number|null, texto:string}|null }`
  - `espalhar(ys: number[], gapMin: number, min: number, max: number) -> number[]` — mesma ordem e tamanho da entrada, posições afastadas, sempre dentro de `[min, max]`.
  - `geometria(norm: Norm, o: {largura:number, altura:number}) -> Geo` onde
    `Geo = { plot:{x0,x1,y0,y1}, y:(preco:number)=>number, faixa:{ya:number,yb:number}|null, niveis:{preco:number, y:number, yRot:number, tags:string[]}[], raias:{x0:number,x1:number,xc:number}[], trajetos:{id:string, pontos:{preco:number,y:number,tipo:'gatilho'|'alvo'}[], invalida:number|null}[] }`.
    `niveis` vem ordenado do maior preço para o menor; `raias[i]` é a raia (coluna) do cenário `i`; `tags` ⊂ `['ref','faixa','gatilho','alvo','invalida']`.

- [ ] **Step 1: Escrever os testes que falham** em `tests/cenarios.test.mjs`, com estes nomes e asserções:
  - `normalizar devolve null quando não há cenário válido`: `undefined`, `null`, `'x'`, `{}`, `{lista: []}`, `{lista: [{nome: 'A'}]}` (sem nível) → todos `null`.
  - `normalizar lê o cenário do desenho`: use o JSON de exemplo do desenho (cenário «Baixa»); espere `ativo 'WIN'`, `referencia 174700`, `faixa {de:174100, ate:174695}`, `lista[0]` com `direcao 'baixa'`, `peso 'alternativo'`, `nivelCondicao 174100`, `alvos.length 1`, `invalida.preco 174695`.
  - `normalizar ignora níveis que não são números`: `alvos` com `{preco:'173.825'}`, `{preco:NaN}` e `{preco:173720}` → 1 alvo (173720).
  - `valores desconhecidos caem no padrão seguro`: `direcao:'diagonal'` → `'neutro'`; `peso:'altíssimo'` → `null`.
  - `descarta cenário sem nome ou sem nível e mantém os válidos`.
  - `limita a 6 cenários e corta nomes em 24 caracteres`: 8 cenários válidos → 6; nome de 40 letras → 24 caracteres terminando em `…`.
  - `faixa invertida é reordenada e faixa incompleta é ignorada`.
  - `espalhar afasta rótulos colados dentro dos limites`: `espalhar([100,102,104],16,0,400)` → diferenças consecutivas ≥ 16, todos em `[0,400]`, ordem mantida; `espalhar([5,5,5,5,5,5,5,5,5,5],16,0,40)` (sem espaço) → tudo finito, dentro de `[0,40]` e não decrescente.
  - `geometria põe o maior preço mais acima e cria um trajeto por cenário`: com o exemplo de 3 cenários (baixa 174100→173825/173720/172000, alta 174695→177805, neutro 174100→174695), `y(174695) < y(174100)`, `trajetos.length === 3`, `trajetos[0].pontos[0].tipo === 'gatilho'`, `raias.length === 3`, e em `niveis` os `yRot` consecutivos distam ≥ 16.
  - `geometria com um único nível não divide por zero`: um cenário só com `nivelCondicao: 100` → `y(100)` finito, `niveis.length === 1`.
  - `splitDia mantém cenarios na parte compartilhada`: `require('../web/js/mapping.js').splitDia({data:'2026-12-02', cenarios:{lista:[]}, licao:'x'})` → `comp.cenarios` existe e `pess` só tem `licao`.
- [ ] **Step 2: Rodar e ver falhar:** `node --test tests/cenarios.test.mjs` → FALHA (módulo ausente).
- [ ] **Step 3: Implementar** `normalizar`, `espalhar`, `geometria` em `web/js/cenarios.js`. Escolhas já decididas: só `typeof v === 'number' && isFinite(v)` vale como nível (texto como «174.100» é ignorado de propósito); `id` = `id` informado ou `c1`, `c2`…; margens do gráfico: topo 40, direita 120, base 16, esquerda 8; escala linear com folga de 4% acima e abaixo (se todos os níveis forem iguais, folga de ±50); `gapMin` dos rótulos = 16; cada cenário ocupa uma raia (coluna) de largura igual; o trajeto vai de `nivelCondicao` (ou de `referencia`, se não houver; ou do primeiro alvo) pelos alvos em ordem.
- [ ] **Step 4: Rodar e ver passar:** `node --test tests/cenarios.test.mjs` → todos passam; `node --test tests/*.test.mjs` continua verde.
- [ ] **Step 5: Commit:** `git add web/js/cenarios.js tests/cenarios.test.mjs docs/superpowers` e `git commit -m "Cenários do plano: núcleo de validação e geometria, com testes"`.

---

### Task 2: A tela (botão, janela, gráfico, cartões)

**Files:**
- Modify: `web/js/cenarios.js` (acrescentar a parte de tela)
- Modify: `web/css/ui.css` (estilos `.cen-*`)

**Interfaces:**
- Consumes: `normalizar`, `geometria` (Task 1); `window.DT` com `h`, `sv`, `nf`, `dmyFull`, `dow`, usado **só dentro** de `botao`/`abrir`, nunca ao carregar o arquivo.
- Produces: `botao(dia: {data:string, cenarios?:unknown}) -> HTMLButtonElement | null` (`null` quando `normalizar(dia.cenarios)` é `null`) e `abrir(dia) -> void`; ambos em `window.DTCenarios`.

- [ ] **Step 1: Implementar `botao(dia)`**: `<button class="btn sm cen-btn" type="button" title="Ver gráfico dos cenários" aria-label="Ver gráfico dos cenários do plano">📈 Gráfico</button>`; clique chama `abrir(dia)` sem propagar.
- [ ] **Step 2: Implementar `abrir(dia)`**: janela `div.lb.gal.cen[role=dialog][aria-modal=true]` no molde de `galeriaPrints` em `web/js/app.js`, mas com fundo do tema (`var(--page)`), não preto fixo. Barra de topo fixa: título «Cenários · seg 02/12/2026 · WIN» e botão «Fechar ✕». Fecha com Esc, clique no fundo e botão; ao fechar devolve o foco ao botão que abriu e remove o ouvinte de `keydown` e de `resize`.
- [ ] **Step 3: Desenhar o esquema** com `geometria({largura: min(960, innerWidth − 28), altura: 420 (320 se largura < 520)})`: faixa sombreada atravessando as raias; linhas de nível pontilhadas com rótulo à direita («174.695 gatilho»; `nf(preco,0)` + `tags`); linha de referência; por raia: título (nome + peso), círculo no gatilho, trajeto com seta até o último alvo e círculos numerados 1…n nos alvos, e a invalidação como traço vermelho tracejado com «✕». Cor por direção: `alta` → `var(--pos)`, `baixa` → `var(--neg)`, `neutro` → `var(--violet)` tracejado. Peso muda a espessura (principal 3, alternativo 2.25, improvável 1.5). Redesenha no `resize`.
- [ ] **Step 4: Cartões abaixo do gráfico** (um por cenário; versão em texto para leitor de tela): botão-cabeçalho com `aria-pressed` (nome + etiqueta do peso), depois «O que precisa acontecer» (`condicao`), «Entrada» (`entrada`), «Alvos» (lista `preco` + `rotulo`), «Invalida se» (`invalida.texto`). Tocar no cartão destaca o trajeto e deixa os outros a 25% de opacidade; tocar de novo desmarca. Sem peso, sem etiqueta. Rodapé com o texto exato das Global Constraints.
- [ ] **Step 5: CSS** `.cen-*` em `web/css/ui.css`, só com variáveis do tema (`--page`, `--surface`, `--ink`, `--ink2`, `--muted`, `--grid`, `--border`, `--pos`, `--neg`, `--violet`, `--chip`); `@media (max-width:560px)` empilha os cartões; respeita `prefers-reduced-motion` (sem animação nova).
- [ ] **Step 6: Verificar no navegador** (`node scripts/servir.mjs 8080`, abrir `http://localhost:8080/?exemplo` depois da Task 3, ou chamar `DTCenarios.abrir(...)` pelo console com o JSON do desenho): 3 raias com títulos, cartões, destaque ao tocar, Esc fecha e devolve o foco, tema escuro e claro legíveis, 375 px sem rolagem lateral, nenhum erro no console. **XSS:** `DTCenarios.abrir({data:'2026-12-02', cenarios:{lista:[{nome:'<img src=x onerror="window.__xss=1">', nivel_condicao:1}]}})` → `window.__xss` continua `undefined` e o texto aparece literal.
- [ ] **Step 7: Commit:** `git commit -m "Cenários do plano: botão, janela com gráfico à escala e cartões"`.

---

### Task 3: Ligar no app, no cache offline e nos dados de exemplo

**Files:**
- Modify: `web/js/app.js` (`tabPre` ~linha 560 e `tabHoje` ~linha 511), `web/index.html` (linha dos scripts), `web/sw.js` (`VERSAO`, `CASCA`), `web/js/forms.js` (mapa de nomes ~linha 1056), `web/data/exemplo.js` (último item de `dias`)

**Interfaces:** Consumes `window.DTCenarios.botao(dia)` (Task 2).

- [ ] **Step 1: `web/index.html`:** incluir `<script src="js/cenarios.js"></script>` depois de `js/app.js` e antes de `js/main.js`. **`web/sw.js`:** `VERSAO = 'dt-v5'` e `'js/cenarios.js'` em `CASCA`.
- [ ] **Step 2: `web/js/app.js`:** nas duas abas, o título do plano vira `h('div', {class:'hd'}, h('h3', …), botao)` com `botao = window.DTCenarios ? DTCenarios.botao(dia) : null`. O bloco do plano aparece se houver texto de plano **ou** botão (hoje só aparece com texto). Aba Pré-abertura: título «Plano do dia»; aba Hoje: título «Plano».
- [ ] **Step 3: `web/js/forms.js`:** acrescentar `cenarios: 'cenários do plano'` ao mapa de nomes do histórico; abrir o histórico de um dia com `cenarios` e ver que mostra o campo sem quebrar.
- [ ] **Step 4: `web/data/exemplo.js`:** dar ao último dia de `dias` um `cenarios` fictício (três cenários, níveis plausíveis do WIN, pesos variados, um com `peso` ausente para exercitar o caso).
- [ ] **Step 5: Verificar no navegador:** `http://localhost:8080/?exemplo` → aba Pré-abertura → o dia de exemplo mostra «📈 Gráfico» e abre; dias antigos não mostram nada; aba Hoje mostra o botão quando o dia de referência tem cenários. **Preservação:** no modo nuvem de mentira (`node scripts/servir.mjs 8081 --fake`), editar o dia, mudar só `confianca`, salvar, reabrir: o botão continua lá.
- [ ] **Step 6: Rodar `node --test tests/*.test.mjs`** (tudo verde) e **commit:** `git commit -m "Cenários do plano: botão nas abas Hoje e Pré-abertura, cache offline dt-v5 e exemplo"`.

---

### Task 4: Skill, docs e decisões

**Files:**
- Modify: `skills/diario-b3/SKILL.md`, `docs/API.md`, `docs/DECISOES.md`
- Modify (fora do repositório): `%USERPROFILE%\.claude\skills\diario-trading-b3\scripts\publicar_pre.py`, `references\pre-abertura.md`, `references\pre-abertura-agendada.md`

- [ ] **Step 1: `docs/API.md` e `skills/diario-b3/SKILL.md`:** documentar o campo `cenarios` (o JSON do desenho, regras: níveis são **números**, `peso` ∈ `principal|alternativo|improvavel`, sem porcentagem, rótulos de pontos e R$ vêm prontos) e incluí-lo na lista de campos da pré-abertura (compartilhados).
- [ ] **Step 2: `docs/DECISOES.md`:** uma linha datada (2/12/2026) com a decisão do Paulo (só peso, ícone no plano) e as decisões do Claude (campo estruturado em vez de ler o texto; esquema à escala; sem edição na v1).
- [ ] **Step 3: `publicar_pre.py`:** acrescentar `'cenarios'` a `CAMPOS` e ao exemplo de `pre.json` no texto de ajuda. **Roteiros de pré-abertura:** no passo «Plano WIN e WDO», mandar gerar também `cenarios` (um cenário por ramo do plano de abertura; níveis numéricos exatos; peso coerente com viés e confiança; em dia INDECISÃO com confiança baixa, nenhum cenário `principal` sem motivo).
- [ ] **Step 4: Verificar:** `python "%USERPROFILE%\.claude\skills\diario-trading-b3\scripts\publicar_pre.py" --help` sem erro de sintaxe (o script imprime a ajuda e sai; não grava nada).
- [ ] **Step 5: Commit** dos arquivos do repositório: `git commit -m "Cenários do plano: documentação do campo e da skill"`. (O zip público não é regerado aqui; ver Fora desta entrega no desenho.)

---

### Task 5: Verificação final e publicação

- [ ] **Step 1:** `node --test tests/*.test.mjs` → tudo verde; conferir no navegador, pela última vez, exemplo + celular (375 px) + tema escuro + nenhum erro no console.
- [ ] **Step 2:** `git status` limpo de arquivos pessoais; procurar segredos no diff (`git diff origin/main --stat` e `git diff origin/main | grep -nE "dtk_|eyJ|service_role"` sem resultado).
- [ ] **Step 3:** Publicar: `git push origin HEAD:main` (a pasta principal está em `main`; a Vercel publica a partir dele). Depois conferir em https://gestao-trader-beige.vercel.app/?exemplo que o botão aparece.
