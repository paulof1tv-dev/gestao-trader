# Gráfico do plano com o pregão anterior e a projeção — plano de implementação

> **Para quem executa:** use superpowers:executing-plans (inline, o Paulo não autorizou subagentes) ou superpowers:subagent-driven-development. Os passos usam caixas `- [ ]`.

**Meta:** o botão «📈 Gráfico» do plano passa a mostrar os candles de 5 min do pregão anterior e, na sequência, a projeção de hoje em três vistas (Comprado, Vendido, Fora), gerada sozinha pela pré-abertura.

**Arquitetura:** módulo novo `web/js/projecao.js` (UMD: núcleo puro testado em Node + tela SVG somente leitura), pendurado no modal que já existe em `cenarios.js`. Os candles viajam dentro do dia (`cenarios.base`); a projeção é `cenarios.lista[].projecao`. Na skill, `publicar_pre.py` monta a base (estudo do banco ou Yahoo) e trava a publicação sem projeção. A tarefa agendada da nuvem ganha os mesmos passos.

**Tecnologia:** JS puro sem build, SVG, `node --test`; Python 3 (só biblioteca padrão) na skill; sem dependências novas.

**Design:** `docs/superpowers/specs/2026-12-02-grafico-projecao-pregao-anterior-design.md` (aprovado pelo Paulo em 2/12/2026). Se este plano e o design divergirem, vale o design.

## Restrições globais

- JS puro sem build; módulo UMD `(root, factory)` como `cenarios.js`; testável em Node (`node --test tests/*.test.mjs`, 62 testes passam hoje).
- Todo texto do dado entra por `textContent` (`DT.h`/`DT.sv` com `text:`), nunca `innerHTML`: o dia pode vir de outra conta.
- Dado ruim some do gráfico, nunca vira erro; sem `base` válida o modal abre o esquema de raias de hoje.
- Candle nunca vem do texto do modelo: só de script. O selo da origem aproximada (Ibovespa) é obrigatório e visível.
- Minuto do dia em BRT (09:00 = 540, 18:25 = 1105). `t` de passo e zona fora de 540–1105 é descartado. No máximo 8 passos e 4 zonas por cenário; `texto` até 40 caracteres.
- Repositório público: nenhum nome de usuário do computador, e-mail, chave `dtk_`, nem a `service_role` em código, docs, testes ou zip. A chave do Paulo nunca é lida nem impressa.
- Cache offline sobe para `dt-v6` e `js/projecao.js` entra em `CASCA`.
- Publicar (commit + push em `main`) ao fim de cada mudança, sem perguntar (decisão antiga do Paulo). **Escrever no banco (Supabase) continua pedindo OK:** este plano não grava nada no banco.

## Refinamentos do design feitos neste plano (o construtor pode contestar)

1. `--montar-base` e `--base` são duas opções separadas (o design dizia `--base` só). Sem base, publica-se sem exigir `projecao`.
2. PDH/PDL do pregão anterior entram como níveis, tirados dos candles.
3. `cenarios.js` não valida `base` nem `projecao`: só repassa o objeto cru; quem valida é `projecao.js`. Isso evita dependência circular.
4. `projecao.js` acha `cenarios.js` na hora de usar (`require` em Node, `root.DTCenarios` no navegador), então a ordem dos `<script>` não importa.

## Revisão (pontos que o design implica e nenhuma tarefa exercita sozinha)

Cada linha tem o teste dentro da tarefa dona.

1. Vela inválida, repetida, fora de ordem ou com `null`: some, sem erro (Tarefa 1; Python na 4).
2. `base` válida e cenário sem `projecao`: o gráfico abre só com os níveis (Tarefas 1 e 2).
3. Alvo muito longe dos candles, ou tudo no mesmo preço: sem `NaN`, sem divisão por zero, tudo dentro da área (Tarefa 2).
4. Tela de 375 px: a área rola na horizontal e as abas não estouram; texto com `<` fica texto (Tarefa 3, navegador).
5. Yahoo devolve dia parcial, vela `null` ou feriado; falta o `--fechamento-win`: cai para o degrau 3 sem erro (Tarefa 4).

---

### Tarefa 1: validação em `projecao.js` e repasse em `cenarios.js`

**Arquivos:**
- Criar: `web/js/projecao.js` (só a parte pura, por enquanto)
- Criar: `tests/projecao.test.mjs`
- Alterar: `web/js/cenarios.js` (função `cenario` e `normalizar`)
- Testar também: `tests/cenarios.test.mjs`

