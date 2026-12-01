-- =====================================================================
-- Diário Trading B3 — migração 0003
-- Chaves pessoais de API (para o Claude Code, o Cowork e outros programas),
-- criadas e revogadas por cada pessoa em Config > Chaves de acesso.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar > Run (depois da 0002).
-- Roda como UMA transação só; pode rodar de novo sem quebrar.
--
-- Como funciona:
--   * a chave aparece UMA vez, quando é criada. No banco fica só o resumo (hash SHA-256).
--   * a função "sessao" (Edge Function) troca a chave por uma sessão de 1 hora DA PRÓPRIA PESSOA;
--     depois disso valem exatamente as mesmas regras de segurança do site (RLS).
-- =====================================================================

create table if not exists public.api_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome        text not null check (length(btrim(nome)) between 1 and 60),
  prefixo     text not null,                                  -- só para a pessoa reconhecer a chave na lista (ex.: dtk_1a2b3c4d)
  token_hash  text not null unique,                           -- SHA-256 da chave; a chave em si nunca é guardada
  criado_em   timestamptz not null default now(),
  ultimo_uso  timestamptz,
  revogado_em timestamptz
);
create index if not exists api_tokens_user_idx on public.api_tokens (user_id, criado_em desc);
alter table public.api_tokens enable row level security;

-- Cada pessoa só enxerga as próprias chaves; ninguém cria, altera ou apaga por fora das funções abaixo.
drop policy if exists api_tokens_select on public.api_tokens;
create policy api_tokens_select on public.api_tokens
  for select to authenticated using (user_id = (select auth.uid()));

revoke all on public.api_tokens from anon, authenticated;
-- só as colunas "seguras": o resumo (token_hash) nem para o dono é legível pela API
grant select (id, user_id, nome, prefixo, criado_em, ultimo_uso, revogado_em) on public.api_tokens to authenticated;

-- A função "sessao" (Edge Function, papel service_role) precisa ler a tabela (inclusive o resumo) e anotar o "último uso".
-- Neste projeto o service_role NÃO recebe permissão automática em tabela nova, então ela é dada aqui, e só o mínimo:
-- ler tudo e atualizar apenas ultimo_uso (não cria, não apaga, não muda quem é o dono nem revoga).
grant select on public.api_tokens to service_role;
grant update (ultimo_uso) on public.api_tokens to service_role;

-- Cria uma chave nova para quem está logado e devolve o texto dela (única vez).
create or replace function public.criar_api_token(p_nome text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_token text;
  v_id    uuid;
begin
  if v_uid is null then
    raise exception 'Entre na sua conta para criar uma chave.';
  end if;
  if p_nome is null or length(btrim(p_nome)) = 0 then
    raise exception 'Dê um nome para a chave.';
  end if;
  if (select count(*) from public.api_tokens where user_id = v_uid and revogado_em is null) >= 10 then
    raise exception 'Você já tem 10 chaves ativas. Revogue alguma antes de criar outra.';
  end if;

  v_token := 'dtk_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');      -- 64 caracteres aleatórios
  insert into public.api_tokens (user_id, nome, prefixo, token_hash)
  values (v_uid, btrim(p_nome), left(v_token, 12), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'nome', btrim(p_nome), 'prefixo', left(v_token, 12), 'token', v_token);
end;
$$;

-- Revoga (não apaga: fica o registro de que existiu) uma chave da própria pessoa.
create or replace function public.revogar_api_token(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_n   int;
begin
  if v_uid is null then
    raise exception 'Entre na sua conta.';
  end if;
  update public.api_tokens set revogado_em = now()
   where id = p_id and user_id = v_uid and revogado_em is null;
  get diagnostics v_n = row_count;
  return v_n > 0;
end;
$$;

revoke execute on function public.criar_api_token(text) from public, anon;
revoke execute on function public.revogar_api_token(uuid) from public, anon;
grant execute on function public.criar_api_token(text) to authenticated;
grant execute on function public.revogar_api_token(uuid) to authenticated;
