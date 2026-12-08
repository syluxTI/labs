-- All Vida (KAREN DANTAS SOARES DE LIMA) — fusão das duas contas duplicadas.
--
-- Contexto: a cliente tem duas contas criadas com 30 min de diferença em
-- 2026-04-23. A primeira nasceu com um typo no e-mail e é a que carrega o
-- vínculo comercial; a segunda nasceu do evento Maestro com o e-mail correto e
-- é onde ela de fato trabalhou desde então.
--
--   A (sobrevivente) 16825461-9177-46c6-aad4-ccdd5fdd4523  diretoria@allvida.com.be
--       -> core.engagements 08d71f42 (owner), acessos core/match/maestro,
--          profiles.company_id = 4b195981 (ALL VIDA SAÚDE INTEGRADA, CNPJ
--          10853107000136), e um produto Maestro STUB e vazio (cfe7f735
--          "Produto principal", 0 submissões apontando pra ele).
--   B (aposentada)   60c9d109-f65c-4a2f-ab91-18e0ba5254e7  diretoria@allvida.com.br
--       -> 56 submissões Maestro (até 2026-07-24), produto real ae62e2ee
--          "PSA 360", 2 análises de Instagram, 1 de site, 14 submissões Pulso
--          (+4 no archive), business_profile e enrollment Pulso, 20 submissões
--          Atlas (acesso revogado em 04/06), profiles.company_id = 4069d883
--          (duplicata sem CNPJ criada pelo import de 2026-07-14).
--
-- Levantamento por varredura de TODAS as colunas uuid dos 10 schemas em prod
-- (2026-07-25): fora do encanamento de acesso em shared.*, a conta A é
-- referenciada por exatamente uma linha — core.engagements.owner_user_id.
--
-- Política de dados (decidida com o time):
--   * Maestro + Pulso de B migram para A. Atlas é DESCARTADO (produto revogado
--     em 04/06) com snapshot em quarantine.
--   * B NÃO é deletada: fica desativada (acessos revogados + is_active=false)
--     como rollback vivo. Política da quarentena e da conta parada: ~30 dias sem
--     erro em prod -> drop das tabelas quarantine.* e hard-delete de B.
--   * As submissões Maestro que apontavam para a empresa duplicada 4069d883
--     passam a apontar para a canônica 4b195981 (a que tem CNPJ e o engagement).
--
-- Ordem importa (armadilhas verificadas em prod):
--   1. maestro.products.user_id e maestro.subscriptions.user_id têm FK para
--      maestro.paid_subscriptions(user_id) — NÃO para auth.users — ON DELETE
--      CASCADE. Apagar o paid_subscriptions de B antes de mover o produto
--      levaria o PSA 360 junto. Por isso o delete do paid_subscriptions é o
--      ÚLTIMO passo do bloco Maestro.
--   2. O trigger maestro.trg_products_sync_user_id (BEFORE UPDATE OF company_id)
--      reescreve NEW.user_id := maestro.company_subscriber_id(NEW.company_id) e
--      aborta se a empresa não tiver assinante. Verificado:
--      company_subscriber_id('4b195981') = A. Logo o produto se move mexendo em
--      company_id — um UPDATE ... SET user_id isolado nem dispara o trigger e
--      deixaria user_id/company_id inconsistentes. Mesmo padrão do BRL-332.
--   3. idx_maestro_subscriptions_one_live_per_user é UNIQUE (user_id) WHERE
--      status IN ('active','past_due') e as duas contas têm uma 'active' do
--      mesmo plano (business) — uma tem que sair. A de A é mantida (concedida
--      por admin); a de B é descartada.
--   4. O delete em maestro.paid_subscriptions dispara
--      shared.dw_paid_subscriptions_to_entitlements, que remove sozinho o
--      shared.user_entitlements (product='maestro') de B. Efeito desejado.
--   5. salus.activity_submissions_archive NÃO tem FK nenhuma: qualquer
--      abordagem guiada por cascade erraria essas 4 linhas em silêncio.
--
-- Idempotência: todos os passos são filtrados por uuid, então em banco sem os
-- dados (local/dev, npm run supabase:reset) a migração é NO-OP — as tabelas de
-- quarentena são criadas vazias e o bloco de verificação sai cedo com NOTICE.
--
-- ⚠️ A TROCA DE E-MAIL NÃO ESTÁ AQUI, E NÃO PODE ESTAR. auth.identities guarda o
-- e-mail em duas colunas (email e identity_data->>'email'); um UPDATE em
-- auth.users por SQL deixa identities obsoleto e pode quebrar o login. A troca
-- vai pela admin API do GoTrue, via a edge function update-user-email, em três
-- chamadas nesta ordem (cada uma libera o endereço da seguinte):
--   1. B  diretoria@allvida.com.br  -> diretoria+dup20260725@allvida.com.be
--   2. A  diretoria@allvida.com.be  -> diretoria@allvida.com.br   <- a correção
--   3. B  (temporário)              -> diretoria@allvida.com.be
-- O trigger sync_profile_email_on_auth_change sincroniza shared.profiles.email
-- nas três; na chamada 2 a extensão sync_company_contact_email_on_auth_change
-- também corrige o contato d54cfeac (KAREN, SÓCIA, is_primary) da empresa
-- 4b195981 de .com.be para .com.br.

