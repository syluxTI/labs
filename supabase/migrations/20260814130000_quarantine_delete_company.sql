-- TI-469 / feature "Deletar empresa" (admin-only, Hub → Usuários → Empresas)
--
-- Capacidade reutilizável de arquivar-e-remover uma empresa inteira (nunca
-- hard-delete puro): move a linha de shared.companies e TODAS as linhas
-- filhas (qualquer tabela com FK apontando para shared.companies) para um
-- par de tabelas de quarentena permanentes, depois remove das tabelas ativas.
--
-- Por que dinâmico (via pg_constraint) em vez de uma lista de tabelas fixa:
-- isto é uma feature permanente que será clicada repetidamente ao longo do
-- tempo, então resiliência a schema drift (novas tabelas/FKs adicionadas
-- depois) importa mais aqui do que numa migração de execução única como a
-- 20260722120000 (BRL-352). O loop descobre as FKs em tempo de execução, não
-- precisa ser atualizado quando uma tabela nova referenciar companies.
--
-- Tratamento por tipo de ON DELETE:
--   * CASCADE ('c')      -> arquiva antes; o delete de shared.companies
--                           cascateia sozinho.
--   * RESTRICT/NO ACTION -> arquiva e DELETA explicitamente antes do delete
--                           da empresa (senão o delete da empresa falharia).
--   * SET NULL/SET DEFAULT -> não arquiva; a linha sobrevive com a FK
--                              zerada, mesmo comportamento do TI-469 (ex.:
--                              vanguard.contacts_intake_pending,
--                              match.profile_views).

create schema if not exists quarantine;
comment on schema quarantine is
  'Tabelas desativadas/arquivadas aguardando expurgo. Não conceder USAGE a anon/authenticated nem expor na API.';

create table if not exists quarantine.company_deletions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  company_name text,
  deleted_by uuid,
  deleted_at timestamptz not null default now(),
  reason text
);
comment on table quarantine.company_deletions is
  '1 linha por empresa arquivada via quarantine.archive_company (botão "Deletar empresa" do Hub, admin-only).';

create table if not exists quarantine.company_deletion_rows (
  id uuid primary key default gen_random_uuid(),
  deletion_id uuid not null references quarantine.company_deletions(id),
  source_schema text not null,
  source_table text not null,
  row_data jsonb not null,
  created_at timestamptz not null default now()
);
comment on table quarantine.company_deletion_rows is
  'Snapshot linha-a-linha (jsonb) de toda tabela filha afetada por um archive_company. jsonb em vez de tabela espelhada por schema: evita ~30 tabelas de snapshot que ficariam defasadas a cada ALTER TABLE na origem.';

create index if not exists idx_company_deletion_rows_deletion_id
  on quarantine.company_deletion_rows (deletion_id);

alter table quarantine.company_deletions enable row level security;
alter table quarantine.company_deletion_rows enable row level security;
-- Sem policies de propósito: nenhuma role de API (anon/authenticated) tem
-- USAGE no schema quarantine, então RLS aqui é defesa em profundidade, não a
-- barreira principal.

