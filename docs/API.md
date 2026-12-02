# API do Diário de Trading B3

Para o **Claude Code**, o **Claude Cowork** e qualquer programa lerem e gravarem no diário **sem usar a sua senha**.

> **Resumo:** você cria uma **chave pessoal** no site, o programa troca a chave por uma **sessão de 1 hora** e, com ela, usa a API normal do Supabase (REST e Storage). A segurança fica no banco: a sua chave só alcança o que **você** alcança no site.

## 1. Criar a chave

No site: **Config → Chaves de acesso (API) → Criar chave**. Dê um nome (por exemplo, "Claude Code no notebook").

- A chave começa com `dtk_` e **aparece uma única vez**. Copie na hora.
- Guarde como uma senha. Quem tem a chave acessa o seu diário.
- No banco fica só um resumo (hash). Nem a gente consegue ver a chave depois.
- Dá para **revogar** a qualquer momento (a lista mostra o último uso de cada chave). Cada pessoa vê e revoga **só as próprias** chaves.

## 2. Usar com o script do Claude (recomendado)

No arquivo `.env.local` (copie de `.env.local.example`):

```text
SUPABASE_URL=https://SEU-PROJETO.supabase.co
SUPABASE_ANON_KEY=<chave pública "anon">
DIARIO_CHAVE=dtk_...
```

Depois, por exemplo:

```bash
node scripts/diario-cli.mjs whoami                       # confere de quem é a chave
node scripts/diario-cli.mjs list operacoes --de=2026-12-01
node scripts/diario-cli.mjs upsert operacoes operacao.json
```

Veja os comandos em `docs/COMO_USAR_COM_O_CLAUDE.md`. O script renova a sessão sozinho quando ela vence.

## 3. Usar direto, por HTTP (Cowork, curl, outros programas)

A descrição completa está em [`docs/api/openapi.yaml`](api/openapi.yaml).

### 3.1 Trocar a chave por uma sessão

```bash
curl -s -X POST "$SUPABASE_URL/functions/v1/sessao" \
  -H "apikey: $SUPABASE_ANON_KEY" -H "Content-Type: application/json" \
  -d "{\"token\":\"$DIARIO_CHAVE\"}"
```

Resposta (200):

```json
{ "access_token": "eyJ...", "refresh_token": "...", "token_type": "bearer", "expires_in": 3600,
  "expires_at": 1796100000, "user": { "id": "…", "email": "…" } }
```

`401` = chave inválida ou revogada. A sessão dura **1 hora**; quando vencer, repita a troca.

### 3.2 Chamar a API

Em todas as chamadas: `apikey: <chave pública anon>` e `Authorization: Bearer <access_token>`.

```bash
# listar
curl -s "$SUPABASE_URL/rest/v1/operacoes?select=*&data=gte.2026-12-01&order=data.asc" \
  -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $ACCESS_TOKEN"

# gravar (cria ou atualiza pela chave)
curl -s -X POST "$SUPABASE_URL/rest/v1/operacoes?on_conflict=user_id,chave" \
  -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $ACCESS_TOKEN" \
  -H "Content-Type: application/json" -H "Prefer: resolution=merge-duplicates,return=representation" \
  -d '[{"chave":"2026-12-01-01","data":"2026-12-01","origem":"claude",
        "dados":{"ativo":"WIN","direcao":"COMPRA","setup":"S2","hora_entrada":"09:41","hora_saida":"09:58",
                 "preco_entrada":128450,"stop_inicial":128350,"preco_saida":128620,"contratos":1}}]'
```

- Cada linha tem `chave` (o id do registro), `data` (nas tabelas com data), `origem` (`claude`, `manual` ou `importado`) e `dados` (o registro no formato do diário).
- **Atenção:** pelo REST o campo `dados` é **trocado inteiro**. Para atualizar só alguns campos, o script (`diario-cli.mjs upsert`) mistura com o que já existe.
- O alvo do `on_conflict` é **`chave`** nas tabelas compartilhadas e **`user_id,chave`** nas privadas.
- Pontos, bruto, líquido e R **não** devem ser enviados: o app calcula.

### 3.3 Prints (imagens das operações)

