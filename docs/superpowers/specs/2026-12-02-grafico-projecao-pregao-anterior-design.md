# Gráfico do plano com o pregão anterior e a projeção — design

Data: 2/12/2026 · Status: para aprovação · Continua `2026-12-02-grafico-cenarios-plano-design.md`.

## Intenção e porquê

O botão «📈 Gráfico» do plano abre hoje um esquema de raias (níveis e gatilhos), que não mostra o preço. O Paulo pediu o padrão do estudo SMC (candles + marcações): o **pregão anterior** desenhado e, **na sequência dele**, a simulação do que precisa acontecer hoje para decidir. Um gráfico para entrar **comprado**, um para entrar **vendido** e, se o preço consolidar numa região só, um para **ficar fora**. Isso é a régua de decisão antes das 09:00. Tem que sair **sozinho** com a pré-abertura, sem ele pedir.

## Objetivos

- No site, candles de 5 min do pregão anterior + projeção de hoje (hipótese) em três vistas: **Comprado**, **Vendido**, **Fora**.
- Candles da web, sem trabalho manual, em três degraus: (1) candles exatos do WIN do estudo do dia, se estiverem no banco; (2) Ibovespa à vista (Yahoo) deslocado pela base, com selo «aproximado»; (3) o esquema de raias atual.
- A tarefa agendada e a skill geram tudo na pré-abertura; o publicador recusa publicar sem a projeção.

## Não-objetivos

- Prever preço, dar probabilidade ou ordem; desenhar candles inventados (a projeção é um trajeto tracejado com marcos).
- Editar a projeção pelo site (v1); substituir o gráfico interativo da aba Estudos (não se mexe em `estudos.js`).
- Candles de WDO (o WDO segue como linha de texto, confirmação do WIN).

## Anti-objetivos (seria falha mesmo funcionando)

- Dado aproximado parecendo exato: o selo do degrau 2 é obrigatório e fica visível.
- Candle digitado pelo modelo: os números vêm de script, nunca do texto do modelo.
- Dado malformado quebrando o site: continua a regra «dado ruim some do gráfico, nunca vira erro».

## Restrições

- JS puro sem build; módulo UMD testável em Node (`node --test tests/*.test.mjs`); todo texto via `textContent` (o dado pode vir de outra conta).
- Campo dentro do dia da pré-abertura (`dias.dados.cenarios`, compartilhado), sem migração. Cache offline sobe para `dt-v6`.
- O repositório é público: nada pessoal nem chave no código, nos docs ou nos testes.
- A tarefa roda na nuvem (Cowork), só com `python3` e a chave do Paulo. Para o degrau 2 o domínio `query1.finance.yahoo.com` precisa estar liberado onde ele já liberou o do Supabase; sem isso o degrau 2 falha e a tarefa cai no degrau 3 sem erro.

## Abordagens consideradas

| | Como | Troca |
|---|---|---|
| **A (escolhida)** | Renderizador novo, somente leitura, em SVG (`web/js/projecao.js`), geometria pura testável como o `cenarios.js` | Código novo (~300 linhas), mas total controle de rótulos, abas e região futura; não arrisca a aba Estudos |
| B | Reaproveitar o canvas `SMCChartLib` (estudos.js) e abrir espaço à direita | Visual idêntico ao estudo, mas é uma ferramenta de edição de 400 linhas; o eixo de tempo é um dia só e tudo depois do último candle gruda nele |
| C | A tarefa gera um PNG (matplotlib) e sobe para o storage | Igual ao anexo 2, mas depende de pandas/matplotlib na nuvem, não é responsivo e não tem abas |

Escolhida pelo Claude (o Paulo falou de resultado, não de como). O visual segue o anexo 2: painel escuro fixo, candles verde/vermelho, caminho branco tracejado, entrada ▲ verde / ▼ vermelho.

## Decisões

**Do Paulo:** candles da web, sem esperar pedido; aproximado aceito **com selo**; três vistas (comprado, vendido, fora); sempre o pregão anterior como base; a projeção na sequência dele.

