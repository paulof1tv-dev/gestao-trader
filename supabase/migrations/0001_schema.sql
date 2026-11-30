-- =====================================================================
-- Diário Trading B3 — esquema do banco (Supabase / Postgres)
-- Como aplicar: Supabase > SQL Editor > New query > colar este arquivo > Run.
-- É idempotente nas partes que importam (pode rodar de novo sem quebrar),
-- mas as tabelas só são criadas se ainda não existirem.
--
-- Modelo de segurança: cada linha pertence a um usuário (user_id) e o banco
-- só devolve/aceita linhas do próprio usuário (Row Level Security).
-- Paulo e o amigo têm contas separadas e nunca enxergam os dados um do outro,
-- exceto a tabela "conteudo" quando uma linha é marcada como compartilhada.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Perfis (um por conta) + criação automática ao cadastrar
-- ---------------------------------------------------------------------
create table if not exists public.perfis (
  id        uuid primary key references auth.users (id) on delete cascade,
  nome      text,
  email     text,
  criado_em timestamptz not null default now()
);

alter table public.perfis enable row level security;

drop policy if exists perfis_select_proprio on public.perfis;
create policy perfis_select_proprio on public.perfis
  for select to authenticated
  using (id = (select auth.uid()));

drop policy if exists perfis_update_proprio on public.perfis;
create policy perfis_update_proprio on public.perfis
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create or replace function public.novo_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.perfis (id, email, nome)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'nome', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.novo_usuario() from public, anon, authenticated;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.novo_usuario();

-- ---------------------------------------------------------------------
-- 2. Carimbo de atualização automático
-- ---------------------------------------------------------------------
create or replace function public.carimbar_atualizacao()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Documentos únicos por usuário: config, curso e meta
--    (objetos grandes que o app lê/grava inteiros, no mesmo formato do
--    window.DIARIO: config = parâmetros de risco, curso = apostila, etc.)
-- ---------------------------------------------------------------------
create table if not exists public.documentos (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chave      text not null check (chave in ('config', 'curso', 'meta')),
  dados      jsonb not null default '{}'::jsonb,
  origem     text not null default 'manual' check (origem in ('claude', 'manual', 'importado')),
  updated_at timestamptz not null default now(),
  primary key (user_id, chave)
);

alter table public.documentos enable row level security;

drop policy if exists documentos_select on public.documentos;
create policy documentos_select on public.documentos
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists documentos_insert on public.documentos;
create policy documentos_insert on public.documentos
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists documentos_update on public.documentos;
create policy documentos_update on public.documentos
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists documentos_delete on public.documentos;
create policy documentos_delete on public.documentos
  for delete to authenticated using (user_id = (select auth.uid()));

drop trigger if exists documentos_carimbo on public.documentos;
create trigger documentos_carimbo
  before update on public.documentos
  for each row execute function public.carimbar_atualizacao();

-- ---------------------------------------------------------------------
-- 4. Tabelas de registros (todas com o mesmo formato)
--    id          identificador interno
--    user_id     dono da linha (preenchido sozinho pelo banco)
--    chave       identificador "humano" dentro da conta (ex.: id da operação,
--                data do dia). Único por usuário; se não vier, vira um UUID.
--    data        data do registro (só nas tabelas que têm data)
--    dados       o registro completo, no mesmo formato do window.DIARIO
--    origem      quem gravou: 'claude', 'manual' ou 'importado'
-- ---------------------------------------------------------------------
do $$
declare
  t         text;
  tem_data  boolean;
  extras    text;
  sel_using text;
begin
  foreach t in array array[
    'setups', 'agenda', 'dias', 'operacoes', 'alertas',
    'licoes', 'estudos', 'videos', 'conteudo'
  ]
  loop
    tem_data := t in ('agenda', 'dias', 'operacoes', 'alertas', 'licoes');

    extras := '';
    if tem_data then
      extras := extras || 'data date not null, ';
    end if;
    if t = 'conteudo' then
      extras := extras
        || 'tipo text not null default ''link'' check (tipo in (''noticia'',''curso'',''youtube'',''link'')), '
        || 'compartilhado boolean not null default false, ';
    end if;

    execute format($f$
      create table if not exists public.%1$I (
        id         uuid primary key default gen_random_uuid(),
        user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
        chave      text not null default gen_random_uuid()::text,
        %2$s
        dados      jsonb not null default '{}'::jsonb,
        origem     text not null default 'manual' check (origem in ('claude', 'manual', 'importado')),
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now(),
        unique (user_id, chave)
      )$f$, t, extras);

    if tem_data then
      execute format('create index if not exists %I on public.%I (user_id, data)', t || '_user_data_idx', t);
    end if;

    execute format('alter table public.%I enable row level security', t);

    -- Leitura: só as próprias linhas (em "conteudo", também as compartilhadas).
    sel_using := case when t = 'conteudo'
                      then 'user_id = (select auth.uid()) or compartilhado'
                      else 'user_id = (select auth.uid())' end;

    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (%s)',
                   t || '_select', t, sel_using);

    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))',
                   t || '_insert', t);

    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
                   t || '_update', t);

    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (user_id = (select auth.uid()))',
                   t || '_delete', t);

    execute format('drop trigger if exists %I on public.%I', t || '_carimbo', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.carimbar_atualizacao()',
                   t || '_carimbo', t);
  end loop;
end
$$;

-- ---------------------------------------------------------------------
-- 5. Permissões de acesso pela API (só usuários logados; anônimo não vê nada)
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated;

grant select, update on public.perfis to authenticated;
grant select, insert, update, delete on
  public.documentos,
  public.setups, public.agenda, public.dias, public.operacoes, public.alertas,
  public.licoes, public.estudos, public.videos, public.conteudo
to authenticated;

-- ---------------------------------------------------------------------
-- 6. Atualização ao vivo (a tela do Paulo mostra o que o Claude grava)
-- ---------------------------------------------------------------------
do $$
declare
  t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array[
      'documentos', 'setups', 'agenda', 'dias', 'operacoes', 'alertas',
      'licoes', 'estudos', 'videos', 'conteudo'
    ]
    loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', t);
      exception when duplicate_object then
        null; -- já estava na publicação
      end;
    end loop;
  end if;
end
$$;

-- ---------------------------------------------------------------------
-- 7. Storage: bucket privado "prints" (imagens das operações)
--    Caminho do arquivo: <user_id>/<chave-da-operação>/<arquivo>
--    Cada usuário só acessa a própria pasta.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'prints', 'prints', false, 10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do nothing;

drop policy if exists prints_select on storage.objects;
create policy prints_select on storage.objects
  for select to authenticated
  using (bucket_id = 'prints' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists prints_insert on storage.objects;
create policy prints_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'prints' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists prints_update on storage.objects;
create policy prints_update on storage.objects
  for update to authenticated
  using (bucket_id = 'prints' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'prints' and (storage.foldername(name))[1] = (select auth.uid())::text);

drop policy if exists prints_delete on storage.objects;
create policy prints_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'prints' and (storage.foldername(name))[1] = (select auth.uid())::text);