**Interfaces:**
- Consome: `C.normalizar(raw)` de `cenarios.js`.
- Produz (`const P = require('../web/js/projecao.js')`):
  - `P.normalizarBase(raw) -> Base | null`, `Base = {data:'AAAA-MM-DD', ativo, origem:'estudo'|'ibovespa', deslocamento:number|null, velas:[{t,o,h,l,c}]}`, velas ordenadas por `t`, 10 a 200 velas.
  - `P.normalizarProjecao(raw) -> {passos:[{t,preco,tipo,texto}], zonas:[{t1,t2,de,ate,tipo,texto}]} | null`.
  - `P.preparar(norm) -> {base, ativo, referencia, faixa, vistas, inicial} | null`, em que `norm` vem de `C.normalizar`; `vistas = [{id:'comprado'|'vendido'|'fora', nome, glifo, cenario|null, projecao|null}]` e `inicial` é o `id` da aba que abre primeiro.
  - `P.selo(base) -> string`.
  - Constantes `P.MIN_ABERTURA = 540`, `P.MIN_FECHAMENTO = 1105`.
- Alterações em `cenarios.js`: `C.normalizar` passa a devolver `base` (objeto cru ou `null`) e cada cenário `projecao` (objeto cru ou `null`).

- [ ] **Passo 1: escrever os testes que falham** em `tests/projecao.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const C = require('../web/js/cenarios.js');
const P = require('../web/js/projecao.js');

const velas = (n, t0 = 600, preco = 175000) => Array.from({ length: n }, (_, i) => {
  const o = preco + i * 10, c = o + (i % 2 ? -20 : 25);
  return [t0 + i * 5, o, Math.max(o, c) + 15, Math.min(o, c) - 15, c];
});
const BASE = { data: '2026-12-01', ativo: 'WIN', origem: 'estudo', m5: velas(84) };
const passo = (t, preco, tipo = 'nota', texto = '') => ({ t, preco, tipo, texto });
const cen = (id, direcao, peso, extra) => Object.assign({ id, nome: id, direcao, peso, nivel_condicao: 174000, alvos: [{ preco: 173000 }] }, extra);
const prep = (lista, extra) => P.preparar(C.normalizar(Object.assign({ referencia: 174700, base: BASE, lista }, extra)));
```

Testes (cada um com as asserções abaixo, com os valores exatos):
- `normalizarBase aceita os candles do estudo, ordenados por minuto`: com `m5: velas(12).reverse()`, `origem === 'estudo'`, `deslocamento === null`, 12 velas, `t` crescente, chaves da vela `['t','o','h','l','c']`.
- `normalizarBase descarta vela ruim ou repetida e mantém o resto`: `m5: velas(12).concat([[1000,10,5,8,9], [9999,1,2,0,1], [610,NaN,1,1,1], null, 'a', [600,1,2,0,1]])` dá 12 velas, e a primeira continua com o fechamento original (a repetida não substitui).
- `normalizarBase recusa base fraca`: devolve `null` para `null`, `'x'`, `{}`, 9 velas, `data: '01/12/2026'`, `origem: 'chute'`, `origem:'ibovespa'` sem `deslocamento`, `deslocamento: 'mil'`; com `origem:'ibovespa', deslocamento:1402` devolve `deslocamento === 1402`.
- `normalizarProjecao limita passos e zonas e corta o texto`: 12 passos de `texto` com 60 caracteres e 6 zonas dão 8 passos e 4 zonas; `passos[0].texto.length === 40` e termina em `…`.
- `normalizarProjecao troca tipo desconhecido, ordena e descarta hora fora do pregão`: entrada `[passo(600,2,'chute'), passo(539,1), passo(1106,3), passo(560,4,'entrada'), passo(570,'x')]` dá `[[560,'entrada'],[600,'nota']]` em `[t, tipo]`.
- `normalizarProjecao arruma zona invertida e devolve null sem nada válido`: zona `{t1:600,t2:550,de:174300,ate:174100,tipo:'xx'}` vira `t1:550,t2:600,de:174100,ate:174300,tipo:'faixa'`; `{}`, `{passos:[]}` e `null` dão `null`.
- `preparar monta as vistas pelo mapa de direção`: com `[cen('baixa','baixa'), cen('alta','alta'), cen('indef','neutro','principal')]`, `vistas.map(id)` é `['comprado','vendido','fora']`, `vistas.map(v => v.cenario.id)` é `['alta','baixa','indef']`, `inicial === 'fora'`.
- `preparar prefere o cenário principal da mesma direção; sem principal a aba inicial é a primeira`: duas `alta` (a segunda `principal`) escolhem a segunda; sem nenhum `principal`, `inicial === 'comprado'`.
- `preparar cria Fora só com a faixa e não cria sem nada`: sem cenário neutro e com `faixa: {de:174100, ate:174695}`, existe a vista `fora` com `cenario === null`; sem neutro e sem faixa, `vistas.map(id)` não contém `'fora'`.
- `preparar devolve null sem base válida` (base ausente ou com 9 velas) e `preparar liga a projeção normalizada à vista` (cenário com `projecao: {passos:[passo(560,174100,'entrada'), passo(600,173825,'alvo')]}` dá `vistas[0].projecao.passos.length === 2`; sem `projecao`, `vistas[0].projecao === null`).
- `selo descreve a origem`: estudo dá `'WIN · pregão 01/12 · candles do estudo'`; Ibovespa com 1ª vela em 600 e `deslocamento: 1402` dá um texto que contém `aproximado: Ibovespa, +1.402 pts, sem 09:00–10:00`; com `deslocamento: -350` contém `−350 pts` (sinal de menos U+2212).
- Em `tests/cenarios.test.mjs`: `normalizar repassa base e projecao crus`: `C.normalizar({base:{x:1}, lista:[{nome:'A', nivel_condicao:1, projecao:{y:2}}]})` dá `base` igual a `{x:1}` e `lista[0].projecao` igual a `{y:2}`; sem eles, ambos `null`.
- Em `tests/cenarios.test.mjs`: `splitDia mantém base e projecao dentro de cenarios`: `DTMap.splitDia({data:'2026-12-02', cenarios:{base:{x:1}, lista:[{projecao:{y:2}}]}})` devolve em `comp.cenarios` o `base` e a `projecao` intactos.