begin;

create schema if not exists quarantine;

-- ── 0) Quarentena: snapshot de tudo que será apagado ou reescrito ───────────
-- Padrão 20260707120000 / BRL-352: ~30 dias sem erro em prod -> drop definitivo.

create table if not exists quarantine._allvida_maestro_products_20260725
  (like maestro.products including defaults);
insert into quarantine._allvida_maestro_products_20260725
select * from maestro.products
 where user_id in ('16825461-9177-46c6-aad4-ccdd5fdd4523',
                   '60c9d109-f65c-4a2f-ab91-18e0ba5254e7');

create table if not exists quarantine._allvida_maestro_subscriptions_20260725
  (like maestro.subscriptions including defaults);
insert into quarantine._allvida_maestro_subscriptions_20260725
select * from maestro.subscriptions
 where user_id in ('16825461-9177-46c6-aad4-ccdd5fdd4523',
                   '60c9d109-f65c-4a2f-ab91-18e0ba5254e7');

create table if not exists quarantine._allvida_maestro_paid_subs_20260725
  (like maestro.paid_subscriptions including defaults);
insert into quarantine._allvida_maestro_paid_subs_20260725
select * from maestro.paid_subscriptions
 where user_id in ('16825461-9177-46c6-aad4-ccdd5fdd4523',
                   '60c9d109-f65c-4a2f-ab91-18e0ba5254e7');

create table if not exists quarantine._allvida_atlas_submissions_20260725
  (like atlas.activity_submissions including defaults);
insert into quarantine._allvida_atlas_submissions_20260725
select * from atlas.activity_submissions
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

create table if not exists quarantine._allvida_atlas_business_profiles_20260725
  (like atlas.business_profiles including defaults);
insert into quarantine._allvida_atlas_business_profiles_20260725
select * from atlas.business_profiles
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

create table if not exists quarantine._allvida_shared_access_20260725 (
  origem      text not null,
  linha       jsonb not null,
  capturado_em timestamptz not null default now()
);
insert into quarantine._allvida_shared_access_20260725 (origem, linha)
select 'shared.product_access',    to_jsonb(x) from shared.product_access x
 where x.user_id in ('16825461-9177-46c6-aad4-ccdd5fdd4523','60c9d109-f65c-4a2f-ab91-18e0ba5254e7')
union all
select 'shared.user_entitlements', to_jsonb(x) from shared.user_entitlements x
 where x.user_id in ('16825461-9177-46c6-aad4-ccdd5fdd4523','60c9d109-f65c-4a2f-ab91-18e0ba5254e7')
union all
select 'shared.user_roles_v2',     to_jsonb(x) from shared.user_roles_v2 x
 where x.user_id in ('16825461-9177-46c6-aad4-ccdd5fdd4523','60c9d109-f65c-4a2f-ab91-18e0ba5254e7')
union all
select 'shared.company_products',  to_jsonb(x) from shared.company_products x
 where x.user_id in ('16825461-9177-46c6-aad4-ccdd5fdd4523','60c9d109-f65c-4a2f-ab91-18e0ba5254e7')
union all
select 'shared.company_members',   to_jsonb(x) from shared.company_members x
 where x.user_id in ('16825461-9177-46c6-aad4-ccdd5fdd4523','60c9d109-f65c-4a2f-ab91-18e0ba5254e7')
union all
select 'shared.company_entitlements', to_jsonb(x) from shared.company_entitlements x
 where x.company_id = 'd0dffcd7-5c27-4999-8b26-1f8705b80365'