**Do Claude (marcadas como minhas):**
1. Os candles viajam **dentro do dia** (`cenarios.base.m5`, ~113 velas ≈ 7 KB): o modal não busca nada, e funciona igual para os degraus 1 e 2.
2. Quem monta a base é o **script** (`publicar_pre.py --montar-base AAAA-MM-DD`, com a data de hoje), não o modelo: lê o estudo do banco (degrau 1) ou o Yahoo (degrau 2) e grava `base.json`; ao publicar, `--base base.json` junta a base ao `cenarios`. O modelo nunca digita candle.
3. Degrau 2: deslocamento aditivo = fechamento do WIN do pregão anterior (o modelo passa o número que coletou) − último fechamento do Ibovespa. Sem esse número, não há degrau 2.
4. Mapa das vistas: `direcao` alta → Comprado, baixa → Vendido, neutro → Fora. Aba inicial = cenário com `peso: principal`; sem peso, o primeiro.
5. Sem `base` válida: abre o esquema de raias atual (degrau 3), igual a hoje.
6. Quando a base está junta, a trava do publicador exige que cada cenário de compra ou de venda presente na `lista` tenha `projecao` com ≥ 2 passos (ramo «sem plano» simplesmente não entra na lista). Sem base (degrau 3), o publicador avisa que o gráfico sai como esquema de raias e publica sem exigir `projecao`. A vista «Fora» nasce do cenário neutro ou, sem ele, da `faixa`; sem nenhum dos dois, a aba não aparece.
7. «Pregão anterior» = a sessão completa mais recente antes de hoje que o Yahoo devolve (≥ 80 velas de 5 min); se o Yahoo falhar, o dia útil anterior (sem calendário de feriados; o PASSO 0 da tarefa já para em feriado).
8. A nuvem não tem a skill: o texto da tarefa **embute** o script. O script embutido ganha o `--base` e a trava nova (mesma lógica do `publicar_pre.py` da skill, testada nos dois). O modelo coleta o fechamento do WIN do pregão anterior no PASSO 1 e o passa em `--fechamento-win`.

## Desenho

### Dados (dentro de `cenarios`)

```json
"base": {
  "data": "2026-12-01", "ativo": "WIN",
  "origem": "estudo" | "ibovespa",
  "deslocamento": 1402,                       // só no degrau 2 (pontos somados ao Ibovespa)
  "m5": [[600, 175100, 175230, 175040, 175180], ...]   // [minuto do dia BRT, abertura, máxima, mínima, fechamento]
}
"lista": [{ ...campos atuais..., "projecao": {
  "passos": [{"t": 545, "preco": 174100, "tipo": "varredura|choch|bos|retorno|entrada|alvo|invalidacao|nota", "texto": "varre 174.100 e devolve"}],
  "zonas":  [{"t1": 550, "t2": 590, "de": 174180, "ate": 174305, "tipo": "ob_demanda|ob_oferta|fvg|faixa", "texto": "OB"}]
}}]
```

- `t` = minuto do dia de **hoje**, BRT (09:00 = 540). Níveis e `t` são números; passos em ordem crescente de `t`; no máximo 8 passos e 4 zonas por cenário; `texto` até 40 caracteres.
- A **entrada** é o passo de `tipo` entrada; os alvos e a invalidação continuam em `alvos[]` e `invalida` (já existentes) e viram linhas horizontais até a borda direita.
- Validação tolerante: passo ou zona inválidos são descartados; cenário sem `projecao` mostra só as linhas de nível (condição, entrada, alvos, invalidação).

### Tela (modal do botão)

```
[WIN · base: pregão 01/12 · candles do estudo]        ← ou «aproximado: Ibovespa, +1.402 pts, sem 09:00–10:00»
 ▲ Comprado   ▼ Vendido   ◆ Fora  (principal)
┌───────────────────────────────────────────────┬──────────────┐
│ candles do pregão anterior │ hoje (projeção)   │ 177.805 alvo │
│  ▮▮▯▮ ... ▮▮▯          │ ┆ ①varre ②ChoCh ③▲  │ 174.700 ref  │
│  zonas/BOS do dia      │ ┆   ╲  ╱╲  ╱ → alvo │ 174.100 ...  │
└───────────────────────────────────────────────┴──────────────┘
 O que precisa acontecer · Entrada · Alvos · Invalida          ← cartão do cenário aberto
 Hipótese de movimento para decidir, não previsão nem ordem.
```