- [ ] **Passo 2: ver falhar**

Rodar: `node --test tests/projecao.test.mjs tests/cenarios.test.mjs`
Esperado: FALHA com `Cannot find module '../web/js/projecao.js'` (e o teste novo de `cenarios` falha por `base` indefinido).

- [ ] **Passo 3: implementar**
  - `cenarios.js`: em `cenario()` acrescentar `projecao: isObj(c.projecao) ? c.projecao : null`; em `normalizar()` acrescentar `base: isObj(raw.base) ? raw.base : null` ao objeto devolvido.
  - `projecao.js`: esqueleto UMD igual ao de `cenarios.js`, com `normalizarBase`, `normalizarProjecao`, `preparar`, `selo`, as constantes e a função `cen()` que localiza `cenarios.js` na hora de usar. Regras: vela = `[t,o,h,l,c]` com os 5 números finitos, `0 <= t < 1440`, `h >= l`, `h >= max(o,c)`, `l <= min(o,c)`; primeira ocorrência de cada `t` vale; mínimo 10, máximo 200 velas (as últimas). `data` casa `^\d{4}-\d{2}-\d{2}$`. Tipos de passo: `varredura choch bos retorno entrada alvo invalidacao nota` (outro vira `nota`); tipos de zona: `ob_demanda ob_oferta fvg faixa` (outro vira `faixa`). Texto cortado em 40 com `…`. Mapa: `alta`→comprado, `baixa`→vendido, `neutro`→fora; entre cenários da mesma direção vale o de `peso === 'principal'`, senão o primeiro. `inicial` = vista do cenário `principal` (a primeira se houver mais de um), senão a primeira vista na ordem comprado, vendido, fora. `selo`: data como `DD/MM`; ibovespa acrescenta `aproximado: Ibovespa, ±N pts` (milhar com ponto, sinal `+` ou `−`) e, se a primeira vela for depois de 540, `sem 09:00–HH:MM` com o horário dela.

- [ ] **Passo 4: ver passar**

Rodar: `node --test tests/*.test.mjs`
Esperado: tudo passa (62 antigos mais os novos), sem aviso.

- [ ] **Passo 5: commit** — `git add web/js/projecao.js web/js/cenarios.js tests/projecao.test.mjs tests/cenarios.test.mjs` e `git commit -m "Gráfico do plano: validação de base e projeção (projecao.js)"` (com a linha de coautoria do ambiente).

---

### Tarefa 2: geometria do gráfico

**Arquivos:**
- Alterar: `web/js/projecao.js`
- Alterar: `tests/projecao.test.mjs`

**Interfaces:**
- Consome: `P.preparar` (Tarefa 1) e `C.espalhar(ys, gapMin, min, max)` + `C.GAP_ROTULO` de `cenarios.js`.
- Produz: `P.geometria(prep, vista, o) -> G`, com `o = {largura, altura}` e `vista` um item de `prep.vistas`. `G`:
  - `larguraTotal`, `altura`, `plot {x0,x1,y0,y1}`, `y(preco)`, `xHoje(t)`, `sepX`, `fimHoje`;
  - `velas [{x, w, yo, yc, yh, yl, alta}]` (uma por vela da base, em ordem);
  - `niveis [{preco, y, yRot, tags}]`, de cima para baixo, com `tags` entre `ref pdh pdl faixa gatilho alvo invalida`;
  - `faixa {x0,x1,ya,yb,rotulo} | null` (do plano, vale nas três vistas);
  - `caminho [{x,y}]` (vazio sem passos; senão sai de `(xHoje(540), y(referencia))`, se houver referência, e passa pelos passos);
  - `passos [{n, t, preco, tipo, texto, x, y, lado}]` com `lado` `'cima'|'baixo'`;
  - `zonas [{x0,x1,ya,yb,tipo,texto}]`.
- Constantes exportadas: `P.PX_VELA = 6`, `P.PX_MIN = 3`, `P.GAP_SEP = 28`, `P.MARGEM = {t:12, r:124, b:28, l:8}` (era 96; o rótulo «174.695 gatilho +1» não cabia), `P.JANELA = {minimo:630, maximo:780, sobra:20}`.