union all
select 'shared.profiles',          to_jsonb(x) from shared.profiles x
 where x.id in ('16825461-9177-46c6-aad4-ccdd5fdd4523','60c9d109-f65c-4a2f-ab91-18e0ba5254e7');

-- Contagens ANTES do move, por tabela. As verificações do passo 8 comparam
-- contra isto em vez de contra números fixos: a cliente segue usando o produto
-- (a última atividade Maestro é de 2026-07-24 19:57), então qualquer contagem
-- cravada no arquivo nasce vencida e abortaria a migração sem motivo. O
-- invariante correto é conservação: A_depois = A_antes + B_antes e B_depois = 0.
create table if not exists quarantine._allvida_contagens_20260725 (
  tabela  text primary key,
  a_antes bigint not null,
  b_antes bigint not null
);

do $$
declare
  v_a  constant text := '16825461-9177-46c6-aad4-ccdd5fdd4523';
  v_b  constant text := '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
  tab  text;
  tabs constant text[] := array[
    'maestro.activity_submissions', 'maestro.activity_submissions_archive',
    'maestro.instagram_analyses',   'maestro.website_analyses',
    'maestro.linkedin_analyses',    'maestro.tiktok_analyses',
    'maestro.google_reviews_analyses', 'maestro.checkins',
    'salus.activity_submissions',   'salus.activity_submissions_archive',
    'salus.event_enrollments',      'salus.business_profiles'
  ];
  na bigint;
  nb bigint;
begin
  foreach tab in array tabs loop
    execute format(
      'select count(*) filter (where user_id = %L), count(*) filter (where user_id = %L) from %s',
      v_a, v_b, tab
    ) into na, nb;
    -- do nothing: numa reexecução preserva a contagem da primeira passada, que
    -- é a única que descreve o estado pré-fusão.
    insert into quarantine._allvida_contagens_20260725 (tabela, a_antes, b_antes)
    values (tab, na, nb)
    on conflict (tabela) do nothing;
  end loop;
end $$;

-- Pré-imagem das linhas que MUDAM de dono: sem isto o rollback dependeria de
-- "tudo que hoje é de A nessas tabelas era de B", o que só vale enquanto A não
-- gerar conteúdo próprio.
create table if not exists quarantine._allvida_movidos_20260725 (
  tabela text not null,
  pk     text not null,
  primary key (tabela, pk)
);
insert into quarantine._allvida_movidos_20260725 (tabela, pk)
select 'maestro.activity_submissions', id::text from maestro.activity_submissions
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7'
union all
select 'maestro.instagram_analyses', id::text from maestro.instagram_analyses
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7'
union all
select 'maestro.website_analyses', id::text from maestro.website_analyses
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7'
union all
select 'salus.activity_submissions', id::text from salus.activity_submissions
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7'
union all
select 'salus.activity_submissions_archive', archive_id::text from salus.activity_submissions_archive
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7'
union all
select 'salus.event_enrollments', event_id::text from salus.event_enrollments
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7'
union all
select 'salus.business_profiles', user_id::text from salus.business_profiles
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7'
on conflict (tabela, pk) do nothing;

comment on table quarantine._allvida_maestro_products_20260725 is
  'All Vida 2026-07-25: produtos Maestro das contas 16825461 (stub apagado) e 60c9d109 (PSA 360, movido) antes da fusão. Política: ~30 dias sem erro em prod -> drop definitivo.';
comment on table quarantine._allvida_maestro_subscriptions_20260725 is
  'All Vida 2026-07-25: assinaturas Maestro das duas contas antes da fusão (a de 60c9d109 foi descartada por colidir no unique de assinatura viva). Política: ~30 dias -> drop.';
comment on table quarantine._allvida_maestro_paid_subs_20260725 is
  'All Vida 2026-07-25: paid_subscriptions das duas contas antes da fusão (a de 60c9d109 foi apagada). Política: ~30 dias -> drop.';
comment on table quarantine._allvida_atlas_submissions_20260725 is
  'All Vida 2026-07-25: 20 submissões Atlas de 60c9d109, descartadas na fusão (acesso Atlas revogado em 2026-06-04). Política: ~30 dias -> drop.';
comment on table quarantine._allvida_atlas_business_profiles_20260725 is
  'All Vida 2026-07-25: business_profile Atlas de 60c9d109, descartado na fusão. Política: ~30 dias -> drop.';
