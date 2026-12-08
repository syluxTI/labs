-- BRL-335 — Fase 3 (Roles): corte final. Aposenta as 4 tabelas user_roles v1.
--
-- Contexto: a BRL-224 (20260717120000 + commit a39c2ca3) migrou TODAS as
-- escritas, leituras e funções de banco para shared.user_roles_v2. Desde então
-- as tabelas v1 só seguiam vivas pelos triggers de sync bidirecional.
--
-- Observação (passo 4 da BRL-224) verificada em prod em 2026-07-20:
--   * shared.verify_v2_sync(): vanguard 311/311 (Δ0), maestro 194/194 (Δ0)
--   * atlas 6/6 e salus 147/147 conferidos à mão (nunca tiveram sync; foram
--     backfilled pela 20260717120000) — 0 linhas v1 sem par em v2
--   * pg_proc/pg_policies/pg_views: nenhuma referência às tabelas v1 além dos
--     próprios triggers dw_*, da verify_v2_sync e da view de compat
--   * src/ + edge functions: nenhuma leitura/escrita de v1
--   * nenhuma FK aponta PARA as tabelas v1 (o passo "dropar FKs" do plano é
--     no-op — verificado em pg_constraint, mantido aqui só como registro)
--
-- Ordem obrigatória: os triggers reversos (v2 -> v1) resolvem o nome da tabela
-- em tempo de execução, então mover a v1 com o trigger vivo quebraria TODO
-- insert em user_roles_v2. Por isso: triggers primeiro, tabelas por último.
--
-- Política da quarentena: ~30 dias sem erro em prod -> drop definitivo.
-- Reversão de emergência: ALTER TABLE quarantine.user_roles_v1_* SET SCHEMA de
-- volta (os dados vão inteiros, nada é deletado aqui).

-- ---------------------------------------------------------------------------
-- 1. Triggers de dual-write v1 <-> v2 (os 4 do plano; o forward do shared se
--    chama dw_user_roles_to_v2, não dw_shared_user_roles_to_v2).
-- ---------------------------------------------------------------------------
drop trigger if exists dw_user_roles_to_v2         on shared.user_roles;
drop trigger if exists dw_maestro_user_roles_to_v2 on maestro.user_roles;
drop trigger if exists dw_v2_to_shared_user_roles  on shared.user_roles_v2;
drop trigger if exists dw_v2_to_maestro_user_roles on shared.user_roles_v2;

drop function if exists shared.dw_shared_user_roles_to_v2();
drop function if exists shared.dw_maestro_user_roles_to_v2();
drop function if exists shared.dw_v2_to_shared_user_roles();
drop function if exists shared.dw_v2_to_maestro_user_roles();

-- Helpers de tradução v1 -> v2, usadas só pelos triggers forward acima.
drop function if exists shared.map_legacy_vanguard_role(text);
drop function if exists shared.map_legacy_maestro_role(text);

-- ---------------------------------------------------------------------------
-- 2. Trigger de staff_profiles na v1. O gêmeo on_v2_staff_role_assigned
--    (public.handle_v2_staff_role_assigned, em shared.user_roles_v2) já cobre:
--    v1 disparava para admin/director/consultant/cs, v2 dispara para todo role
--    <> 'client' — mesmo conjunto no vocabulário v2.
-- ---------------------------------------------------------------------------
drop trigger if exists on_staff_role_assigned on shared.user_roles;
drop function if exists public.handle_staff_role_assigned();

-- ---------------------------------------------------------------------------
-- 3. View de compat public.user_roles -> v2. A definição antiga aponta para
--    shared.user_roles por OID: sem recriar, ela seguiria a tabela para dentro
--    da quarentena e mascararia o arquivamento.
--
--    Diferenças aceitas (nenhum consumidor restante depende delas):
--      * `id` vira sintético e determinístico — a v2 tem PK composta
--        (user_id, product, role), não coluna id;
--      * a view fica READ-ONLY (coluna computada). Nada mais escreve nela: as
--        edge functions e o front escrevem direto em user_roles_v2 desde a
--        BRL-224, e o seed foi migrado junto com esta migration.
-- ---------------------------------------------------------------------------
drop view if exists public.user_roles;

create view public.user_roles as
  select
    md5(user_id::text || ':' || role::text)::uuid as id,
    user_id,
    role::text::public.app_role                   as role,
    created_at
  from shared.user_roles_v2
  where product = 'vanguard';

comment on view public.user_roles is
  'BRL-335: view de compat somente-leitura sobre shared.user_roles_v2 (product=vanguard). A tabela homônima foi arquivada em quarantine.user_roles_v1_shared. `id` é sintético (a v2 tem PK composta). Escritas devem ir direto em shared.user_roles_v2.';

grant select on public.user_roles to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 4. Quarentena das 4 tabelas v1.
--
--    As 4 se chamam `user_roles` na origem e carregam índices homônimos
--    (user_roles_pkey etc.). Índices são relações no namespace do schema e vão
--    junto no SET SCHEMA, então mover a 2ª tabela estoura
--    "relation user_roles_pkey already exists in schema quarantine".
--    Por isso: renomeia índices e tabela NA ORIGEM e só então move.
-- ---------------------------------------------------------------------------
create schema if not exists quarantine;