Regras da geometria (o corpo é do executor):
- `fimHoje = clamp(ultimo t entre passos e t2 das zonas + JANELA.sobra, JANELA.minimo, JANELA.maximo)`; sem projeção, `JANELA.minimo`.
- Largura natural = `MARGEM.l + n·PX_VELA + GAP_SEP + (fimHoje−540)·PX_MIN + MARGEM.r`; `larguraTotal = max(o.largura, natural)`; o excesso vira pixels por minuto de hoje (`pxMin ≥ PX_MIN`). Vela `i` fica em `l + i·PX_VELA + PX_VELA/2`, largura `max(2, PX_VELA−2)`. `sepX = l + n·PX_VELA + GAP_SEP/2`; `xHoje(t) = l + n·PX_VELA + GAP_SEP + (t−540)·pxMin`.
- Faixa de preço: máxima e mínima de todas as velas, `referencia`, bordas da `faixa`, e da vista `gatilho`, `alvos`, `invalida`, `preco` dos passos, `de`/`ate` das zonas; folga de 4% (50 pontos se tudo estiver no mesmo preço).
- PDH/PDL = máxima e mínima das velas. Níveis com o mesmo preço juntam as `tags` (como em `cenarios.js`). Rótulos de preço com `C.espalhar`.
- `lado` dos passos: o primeiro `'cima'`; cada seguinte a menos de 48 px do anterior ganha o lado oposto, senão `'cima'`.

- [ ] **Passo 1: escrever os testes que falham**

Usar `prep(...)` do arquivo de testes com `faixa: {de:174100, ate:174695, rotulo:'faixa'}` e um cenário `alta` com `projecao` de 3 passos (`passo(550,174700)`, `passo(560,174100,'varredura')`, `passo(600,174800,'entrada')`). Testes:
- `geometria põe os candles à esquerda do separador, em ordem, e a alta sobe`: 84 velas; `x` crescente; `velas[83].x < sepX`; `xHoje(540) > sepX`; para toda vela `yh <= Math.min(yo, yc)` e `yl >= Math.max(yo, yc)`; `alta === (c >= o)`.
- `geometria com alvo muito longe não gera NaN e cabe na área`: cenário com `alvos:[{preco: 190000}]`; todo número de `G` é finito; `y(190000) >= plot.y0` e todo `yl <= plot.y1`.
- `geometria com tudo no mesmo preço não divide por zero`: base de 10 velas `[t,100,100,100,100]`, sem referência nem cenário com nível além de `nivel_condicao:100`; sem `NaN`.
- `janela de hoje cresce com os passos e respeita os limites`: sem projeção `fimHoje === 630`; último passo em 700 dá 720; último passo em 780 dá 780.
- `largura natural vira rolagem e largura grande estica hoje`: `o.largura = 300` dá `larguraTotal > 300`; `o.largura = 1600` dá `larguraTotal === 1600` e `xHoje(630) - xHoje(540) > 90 * P.PX_MIN`.
- `níveis trazem PDH, PDL e referência, com rótulos afastados`: existem `tags` `pdh`, `pdl`, `ref`; `pdh` igual à maior máxima da base; `yRot` de níveis vizinhos difere de pelo menos `Math.min(C.GAP_ROTULO, ...)` (como o teste de `espalhar`).
- `passos próximos trocam de lado e o caminho sai da referência`: passos em 550 e 555 têm `lado` opostos; `caminho[0].x === xHoje(540)`; `caminho.length === 1 + passos.length`.
- `vista sem projeção só tem níveis`: cenário sem `projecao` dá `passos`, `zonas` e `caminho` vazios e `niveis` com o gatilho e os alvos.
- `zona vira retângulo ordenado`: `x0 <= x1` e `ya <= yb`.

- [ ] **Passo 2: ver falhar** — `node --test tests/projecao.test.mjs` — Esperado: FALHA com `P.geometria is not a function`.
- [ ] **Passo 3: implementar `geometria`** em `projecao.js` pelas regras acima.
- [ ] **Passo 4: ver passar** — `node --test tests/*.test.mjs` — Esperado: tudo passa.
- [ ] **Passo 5: commit** — `git commit -m "Gráfico do plano: geometria dos candles, níveis e projeção"` (só `projecao.js` e o teste).

---

### Tarefa 3: a tela (modal, abas, selo), cache e exemplo

**Arquivos:**
- Alterar: `web/js/projecao.js` (a tela), `web/js/cenarios.js` (`abrir`), `web/css/ui.css`, `web/index.html`, `web/sw.js`, `web/data/exemplo.js`

**Interfaces:**
- Consome: `P.preparar`, `P.geometria`, `P.selo`; `DT.h`, `DT.sv`, `DT.nf` (como em `cenarios.js`).
- Produz: `P.corpo(prep, norm, DT) -> {el, redesenhar}`, em que `el` é o conteúdo do modal (abas, selo, área do gráfico, cartão, rodapé) e `redesenhar()` refaz o SVG na largura atual.