comment on table quarantine._allvida_shared_access_20260725 is
  'All Vida 2026-07-25: snapshot jsonb das linhas shared.* (acesso/entitlement/role/empresa/profile) das duas contas antes da fusão. Política: ~30 dias -> drop.';
comment on table quarantine._allvida_contagens_20260725 is
  'All Vida 2026-07-25: contagens por tabela antes da fusão (a_antes/b_antes). Base das verificações de conservação do passo 8 e da conferência de rollback. Política: ~30 dias -> drop.';
comment on table quarantine._allvida_movidos_20260725 is
  'All Vida 2026-07-25: PKs das linhas que trocaram de dono (60c9d109 -> 16825461) na fusão de Maestro e Pulso. Base do rollback. Política: ~30 dias -> drop.';

-- ── 1) Maestro: produto e assinatura (ORDEM OBRIGATÓRIA — ver cabeçalho) ────

-- 1a. O produto de A é um stub vazio e nenhuma submissão aponta pra ele.
delete from maestro.products
 where id = 'cfe7f735-7833-42d3-ba51-a8a75f0090da'
   and user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
   and not exists (
     select 1 from maestro.activity_submissions s
      where s.product_id = 'cfe7f735-7833-42d3-ba51-a8a75f0090da'
   );

-- 1b. Move o PSA 360 para a empresa canônica; trg_products_sync_user_id
--     reescreve user_id para o assinante dela (= A) e aborta se não houver um.
update maestro.products
   set company_id = '4b195981-dbe1-4415-b82a-58855daf5f9e'
 where id = 'ae62e2ee-dd6b-46fa-b90f-0983b20b7286';

-- 1c. Assinatura duplicada de B (A mantém a dela, mesmo plano business).
delete from maestro.subscriptions
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

-- 1d. Só agora: antes disto o CASCADE levaria produto e assinatura junto.
--     Dispara dw_paid_subscriptions_to_entitlements -> remove o entitlement
--     maestro de B.
delete from maestro.paid_subscriptions
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

-- ── 2) Maestro: conteúdo ───────────────────────────────────────────────────
-- 56 submissões; as que apontavam para a empresa duplicada passam à canônica.
-- business_id (66f30b8e, órfão desde a quarentena de maestro.businesses no
-- BRL-295) fica como está: não tem FK e nada o lê.
update maestro.activity_submissions
   set user_id    = '16825461-9177-46c6-aad4-ccdd5fdd4523',
       company_id = case when company_id = '4069d883-73dd-4c33-8d3d-dbd5efd8cc57'
                         then '4b195981-dbe1-4415-b82a-58855daf5f9e'
                         else company_id end
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

update maestro.instagram_analyses      set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
update maestro.website_analyses        set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

-- Hoje com 0 linhas em prod; explícitas para a fusão não depender disso.
update maestro.linkedin_analyses       set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
update maestro.tiktok_analyses         set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
update maestro.google_reviews_analyses set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
update maestro.checkins                set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
update maestro.activity_submissions_archive set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

-- ── 3) Pulso (salus): conteúdo ─────────────────────────────────────────────
-- event_enrollments e business_profiles têm PK = user_id sozinho; A não tem
-- linha em nenhuma das duas, então o move é limpo.
update salus.activity_submissions         set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
update salus.activity_submissions_archive set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
update salus.event_enrollments            set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

-- Tabela legada (não é mais lida nem escrita desde 20/07/2026), migrada junto
-- por consistência; o e-mail já é o correto e passa a bater com o da conta A
-- depois da troca via admin API.
update salus.business_profiles
   set user_id = '16825461-9177-46c6-aad4-ccdd5fdd4523',
       email   = 'diretoria@allvida.com.br'
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

-- ── 4) Acesso ao Pulso na conta A ──────────────────────────────────────────
-- Sem estas linhas o conteúdo chega em A mas ela não abre /pulso.
-- public.grant_product_access() não serve numa migração: exige
-- shared.has_any_role_v2(auth.uid(), ...) e aqui auth.uid() é NULL.
--
-- São os únicos INSERTs de linha nova da migração: diferente dos UPDATE/DELETE
-- acima, não são filtrados por uuid por natureza. O "select ... where exists"
-- mantém a migração no-op em banco sem os dados de prod — com VALUES direto
-- eles violariam a FK product_access_user_id_fkey -> auth.users no reset local.
insert into shared.product_access (user_id, product, granted_at, revoked_at)
select '16825461-9177-46c6-aad4-ccdd5fdd4523', 'salus'::public.product_name, now(), null
 where exists (select 1 from shared.profiles where id = '16825461-9177-46c6-aad4-ccdd5fdd4523')