-- ── Função central ───────────────────────────────────────────────────────
create or replace function quarantine.archive_company(
  p_company_id uuid,
  p_actor_id uuid,
  p_reason text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_deletion_id uuid;
  v_company_name text;
  v_fk record;
  v_sql text;
begin
  select name into v_company_name from shared.companies where id = p_company_id;
  if v_company_name is null then
    raise exception 'Empresa % não encontrada em shared.companies', p_company_id;
  end if;

  insert into quarantine.company_deletions (company_id, company_name, deleted_by, reason)
  values (p_company_id, v_company_name, p_actor_id, p_reason)
  returning id into v_deletion_id;

  for v_fk in
    select n.nspname as schema_name, c.relname as table_name, a.attname as column_name,
           con.confdeltype as on_delete
    from pg_catalog.pg_constraint con
    join pg_catalog.pg_class c on c.oid = con.conrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    join pg_catalog.pg_class fc on fc.oid = con.confrelid
    join pg_catalog.pg_namespace fn on fn.oid = fc.relnamespace
    join pg_catalog.unnest(con.conkey) with ordinality as k(attnum, ord) on true
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum = k.attnum
    where con.contype = 'f'
      and fn.nspname = 'shared'
      and fc.relname = 'companies'
      and pg_catalog.array_length(con.conkey, 1) = 1
      and not (n.nspname = 'quarantine')
  loop
    if v_fk.on_delete in ('n', 'd') then
      continue;
    end if;

    v_sql := pg_catalog.format(
      'insert into quarantine.company_deletion_rows (deletion_id, source_schema, source_table, row_data) '
      || 'select %L, %L, %L, to_jsonb(t.*) from %I.%I t where t.%I = %L',
      v_deletion_id, v_fk.schema_name, v_fk.table_name,
      v_fk.schema_name, v_fk.table_name, v_fk.column_name, p_company_id
    );
    execute v_sql;

    if v_fk.on_delete in ('r', 'a') then
      v_sql := pg_catalog.format(
        'delete from %I.%I where %I = %L',
        v_fk.schema_name, v_fk.table_name, v_fk.column_name, p_company_id
      );
      execute v_sql;
    end if;
  end loop;

  insert into quarantine.company_deletion_rows (deletion_id, source_schema, source_table, row_data)
  select v_deletion_id, 'shared', 'companies', to_jsonb(t.*)
  from shared.companies t
  where t.id = p_company_id;

  delete from shared.companies where id = p_company_id;

  return v_deletion_id;
end;
$$;

comment on function quarantine.archive_company(uuid, uuid, text) is
  'Arquiva empresa + todas as linhas filhas (FKs descobertas via pg_constraint) em quarantine.company_deletion_rows, depois remove das tabelas ativas. SECURITY DEFINER: não confia em auth.uid(), quem valida "só admin" é a edge function delete-company chamando com p_actor_id já checado. Só service_role pode executar.';

revoke all on function quarantine.archive_company(uuid, uuid, text) from public;
grant execute on function quarantine.archive_company(uuid, uuid, text) to service_role;

-- PostgREST só roteia schemas listados em `api.schemas` (config.toml) — e
-- `quarantine` é deliberadamente omitido de lá (não deve ser endereçável via
-- API). Por isso a edge function não pode chamar `quarantine.archive_company`
-- direto via supabase-js (`.schema("quarantine").rpc(...)` retorna "Invalid
-- schema: quarantine" mesmo com service_role). Este wrapper fino em `public`
-- (schema exposto) é só uma ponte para PostgREST alcançar a função real.
create or replace function public.archive_company(
  p_company_id uuid,
  p_actor_id uuid,
  p_reason text default null
) returns uuid
language sql
security definer
set search_path = ''
as $$
  select quarantine.archive_company(p_company_id, p_actor_id, p_reason);
$$;

comment on function public.archive_company(uuid, uuid, text) is
  'Wrapper PostgREST-alcançável para quarantine.archive_company (quarantine não está em api.schemas). Só service_role pode executar.';

revoke all on function public.archive_company(uuid, uuid, text) from public;
grant execute on function public.archive_company(uuid, uuid, text) to service_role;

-- ── RLS: fecha a brecha de staff não-admin poder deletar empresa direto ────
-- "Staff can manage companies" não tinha FOR clause (cobria DELETE também).
-- Divide em SELECT/INSERT/UPDATE (mantém o comportamento atual pra essas 3)
-- e adiciona uma policy de DELETE separada, só para admin.
drop policy if exists "Staff can manage companies" on shared.companies;

create policy "Staff can select companies"
  on shared.companies for select
  using (public.is_internal_staff(auth.uid()));

create policy "Staff can insert companies"
  on shared.companies for insert
  with check (public.is_internal_staff(auth.uid()));

create policy "Staff can update companies"
  on shared.companies for update
  using (public.is_internal_staff(auth.uid()));

create policy "Admins can delete companies"
  on shared.companies for delete
  using (public.has_role(auth.uid(), 'admin'::public.app_role));