Comportamento:
- `cenarios.abrir`: depois de normalizar, `var proj = root.DTProjecao ? root.DTProjecao.preparar(norm) : null`; com `proj`, o corpo do modal é `DTProjecao.corpo(proj, norm, DT).el` no lugar de `area`, `cartoes` e `cen-note`, e o redimensionamento chama `redesenhar()`. Sem `proj`, tudo igual a hoje. O título, Esc, fechar, clique no fundo e o retorno do foco não mudam.
- Abas `<button role="tab">` dentro de `role="tablist"` (Comprado ▲, Vendido ▼, Fora ◆), `aria-selected`, setas esquerda/direita trocam de aba; abre em `prep.inicial`.
- Selo `<p class="proj-selo" data-origem="estudo|ibovespa">` com `P.selo(base)`.
- Área `.proj-scroll` (`overflow-x:auto`) com o SVG já na largura `larguraTotal`; ao desenhar, rolar para que o separador fique a ~40% da largura visível.
- Painel escuro fixo (não muda com o tema): fundo `#0e1621`, vela de alta `#26a69a`, de baixa `#ef5350`, texto `#d7dde6`, grade `#243244`, caminho branco tracejado, entrada ▲ `#2ebd85` na vista Comprado e ▼ `#f0616d` na Vendido (◆ na Fora). Linha vertical tracejada no separador, com «pregão DD/MM» à esquerda e «hoje» à direita. Faixa do plano sombreada na região de hoje. Zonas com preenchimento translúcido por tipo (`ob_demanda` verde, `ob_oferta` vermelho, `fvg` âmbar, `faixa` cinza) e o `texto`. Níveis como linhas até a borda direita, com rótulo de preço e etiqueta na margem (mesmo desenho de `cenarios.js`). Passos como círculos numerados com a etiqueta curta do tipo (`varre`, `ChoCh`, `BOS`, `retorno`, `entrada`, `alvo`, `invalida`, e o próprio `texto` para `nota`) acima ou abaixo conforme `lado`; `<title>` com hora, preço e texto completo.
- Vista **Fora** sem cenário neutro: caixa da faixa com «consolidação: fora» e duas linhas de rompimento (acima: Comprado, abaixo: Vendido).
- Cartão da vista: «O que precisa acontecer», «Entrada», «Alvos», «Invalida se» (mesmos dados do cartão atual) e «Passo a passo» (lista `HH:MM · preço · texto`). Rodapé: «Hipótese de movimento para decidir, não previsão nem ordem. Os candles são do pregão anterior; o trajeto de hoje é projetado a partir do plano. Não é recomendação de investimento.»
- `index.html`: `<script src="js/projecao.js">` logo depois de `cenarios.js`. `sw.js`: `VERSAO = 'dt-v6'` e `'js/projecao.js'` em `CASCA`.
- `web/data/exemplo.js`: no dia que já tem `cenarios`, acrescentar `base` fictícia (`origem: 'estudo'`, `data` do pregão anterior ao dia, 84 velas geradas por uma função determinística no próprio arquivo, sem `Math.random`, comentada «fictício») e `projecao` com 3 a 5 passos e 1 zona nos cenários alta e baixa; o neutro fica sem `projecao` (vista Fora pelo cenário). Os números ficam dentro do intervalo de preços do exemplo (cerca de 142.000).

- [ ] **Passo 1: implementar a tela, o gancho em `abrir`, o CSS, `index.html`, `sw.js` e o exemplo** conforme acima. (A tela não tem teste em Node; a verificação é no navegador, passo 3.)
- [ ] **Passo 2: rodar os testes** — `node --test tests/*.test.mjs` — Esperado: tudo passa (nada de Node mudou além de `abrir`, que não é testado ali).
- [ ] **Passo 3: verificar no navegador**
  1. Subir `node scripts/servir.mjs 8081 --fake` (ou o servidor da configuração do projeto) e abrir o app no modo exemplo, aba Hoje, botão «📈 Gráfico».
  2. Esperado: selo «WIN · pregão … · candles do estudo»; três abas; ≥ 80 retângulos de vela; troca de aba redesenha (Comprado mostra entrada ▲, Vendido ▼, Fora a vista do cenário neutro); sem erro no console (`read_console_messages` com `onlyErrors`).
  3. Esc fecha e o foco volta ao botão; clique fora também fecha.
  4. Largura 375 px (`resize_window` preset `mobile`): `.proj-scroll` tem `scrollWidth > clientWidth`, as abas cabem sem estourar, o painel continua escuro. Voltar a `desktop`.
  5. Tema claro e escuro (`colorScheme`): o painel do gráfico fica igual.
  6. Dia sem `base` (editar o exemplo no console para tirar `base`): o modal abre o esquema de raias de antes.
  7. Texto malicioso: no console, abrir com um passo `texto: '<img src=x onerror=alert(1)>'`; aparece como texto, sem alerta.