on conflict (user_id, product) do update
  set revoked_at = null,
      granted_at = coalesce(shared.product_access.granted_at, now());

insert into shared.user_entitlements (user_id, product, plan_id, status, started_at)
select '16825461-9177-46c6-aad4-ccdd5fdd4523', 'salus'::public.product_name,
       'salus:standard', 'active', now()
 where exists (select 1 from shared.profiles where id = '16825461-9177-46c6-aad4-ccdd5fdd4523')
on conflict (user_id, product) do update
  set status     = 'active',
      plan_id    = excluded.plan_id,
      updated_at = now();

insert into shared.user_roles_v2 (user_id, product, role)
select '16825461-9177-46c6-aad4-ccdd5fdd4523', 'salus'::public.product_name,
       'client'::shared.app_role_v2
 where exists (select 1 from shared.profiles where id = '16825461-9177-46c6-aad4-ccdd5fdd4523')
on conflict do nothing;

insert into shared.company_products (company_id, user_id, product)
select '4b195981-dbe1-4415-b82a-58855daf5f9e',
       '16825461-9177-46c6-aad4-ccdd5fdd4523', 'salus'::public.product_name
 where exists (select 1 from shared.profiles  where id = '16825461-9177-46c6-aad4-ccdd5fdd4523')
   and exists (select 1 from shared.companies where id = '4b195981-dbe1-4415-b82a-58855daf5f9e')
on conflict do nothing;

-- ── 5) Desativa a conta B (linhas preservadas para rollback) ───────────────
update shared.product_access    set revoked_at = now()
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7' and revoked_at is null;
update shared.user_entitlements set status = 'revoked', updated_at = now()
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7' and status = 'active';
update shared.profiles          set is_active = false
 where id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

-- ── 6) Descarte do Atlas (já em quarentena no passo 0) ─────────────────────
delete from atlas.activity_submissions
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
delete from atlas.business_profiles
 where user_id = '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';

-- ── 7) Limpeza da empresa órfã d0dffcd7 ────────────────────────────────────
-- Criada pelo import de 2026-07-14, sem CNPJ, 0 membros, 0 profiles, 0
-- engagements. Referenciada só por maestro.products (o stub apagado em 1a),
-- shared.company_products e shared.company_entitlements — todos removidos aqui.
delete from shared.company_products
 where company_id = 'd0dffcd7-5c27-4999-8b26-1f8705b80365';
delete from shared.company_entitlements
 where company_id = 'd0dffcd7-5c27-4999-8b26-1f8705b80365';

do $$
declare
  fk        record;
  restantes bigint;
  total     bigint := 0;
begin
  if not exists (select 1 from shared.companies where id = 'd0dffcd7-5c27-4999-8b26-1f8705b80365') then
    return;
  end if;

  -- Varre TODAS as FKs que apontam para shared.companies. Diferente do BRL-332
  -- isto NÃO aborta a transação: a limpeza é cosmética e não pode derrubar a
  -- fusão se um vínculo novo tiver surgido desde o levantamento.
  for fk in
    select distinct tc.table_schema as s, tc.table_name as t, kcu.column_name as c
      from information_schema.table_constraints tc
      join information_schema.key_column_usage kcu
        on tc.constraint_name = kcu.constraint_name
       and tc.constraint_schema = kcu.constraint_schema
      join information_schema.constraint_column_usage ccu
        on tc.constraint_name = ccu.constraint_name
       and tc.constraint_schema = ccu.constraint_schema
     where tc.constraint_type = 'FOREIGN KEY'
       and ccu.table_schema = 'shared' and ccu.table_name = 'companies'
  loop
    execute format('select count(*) from %I.%I where %I = %L',
                   fk.s, fk.t, fk.c, 'd0dffcd7-5c27-4999-8b26-1f8705b80365')
       into restantes;
    total := total + restantes;
  end loop;

  if total = 0 then
    delete from shared.companies where id = 'd0dffcd7-5c27-4999-8b26-1f8705b80365';
    raise notice 'All Vida: empresa órfã d0dffcd7 removida.';
  else
    raise notice 'All Vida: empresa d0dffcd7 mantida — % referência(s) remanescente(s).', total;
  end if;
