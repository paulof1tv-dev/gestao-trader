# Como colocar o diário online (passo a passo)

Tempo estimado: 30 a 40 minutos. Tudo tem plano gratuito. Você só precisa de um e-mail e do navegador.

> **Resumo do que vai acontecer:** o **Supabase** guarda os dados e faz o login; a **Vercel** publica o site (pasta `web/`); o **GitHub** guarda o código e liga as duas pontas. Seu amigo recebe o link e a própria conta.

---

## 0. Testar no seu computador antes (opcional, 1 minuto)

No terminal, dentro da pasta do projeto:

```bash
node scripts/servir.mjs
```

Abra <http://localhost:8080>. Sem nenhuma configuração o app roda em **modo local**: os dados ficam só neste navegador. Serve para conhecer as fichas e testar.

---

## 1. Supabase (banco de dados + login)

1. Entre em <https://supabase.com> → **Start your project** → crie a conta (pode ser com o GitHub).
2. **New project** → nome `diario-trading`, escolha uma senha forte para o banco (guarde no gerenciador de senhas) e a região **South America (São Paulo)**.
3. Quando o projeto terminar de criar, abra **SQL Editor → New query**, cole **todo** o conteúdo de `supabase/migrations/0001_schema.sql` e clique **Run**. Deve aparecer "Success". (Pode rodar de novo sem problema.)
4. Crie as duas contas em **Authentication → Users → Add user → Create new user**:
   - e-mail e senha do **Paulo**, marcando **Auto Confirm User**;
   - e-mail e senha do **amigo**, também com **Auto Confirm User**.
5. Para ninguém de fora se cadastrar: **Authentication → Sign In / Providers** (ou *Settings*) → desligue **Allow new users to sign up**.
6. Pegue as duas chaves em **Project Settings → API**:
   - **Project URL** (algo como `https://abcd1234.supabase.co`)
   - **anon public** (chave longa que começa com `eyJ…`)

   > ⚠️ **Nunca** use a chave `service_role` em lugar nenhum deste projeto. Ela ignora toda a segurança.

7. Abra `web/js/config.js` e preencha:

   ```js
   window.DT_CONFIG = {
     SUPABASE_URL: 'https://abcd1234.supabase.co',
     SUPABASE_ANON_KEY: 'eyJ...'
   };
   ```

   A chave `anon` pode ficar no site: quem protege os dados são as regras do banco (cada pessoa só enxerga as próprias linhas).

Rode `node scripts/servir.mjs` de novo: agora o app pede e-mail e senha.

---

## 2. Levar o diário atual para a nuvem (uma vez só)

1. Copie `.env.local.example` para `.env.local` e preencha com a URL, a chave `anon` e o **e-mail e a senha do Paulo**. (Esse arquivo nunca vai para o GitHub.)
2. Veja o que será enviado, sem gravar nada:

   ```bash
   node scripts/diario-cli.mjs import data/diario.js --dry
   ```

3. Se estiver certo, envie (inclui os prints da pasta `prints/`):

   ```bash
   node scripts/diario-cli.mjs import data/diario.js
   ```

   O comando não sobrescreve o que já existe na nuvem; pode ser repetido sem medo.

---

## 3. GitHub

1. Crie a conta em <https://github.com> e um repositório **privado** chamado `diario-trading-b3`.
2. Suba a pasta do projeto. Sugestão: o **GitHub Desktop** (arrastar a pasta e clicar *Publish repository* com *Keep this code private* marcado).
3. Confira que `.env.local` **não** aparece na lista de arquivos (o `.gitignore` já cuida disso).

> Seus dados pessoais (`data/diario.js`, `prints/`, relatórios) ficam no repositório **privado**. Se um dia o repositório for público, apague essas pastas dele antes ou descomente as linhas indicadas no `.gitignore`. O site publicado só usa a pasta `web/`, que contém apenas dados fictícios de exemplo.

---

## 4. Vercel (publicar o site)

1. Crie a conta em <https://vercel.com> entrando **com o GitHub**.
2. **Add New → Project** → escolha o repositório `diario-trading-b3` → **Import**.
3. Em **Root Directory** escolha a pasta **`web`**. *Framework Preset*: **Other**. Deixe *Build Command* e *Output Directory* vazios. **Deploy**.
4. Você ganha um endereço como `https://diario-trading-b3.vercel.app`.
5. Volte ao Supabase → **Authentication → URL Configuration**: coloque esse endereço em **Site URL** e também em **Redirect URLs** (é o que faz o link de "esqueci a senha" funcionar).

Pronto: abra o endereço no celular e no computador e entre com seu e-mail e senha.

---

## 5. Instalar como aplicativo

- **Android (Chrome):** menu ⋮ → *Instalar app*.
- **iPhone (Safari):** botão compartilhar → *Adicionar à Tela de Início*.
- **Computador (Chrome/Edge):** ícone de instalar na barra de endereço.

Sem internet o app mostra a última cópia guardada (só leitura). Para editar, precisa estar online.

---

## 6. Deixar o Claude gravar seus diários

Veja `docs/COMO_USAR_COM_O_CLAUDE.md`.

## Atualizar o site depois

Qualquer mudança na pasta `web/` enviada ao GitHub é publicada sozinha pela Vercel. Se mudar arquivos do app (`js/`, `css/`) e o celular continuar mostrando a versão antiga, aumente o número em `VERSAO` no começo de `web/sw.js` (por exemplo `dt-v2`).
