# Gráfico dos cenários do plano do dia — desenho curto

Data: 02/12/2026. Pedido do Paulo. Tamanho: mudança pequena a média (um módulo novo, um campo novo, sem migração).

## Para que serve

O «Plano do dia» é um texto cheio de níveis (174.695, 174.100, 173.720…). O Paulo quer **ver** o que o preço precisa fazer para cada plano começar. Ao lado do título do plano aparece um ícone; ao clicar, abre um gráfico com os cenários (baixa, alta, indefinido), o que precisa acontecer para cada um valer, os alvos e onde ele deixa de valer, e o **peso** de cada cenário.

## Metas

- Ícone só nos dias que têm cenários; nos outros a tela fica como hoje.
- Gráfico à escala dos níveis do plano, com gatilho, entrada, alvos e invalidação de cada cenário.
- Peso só em palavras: **principal**, **alternativo**, **improvável** (decisão do Paulo: sem porcentagem).
- Funciona no celular, no tema claro e escuro e pelo teclado. Sem biblioteca nova.

## Não-metas e anti-metas

- Não é gráfico de preço nem previsão estatística: é um esquema dos níveis que o plano já tem. Nada de candles, nada de dados de mercado.
- Não dá ordem nem recomendação de compra ou venda. Texto fixo no rodapé do gráfico diz isso.
- Falha se o peso parecer estatística, ou se um dado malformado quebrar a tela do dia.
- Na v1 o cenário não é editável pelo formulário; quem grava é o Claude. O formulário preserva o campo ao salvar (a ficha clona o registro inteiro; confirmar em teste).

## Abordagens consideradas

| | Como | Custo |
|---|---|---|
| **A. Campo estruturado `cenarios`, desenhado pelo site (escolhida)** | A skill da pré-abertura grava os níveis em campos; o site desenha o SVG. | Só os dias novos têm o ícone; o plano de hoje precisa ser preenchido uma vez. |
| B. Ler os números do texto do plano | Sem mudança na skill. | Frágil: mudou a frase, o gráfico mostra nível errado sem avisar. Descartada. |
| C. O Claude gera uma imagem por dia e sobe | Parecido com `imagem-estudo`. | Não acompanha tema claro/escuro nem celular, não destaca cenário por toque, e é um upload por dia. Descartada. |

## O dado (minha decisão)

Campo novo `cenarios` dentro do dia (`dias.dados`, jsonb). Fica na parte **compartilhada** da pré-abertura, como `plano` e `zonas`. Sem migração.

```json
"cenarios": {
  "ativo": "WIN",
  "referencia": 174700,
  "faixa": { "de": 174100, "ate": 174695, "rotulo": "faixa 09:00–09:30 (PIB)" },
  "lista": [{
    "id": "baixa", "nome": "Baixa", "direcao": "baixa",
    "peso": "alternativo",
    "condicao": "2 fechamentos 5min abaixo de 174.100 sem recuperar",
    "nivel_condicao": 174100,
    "entrada": "S1 no retorno ao OB/FVG ou S2 no reteste de 174.100 por baixo",
    "alvos": [{ "preco": 173825, "rotulo": "−275 pts · R$ 55" }],
    "invalida": { "preco": 174695, "texto": "5min fecha acima de 174.695" }
  }]
}
```

- `direcao`: `baixa`, `alta` ou `neutro`. `peso`: `principal`, `alternativo` ou `improvavel`.
- Só `nome` e pelo menos um nível numérico são obrigatórios; o resto é opcional.
- Os rótulos em pontos e R$ vêm prontos do Claude (o site não repete as regras de contrato e custo do Paulo).
- Validação tolerante: nível que não é número é ignorado; cenário sem nenhum nível é descartado; sem cenário válido, sem ícone. Nunca joga erro na tela.

## A tela

1. Botão pequeno «📈 Gráfico» ao lado de «Plano do dia» (aba Pré-abertura) e de «Plano» (card Viés do dia, aba Hoje). Rótulo acessível: «Ver gráfico dos cenários».
2. Abre em tela cheia, no mesmo molde da galeria de prints (Esc e botão Fechar). Título com data e ativo.
3. No alto, o esquema à escala: eixo de preço, faixa sombreada, linha de referência, e um trajeto por cenário (gatilho → alvos), com a invalidação em linha tracejada. Os rótulos se afastam para não se sobrepor. O cenário não depende só da cor: tem nome e traço diferente.
4. Abaixo, um cartão por cenário: nome, peso, «O que precisa acontecer», «Entrada», «Alvos», «Invalida se». Tocar no cartão destaca o trajeto no gráfico. Esta lista é também a versão em texto para leitor de tela.
5. Rodapé fixo: «Esquema dos níveis do plano, não é gráfico de preço. O peso é o julgamento do analista a partir do viés e da confiança, não é estatística. Não é recomendação de investimento.»

## O que muda

- Novo `web/js/cenarios.js` (módulo UMD: validação e geometria testáveis em Node, mais o desenho em SVG).
- `web/js/app.js` (botão nas duas abas), `web/index.html` e `web/sw.js` (arquivo novo no cache, versão `dt-v5`), `web/css/ui.css`, `web/js/forms.js` (nome do campo no histórico de edições), `web/data/exemplo.js` (um dia de exemplo com cenários).
- `skills/diario-b3/SKILL.md` e `docs/API.md` (campo novo). Skill local do Paulo: `publicar_pre.py` e o roteiro da pré-abertura passam a gerar `cenarios`.
- Testes novos em `tests/` para validação, geometria, e para o formulário do dia preservar o campo.

## Fora desta entrega

- Preencher o plano **de hoje**: grava no Supabase, então peço OK antes.
- Regerar o zip público da skill (para o amigo ter o gráfico): passo separado, aviso depois.

## Deixado ao construtor

Cores exatas, tamanhos, espaçamento dos rótulos e textos de ajuda.
