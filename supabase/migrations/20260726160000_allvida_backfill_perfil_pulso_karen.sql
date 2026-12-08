-- All Vida (KAREN) — backfill do cadastro Pulso/Maestro na empresa canônica.
--
-- Contexto: a fusão das contas duplicadas (20260725210000) moveu Maestro e Pulso
-- para a conta 16825461, mas deixou o cadastro de EMPRESA vazio, e a cliente
-- abriu o /pulso com "um monte de informação faltando".
--
-- Causa: desde a Fase 2c (BRL-295) o cadastro Pulso **não vem mais** de
-- salus.business_profiles — essa tabela é legada ("não é mais lida nem escrita"
-- desde 20/07/2026). A fonte viva é shared.profiles (pessoa) + shared.companies
-- (empresa) + a atividade sintética 'onboarding-salus' (dores/expectativas).
-- Ver src/hooks/salus/useSalusProfile.ts e supabase/functions/_shared/profile.ts
-- (fetchSalusBusinessProfile), que leem exatamente os mesmos campos.
--
-- A migração anterior moveu a tabela LEGADA (por consistência) e a atividade
-- onboarding-salus (que veio junto e está OK), mas os dados de negócio moram em
-- shared.companies — e estavam na empresa DUPLICADA 4069d883, enquanto a conta
-- sobrevivente aponta para a canônica 4b195981 (a que tem CNPJ e o engagement
-- CORE). Resultado: 10 dos 12 campos que a tela lê estavam NULL.
--
-- Impacto além da tela: _shared/profile.ts alimenta as edge functions que geram
-- as atividades de IA do Pulso e do Maestro. Empresa vazia = atividade gerada
-- sem nenhum contexto de negócio. Por isso o backfill, e não só um ajuste
-- cosmético.
--
-- Política: só preenche o que está NULL na canônica (coalesce). Nada é
-- sobrescrito — CNPJ, health_score, chat_recipient_user_id, journey_status e
-- is_active da canônica ficam intactos. is_active/journey_status NÃO são
-- tocados de propósito: são estado de ciclo de vida da empresa, não cadastro
-- da cliente.
--
-- Triggers conferidos em prod: dw_companies_to_entitlements e
-- trg_sync_vanguard_access_with_company são AFTER UPDATE **OF is_active** (não
-- disparam); trg_log_journey_status_change é guardado por
-- OLD.journey_status IS DISTINCT FROM NEW.journey_status (não gera evento);
-- enforce_profile_company_immutable é BEFORE UPDATE **OF company_id** (não
-- mexemos em company_id — a canônica continua sendo a empresa da conta).
--
-- Idempotência: coalesce + filtro por uuid. Reexecutar é no-op, e em banco sem
-- os dados de prod a migração inteira é no-op.

begin;

create schema if not exists quarantine;

-- ── 0) Quarentena antes do backfill ────────────────────────────────────────
create table if not exists quarantine._allvida_companies_backfill_20260726
  (like shared.companies including defaults);
insert into quarantine._allvida_companies_backfill_20260726
select * from shared.companies
 where id in ('4b195981-dbe1-4415-b82a-58855daf5f9e',
              '4069d883-73dd-4c33-8d3d-dbd5efd8cc57');

create table if not exists quarantine._allvida_profiles_backfill_20260726
  (like shared.profiles including defaults);
insert into quarantine._allvida_profiles_backfill_20260726
select * from shared.profiles
 where id in ('16825461-9177-46c6-aad4-ccdd5fdd4523',
              '60c9d109-f65c-4a2f-ab91-18e0ba5254e7');

comment on table quarantine._allvida_companies_backfill_20260726 is
  'All Vida 2026-07-26: empresas canônica (4b195981) e duplicada (4069d883) antes do backfill do cadastro Pulso. Política: ~30 dias sem erro em prod -> drop.';
comment on table quarantine._allvida_profiles_backfill_20260726 is
  'All Vida 2026-07-26: profiles das duas contas antes do backfill dos campos de pessoa (instagram/linkedin/accepted_terms_at). Política: ~30 dias -> drop.';