do $$
declare
  t record;
  i record;
begin
  for t in
    select * from (values
      ('shared',  'user_roles', 'user_roles_v1_shared'),
      ('maestro', 'user_roles', 'user_roles_v1_maestro'),
      ('atlas',   'user_roles', 'user_roles_v1_atlas'),
      ('salus',   'user_roles', 'user_roles_v1_salus')
    ) as v(src_schema, src_table, new_name)
  loop
    -- idempotente: no-op se a tabela já foi arquivada
    continue when to_regclass(format('%I.%I', t.src_schema, t.src_table)) is null;

    for i in
      select c.relname as idx_name
      from pg_index x
      join pg_class c on c.oid = x.indexrelid
      where x.indrelid = format('%I.%I', t.src_schema, t.src_table)::regclass
    loop
      execute format('alter index %I.%I rename to %I',
                     t.src_schema, i.idx_name, t.new_name || '_' || i.idx_name);
    end loop;

    execute format('alter table %I.%I rename to %I',
                   t.src_schema, t.src_table, t.new_name);
    execute format('alter table %I.%I set schema quarantine',
                   t.src_schema, t.new_name);
  end loop;
end $$;

comment on table quarantine.user_roles_v1_shared is
  'BRL-335: shared.user_roles v1 (vanguard), arquivada em 2026-07-20 após a migração para shared.user_roles_v2. Política: ~30 dias sem erro em prod -> drop definitivo.';
comment on table quarantine.user_roles_v1_maestro is
  'BRL-335: maestro.user_roles v1, arquivada em 2026-07-20. Política: ~30 dias sem erro em prod -> drop definitivo.';
comment on table quarantine.user_roles_v1_atlas is
  'BRL-335: atlas.user_roles v1, arquivada em 2026-07-20. Política: ~30 dias sem erro em prod -> drop definitivo.';
comment on table quarantine.user_roles_v1_salus is
  'BRL-335: salus.user_roles v1, arquivada em 2026-07-20. Política: ~30 dias sem erro em prod -> drop definitivo.';

-- ---------------------------------------------------------------------------
-- 5. verify_v2_sync(): as 2 métricas de roles perdem o objeto de comparação
--    (v1 arquivada) e saem. As de entitlements continuam valendo para a Fase 4
--    (BRL-225).
--
--    A métrica 'core role rows' também sai por estar quebrada desde a origem:
--    comparava count(distinct user_id) de core.engagement_participants — que
--    não tem coluna `role`, é a lista de participantes por engajamento
--    (pilar_responsavel/cargo) — contra user_roles_v2 product='core'. Conjuntos
--    diferentes; o Δ≠0 que ela reportava nunca foi divergência de roles.
-- ---------------------------------------------------------------------------
create or replace function shared.verify_v2_sync()
returns table(metric text, legacy_count bigint, v2_count bigint, delta bigint, notes text)
language sql
stable
security definer
set search_path to 'shared', 'maestro', 'public', 'pg_temp'
as $function$
  SELECT 'product_access ↔ entitlements'::text,
    (SELECT count(*) FROM shared.product_access WHERE revoked_at IS NULL),
    (SELECT count(*) FROM (
       SELECT user_id, product FROM shared.user_entitlements WHERE status = 'active'
       UNION
       SELECT cm.user_id, ce.product FROM shared.company_members cm
       JOIN shared.company_entitlements ce ON ce.company_id = cm.company_id AND ce.product = cm.product
       WHERE ce.status = 'active') u),
    0::bigint,
    'Δ informational; entitlements may exceed product_access where company-scoped derivation adds rows'::text
  UNION ALL
  SELECT 'maestro paid + event ↔ user_entitlements(maestro)',
    (SELECT count(*) FROM maestro.paid_subscriptions) + (SELECT count(*) FROM maestro.event_enrollments),
    (SELECT count(*) FROM shared.user_entitlements WHERE product = 'maestro'),
    (SELECT count(*) FROM shared.user_entitlements WHERE product = 'maestro')
       - ((SELECT count(*) FROM maestro.paid_subscriptions) + (SELECT count(*) FROM maestro.event_enrollments)),
    'Δ should be 0'
  UNION ALL
  SELECT 'staff_profiles ↔ v2 staff',
    (SELECT count(*) FROM public.staff_profiles),
    (SELECT count(DISTINCT user_id) FROM shared.user_roles_v2 WHERE role <> 'client'),
    (SELECT count(DISTINCT user_id) FROM shared.user_roles_v2 WHERE role <> 'client')
       - (SELECT count(*) FROM public.staff_profiles),
    'Δ should be 0; non-zero indicates a v2 staff user with no profiles row';
$function$;

comment on function shared.verify_v2_sync() is
  'BRL-335: métricas de roles v1↔v2 removidas (tabelas v1 arquivadas em quarantine). Restam as de entitlements, ainda relevantes para a Fase 4 (BRL-225).';