- [ ] **Passo 4: commit e push** — `git add web/ ` (só os arquivos desta tarefa), `git commit -m "Gráfico do plano: candles do pregão anterior e projeção em três vistas"`, `git push origin HEAD:main`.

---

### Tarefa 4: skill — montar a base, juntar e travar (`publicar_pre.py`)

**Arquivos (na pasta da skill instalada, `~/.claude/skills/diario-trading-b3/`, fora do repositório):**
- Alterar: `scripts/publicar_pre.py`
- Criar: `scripts/test_publicar_pre.py` (unittest, sem rede, não vai para o zip)

**Interfaces (funções puras, todas testadas sem rede):**
- `velas_yahoo(resp: dict) -> dict[str, list[list[int]]]`: `{'AAAA-MM-DD': [[minuto_brt,o,h,l,c], ...]}`; timestamp UTC menos 3 h dá a data e o minuto (BRT); vela com qualquer valor `None` é descartada; preços arredondados para inteiro; resposta mal formada devolve `{}`.
- `pregao_anterior(dias: dict, hoje: str) -> str | None`: maior data `< hoje` com ≥ 80 velas.
- `dia_util_anterior(hoje: str) -> str`: sábado e domingo pulam para sexta (sem calendário de feriado).
- `base_estudo(candles_doc: dict, data: str) -> list | None`: `candles_doc.get(data + '|WIN', {}).get('m5')` se tiver ≥ 10 velas.
- `montar_base(hoje: str, candles_doc: dict | None, yahoo: dict | None, fechamento_win: int | None) -> tuple[dict | None, str]`: devolve `(base, motivo)`. Data-alvo: `pregao_anterior(yahoo)` ou `dia_util_anterior(hoje)`. Degrau 1: `base_estudo` da data-alvo, `origem:'estudo'`. Degrau 2: velas do Yahoo da data-alvo, deslocadas por `round(fechamento_win − último fechamento do Ibovespa)`, `origem:'ibovespa'`, `deslocamento` inteiro; exige `fechamento_win`. Senão `(None, motivo em português)`. `base = {data, ativo:'WIN', origem, deslocamento (só no degrau 2), m5}`.
- `resumo_base(base: dict) -> dict`: `data, origem, abertura, fechamento, maxima {preco, hora}, minima {preco, hora}, faixa_abertura {de, ate}` (primeiras 6 velas), `extremos_por_hora [{hora, max, min}]`, `aviso` (texto do selo quando `ibovespa`).
- `juntar_base(cenarios: dict, base: dict) -> dict`: cópia de `cenarios` com `base`.
- `problemas_projecao(cenarios: dict) -> list[str]`: para cada cenário de direção alta ou baixa (sem acento e sem maiúscula), exige `projecao.passos` com ≥ 2 passos de `t` numérico entre 540 e 1105 e `preco` numérico; devolve mensagens do que corrigir.
- Rede (finas, sem teste): `buscar_yahoo()` (`https://query1.finance.yahoo.com/v8/finance/chart/%5EBVSP?interval=5m&range=5d`, cabeçalho `User-Agent` genérico, URL trocável pela variável `YAHOO_URL`; falha vira `None`), `buscar_candles(url, anon, token)` (`documentos_compartilhados?select=dados&chave=eq.backtests_candles`).
- Linha de comando: `--montar-base AAAA-MM-DD [--fechamento-win N] [--saida base.json]` grava o arquivo (se houver base) e imprime `{base: gravada|null, motivo, resumo}`; sai com código 0 mesmo sem base. `pre.json --base base.json` junta a base ao `cenarios` antes de validar; com base, `problemas_projecao` vazio é obrigatório (mensagem `Não publicado: falta a projeção …`); sem `--base`, imprime o aviso «sem base: o gráfico sai como esquema de raias» e publica.

- [ ] **Passo 1: escrever `test_publicar_pre.py`** (RED), com `import publicar_pre as pp` e dados montados no próprio teste (timestamps com `calendar.timegm`):
  - `test_velas_yahoo_converte_utc_para_brt`: vela das 13:00 UTC de 2026-12-01 vira `('2026-12-01', 600)`; vela com `None` é descartada.
  - `test_pregao_anterior_pula_dia_parcial_e_o_proprio_hoje`: dia com 30 velas e o dia `hoje` ficam de fora; vale o anterior com ≥ 80.
  - `test_dia_util_anterior_pula_fim_de_semana`: segunda 2026-12-07 dá 2026-12-04.
  - `test_degrau_1_usa_o_estudo_quando_existe`: `origem == 'estudo'`, sem `deslocamento`.
  - `test_degrau_2_desloca_o_ibovespa`: Ibovespa fecha em 173.000 e `fechamento_win=174402` dá `deslocamento == 1402` e a última vela de `m5` fecha em 174.402; todas as velas somadas por 1402.
  - `test_sem_fechamento_nao_ha_degrau_2`: `(None, motivo)` com `'fechamento'` no motivo.
  - `test_sem_yahoo_usa_o_dia_util_anterior_no_estudo`.
  - `test_resumo_traz_maxima_minima_e_faixa_de_abertura`.
  - `test_problemas_projecao_pede_dois_passos_em_compra_e_venda`: neutro sem `projecao` não gera problema; alta com 1 passo gera.
  - `test_juntar_base_nao_altera_o_original`.
