-- =====================================================================
-- Diário Trading B3 — migração 0002
-- Dados COMPARTILHADOS entre as contas x dados PRIVADOS de cada conta,
-- histórico de edições e pasta de imagens compartilhada.
--
-- Como aplicar: Supabase > SQL Editor > New query > colar > Run (depois da 0001).
-- Roda como UMA transação só (o Postgres trata o script inteiro assim): se qualquer passo falhar, NADA muda.
-- Pode rodar de novo sem quebrar (é idempotente).
--
-- COMPARTILHADO (todas as contas logadas leem e editam o mesmo registro):
--   setups, agenda, dias (só a pré-abertura), estudos, licoes,
--   documentos_compartilhados: config, curso, disciplina, backtests, backtests_candles
-- PRIVADO (cada conta só enxerga o que é seu):
--   operacoes, alertas, videos, conteudo, dias_pessoal (relatório do dia),
--   documentos: meta, config_pessoal (capital e risco), disciplina_pessoal (degrau, placar)
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Parte PESSOAL do dia (relatório, lição do dia, seguiu regras...)
-- ---------------------------------------------------------------------
create table if not exists public.dias_pessoal (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  chave      text not null default gen_random_uuid()::text,
  data       date not null,
  dados      jsonb not null default '{}'::jsonb,
  origem     text not null default 'manual' check (origem in ('claude', 'manual', 'importado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, chave)
);
create index if not exists dias_pessoal_user_data_idx on public.dias_pessoal (user_id, data);
alter table public.dias_pessoal enable row level security;

drop policy if exists dias_pessoal_select on public.dias_pessoal;
create policy dias_pessoal_select on public.dias_pessoal
  for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists dias_pessoal_insert on public.dias_pessoal;
create policy dias_pessoal_insert on public.dias_pessoal
  for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists dias_pessoal_update on public.dias_pessoal;
create policy dias_pessoal_update on public.dias_pessoal
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists dias_pessoal_delete on public.dias_pessoal;
create policy dias_pessoal_delete on public.dias_pessoal
  for delete to authenticated using (user_id = (select auth.uid()));

drop trigger if exists dias_pessoal_carimbo on public.dias_pessoal;
create trigger dias_pessoal_carimbo
  before update on public.dias_pessoal
  for each row execute function public.carimbar_atualizacao();

-- ---------------------------------------------------------------------
-- 2. Documentos COMPARTILHADOS (um só por chave, para o grupo todo)
-- ---------------------------------------------------------------------
create table if not exists public.documentos_compartilhados (
  chave          text primary key check (chave in ('config', 'curso', 'disciplina', 'backtests', 'backtests_candles')),
  dados          jsonb not null default '{}'::jsonb,
  origem         text not null default 'manual' check (origem in ('claude', 'manual', 'importado')),
  user_id        uuid default auth.uid() references auth.users (id) on delete set null,
  atualizado_por uuid references auth.users (id) on delete set null,
  updated_at     timestamptz not null default now()
);
alter table public.documentos_compartilhados enable row level security;

drop policy if exists docs_comp_select on public.documentos_compartilhados;
create policy docs_comp_select on public.documentos_compartilhados
  for select to authenticated using (true);
drop policy if exists docs_comp_insert on public.documentos_compartilhados;
create policy docs_comp_insert on public.documentos_compartilhados
  for insert to authenticated with check (true);
drop policy if exists docs_comp_update on public.documentos_compartilhados;
create policy docs_comp_update on public.documentos_compartilhados
  for update to authenticated using (true) with check (true);
drop policy if exists docs_comp_delete on public.documentos_compartilhados;
create policy docs_comp_delete on public.documentos_compartilhados
  for delete to authenticated using (true);

-- ---------------------------------------------------------------------
-- 3. Migração dos dados que já existem (antes de ligar os gatilhos novos)
-- ---------------------------------------------------------------------
-- 3a. a tabela de documentos pessoais passa a aceitar as chaves novas
alter table public.documentos drop constraint if exists documentos_chave_check;
alter table public.documentos add constraint documentos_chave_check
  check (chave in ('config', 'curso', 'meta', 'config_pessoal', 'disciplina_pessoal'));

do $$
declare
  pessoais_dia text[] := array['licao', 'seguiu_regras', 'violou_stop_diario', 'sem_operacao_motivo', 'notas'];
  pessoais_cfg text[] := array['capital_inicial', 'risco_por_op_pct', 'stop_diario_pct', 'stop_mensal_pct',
                               'meta_diaria_pct', 'teto_diario_pct', 'max_ops_dia', 'ops_extras_apos_meta',
                               'reinvestir_meses', 'retiradas', 'dias_uteis_mes', 'ir_pct', 'irrf_pct'];
  r        record;
  pessoal  jsonb;
  ativos_p jsonb;
  custo    jsonb;
begin
  -- Proteção: se mais de uma conta tiver config/curso próprios, não dá para escolher qual vira o do grupo.
  if (select count(distinct user_id) from public.documentos where chave in ('config', 'curso')) > 1 then
    raise exception 'Mais de uma conta tem "config" ou "curso": migração interrompida para não perder dados.';
  end if;

  -- 3b. o dia: a parte pessoal vai para dias_pessoal; a pré-abertura fica em dias (compartilhado)
  insert into public.dias_pessoal (user_id, chave, data, dados, origem)
  select d.user_id, d.chave, d.data,
         jsonb_build_object('data', to_char(d.data, 'YYYY-MM-DD'))
           || coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(d.dados) e where e.key = any (pessoais_dia)), '{}'::jsonb),
         d.origem
  from public.dias d
  where exists (select 1 from jsonb_each(d.dados) e where e.key = any (pessoais_dia))
  on conflict (user_id, chave) do nothing;

  update public.dias d
     set dados = d.dados - pessoais_dia
   where exists (select 1 from jsonb_each(d.dados) e where e.key = any (pessoais_dia));

  -- 3c. config: capital e risco (e custo por contrato) viram pessoais; o resto vira do grupo
  for r in select * from public.documentos where chave = 'config' loop
    pessoal := coalesce((select jsonb_object_agg(e.key, e.value) from jsonb_each(r.dados) e where e.key = any (pessoais_cfg)), '{}'::jsonb);
    ativos_p := '{}'::jsonb;
    custo := r.dados #> '{ativos,WIN,custo_contrato}';
    if custo is not null then ativos_p := ativos_p || jsonb_build_object('WIN', jsonb_build_object('custo_contrato', custo)); end if;
    custo := r.dados #> '{ativos,WDO,custo_contrato}';
    if custo is not null then ativos_p := ativos_p || jsonb_build_object('WDO', jsonb_build_object('custo_contrato', custo)); end if;
    if ativos_p <> '{}'::jsonb then pessoal := pessoal || jsonb_build_object('ativos', ativos_p); end if;

    insert into public.documentos_compartilhados (chave, dados, origem, user_id, atualizado_por)
    values ('config', (r.dados - pessoais_cfg) #- '{ativos,WIN,custo_contrato}' #- '{ativos,WDO,custo_contrato}', r.origem, r.user_id, r.user_id)
    on conflict (chave) do nothing;

    insert into public.documentos (user_id, chave, dados, origem)
    values (r.user_id, 'config_pessoal', pessoal, r.origem)
    on conflict (user_id, chave) do nothing;
  end loop;

  -- 3d. curso: passa a ser do grupo
  for r in select * from public.documentos where chave = 'curso' loop
    insert into public.documentos_compartilhados (chave, dados, origem, user_id, atualizado_por)
    values ('curso', r.dados, r.origem, r.user_id, r.user_id)
    on conflict (chave) do nothing;
  end loop;

  delete from public.documentos where chave in ('config', 'curso');
end
$$;

-- 3e. agora a regra definitiva das chaves pessoais
alter table public.documentos drop constraint if exists documentos_chave_check;
alter table public.documentos add constraint documentos_chave_check
  check (chave in ('meta', 'config_pessoal', 'disciplina_pessoal'));

-- ---------------------------------------------------------------------
-- 4. Gatilhos: carimbo (quem e quando) e histórico de edições
-- ---------------------------------------------------------------------
-- Antes: tira o carimbo antigo das tabelas que viram compartilhadas (para não mexer em updated_at ao migrar)
do $$
declare t text;
begin
  foreach t in array array['setups', 'agenda', 'dias', 'estudos', 'licoes'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_carimbo', t);
  end loop;
end
$$;

create or replace function public.carimbar_compartilhado()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;          -- quem criou continua sendo quem criou
  end if;
  new.updated_at := now();
  new.atualizado_por := coalesce((select auth.uid()), new.atualizado_por);
  return new;
end;
$$;

-- Histórico: só os gatilhos escrevem; todos os logados leem.
create table if not exists public.historico (
  id        bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  tabela    text not null,
  chave     text not null,
  acao      text not null check (acao in ('criou', 'alterou', 'excluiu')),
  user_id   uuid,
  nome      text,
  origem    text,
  campos    text[] not null default '{}',
  antes     jsonb,
  depois    jsonb
);
create index if not exists historico_registro_idx on public.historico (tabela, chave, criado_em desc);
create index if not exists historico_recente_idx on public.historico (criado_em desc);
alter table public.historico enable row level security;
drop policy if exists historico_select on public.historico;
create policy historico_select on public.historico for select to authenticated using (true);

-- Valores muito grandes (relatórios, backtests) não são copiados inteiros para o histórico.
create or replace function public.historico_valor(v jsonb)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when length(v::text) > 4000
              then jsonb_build_object('_grande', true, 'tamanho', length(v::text))
              else v end
$$;

create or replace function public.registrar_historico()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_nome   text;
  v_old    jsonb := case when tg_op in ('UPDATE', 'DELETE') then coalesce(to_jsonb(old) -> 'dados', '{}'::jsonb) else '{}'::jsonb end;
  v_new    jsonb := case when tg_op in ('UPDATE', 'INSERT') then coalesce(to_jsonb(new) -> 'dados', '{}'::jsonb) else '{}'::jsonb end;
  v_chave  text  := case when tg_op = 'DELETE' then old.chave else new.chave end;
  v_origem text  := case when tg_op = 'DELETE' then old.origem else new.origem end;
  v_campos text[];
  v_antes  jsonb := '{}'::jsonb;
  v_depois jsonb := '{}'::jsonb;
  k        text;
begin
  select array_agg(s.k order by s.k) into v_campos
  from (select jsonb_object_keys(v_old || v_new) as k) s
  where (v_old -> s.k) is distinct from (v_new -> s.k);

  if tg_op = 'UPDATE' and v_campos is null then
    return null;                          -- nada de conteúdo mudou (ex.: só o carimbo): não polui o histórico
  end if;

  foreach k in array coalesce(v_campos, '{}') loop
    if v_old ? k then v_antes := v_antes || jsonb_build_object(k, public.historico_valor(v_old -> k)); end if;
    if v_new ? k then v_depois := v_depois || jsonb_build_object(k, public.historico_valor(v_new -> k)); end if;
  end loop;

  select p.nome into v_nome from public.perfis p where p.id = v_uid;

  insert into public.historico (tabela, chave, acao, user_id, nome, origem, campos, antes, depois)
  values (tg_table_name, v_chave,
          case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'alterou' else 'excluiu' end,
          v_uid, v_nome, v_origem, coalesce(v_campos, '{}'), nullif(v_antes, '{}'::jsonb), nullif(v_depois, '{}'::jsonb));
  return null;
end;
$$;
revoke execute on function public.registrar_historico() from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 5. Tabelas que viram COMPARTILHADAS: chave única no grupo, regras novas, gatilhos
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['setups', 'agenda', 'dias', 'estudos', 'licoes'] loop
    -- cópias IDÊNTICAS criadas por contas diferentes (ex.: os setups padrão que o app cria para uma conta nova) viram um só registro:
    -- fica o mais antigo. Cópias diferentes NÃO são mexidas: o passo seguinte falha e desfaz tudo.
    execute format('delete from public.%1$I d using public.%1$I k where d.chave = k.chave and d.user_id <> k.user_id and d.dados = k.dados and d.created_at > k.created_at', t);
    -- a chave passa a ser única no grupo (e não por conta); falha (e desfaz tudo) se ainda houver chaves repetidas entre contas
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_user_id_chave_key');
    execute format('alter table public.%I drop constraint if exists %I', t, t || '_chave_key');
    execute format('alter table public.%I add constraint %I unique (chave)', t, t || '_chave_key');
    execute format('alter table public.%I add column if not exists atualizado_por uuid references auth.users (id) on delete set null', t);
    execute format('update public.%I set atualizado_por = user_id where atualizado_por is null', t);

    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (true)', t || '_select', t);
    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t || '_insert', t);
    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (true) with check (true)', t || '_update', t);
    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (true)', t || '_delete', t);

    execute format('drop trigger if exists %I on public.%I', t || '_carimbo', t);
    execute format('create trigger %I before insert or update on public.%I for each row execute function public.carimbar_compartilhado()', t || '_carimbo', t);
    execute format('drop trigger if exists %I on public.%I', t || '_historico', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.registrar_historico()', t || '_historico', t);
  end loop;
end
$$;

drop trigger if exists docs_comp_carimbo on public.documentos_compartilhados;
create trigger docs_comp_carimbo
  before insert or update on public.documentos_compartilhados
  for each row execute function public.carimbar_compartilhado();
drop trigger if exists docs_comp_historico on public.documentos_compartilhados;
create trigger docs_comp_historico
  after insert or update or delete on public.documentos_compartilhados
  for each row execute function public.registrar_historico();

-- ---------------------------------------------------------------------
-- 6. Permissões de acesso pela API
-- ---------------------------------------------------------------------
grant select, insert, update, delete on public.dias_pessoal, public.documentos_compartilhados to authenticated;
grant select on public.historico to authenticated;

-- ---------------------------------------------------------------------
-- 7. Atualização ao vivo das tabelas novas
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['dias_pessoal', 'documentos_compartilhados', 'historico'] loop
      begin
        execute format('alter publication supabase_realtime add table public.%I', t);
      exception when duplicate_object then
        null;
      end;
    end loop;
  end if;
end
$$;

-- ---------------------------------------------------------------------
-- 8. Storage: pasta compartilhada para as imagens dos estudos (backtests)
--    Caminho: <qualquer-pasta>/<arquivo>. Todas as contas logadas leem e gravam.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('compartilhado', 'compartilhado', false, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists compartilhado_select on storage.objects;
create policy compartilhado_select on storage.objects
  for select to authenticated using (bucket_id = 'compartilhado');
drop policy if exists compartilhado_insert on storage.objects;
create policy compartilhado_insert on storage.objects
  for insert to authenticated with check (bucket_id = 'compartilhado');
drop policy if exists compartilhado_update on storage.objects;
create policy compartilhado_update on storage.objects
  for update to authenticated using (bucket_id = 'compartilhado') with check (bucket_id = 'compartilhado');
drop policy if exists compartilhado_delete on storage.objects;
create policy compartilhado_delete on storage.objects
  for delete to authenticated using (bucket_id = 'compartilhado');