end $$;

-- ── 8) Verificação: aborta em vez de deixar dado órfão ─────────────────────
do $$
declare
  v_a  constant uuid := '16825461-9177-46c6-aad4-ccdd5fdd4523';
  v_b  constant uuid := '60c9d109-f65c-4a2f-ab91-18e0ba5254e7';
  col  record;
  cnt  record;
  n    bigint;
  sobra bigint := 0;
begin
  if not exists (select 1 from shared.profiles where id = v_a) then
    raise notice 'All Vida: contas ausentes — banco sem os dados de prod, verificação pulada.';
    return;
  end if;

  -- 8a. Nenhuma coluna uuid de maestro/salus/atlas pode citar B.
  for col in
    select c.table_schema as s, c.table_name as t, c.column_name as c
      from information_schema.columns c
      join information_schema.tables tb
        on tb.table_schema = c.table_schema and tb.table_name = c.table_name
       and tb.table_type = 'BASE TABLE'
     where c.table_schema in ('maestro','salus','atlas')
       and c.data_type = 'uuid'
  loop
    execute format('select count(*) from %I.%I where %I = %L', col.s, col.t, col.c, v_b) into n;
    if n > 0 then
      raise exception 'All Vida: % linha(s) de 60c9d109 remanescente(s) em %.%.% — fusão abortada',
        n, col.s, col.t, col.c;
    end if;
  end loop;

  -- 8b. A é dona de exatamente um produto Maestro, e é o assinante da canônica.
  select count(*) into n from maestro.products where user_id = v_a;
  if n <> 1 then
    raise exception 'All Vida: conta A ficou com % produto(s) Maestro (esperado 1)', n;
  end if;
  if maestro.company_subscriber_id('4b195981-dbe1-4415-b82a-58855daf5f9e') is distinct from v_a then
    raise exception 'All Vida: assinante Maestro da empresa canônica não é a conta A';
  end if;
  if not exists (
    select 1 from maestro.products
     where id = 'ae62e2ee-dd6b-46fa-b90f-0983b20b7286'
       and user_id = v_a
       and company_id = '4b195981-dbe1-4415-b82a-58855daf5f9e'
  ) then
    raise exception 'All Vida: o produto PSA 360 não chegou na conta A / empresa canônica';
  end if;

  -- 8c. Conservação: nada se perdeu nem se duplicou no caminho. Compara contra
  --     as contagens capturadas no passo 0, não contra números fixos — a cliente
  --     continua produzindo atividades entre o levantamento e o deploy.
  for cnt in select tabela, a_antes, b_antes from quarantine._allvida_contagens_20260725 loop
    execute format('select count(*) from %s where user_id = %L', cnt.tabela, v_a) into n;
    if n <> cnt.a_antes + cnt.b_antes then
      raise exception
        'All Vida: % ficou com % linha(s) na conta A; esperado % (= % que já eram de A + % vindas de B)',
        cnt.tabela, n, cnt.a_antes + cnt.b_antes, cnt.a_antes, cnt.b_antes;
    end if;
  end loop;

  -- 8d. A enxerga o Pulso, e o vínculo comercial do CORE seguiu intacto.
  if not exists (
    select 1 from shared.product_access
     where user_id = v_a and product = 'salus' and revoked_at is null
  ) then
    raise exception 'All Vida: conta A sem acesso ativo ao Pulso';
  end if;
  if not exists (
    select 1 from shared.user_roles_v2
     where user_id = v_a and product = 'salus' and role = 'client'
  ) then
    raise exception 'All Vida: conta A sem role client no Pulso';
  end if;
  if not exists (
    select 1 from core.engagements
     where id = '08d71f42-a22b-40f1-831e-ef4ab178c719' and owner_user_id = v_a
  ) then
    raise exception 'All Vida: o engagement CORE deixou de pertencer à conta A';
  end if;

  -- 8e. B só pode sobrar em shared.* (desativada) e quarantine.*.
  select count(*) into sobra from shared.product_access
   where user_id = v_b and revoked_at is null;
  if sobra > 0 then
    raise exception 'All Vida: conta B ainda tem % acesso(s) ativo(s)', sobra;
  end if;

  raise notice 'All Vida: fusão concluída. Maestro + Pulso agora na conta 16825461. Falta a troca de e-mail via update-user-email (ver cabeçalho).';
end $$;

commit;