- [ ] **Passo 2: ver falhar** — `py -X utf8 -m unittest discover -s scripts -p "test_*.py"` (na pasta da skill) — Esperado: FALHA (`AttributeError`/`ImportError` das funções novas).
- [ ] **Passo 3: implementar** as funções e a linha de comando em `publicar_pre.py`; atualizar o `__doc__` com o novo uso e o formato de `projecao`. `main()` mantém a ordem atual: checar «já publicada» antes de qualquer trava nova.
- [ ] **Passo 4: ver passar** — mesmo comando — Esperado: todos os testes passam.
- [ ] **Passo 5: contra os dados reais, sem gravar nada**
  1. Ler o documento com `node scripts/diario-cli.mjs doc get backtests_candles` (o CLI da skill é Node) e conferir que a 1ª vela de `m5` de um dia existente (23, 24, 25 ou 30/11, `|WIN`) tem minuto 540 (09:00 BRT). Se não for BRT, ajustar `base_estudo` e o teste e anotar.
  2. `py -X utf8 scripts/publicar_pre.py --montar-base 2026-12-02 --fechamento-win <fechamento real do WIN de 01/12> --saida <pasta temporária>/base.json`. Esperado: `base` gravada com `origem` `ibovespa` (não há estudo de 01/12), `deslocamento` coerente (≈ 1.000 a 1.400), 84 velas.
  3. Publicar de verdade **não** faz parte desta tarefa.
- [ ] **Passo 6: sem commit no repositório** (a skill fica fora dele); a cópia vai ao zip na Tarefa 5.

---

### Tarefa 5: docs, skill e zip público

**Arquivos:**
- Repositório: `docs/API.md` (seção 3.5), `docs/DECISOES.md` (acrescentar ao item de 2/12 sobre o gráfico dos cenários), `web/downloads/diario-trading-b3.zip`
- Skill instalada: `SKILL.md`, `LEIA-ME.md` (só se citar o gráfico), `references/pre-abertura.md`, `references/pre-abertura-agendada.md`, `references/api-diario.md`

- [ ] **Passo 1: `docs/API.md` 3.5** — documentar `cenarios.base` (campos, origem, selo, mínimo de 10 velas, minuto do dia em BRT) e `lista[].projecao` (passos, zonas, tipos, limites, `t` de hoje), o mapa direção → vista, e a regra «sem base, esquema de raias».
- [ ] **Passo 2: `docs/DECISOES.md`** — pedido do Paulo (candles do pregão anterior, três vistas, sempre autônomo), decisões dele (candles da web, aproximado com selo) e as do Claude (os cinco itens do design, mais os refinamentos deste plano), cache `dt-v6`, e a ligação com o design e este plano. Sem nome de usuário do computador.
- [ ] **Passo 3: docs da skill** — `pre-abertura-agendada.md` e `pre-abertura.md`: antes de escrever o plano, rodar `--montar-base HOJE --fechamento-win N`, usar o resumo como padrão de análise (estrutura, PDH/PDL, liquidez igual, OB/FVG do pregão anterior), escrever `projecao` por cenário, publicar com `--base`; explicar os dois degraus, o selo e que sem base nada quebra. `SKILL.md` e `api-diario.md`: o formato novo. Trocar «cole o script inteiro» pela descrição real do texto da tarefa (a versão compacta da Tarefa 6).
- [ ] **Passo 4: refazer o zip** do mesmo jeito do commit `6f814c0`: partir do zip atual e sobrescrever só os arquivos alterados da skill instalada (`SKILL.md`, `LEIA-ME.md` se mudou, `references/api-diario.md`, `references/pre-abertura.md`, `references/pre-abertura-agendada.md`, `scripts/publicar_pre.py`), nunca o `.env.local` nem `test_*.py`; manter o `.env.local` do zip idêntico byte a byte; varrer **só os arquivos alterados** por `dtk_`, e-mails, nome de usuário do computador, contas conhecidas e `service_role`; zero achados. Atualizar o rótulo de tamanho do zip em `web/js/app.js` se mudar (hoje «63 KB»).
- [ ] **Passo 5: testar o zip em pasta limpa** — extrair para uma pasta nova e vazia (o zip não leva os testes): rodar `py -X utf8 -I scripts/publicar_pre.py` sem argumentos e conferir que imprime o uso novo, e `py -m py_compile scripts/publicar_pre.py`.
- [ ] **Passo 6: rodar `node --test tests/*.test.mjs`** (Esperado: tudo passa) e fazer commit e push: `git add docs web/downloads web/js/app.js`, `git commit -m "Docs e zip: gráfico do plano com pregão anterior e projeção"`, `git push origin HEAD:main`.