```bash
curl -s -X POST "$SUPABASE_URL/storage/v1/object/prints/<user_id>/<chave-da-operação>/<arquivo>.png" \
  -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $ACCESS_TOKEN" -H "Content-Type: image/png" \
  --data-binary @print.png
```

Depois acrescente na operação, em `dados.prints`: `{"arquivo":"st/<chave-da-operação>/<arquivo>.png","legenda":"…"}`. O script `print` faz tudo isso.

Campos de texto da operação que o site mostra na ficha (todos opcionais): `analise` (veredito e leitura, texto livre), `checklist_prevoo` (lista de textos, um por pergunta, começando com ✓ ou ✗), `acertos`, `erros` e `violacoes` (listas de textos), além de `motivos_entrada`, `motivo_saida`, `contexto_htf`, `estado_emocional`, `nota_execucao`, `seguiu_regras` e `obs`.

### 3.4 Imagens de estudo (compartilhadas)

As imagens da aba Estudos ficam numa pasta que **todas as contas enxergam** (bucket `compartilhado`), por isso a mesma imagem vale para as duas. O caminho gravado na sessão do estudo (`imagem`, `imagem_profit`, `ops[].imagem`) começa com `prints/estudos/`; no armazenamento ele perde o `prints/`:

```bash
node scripts/diario-cli.mjs imagem-estudo prints/estudos/2026-12-01/dia_2026-12-01_WIN_estudo.png ./dia.png
```

Por HTTP: `POST $SUPABASE_URL/storage/v1/object/compartilhado/estudos/2026-12-01/dia_2026-12-01_WIN_estudo.png` com `x-upsert: true`. Enviar de novo o mesmo caminho **substitui** a imagem para todas as contas. O comando recusa caminhos fora de `prints/estudos/` ou com `..`.

### 3.5 Cenários do plano (`cenarios`, dentro do dia)

Alimenta o botão «📈 Gráfico» ao lado do plano, nas abas Hoje e Pré-abertura. É um campo da **pré-abertura** (compartilhado), no `dados` da tabela `dias`. Um cenário por ramo do plano de abertura:

```json
"cenarios": {
  "ativo": "WIN",
  "referencia": 174700,
  "faixa": { "de": 174100, "ate": 174695, "rotulo": "faixa 09:00–09:30 (PIB)" },
  "lista": [{
    "id": "baixa", "nome": "Baixa", "direcao": "baixa", "peso": "alternativo",
    "condicao": "2 fechamentos 5min abaixo de 174.100 sem recuperar",
    "nivel_condicao": 174100,
    "entrada": "S1 no retorno ao OB/FVG ou S2 no reteste de 174.100 por baixo",
    "alvos": [{ "preco": 173825, "rotulo": "−275 pts · R$ 55" }],
    "invalida": { "preco": 174695, "texto": "5min fecha acima de 174.695" }
  }]
}
```

- Todo nível (`referencia`, `faixa.de` e `faixa.ate`, `nivel_condicao`, `alvos[].preco`, `invalida.preco`) é **número**. Texto como `"174.100"` é ignorado.
- `direcao`: `baixa`, `alta` ou `neutro`. `peso`: `principal`, `alternativo` ou `improvavel`, um julgamento qualitativo; **nunca porcentagem**. Valor desconhecido vira `neutro` / sem etiqueta.
- Só `nome` e pelo menos um nível numérico são obrigatórios. Até 6 cenários; nome com mais de 24 caracteres é cortado. Dado malformado só some do gráfico: o site não quebra.
- Os rótulos de pontos e R$ vão prontos, como no texto do plano. O site não calcula contrato nem custo.
- O formulário do dia não edita este campo (na v1); ao salvar o dia pelo site ele é preservado.
- Quem publica a pré-abertura (Claude, tarefa agendada) envia `cenarios` **sempre**, junto com o resto, sem esperar pedido: o `publicar_pre.py` da skill recusa publicar um dia sem pelo menos um cenário válido (nome + um nível numérico).

**Candles do pregão anterior e projeção de hoje (`cenarios.base` e `lista[].projecao`).** Com `base`, o botão abre o gráfico de candles com a projeção em três vistas: **Comprado** (cenário de `direcao: alta`), **Vendido** (`baixa`) e **Fora** (`neutro`, ou só a `faixa`). Abre na aba do cenário de `peso: principal`. Sem `base` válida, abre o esquema de raias de antes.