-- ── 1) Empresa: copia o cadastro da duplicata para a canônica ──────────────
-- Exatamente os campos que useSalusProfile/fetchSalusBusinessProfile leem.
update shared.companies canon
   set segment                  = coalesce(canon.segment,                  dup.segment),
       services_description     = coalesce(canon.services_description,     dup.services_description),
       years_in_business        = coalesce(canon.years_in_business,        dup.years_in_business),
       number_employees         = coalesce(canon.number_employees,         dup.number_employees),
       current_monthly_revenue  = coalesce(canon.current_monthly_revenue,  dup.current_monthly_revenue),
       projected_annual_revenue = coalesce(canon.projected_annual_revenue, dup.projected_annual_revenue),
       average_ticket           = coalesce(canon.average_ticket,           dup.average_ticket),
       has_partners             = coalesce(canon.has_partners,             dup.has_partners),
       website                  = coalesce(canon.website,                  dup.website),
       instagram_handle         = coalesce(canon.instagram_handle,         dup.instagram_handle),
       linkedin_handle          = coalesce(canon.linkedin_handle,          dup.linkedin_handle),
       tiktok_handle            = coalesce(canon.tiktok_handle,            dup.tiktok_handle)
  from shared.companies dup
 where canon.id = '4b195981-dbe1-4415-b82a-58855daf5f9e'
   and dup.id   = '4069d883-73dd-4c33-8d3d-dbd5efd8cc57';

-- ── 2) Pessoa: campos que ficaram só na conta aposentada ───────────────────
update shared.profiles a
   set instagram_personal = coalesce(a.instagram_personal, b.instagram_personal),
       linkedin_personal  = coalesce(a.linkedin_personal,  b.linkedin_personal),
       tiktok_personal    = coalesce(a.tiktok_personal,    b.tiktok_personal),
       -- Sem isto o app pode exigir que ela aceite os termos de novo, embora
       -- já tenha aceitado em 2026-04-23 na outra conta.
       accepted_terms_at  = coalesce(a.accepted_terms_at,  b.accepted_terms_at)
  from shared.profiles b
 where a.id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
   and b.id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

-- ── 3) Verificação ─────────────────────────────────────────────────────────
do $$
declare
  v_canon constant uuid := '4b195981-dbe1-4415-b82a-58855daf5f9e';
  v_a     constant uuid := '16825461-9177-46c6-aad4-ccdd5fdd4523';
  c       record;
  faltando text[] := '{}';
begin
  if not exists (select 1 from shared.companies where id = v_canon) then
    raise notice 'All Vida backfill: empresa canônica ausente — banco sem os dados de prod, verificação pulada.';
    return;
  end if;

  select * into c from shared.companies where id = v_canon;

  -- Os 10 campos que a duplicata tinha preenchidos (linkedin_handle e
  -- tiktok_handle eram NULL nas duas, então não entram na asserção).
  if c.segment                  is null then faltando := faltando || 'segment'; end if;
  if c.services_description     is null then faltando := faltando || 'services_description'; end if;
  if c.years_in_business         is null then faltando := faltando || 'years_in_business'; end if;
  if c.number_employees          is null then faltando := faltando || 'number_employees'; end if;
  if c.current_monthly_revenue   is null then faltando := faltando || 'current_monthly_revenue'; end if;
  if c.projected_annual_revenue  is null then faltando := faltando || 'projected_annual_revenue'; end if;
  if c.average_ticket            is null then faltando := faltando || 'average_ticket'; end if;
  if c.has_partners              is null then faltando := faltando || 'has_partners'; end if;
  if c.website                   is null then faltando := faltando || 'website'; end if;
  if c.instagram_handle          is null then faltando := faltando || 'instagram_handle'; end if;

  if array_length(faltando, 1) > 0 then
    raise exception 'All Vida backfill: empresa canônica segue sem %', array_to_string(faltando, ', ');
  end if;

  -- CNPJ da canônica não pode ter sido tocado.
  if c.cnpj is distinct from '10853107000136' then
    raise exception 'All Vida backfill: CNPJ da empresa canônica foi alterado (%)', c.cnpj;
  end if;

  if not exists (
    select 1 from shared.profiles
     where id = v_a
       and instagram_personal is not null
       and linkedin_personal  is not null
       and accepted_terms_at  is not null
  ) then
    raise exception 'All Vida backfill: campos de pessoa não chegaram na conta sobrevivente';
  end if;

  raise notice 'All Vida backfill: cadastro Pulso/Maestro completo na empresa canônica.';
end $$;

commit;