---

### Tarefa 6: texto novo da tarefa agendada (nuvem)

**Arquivos (fora do git):** `.superpowers/tarefa-pre-abertura-com-cenarios.txt` (ponto de partida, já contém o texto clean e o marcador `COLE_AQUI_A_CHAVE_DTK`); gerar `.superpowers/tarefa-pre-abertura-projecao.txt` com um script temporário de montagem (fora do repositório), usando substituição que falha se o trecho não for achado exatamente uma vez.

A nuvem não tem a skill: o texto embute scripts compactos. Mudanças:
1. **PASSO 1**: acrescentar «FECHAMENTO DO WIN DO PREGÃO ANTERIOR (número, só o fechamento, com fonte e hora; se não achar, diga «não encontrado» e siga)».
2. **Novo PASSO 1B – BASE DO GRÁFICO**: gravar `/tmp/base.py` (script compacto: Yahoo, documento `backtests_candles` do Supabase com o mesmo login da chave, degraus 1 e 2, grava `/tmp/base.json`, imprime o resumo) e rodar `python3 /tmp/base.py AAAA-MM-DD <fechamento>`; o comando leva as mesmas variáveis do PASSO 3; ler o resumo e usá-lo **sempre** como padrão de análise do PASSO 2; erro de rede ou domínio não liberado: seguir sem base e avisar na última linha.
3. **PASSO 2, item 5**: os ramos usam o resumo (PDH/PDL, topos e fundos iguais, faixa de abertura do pregão anterior).
4. **PASSO 3, item 1**: o formato de `projecao` (passos e zonas, `t` em minutos do dia BRT, tipos, limites) dentro de `cenarios.lista[]`.
5. **PASSO 3, itens 2 e 3**: o `/tmp/publicar_pre.py` compacto ganha `--base` (junta `/tmp/base.json`) e a trava de projeção com `ERRO_PROJECAO` (só se houver base); o comando passa a ter `--base /tmp/base.json` quando o arquivo existir. O item 4 diz o que fazer com `ERRO_PROJECAO` (corrigir `projecao` e rodar de novo, uma vez).
6. A última linha do relatório diz se o gráfico saiu «com candles do estudo», «com candles aproximados do Ibovespa» ou «sem candles (esquema de raias)».

- [ ] **Passo 1: montar o texto** com as mudanças acima e extrair os dois scripts embutidos (`base.py` e `publicar_pre.py`) para arquivos temporários.
- [ ] **Passo 2: testar os scripts embutidos sem rede de verdade**
  - `publicar_pre.py` embutido: os quatro casos que já existem (sem cenários, nível em texto, lista vazia, cenários válidos só falhando na rede) mais: com `--base` e cenário `alta` sem `projecao` → `ERRO_PROJECAO`; com `--base` e `projecao` válida → passa da validação e só falha na rede; sem `--base` e sem `projecao` → passa da validação.
  - `base.py` embutido: servir uma resposta gravada do Yahoo (o mesmo formato dos testes da Tarefa 4) num servidor local (`YAHOO_URL=http://127.0.0.1:<porta>/...`) e conferir `base.json` e o resumo; sem `fechamento` e sem estudo: imprime o motivo e sai com 0.
  - `py_compile` nos dois.
- [ ] **Passo 3: entregar o arquivo ao Paulo** (`SendUserFile`) e dizer o que ele faz: liberar `query1.finance.yahoo.com` onde liberou o Supabase, colar o texto novo na tarefa e a chave no lugar do marcador. Oferecer rodar a tarefa uma vez como teste (só com o OK dele; isso publica no banco).
- [ ] **Passo 4: não editar a tarefa pela API** (a chave teria de passar por mim); só o texto pronto.

---

### Tarefa 7: fechamento

- [ ] **Passo 1: suíte inteira** — `node --test tests/*.test.mjs` — Esperado: tudo passa; ler o resultado.
- [ ] **Passo 2: varredura de segredos nos arquivos alterados do repositório** (`git diff --name-only <base>..HEAD`): `dtk_`, e-mail, nome de usuário do computador, `service_role` fora de aviso já publicado. Zero achados.
- [ ] **Passo 3: leitura do conjunto** (sem subagente): reler o diff inteiro contra o design e a seção «Revisão» acima; cada ponto tem teste ou verificação feita. Anotar o que ficou fora.
- [ ] **Passo 4: memória** — atualizar `grafico-cenarios-automatico-pre-abertura.md` (projeção e base também saem sozinhas; trava só com base; texto da tarefa depende da liberação do Yahoo) e deixar a linha do índice.
- [ ] **Passo 5: confirmar o push** (`git status`, `git log origin/main..HEAD` vazio) e dizer ao Paulo o que está no ar, o que ele ainda precisa fazer (liberar o domínio, colar o texto e a chave) e que gravar a base e a projeção do plano de hoje (02/12) no banco espera o OK dele.