```json
"cenarios": {
  "base": {
    "data": "2026-12-01", "ativo": "WIN", "origem": "estudo",
    "m5": [[540, 175100, 175230, 175040, 175180]]
  },
  "lista": [{
    "id": "alta", "nome": "Alta", "direcao": "alta", "nivel_condicao": 174695,
    "projecao": {
      "passos": [{ "t": 550, "preco": 174100, "tipo": "varredura", "texto": "varre 174.100 e devolve" }],
      "zonas": [{ "t1": 585, "t2": 615, "de": 174180, "ate": 174305, "tipo": "ob_demanda", "texto": "OB" }]
    }
  }]
}
```

- `base.m5` = velas de 5 min `[minuto do dia em BRT, abertura, máxima, mínima, fechamento]` (09:00 = 540, no máximo 200). `origem`: `estudo` (candles exatos do estudo do dia, documento `backtests_candles`) ou `ibovespa` (Ibovespa do Yahoo somado de `deslocamento` pontos até bater com o fechamento do WIN; aproximado, o site mostra o selo e as horas que faltam). Vela inválida ou repetida é descartada; menos de 10 velas ou `ibovespa` sem `deslocamento` numérico deixa o site sem a `base`.
- `projecao.passos` (até 8, em ordem de `t`): `t` = minuto do dia **de hoje** em BRT, entre 540 e 1105; `preco` número; `tipo` em `varredura`, `choch`, `bos`, `retorno`, `entrada`, `alvo`, `invalidacao` ou `nota`; `texto` até 40 caracteres. `projecao.zonas` (até 4): `t1`, `t2`, `de`, `ate`, `tipo` em `ob_demanda`, `ob_oferta`, `fvg` ou `faixa`, `texto`. O que for inválido some, o site não quebra.
- O trajeto é uma **hipótese para decidir**, nunca previsão nem ordem. Alvos e invalidação continuam em `alvos[]` e `invalida`, e viram linhas de nível.
- Quem monta a `base` é o script (`publicar_pre.py --montar-base`), nunca o texto do modelo. Com `base`, o `publicar_pre.py` exige `projecao` com 2 ou mais passos em cada cenário de alta e de baixa; sem `base` (Yahoo fora, sem fechamento do WIN), publica assim mesmo e o gráfico sai como esquema de raias.

## 4. O que é compartilhado e o que é só seu

| Compartilhado (as duas contas leem e editam; cada mudança entra no histórico) | Só seu |
|---|---|
| `setups`, `agenda`, `dias` (pré-abertura), `estudos`, `licoes` | `operacoes`, `alertas`, `videos`, `conteudo`, `dias_pessoal` |
| `documentos_compartilhados`: `config`, `curso`, `disciplina`, `backtests`, `backtests_candles` | `documentos`: `meta`, `config_pessoal`, `disciplina_pessoal` |

No REST o dia está em **duas tabelas**: `dias` (pré-abertura, do grupo) e `dias_pessoal` (relatório do dia: `licao`, `seguiu_regras`, `violou_stop_diario`, `sem_operacao_motivo`, `notas`). O script junta e separa sozinho.

## 5. Segurança

- A chave dá exatamente o acesso que **você** tem no site. Não existe "chave de administrador".
- A chave de uma pessoa **nunca** alcança os dados privados de outra (testado no banco).
- Ninguém consegue apagar nem editar o histórico de edições.
- Revogou a chave? Ela deixa de trocar sessão na hora. Uma sessão já aberta termina em até 1 hora.
- Nunca coloque a chave em repositórios, prints ou mensagens. O `.env.local` já está no `.gitignore`.
- Para quem usa o **Cowork**: libere o domínio do seu projeto (`*.supabase.co`) na lista de acesso à rede do ambiente, se ele bloquear por padrão.

## 6. Erros comuns

| Resposta | Significa |
|---|---|
| `401` na troca de chave | chave errada, revogada ou com espaço sobrando |
| `404` na troca de chave | a função `sessao` ainda não foi publicada no projeto |
| `401 JWT expired` | a sessão de 1 hora venceu: troque a chave de novo |
| `403`/`42501` ao gravar | tentou gravar onde a sua conta não tem permissão |
| `409` ao gravar | falta o `on_conflict` certo (veja 3.2) |