- Eixo: velas do pregão anterior, separador «hoje», janela de hoje de 09:00 até o último passo + 20 min (mínimo 10:30, máximo 13:00). Em tela estreita, a área rola na horizontal, já rolada para o encontro dos dois lados.
- Eixo de preço à direita, rótulos sem sobreposição (reaproveitar `espalhar` do `cenarios.js`). Níveis do dia (referência, faixa, gatilho, alvos, invalidação) como linhas horizontais estendidas pela região de hoje. A máxima e a mínima do pregão anterior (PDH/PDL, tiradas dos próprios candles, sem dado novo) entram como níveis (decisão do construtor, acrescentada ao ler o código).
- Vista **Fora**: caixa da `faixa` sobre a região de hoje com «consolidação: fora» e os dois níveis de rompimento; trajeto dentro da faixa se houver passos.
- Esc, fechar, clique no fundo e retorno do foco como no modal atual.

### Tarefa e skill

- `publicar_pre.py --montar-base AAAA-MM-DD --fechamento-win N` (a data é a de hoje): acha o pregão anterior, tenta o degrau 1 (estudo no documento `backtests_candles`, chave `AAAA-MM-DD|WIN`), depois o 2 (Yahoo `^BVSP` 5 min, últimos 5 dias, UTC → BRT, deslocado), e grava `base.json` (`--saida`); imprime também um resumo para o modelo analisar (máxima/mínima, abertura/fechamento, faixa de abertura, extremos por hora).
- O modelo usa **sempre** esse resumo como padrão de análise (estrutura, PDH/PDL, liquidez igual, OB/FVG do pregão anterior) e escreve `projecao` por cenário. `publicar_pre.py pre.json --base base.json` junta `base` ao `cenarios` e valida.
- O texto da tarefa, `pre-abertura.md`, `pre-abertura-agendada.md`, `docs/API.md` e o zip público são atualizados. O Paulo cola de novo o texto da tarefa com a chave (como antes).

## Casos de borda

- Pregão anterior sem dados (feriado, Yahoo fora, domínio bloqueado): degrau 3, sem erro.
- Estudo do dia mais antigo que o pregão anterior: não serve (degrau 1 exige a data exata); cai para o 2.
- Ibovespa começa às 10:00: a faixa 09:00–10:00 do dia anterior fica vazia, com o aviso no selo.
- Dado de preço fora do intervalo dos candles: o eixo de preço se ajusta para caber níveis e projeção.
- `t` de hoje antes de 09:00 ou depois de 18:25: descartado.
- Nomes e textos longos cortados; tudo por `textContent`.

## Testes

- Node (`tests/projecao.test.mjs`): `normalizarBase` (degraus, lixo), `normalizarProjecao`, mapa das vistas, geometria (x das velas, separador, região de hoje, y com níveis fora da faixa), rótulos sem sobreposição, fallback sem `base`, `splitDia` mantendo `cenarios.base`.
- Python (ad hoc, sem rede, com resposta do Yahoo gravada): deslocamento, UTC→BRT, escolha do pregão, degrau 1 e 2, recusa sem `projecao`.
- Navegador (Supabase simulado): as três abas, selo, rolagem em celular, tema claro e escuro, Esc/foco.

## Fora do escopo desta entrega

- Preencher o dia de hoje (02/12) com base e projeção: é escrita no banco e pede o OK do Paulo depois que o gráfico estiver no ar. Hoje o banco não tem os candles do estudo de 01/12; o degrau 2 (Yahoo) cobre.
- Calendário de feriados no script; candles de WDO; edição da projeção pelo formulário do dia.

## Deixado ao construtor

Cores exatas e espessuras (seguir o anexo 2), largura mínima por vela, formato do eixo de tempo, nomes internos das funções.

## O que o Paulo faz

1. Liberar `query1.finance.yahoo.com` onde liberou o do Supabase (só para o degrau 2).
2. Colar de novo o texto da tarefa e a chave (o Claude entrega o arquivo).
3. Opcional: o estudo do dia à noite dá candles exatos (degrau 1).
