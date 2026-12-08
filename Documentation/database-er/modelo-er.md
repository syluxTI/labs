# Modelo Entidade-Relacionamento do Supabase

Documento gerado em 14 de outubro de 2026 a partir do banco PostgreSQL local da stack Supabase `blrufsaciiefiujeeifn`.

**Migrations aplicadas:** 20261009120000  
**Escopo:** 10 schemas expostos pela API, 183 tabelas e 291 chaves estrangeiras.  
**Fonte:** catálogo PostgreSQL da instância local; não representa uma consulta à produção.

## Visão geral

Os diagramas abaixo mostram as relações declaradas por chaves estrangeiras dentro de cada schema. Referências entre schemas estão listadas após os diagramas. O catálogo ao final registra todos os atributos, tipos, nulabilidade, defaults e papéis de chave encontrados no banco.

## Diagrama: schema public

```mermaid
erDiagram
  entity "public.chat_ai_suggestions" as public__chat_ai_suggestions {
    uuid id PK
    uuid company_id FK
    uuid trigger_message_id FK
    uuid recommended_consultant_id FK
    uuid dismissed_by FK
  }
  entity "public.chat_message_reads" as public__chat_message_reads {
    uuid message_id PK,FK
    uuid user_id PK,FK
  }
  entity "public.chat_messages" as public__chat_messages {
    uuid id PK
    uuid company_id FK
    uuid reply_to_id FK
  }
  entity "public.chat_participants" as public__chat_participants {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
    uuid added_by FK
  }
  entity "public.client_invites" as public__client_invites {
    uuid id PK
    uuid sent_by FK
  }
  entity "public.clint_forwarded_deals" as public__clint_forwarded_deals {
    text deal_id PK
  }
  entity "public.clint_sync_state" as public__clint_sync_state {
    boolean id PK
  }
  entity "public.company_contacts" as public__company_contacts {
    uuid id PK
    uuid company_id FK
  }
  entity "public.company_notes" as public__company_notes {
    uuid id PK
    uuid company_id FK
  }
  entity "public.company_tasks" as public__company_tasks {
    uuid id PK
    uuid company_id FK
  }
  entity "public.company_team_members" as public__company_team_members {
    uuid id PK
    uuid company_id FK
  }
  entity "public.company_timeline_events" as public__company_timeline_events {
    uuid id PK
    uuid company_id FK
  }
  entity "public.consultant_holiday_overrides" as public__consultant_holiday_overrides {
    uuid id PK
    uuid consultant_id FK
    uuid created_by FK
  }
  entity "public.consulting_sessions" as public__consulting_sessions {
    uuid id PK
    uuid company_id FK
    uuid scheduled_by FK
    uuid consultant_id FK
    uuid nps_unlocked_by FK
    uuid ata_approved_by FK
  }
  entity "public.email_events" as public__email_events {
    uuid id PK
  }
  entity "public.event_consultation_bookings" as public__event_consultation_bookings {
    uuid id PK
    date event_date FK
  }
  entity "public.event_consultation_days" as public__event_consultation_days {
    uuid id PK
  }
  entity "public.gsengage_sync_state" as public__gsengage_sync_state {
    boolean id PK
  }
  entity "public.gsengage_synced_leads" as public__gsengage_synced_leads {
    text clint_deal_id PK
  }
  entity "public.gsengage_webhook_deliveries" as public__gsengage_webhook_deliveries {
    text delivery_id PK
  }
  entity "public.products" as public__products {
    uuid id PK
  }
  entity "public.staff_profiles" as public__staff_profiles {
    uuid id PK,FK
  }
  entity "public.turing_events" as public__turing_events {
    uuid id PK
    uuid created_by FK
  }
  entity "public.turing_messages" as public__turing_messages {
    uuid id PK
    uuid participant_id FK
  }
  entity "public.turing_participant_state" as public__turing_participant_state {
    uuid participant_id PK,FK
  }
  entity "public.turing_participants" as public__turing_participants {
    uuid id PK
    uuid event_id FK
    uuid client_user_id FK
    uuid persona_id FK
    uuid routed_human_user_id FK
  }
  entity "public.turing_personas" as public__turing_personas {
    uuid id PK
    uuid event_id FK
    uuid human_user_id FK
  }
  entity "public.turing_tts_quota" as public__turing_tts_quota {
    timestamp_with_time_zone window_start PK
  }
  entity "public.whatsapp_instances" as public__whatsapp_instances {
    uuid id PK
  }
  public__chat_messages ||--o{ public__chat_ai_suggestions : "trigger_message_id -> id"
  public__chat_messages ||--o{ public__chat_message_reads : "message_id -> id"
  public__chat_messages |o--o{ public__chat_messages : "reply_to_id -> id"
  public__event_consultation_days ||--o{ public__event_consultation_bookings : "event_date -> event_date"
  public__turing_participants ||--o{ public__turing_messages : "participant_id -> id"
  public__turing_participants ||--o| public__turing_participant_state : "participant_id -> id"
  public__turing_events ||--o{ public__turing_participants : "event_id -> id"
  public__turing_personas ||--o{ public__turing_participants : "persona_id -> id"
  public__turing_events ||--o{ public__turing_personas : "event_id -> id"
```

## Diagrama: schema shared

```mermaid
erDiagram
  entity "shared.checkout_coupons" as shared__checkout_coupons {
    uuid id PK
    uuid offer_id FK
  }
  entity "shared.checkout_offers" as shared__checkout_offers {
    uuid id PK
    text plan_id FK
    text bundle_id FK
  }
  entity "shared.companies" as shared__companies {
    uuid id PK
  }
  entity "shared.company_entitlements" as shared__company_entitlements {
    uuid id PK
    uuid company_id FK
    text plan_id FK
  }
  entity "shared.consultant_blocked_times" as shared__consultant_blocked_times {
    uuid id PK
    uuid consultant_id FK
    uuid created_by FK
  }
  entity "shared.consultant_specialties" as shared__consultant_specialties {
    uuid user_id PK,FK
    text specialty PK,FK
  }
  entity "shared.email_change_requests" as shared__email_change_requests {
    uuid id PK
    uuid user_id FK
  }
  entity "shared.glossario_termos" as shared__glossario_termos {
    uuid id PK
  }
  entity "shared.pagarme_webhook_deliveries" as shared__pagarme_webhook_deliveries {
    text id PK
  }
  entity "shared.payment_orders" as shared__payment_orders {
    uuid id PK
    uuid offer_id FK
    uuid granted_user_id FK
    uuid granted_company_id FK
    uuid coupon_id FK
  }
  entity "shared.product_bundle_items" as shared__product_bundle_items {
    text bundle_id PK,FK
    product_name product PK
    text plan_id FK
  }
  entity "shared.product_bundles" as shared__product_bundles {
    text id PK
  }
  entity "shared.product_plans" as shared__product_plans {
    text id PK
  }
  entity "shared.product_visibility" as shared__product_visibility {
    text product_name PK
    uuid updated_by FK
  }
  entity "shared.profiles" as shared__profiles {
    uuid id PK,FK
  }
  entity "shared.specialties" as shared__specialties {
    text slug PK
  }
  entity "shared.specialty_pillars" as shared__specialty_pillars {
    text specialty_slug PK,FK
    text pilar PK
  }
  entity "shared.user_roles_v2" as shared__user_roles_v2 {
    uuid user_id PK,FK
    product_name product PK
    shared_app_role_v2 role PK
  }
  entity "shared.users_companies" as shared__users_companies {
    uuid company_id PK,FK
    uuid user_id PK,FK
    uuid granted_by FK
  }
  shared__checkout_offers ||--o{ shared__checkout_coupons : "offer_id -> id"
  shared__product_bundles |o--o{ shared__checkout_offers : "bundle_id -> id"
  shared__product_plans |o--o{ shared__checkout_offers : "plan_id -> id"
  shared__companies ||--o{ shared__company_entitlements : "company_id -> id"
  shared__product_plans ||--o{ shared__company_entitlements : "plan_id -> id"
  shared__specialties ||--o{ shared__consultant_specialties : "specialty -> slug"
  shared__checkout_coupons |o--o{ shared__payment_orders : "coupon_id -> id"
  shared__companies |o--o{ shared__payment_orders : "granted_company_id -> id"
  shared__checkout_offers ||--o{ shared__payment_orders : "offer_id -> id"
  shared__product_bundles ||--o{ shared__product_bundle_items : "bundle_id -> id"
  shared__product_plans ||--o{ shared__product_bundle_items : "plan_id -> id"
  shared__specialties ||--o{ shared__specialty_pillars : "specialty_slug -> slug"
  shared__companies ||--o{ shared__users_companies : "company_id -> id"
```

## Diagrama: schema maestro

```mermaid
erDiagram
  entity "maestro.activity_definitions" as maestro__activity_definitions {
    text activity_key PK
  }
  entity "maestro.activity_submissions" as maestro__activity_submissions {
    uuid id PK
    uuid user_id FK
    uuid product_id FK
  }
  entity "maestro.activity_submissions_archive" as maestro__activity_submissions_archive {
    uuid archive_id PK
  }
  entity "maestro.checkins" as maestro__checkins {
    uuid id PK
    uuid user_id FK
  }
  entity "maestro.enrollment_events" as maestro__enrollment_events {
    uuid id PK
    uuid created_by FK
  }
  entity "maestro.event_config" as maestro__event_config {
    uuid id PK
  }
  entity "maestro.event_enrollments" as maestro__event_enrollments {
    uuid user_id PK,FK
    uuid event_id FK
  }
  entity "maestro.google_reviews_analyses" as maestro__google_reviews_analyses {
    uuid id PK
    uuid user_id FK
  }
  entity "maestro.instagram_analyses" as maestro__instagram_analyses {
    uuid id PK
    uuid user_id FK
  }
  entity "maestro.linkedin_analyses" as maestro__linkedin_analyses {
    uuid id PK
    uuid user_id FK
  }
  entity "maestro.paid_subscriptions" as maestro__paid_subscriptions {
    uuid user_id PK,FK
    uuid granted_by FK
  }
  entity "maestro.plans" as maestro__plans {
    uuid id PK
  }
  entity "maestro.products" as maestro__products {
    uuid id PK
    uuid user_id FK
    uuid company_id FK
  }
  entity "maestro.program_state" as maestro__program_state {
    uuid id PK
    uuid updated_by FK
  }
  entity "maestro.saved_venues" as maestro__saved_venues {
    uuid id PK
  }
  entity "maestro.subscriptions" as maestro__subscriptions {
    uuid id PK
    uuid user_id FK
    uuid plan_id FK
    uuid granted_by FK
  }
  entity "maestro.tiktok_analyses" as maestro__tiktok_analyses {
    uuid id PK
    uuid user_id FK
  }
  entity "maestro.website_analyses" as maestro__website_analyses {
    uuid id PK
    uuid user_id FK
  }
  maestro__products |o--o{ maestro__activity_submissions : "product_id -> id"
  maestro__enrollment_events ||--o{ maestro__event_enrollments : "event_id -> id"
  maestro__paid_subscriptions ||--o{ maestro__products : "user_id -> user_id"
  maestro__plans ||--o{ maestro__subscriptions : "plan_id -> id"
  maestro__paid_subscriptions ||--o{ maestro__subscriptions : "user_id -> user_id"
```

## Diagrama: schema core

```mermaid
erDiagram
  entity "core.artifacts" as core__artifacts {
    uuid id PK
    uuid cycle_id FK
    uuid signed_by FK
    uuid created_by FK
    uuid source_meeting_id FK
  }
  entity "core.booking_tokens" as core__booking_tokens {
    uuid id PK
    uuid leader_contact_id FK
    uuid engagement_id FK
    uuid cycle_id FK
    uuid host_user_id FK
    uuid consumed_meeting_id FK
  }
  entity "core.cs_pool" as core__cs_pool {
    uuid user_id PK,FK
  }
  entity "core.cycles" as core__cycles {
    uuid id PK
    uuid engagement_id FK
    uuid consultant_user_id FK
    uuid cs_user_id FK
    uuid execucao_concluida_by FK
  }
  entity "core.diagnostico_pool" as core__diagnostico_pool {
    uuid user_id PK,FK
  }
  entity "core.engagement_participants" as core__engagement_participants {
    uuid id PK
    uuid engagement_id FK
    uuid user_id FK
  }
  entity "core.engagements" as core__engagements {
    uuid id PK
    uuid company_id FK
    uuid owner_user_id FK
    uuid cs_user_id FK
  }
  entity "core.kpi_measurements" as core__kpi_measurements {
    uuid id PK
    uuid cycle_id FK
    uuid measured_by FK
  }
  entity "core.leader_contacts" as core__leader_contacts {
    uuid id PK
    uuid engagement_id FK
    uuid promoted_participant_id FK
    uuid added_by FK
  }
  entity "core.matriz_decisao" as core__matriz_decisao {
    uuid cycle_id PK,FK
  }
  entity "core.meetings" as core__meetings {
    uuid id PK
    uuid cycle_id FK
    uuid engagement_id FK
    uuid participant_user_id FK
    uuid consultant_user_id FK
    uuid scheduled_by FK
    uuid leader_contact_id FK
  }
  entity "core.nps_responses" as core__nps_responses {
    uuid id PK
    uuid cycle_id FK
    uuid respondent_user_id FK
  }
  entity "core.onboarding_documents" as core__onboarding_documents {
    uuid id PK
    uuid engagement_id FK
    uuid cycle_id FK
    uuid uploaded_by FK
    uuid approved_by FK
  }
  entity "core.perfil_ideal_area_views" as core__perfil_ideal_area_views {
    uuid id PK
    uuid cycle_id FK
    uuid viewer_user_id FK
  }
  entity "core.plan_action_evidence_rejections" as core__plan_action_evidence_rejections {
    uuid id PK
    uuid progress_id FK
    uuid cycle_id FK
  }
  entity "core.plan_action_progress" as core__plan_action_progress {
    uuid id PK
    uuid cycle_id FK
  }
  entity "core.subcriterio_scores" as core__subcriterio_scores {
    uuid id PK
    uuid cycle_id FK
  }
  core__cycles ||--o{ core__artifacts : "cycle_id -> id"
  core__meetings |o--o{ core__artifacts : "source_meeting_id -> id"
  core__meetings |o--o{ core__booking_tokens : "consumed_meeting_id -> id"
  core__cycles ||--o{ core__booking_tokens : "cycle_id -> id"
  core__engagements ||--o{ core__booking_tokens : "engagement_id -> id"
  core__leader_contacts ||--o{ core__booking_tokens : "leader_contact_id -> id"
  core__engagements ||--o{ core__cycles : "engagement_id -> id"
  core__engagements ||--o{ core__engagement_participants : "engagement_id -> id"
  core__cycles ||--o{ core__kpi_measurements : "cycle_id -> id"
  core__engagements ||--o{ core__leader_contacts : "engagement_id -> id"
  core__engagement_participants |o--o{ core__leader_contacts : "promoted_participant_id -> id"
  core__cycles ||--o| core__matriz_decisao : "cycle_id -> id"
  core__cycles ||--o{ core__meetings : "cycle_id -> id"
  core__engagements ||--o{ core__meetings : "engagement_id -> id"
  core__leader_contacts |o--o{ core__meetings : "leader_contact_id -> id"
  core__cycles ||--o{ core__nps_responses : "cycle_id -> id"
  core__cycles |o--o{ core__onboarding_documents : "cycle_id -> id"
  core__engagements ||--o{ core__onboarding_documents : "engagement_id -> id"
  core__cycles ||--o{ core__perfil_ideal_area_views : "cycle_id -> id"
  core__cycles ||--o{ core__plan_action_evidence_rejections : "cycle_id -> id"
  core__plan_action_progress ||--o{ core__plan_action_evidence_rejections : "progress_id -> id"
  core__cycles ||--o{ core__plan_action_progress : "cycle_id -> id"
  core__cycles ||--o{ core__subcriterio_scores : "cycle_id -> id"
```

## Diagrama: schema leads

```mermaid
erDiagram
  entity "leads.leads" as leads__leads {
    uuid id PK
  }
  entity "leads.mini_quiz_profile" as leads__mini_quiz_profile {
    uuid lead_id PK,FK
  }
  entity "leads.mini_quiz_progress" as leads__mini_quiz_progress {
    uuid lead_id PK,FK
  }
  entity "leads.mini_quiz_submissions" as leads__mini_quiz_submissions {
    uuid id PK
    uuid lead_id FK
  }
  entity "leads.turbo_funnel" as leads__turbo_funnel {
    text phone PK
  }
  entity "leads.whatsapp_blast" as leads__whatsapp_blast {
    uuid id PK
  }
  leads__leads ||--o| leads__mini_quiz_profile : "lead_id -> id"
  leads__leads ||--o| leads__mini_quiz_progress : "lead_id -> id"
  leads__leads |o--o{ leads__mini_quiz_submissions : "lead_id -> id"
```

## Diagrama: schema match

```mermaid
erDiagram
  entity "match.banners" as match__banners {
    uuid id PK
    uuid created_by FK
  }
  entity "match.branding" as match__branding {
    boolean id PK
    uuid updated_by FK
  }
  entity "match.company_recommendations" as match__company_recommendations {
    uuid id PK
    uuid from_company_id FK
    uuid to_company_id FK
    uuid created_by FK
  }
  entity "match.deals" as match__deals {
    uuid id PK
    uuid from_company_id FK
    uuid to_company_id FK
    uuid interest_id FK
    uuid listing_id FK
    uuid confirmed_by FK
  }
  entity "match.discounts" as match__discounts {
    uuid id PK
    uuid owner_company_id FK
  }
  entity "match.dm_messages" as match__dm_messages {
    uuid id PK
    uuid thread_id FK
    uuid sender_company_id FK
    uuid sender_user_id FK
  }
  entity "match.dm_threads" as match__dm_threads {
    uuid id PK
    uuid company_a_id FK
    uuid company_b_id FK
  }
  entity "match.featured_companies" as match__featured_companies {
    uuid id PK
    uuid company_id FK
    uuid created_by FK
  }
  entity "match.industries" as match__industries {
    uuid id PK
    uuid created_by FK
  }
  entity "match.interests" as match__interests {
    uuid id PK
    uuid from_company_id FK
    uuid to_company_id FK
    uuid from_user_id FK
    uuid listing_id FK
    uuid deal_updated_by FK
  }
  entity "match.notification_templates" as match__notification_templates {
    uuid id PK
    uuid updated_by FK
  }
  entity "match.product_images" as match__product_images {
    uuid id PK
    uuid product_id FK
  }
  entity "match.profile_products" as match__profile_products {
    uuid id PK
    uuid profile_id FK
  }
  entity "match.profile_tags" as match__profile_tags {
    uuid profile_id PK,FK
    uuid tag_id PK,FK
  }
  entity "match.profile_views" as match__profile_views {
    uuid id PK
    uuid profile_id FK
    uuid viewer_user_id FK
    uuid viewer_company_id FK
  }
  entity "match.profiles" as match__profiles {
    uuid id PK
    uuid company_id FK
    uuid last_edited_by FK
    uuid industry_id FK
    uuid referred_by_user_id FK
  }
  entity "match.referrals" as match__referrals {
    uuid id PK
    uuid referrer_user_id FK
    uuid invited_user_id FK
  }
  entity "match.tags" as match__tags {
    uuid id PK
    uuid created_by FK
  }
  entity "match.team" as match__team {
    uuid user_id PK,FK
    uuid granted_by FK
  }
  match__interests |o--o{ match__deals : "interest_id -> id"
  match__profile_products |o--o{ match__deals : "listing_id -> id"
  match__dm_threads ||--o{ match__dm_messages : "thread_id -> id"
  match__profile_products |o--o{ match__interests : "listing_id -> id"
  match__profile_products ||--o{ match__product_images : "product_id -> id"
  match__profiles ||--o{ match__profile_products : "profile_id -> id"
  match__profiles ||--o{ match__profile_tags : "profile_id -> id"
  match__tags ||--o{ match__profile_tags : "tag_id -> id"
  match__profiles ||--o{ match__profile_views : "profile_id -> id"
  match__industries |o--o{ match__profiles : "industry_id -> id"
```

## Diagrama: schema atlas

```mermaid
erDiagram
  entity "atlas.activity_definitions" as atlas__activity_definitions {
    text activity_key PK
  }
  entity "atlas.activity_submissions" as atlas__activity_submissions {
    uuid id PK
    uuid user_id FK
    text activity_key FK
  }
  entity "atlas.activity_submissions_archive" as atlas__activity_submissions_archive {
    uuid archive_id PK
  }
  entity "atlas.business_profiles" as atlas__business_profiles {
    uuid user_id PK,FK
  }
  entity "atlas.enrollment_events" as atlas__enrollment_events {
    uuid id PK
    uuid created_by FK
  }
  entity "atlas.event_enrollments" as atlas__event_enrollments {
    uuid user_id PK,FK
    uuid event_id FK
  }
  entity "atlas.program_state" as atlas__program_state {
    uuid id PK
    uuid updated_by FK
  }
  atlas__activity_definitions ||--o{ atlas__activity_submissions : "activity_key -> activity_key"
  atlas__enrollment_events ||--o{ atlas__event_enrollments : "event_id -> id"
```

## Diagrama: schema salus

```mermaid
erDiagram
  entity "salus.activity_definitions" as salus__activity_definitions {
    text activity_key PK
  }
  entity "salus.activity_submissions" as salus__activity_submissions {
    uuid id PK
    uuid user_id FK
    text activity_key FK
  }
  entity "salus.activity_submissions_archive" as salus__activity_submissions_archive {
    uuid archive_id PK
  }
  entity "salus.business_profiles" as salus__business_profiles {
    uuid user_id PK,FK
  }
  entity "salus.enrollment_events" as salus__enrollment_events {
    uuid id PK
    uuid created_by FK
  }
  entity "salus.event_enrollments" as salus__event_enrollments {
    uuid user_id PK,FK
    uuid event_id FK
  }
  entity "salus.program_state" as salus__program_state {
    uuid id PK
    uuid updated_by FK
  }
  salus__activity_definitions ||--o{ salus__activity_submissions : "activity_key -> activity_key"
  salus__enrollment_events ||--o{ salus__event_enrollments : "event_id -> id"
```

## Diagrama: schema vanguard

```mermaid
erDiagram
  entity "vanguard.brand_audit_sessions" as vanguard__brand_audit_sessions {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
  }
  entity "vanguard.company_data" as vanguard__company_data {
    uuid company_id PK,FK
  }
  entity "vanguard.contacts_intake_pending" as vanguard__contacts_intake_pending {
    uuid id PK
    uuid reviewed_by FK
    uuid conversion_company_id FK
    uuid conversion_contact_id FK
  }
  entity "vanguard.cs_cronograma_event_attendees" as vanguard__cs_cronograma_event_attendees {
    uuid id PK
    uuid event_id FK
    uuid consultant_id FK
    uuid added_by FK
  }
  entity "vanguard.cs_cronograma_events" as vanguard__cs_cronograma_events {
    uuid id PK
    uuid owner_id FK
  }
  entity "vanguard.cs_notification_state" as vanguard__cs_notification_state {
    uuid user_id PK,FK
    text product PK
  }
  entity "vanguard.diagnostic_answers" as vanguard__diagnostic_answers {
    uuid id PK
    uuid session_id FK
    uuid question_id FK
  }
  entity "vanguard.diagnostic_block_scores" as vanguard__diagnostic_block_scores {
    uuid id PK
    uuid session_id FK
    uuid block_id FK
  }
  entity "vanguard.diagnostic_blocks" as vanguard__diagnostic_blocks {
    uuid id PK
    uuid diagnostic_id FK
  }
  entity "vanguard.diagnostic_questions" as vanguard__diagnostic_questions {
    uuid id PK
    uuid block_id FK
  }
  entity "vanguard.diagnostic_sessions" as vanguard__diagnostic_sessions {
    uuid id PK
    uuid company_id FK
    uuid diagnostic_id FK
    uuid respondent_id FK
    uuid current_block_id FK
    uuid reviewed_by FK
  }
  entity "vanguard.diagnostic_templates" as vanguard__diagnostic_templates {
    uuid id PK
  }
  entity "vanguard.health_score_events" as vanguard__health_score_events {
    uuid id PK
    uuid company_id FK
  }
  entity "vanguard.kr_evidence_feedback" as vanguard__kr_evidence_feedback {
    uuid id PK
    uuid review_id FK
    uuid company_id FK
    uuid consulting_session_id FK
    uuid created_by FK
  }
  entity "vanguard.kr_evidence_rejections" as vanguard__kr_evidence_rejections {
    uuid id PK
    uuid review_id FK
  }
  entity "vanguard.kr_evidence_review" as vanguard__kr_evidence_review {
    uuid id PK
    uuid company_id FK
    uuid consulting_session_id FK
    uuid evidence_reviewed_by FK
  }
  entity "vanguard.monitoria_presencas" as vanguard__monitoria_presencas {
    uuid id PK
    uuid monitoria_id FK
    uuid user_id FK
  }
  entity "vanguard.monitorias" as vanguard__monitorias {
    uuid id PK
    uuid apresentador_id FK
  }
  entity "vanguard.nps_questions" as vanguard__nps_questions {
    uuid id PK
  }
  entity "vanguard.nps_surveys" as vanguard__nps_surveys {
    uuid id PK
    uuid company_id FK
    uuid user_id FK
    uuid consultant_id FK
    uuid diagnostic_session_id FK
    uuid monitoria_id FK
    uuid consulting_session_id FK
  }
  entity "vanguard.report_diffs" as vanguard__report_diffs {
    uuid id PK
    uuid session_id FK
  }
  entity "vanguard.trilha_aula_comments" as vanguard__trilha_aula_comments {
    uuid id PK
    uuid aula_id FK
    uuid user_id FK
  }
  entity "vanguard.trilha_aula_completions" as vanguard__trilha_aula_completions {
    uuid id PK
    uuid aula_id FK
    uuid user_id FK
  }
  entity "vanguard.trilha_aula_likes" as vanguard__trilha_aula_likes {
    uuid id PK
    uuid aula_id FK
    uuid user_id FK
  }
  entity "vanguard.trilha_aula_ratings" as vanguard__trilha_aula_ratings {
    uuid id PK
    uuid aula_id FK
    uuid user_id FK
  }
  entity "vanguard.trilha_aula_video_progress" as vanguard__trilha_aula_video_progress {
    uuid id PK
    uuid aula_id FK
    uuid user_id FK
  }
  entity "vanguard.trilha_aulas" as vanguard__trilha_aulas {
    uuid id PK
    uuid module_id FK
  }
  entity "vanguard.trilha_materiais" as vanguard__trilha_materiais {
    uuid id PK
    uuid modulo_id FK
    uuid aula_id FK
  }
  entity "vanguard.trilha_modulos" as vanguard__trilha_modulos {
    uuid id PK
  }
  entity "vanguard.trilhas_questions" as vanguard__trilhas_questions {
    uuid id PK
    uuid aula_id FK
  }
  entity "vanguard.trilhas_responses" as vanguard__trilhas_responses {
    uuid id PK
    uuid question_id FK
    uuid user_id FK
  }
  entity "vanguard.trilhas_responses_archive" as vanguard__trilhas_responses_archive {
    uuid archive_id PK
  }
  entity "vanguard.user_onboarding" as vanguard__user_onboarding {
    uuid id PK
  }
  vanguard__cs_cronograma_events ||--o{ vanguard__cs_cronograma_event_attendees : "event_id -> id"
  vanguard__diagnostic_questions ||--o{ vanguard__diagnostic_answers : "question_id -> id"
  vanguard__diagnostic_sessions ||--o{ vanguard__diagnostic_answers : "session_id -> id"
  vanguard__diagnostic_blocks ||--o{ vanguard__diagnostic_block_scores : "block_id -> id"
  vanguard__diagnostic_sessions ||--o{ vanguard__diagnostic_block_scores : "session_id -> id"
  vanguard__diagnostic_templates ||--o{ vanguard__diagnostic_blocks : "diagnostic_id -> id"
  vanguard__diagnostic_blocks ||--o{ vanguard__diagnostic_questions : "block_id -> id"
  vanguard__diagnostic_blocks |o--o{ vanguard__diagnostic_sessions : "current_block_id -> id"
  vanguard__diagnostic_templates ||--o{ vanguard__diagnostic_sessions : "diagnostic_id -> id"
  vanguard__kr_evidence_review |o--o{ vanguard__kr_evidence_feedback : "review_id -> id"
  vanguard__kr_evidence_review ||--o{ vanguard__kr_evidence_rejections : "review_id -> id"
  vanguard__monitorias ||--o{ vanguard__monitoria_presencas : "monitoria_id -> id"
  vanguard__diagnostic_sessions |o--o{ vanguard__nps_surveys : "diagnostic_session_id -> id"
  vanguard__monitorias |o--o{ vanguard__nps_surveys : "monitoria_id -> id"
  vanguard__trilha_aulas ||--o{ vanguard__trilha_aula_comments : "aula_id -> id"
  vanguard__trilha_aulas ||--o{ vanguard__trilha_aula_completions : "aula_id -> id"
  vanguard__trilha_aulas ||--o{ vanguard__trilha_aula_likes : "aula_id -> id"
  vanguard__trilha_aulas ||--o{ vanguard__trilha_aula_ratings : "aula_id -> id"
  vanguard__trilha_aulas ||--o{ vanguard__trilha_aula_video_progress : "aula_id -> id"
  vanguard__trilha_modulos ||--o{ vanguard__trilha_aulas : "module_id -> id"
  vanguard__trilha_aulas |o--o{ vanguard__trilha_materiais : "aula_id -> id"
  vanguard__trilha_modulos ||--o{ vanguard__trilha_materiais : "modulo_id -> id"
  vanguard__trilha_aulas ||--o{ vanguard__trilhas_questions : "aula_id -> id"
  vanguard__trilhas_questions ||--o{ vanguard__trilhas_responses : "question_id -> id"
```

## Diagrama: schema academia

```mermaid
erDiagram
  entity "academia.acessos_diarios" as academia__acessos_diarios {
    uuid matricula_id PK,FK
    date dia PK
  }
  entity "academia.atividade_log" as academia__atividade_log {
    bigint id PK
    uuid matricula_id FK
  }
  entity "academia.aula_completions" as academia__aula_completions {
    uuid id PK
    uuid aula_id FK
    uuid matricula_id FK
  }
  entity "academia.aula_video_progress" as academia__aula_video_progress {
    uuid id PK
    uuid aula_id FK
    uuid matricula_id FK
  }
  entity "academia.aulas" as academia__aulas {
    uuid id PK
    uuid modulo_id FK
    uuid created_by FK
  }
  entity "academia.avaliacoes" as academia__avaliacoes {
    uuid id PK
    uuid modulo_id FK
    uuid aula_id FK
    uuid created_by FK
    uuid disciplina_id FK
  }
  entity "academia.boas_vindas_passos" as academia__boas_vindas_passos {
    uuid id PK
    uuid created_by FK
  }
  entity "academia.boas_vindas_progresso" as academia__boas_vindas_progresso {
    uuid id PK
    uuid passo_id FK
    uuid matricula_id FK
  }
  entity "academia.certificado_modelo" as academia__certificado_modelo {
    boolean id PK
    uuid uploaded_by FK
  }
  entity "academia.cs_pool" as academia__cs_pool {
    uuid user_id PK,FK
    text papel PK
  }
  entity "academia.diagnostico_bloco_scores" as academia__diagnostico_bloco_scores {
    uuid id PK
    uuid sessao_id FK
    uuid bloco_id FK
  }
  entity "academia.diagnostico_blocos" as academia__diagnostico_blocos {
    uuid id PK
  }
  entity "academia.diagnostico_importacoes" as academia__diagnostico_importacoes {
    uuid id PK
    uuid created_by FK
    uuid applied_by FK
  }
  entity "academia.diagnostico_perguntas" as academia__diagnostico_perguntas {
    uuid id PK
    uuid bloco_id FK
  }
  entity "academia.diagnostico_respostas" as academia__diagnostico_respostas {
    uuid id PK
    uuid sessao_id FK
    uuid pergunta_id FK
  }
  entity "academia.diagnostico_sessoes" as academia__diagnostico_sessoes {
    uuid id PK
    uuid matricula_id FK
    uuid current_bloco_id FK
    uuid relatorio_approved_by FK
  }
  entity "academia.disciplinas" as academia__disciplinas {
    uuid id PK
    uuid created_by FK
  }
  entity "academia.especialidade_da_area" as academia__especialidade_da_area {
    text area PK
    text specialty PK,FK
  }
  entity "academia.materiais" as academia__materiais {
    uuid id PK
    uuid modulo_id FK
    uuid aula_id FK
    uuid created_by FK
  }
  entity "academia.matriculas" as academia__matriculas {
    uuid id PK
    uuid user_id FK
    uuid company_id FK
    uuid cs_user_id FK
  }
  entity "academia.meetings" as academia__meetings {
    uuid id PK
    uuid matricula_id FK
    uuid user_id FK
    uuid consultant_user_id FK
    uuid ata_approved_by FK
    uuid attendance_marked_by FK
    uuid guest_user_id FK
  }
  entity "academia.mensagem_leituras" as academia__mensagem_leituras {
    uuid mensagem_id PK,FK
    uuid user_id PK,FK
  }
  entity "academia.mensagens" as academia__mensagens {
    uuid id PK
    uuid matricula_id FK
    uuid sender_id FK
    uuid reply_to_id FK
  }
  entity "academia.modulos" as academia__modulos {
    uuid id PK
    uuid created_by FK
    uuid disciplina_id FK
  }
  entity "academia.questoes" as academia__questoes {
    uuid id PK
    uuid avaliacao_id FK
  }
  entity "academia.respostas" as academia__respostas {
    uuid id PK
    uuid tentativa_id FK
    uuid questao_id FK
  }
  entity "academia.sequencia" as academia__sequencia {
    uuid matricula_id PK,FK
  }
  entity "academia.tentativas" as academia__tentativas {
    uuid id PK
    uuid avaliacao_id FK
    uuid matricula_id FK
    uuid graded_by FK
  }
  academia__matriculas ||--o{ academia__acessos_diarios : "matricula_id -> id"
  academia__matriculas |o--o{ academia__atividade_log : "matricula_id -> id"
  academia__aulas ||--o{ academia__aula_completions : "aula_id -> id"
  academia__matriculas ||--o{ academia__aula_completions : "matricula_id -> id"
  academia__aulas ||--o{ academia__aula_video_progress : "aula_id -> id"
  academia__matriculas ||--o{ academia__aula_video_progress : "matricula_id -> id"
  academia__modulos ||--o{ academia__aulas : "modulo_id -> id"
  academia__aulas |o--o{ academia__avaliacoes : "aula_id -> id"
  academia__disciplinas |o--o{ academia__avaliacoes : "disciplina_id -> id"
  academia__modulos |o--o{ academia__avaliacoes : "modulo_id -> id"
  academia__matriculas ||--o{ academia__boas_vindas_progresso : "matricula_id -> id"
  academia__boas_vindas_passos ||--o{ academia__boas_vindas_progresso : "passo_id -> id"
  academia__diagnostico_blocos ||--o{ academia__diagnostico_bloco_scores : "bloco_id -> id"
  academia__diagnostico_sessoes ||--o{ academia__diagnostico_bloco_scores : "sessao_id -> id"
  academia__diagnostico_blocos ||--o{ academia__diagnostico_perguntas : "bloco_id -> id"
  academia__diagnostico_perguntas ||--o{ academia__diagnostico_respostas : "pergunta_id -> id"
  academia__diagnostico_sessoes ||--o{ academia__diagnostico_respostas : "sessao_id -> id"
  academia__diagnostico_blocos |o--o{ academia__diagnostico_sessoes : "current_bloco_id -> id"
  academia__matriculas ||--o{ academia__diagnostico_sessoes : "matricula_id -> id"
  academia__aulas |o--o{ academia__materiais : "aula_id -> id"
  academia__modulos ||--o{ academia__materiais : "modulo_id -> id"
  academia__matriculas ||--o{ academia__meetings : "matricula_id -> id"
  academia__mensagens ||--o{ academia__mensagem_leituras : "mensagem_id -> id"
  academia__matriculas ||--o{ academia__mensagens : "matricula_id -> id"
  academia__mensagens |o--o{ academia__mensagens : "reply_to_id -> id"
  academia__disciplinas ||--o{ academia__modulos : "disciplina_id -> id"
  academia__avaliacoes ||--o{ academia__questoes : "avaliacao_id -> id"
  academia__questoes ||--o{ academia__respostas : "questao_id -> id"
  academia__tentativas ||--o{ academia__respostas : "tentativa_id -> id"
  academia__matriculas ||--o| academia__sequencia : "matricula_id -> id"
  academia__avaliacoes ||--o{ academia__tentativas : "avaliacao_id -> id"
  academia__matriculas ||--o{ academia__tentativas : "matricula_id -> id"
```

## Referências entre schemas

| Origem | Colunas de origem | Destino | Colunas de destino | Cardinalidade declarada |
| --- | --- | --- | --- | --- |
| `academia.aulas` | created_by | `auth.users` | id | 0..N |
| `academia.avaliacoes` | created_by | `auth.users` | id | 0..N |
| `academia.boas_vindas_passos` | created_by | `auth.users` | id | 0..N |
| `academia.certificado_modelo` | uploaded_by | `auth.users` | id | 0..N |
| `academia.cs_pool` | user_id | `auth.users` | id | 0..N |
| `academia.diagnostico_importacoes` | applied_by | `auth.users` | id | 0..N |
| `academia.diagnostico_importacoes` | created_by | `auth.users` | id | 0..N |
| `academia.diagnostico_sessoes` | relatorio_approved_by | `auth.users` | id | 0..N |
| `academia.disciplinas` | created_by | `auth.users` | id | 0..N |
| `academia.especialidade_da_area` | specialty | `shared.specialties` | slug | 0..N |
| `academia.materiais` | created_by | `auth.users` | id | 0..N |
| `academia.matriculas` | company_id | `shared.companies` | id | 0..N |
| `academia.matriculas` | cs_user_id | `auth.users` | id | 0..N |
| `academia.matriculas` | user_id | `auth.users` | id | 0..N |
| `academia.meetings` | ata_approved_by | `auth.users` | id | 0..N |
| `academia.meetings` | attendance_marked_by | `auth.users` | id | 0..N |
| `academia.meetings` | consultant_user_id | `auth.users` | id | 0..N |
| `academia.meetings` | guest_user_id | `auth.users` | id | 0..N |
| `academia.meetings` | user_id | `auth.users` | id | 0..N |
| `academia.mensagem_leituras` | user_id | `auth.users` | id | 0..N |
| `academia.mensagens` | sender_id | `auth.users` | id | 0..N |
| `academia.modulos` | created_by | `auth.users` | id | 0..N |
| `academia.tentativas` | graded_by | `auth.users` | id | 0..N |
| `atlas.activity_submissions` | user_id | `auth.users` | id | 0..N |
| `atlas.business_profiles` | user_id | `auth.users` | id | 0..1 |
| `atlas.enrollment_events` | created_by | `auth.users` | id | 0..N |
| `atlas.event_enrollments` | user_id | `auth.users` | id | 0..1 |
| `atlas.program_state` | updated_by | `auth.users` | id | 0..N |
| `core.artifacts` | created_by | `auth.users` | id | 0..N |
| `core.artifacts` | signed_by | `auth.users` | id | 0..N |
| `core.booking_tokens` | host_user_id | `auth.users` | id | 0..N |
| `core.cs_pool` | user_id | `auth.users` | id | 0..1 |
| `core.cycles` | consultant_user_id | `auth.users` | id | 0..N |
| `core.cycles` | cs_user_id | `auth.users` | id | 0..N |
| `core.cycles` | execucao_concluida_by | `auth.users` | id | 0..N |
| `core.diagnostico_pool` | user_id | `auth.users` | id | 0..1 |
| `core.engagement_participants` | user_id | `auth.users` | id | 0..N |
| `core.engagements` | company_id | `shared.companies` | id | 0..1 |
| `core.engagements` | cs_user_id | `auth.users` | id | 0..N |
| `core.engagements` | owner_user_id | `auth.users` | id | 0..N |
| `core.kpi_measurements` | measured_by | `auth.users` | id | 0..N |
| `core.leader_contacts` | added_by | `auth.users` | id | 0..N |
| `core.meetings` | consultant_user_id | `auth.users` | id | 0..N |
| `core.meetings` | participant_user_id | `auth.users` | id | 0..N |
| `core.meetings` | scheduled_by | `auth.users` | id | 0..N |
| `core.nps_responses` | respondent_user_id | `auth.users` | id | 0..N |
| `core.onboarding_documents` | approved_by | `auth.users` | id | 0..N |
| `core.onboarding_documents` | uploaded_by | `auth.users` | id | 0..N |
| `core.perfil_ideal_area_views` | viewer_user_id | `auth.users` | id | 0..N |
| `maestro.activity_submissions` | user_id | `auth.users` | id | 0..N |
| `maestro.checkins` | user_id | `auth.users` | id | 0..N |
| `maestro.enrollment_events` | created_by | `auth.users` | id | 0..N |
| `maestro.event_enrollments` | user_id | `auth.users` | id | 0..1 |
| `maestro.google_reviews_analyses` | user_id | `auth.users` | id | 0..N |
| `maestro.instagram_analyses` | user_id | `auth.users` | id | 0..N |
| `maestro.linkedin_analyses` | user_id | `auth.users` | id | 0..N |
| `maestro.paid_subscriptions` | granted_by | `auth.users` | id | 0..N |
| `maestro.paid_subscriptions` | user_id | `auth.users` | id | 0..1 |
| `maestro.products` | company_id | `shared.companies` | id | 0..N |
| `maestro.program_state` | updated_by | `auth.users` | id | 0..N |
| `maestro.subscriptions` | granted_by | `auth.users` | id | 0..N |
| `maestro.tiktok_analyses` | user_id | `auth.users` | id | 0..N |
| `maestro.website_analyses` | user_id | `auth.users` | id | 0..N |
| `match.banners` | created_by | `auth.users` | id | 0..N |
| `match.branding` | updated_by | `auth.users` | id | 0..N |
| `match.company_recommendations` | created_by | `auth.users` | id | 0..N |
| `match.company_recommendations` | from_company_id | `shared.companies` | id | 0..N |
| `match.company_recommendations` | to_company_id | `shared.companies` | id | 0..N |
| `match.deals` | confirmed_by | `auth.users` | id | 0..N |
| `match.deals` | from_company_id | `shared.companies` | id | 0..N |
| `match.deals` | to_company_id | `shared.companies` | id | 0..N |
| `match.discounts` | owner_company_id | `shared.companies` | id | 0..N |
| `match.dm_messages` | sender_company_id | `shared.companies` | id | 0..N |
| `match.dm_messages` | sender_user_id | `auth.users` | id | 0..N |
| `match.dm_threads` | company_a_id | `shared.companies` | id | 0..N |
| `match.dm_threads` | company_b_id | `shared.companies` | id | 0..N |
| `match.featured_companies` | company_id | `shared.companies` | id | 0..N |
| `match.featured_companies` | created_by | `auth.users` | id | 0..N |
| `match.industries` | created_by | `auth.users` | id | 0..N |
| `match.interests` | deal_updated_by | `auth.users` | id | 0..N |
| `match.interests` | from_company_id | `shared.companies` | id | 0..N |
| `match.interests` | from_user_id | `auth.users` | id | 0..N |
| `match.interests` | to_company_id | `shared.companies` | id | 0..N |
| `match.notification_templates` | updated_by | `auth.users` | id | 0..N |
| `match.profile_views` | viewer_company_id | `shared.companies` | id | 0..N |
| `match.profile_views` | viewer_user_id | `auth.users` | id | 0..N |
| `match.profiles` | company_id | `shared.companies` | id | 0..1 |
| `match.profiles` | last_edited_by | `auth.users` | id | 0..N |
| `match.profiles` | referred_by_user_id | `auth.users` | id | 0..N |
| `match.referrals` | invited_user_id | `auth.users` | id | 0..N |
| `match.referrals` | referrer_user_id | `auth.users` | id | 0..N |
| `match.tags` | created_by | `auth.users` | id | 0..N |
| `match.team` | granted_by | `auth.users` | id | 0..N |
| `match.team` | user_id | `auth.users` | id | 0..1 |
| `public.chat_ai_suggestions` | company_id | `shared.companies` | id | 0..N |
| `public.chat_ai_suggestions` | dismissed_by | `auth.users` | id | 0..N |
| `public.chat_ai_suggestions` | recommended_consultant_id | `auth.users` | id | 0..N |
| `public.chat_message_reads` | user_id | `auth.users` | id | 0..N |
| `public.chat_messages` | company_id | `shared.companies` | id | 0..N |
| `public.chat_participants` | added_by | `auth.users` | id | 0..N |
| `public.chat_participants` | company_id | `shared.companies` | id | 0..N |
| `public.chat_participants` | user_id | `auth.users` | id | 0..N |
| `public.client_invites` | sent_by | `shared.profiles` | id | 0..N |
| `public.company_contacts` | company_id | `shared.companies` | id | 0..N |
| `public.company_notes` | company_id | `shared.companies` | id | 0..N |
| `public.company_tasks` | company_id | `shared.companies` | id | 0..N |
| `public.company_team_members` | company_id | `shared.companies` | id | 0..N |
| `public.company_timeline_events` | company_id | `shared.companies` | id | 0..N |
| `public.consultant_holiday_overrides` | consultant_id | `auth.users` | id | 0..N |
| `public.consultant_holiday_overrides` | created_by | `auth.users` | id | 0..N |
| `public.consulting_sessions` | ata_approved_by | `auth.users` | id | 0..N |
| `public.consulting_sessions` | company_id | `shared.companies` | id | 0..N |
| `public.consulting_sessions` | consultant_id | `shared.profiles` | id | 0..N |
| `public.consulting_sessions` | nps_unlocked_by | `auth.users` | id | 0..N |
| `public.consulting_sessions` | scheduled_by | `auth.users` | id | 0..N |
| `public.staff_profiles` | id | `shared.profiles` | id | 0..1 |
| `public.turing_events` | created_by | `auth.users` | id | 0..N |
| `public.turing_participants` | client_user_id | `auth.users` | id | 0..N |
| `public.turing_participants` | routed_human_user_id | `auth.users` | id | 0..N |
| `public.turing_personas` | human_user_id | `auth.users` | id | 0..N |
| `salus.activity_submissions` | user_id | `auth.users` | id | 0..N |
| `salus.business_profiles` | user_id | `auth.users` | id | 0..1 |
| `salus.enrollment_events` | created_by | `auth.users` | id | 0..N |
| `salus.event_enrollments` | user_id | `auth.users` | id | 0..1 |
| `salus.program_state` | updated_by | `auth.users` | id | 0..N |
| `shared.consultant_blocked_times` | consultant_id | `auth.users` | id | 0..N |
| `shared.consultant_blocked_times` | created_by | `auth.users` | id | 0..N |
| `shared.consultant_specialties` | user_id | `auth.users` | id | 0..N |
| `shared.email_change_requests` | user_id | `auth.users` | id | 0..N |
| `shared.payment_orders` | granted_user_id | `auth.users` | id | 0..N |
| `shared.product_visibility` | updated_by | `auth.users` | id | 0..N |
| `shared.profiles` | id | `auth.users` | id | 0..1 |
| `shared.user_roles_v2` | user_id | `auth.users` | id | 0..N |
| `shared.users_companies` | granted_by | `auth.users` | id | 0..N |
| `shared.users_companies` | user_id | `auth.users` | id | 0..N |
| `vanguard.brand_audit_sessions` | company_id | `shared.companies` | id | 0..N |
| `vanguard.brand_audit_sessions` | user_id | `auth.users` | id | 0..N |
| `vanguard.company_data` | company_id | `shared.companies` | id | 0..1 |
| `vanguard.contacts_intake_pending` | conversion_company_id | `shared.companies` | id | 0..N |
| `vanguard.contacts_intake_pending` | conversion_contact_id | `public.company_contacts` | id | 0..N |
| `vanguard.contacts_intake_pending` | reviewed_by | `auth.users` | id | 0..N |
| `vanguard.cs_cronograma_event_attendees` | added_by | `auth.users` | id | 0..N |
| `vanguard.cs_cronograma_event_attendees` | consultant_id | `auth.users` | id | 0..N |
| `vanguard.cs_cronograma_events` | owner_id | `auth.users` | id | 0..N |
| `vanguard.cs_notification_state` | user_id | `auth.users` | id | 0..N |
| `vanguard.diagnostic_sessions` | company_id | `shared.companies` | id | 0..N |
| `vanguard.diagnostic_sessions` | respondent_id | `auth.users` | id | 0..N |
| `vanguard.diagnostic_sessions` | reviewed_by | `auth.users` | id | 0..N |
| `vanguard.health_score_events` | company_id | `shared.companies` | id | 0..N |
| `vanguard.kr_evidence_feedback` | company_id | `shared.companies` | id | 0..N |
| `vanguard.kr_evidence_feedback` | consulting_session_id | `public.consulting_sessions` | id | 0..N |
| `vanguard.kr_evidence_feedback` | created_by | `shared.profiles` | id | 0..N |
| `vanguard.kr_evidence_review` | company_id | `shared.companies` | id | 0..N |
| `vanguard.kr_evidence_review` | consulting_session_id | `public.consulting_sessions` | id | 0..N |
| `vanguard.kr_evidence_review` | evidence_reviewed_by | `shared.profiles` | id | 0..N |
| `vanguard.monitoria_presencas` | user_id | `auth.users` | id | 0..N |
| `vanguard.monitorias` | apresentador_id | `auth.users` | id | 0..N |
| `vanguard.nps_surveys` | company_id | `shared.companies` | id | 0..N |
| `vanguard.nps_surveys` | consultant_id | `auth.users` | id | 0..N |
| `vanguard.nps_surveys` | consulting_session_id | `public.consulting_sessions` | id | 0..N |
| `vanguard.nps_surveys` | user_id | `auth.users` | id | 0..N |
| `vanguard.report_diffs` | session_id | `public.consulting_sessions` | id | 0..N |
| `vanguard.trilha_aula_comments` | user_id | `auth.users` | id | 0..N |
| `vanguard.trilha_aula_completions` | user_id | `auth.users` | id | 0..N |
| `vanguard.trilha_aula_likes` | user_id | `auth.users` | id | 0..N |
| `vanguard.trilha_aula_ratings` | user_id | `auth.users` | id | 0..N |
| `vanguard.trilha_aula_video_progress` | user_id | `auth.users` | id | 0..N |
| `vanguard.trilhas_responses` | user_id | `auth.users` | id | 0..N |

## Catálogo de entidades e atributos

`PK` indica chave primária; `FK` indica participação em chave estrangeira. A cardinalidade indicada nos diagramas deriva da nulabilidade da FK e da existência de chave única correspondente.

### Schema public

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `chat_ai_suggestions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `chat_ai_suggestions` | `company_id` | `uuid` | não | FK | - |
| `chat_ai_suggestions` | `trigger_message_id` | `uuid` | não | FK | - |
| `chat_ai_suggestions` | `is_technical` | `boolean` | não | - | `false` |
| `chat_ai_suggestions` | `detected_pillar` | `text` | sim | - | - |
| `chat_ai_suggestions` | `confidence` | `real` | não | - | `0` |
| `chat_ai_suggestions` | `suggested_reply` | `text` | sim | - | - |
| `chat_ai_suggestions` | `recommend_consultant` | `boolean` | não | - | `false` |
| `chat_ai_suggestions` | `recommended_consultant_id` | `uuid` | sim | FK | - |
| `chat_ai_suggestions` | `dismissed_at` | `timestamp with time zone` | sim | - | - |
| `chat_ai_suggestions` | `dismissed_by` | `uuid` | sim | FK | - |
| `chat_ai_suggestions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `chat_message_reads` | `message_id` | `uuid` | não | PK, FK | - |
| `chat_message_reads` | `user_id` | `uuid` | não | PK, FK | - |
| `chat_message_reads` | `read_at` | `timestamp with time zone` | não | - | `now()` |
| `chat_messages` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `chat_messages` | `company_id` | `uuid` | não | FK | - |
| `chat_messages` | `sender_id` | `uuid` | não | - | - |
| `chat_messages` | `sender_type` | `text` | não | - | - |
| `chat_messages` | `content` | `text` | sim | - | - |
| `chat_messages` | `is_read` | `boolean` | sim | - | `false` |
| `chat_messages` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `chat_messages` | `attachment_path` | `text` | sim | - | - |
| `chat_messages` | `attachment_name` | `text` | sim | - | - |
| `chat_messages` | `attachment_type` | `text` | sim | - | - |
| `chat_messages` | `attachment_size` | `bigint` | sim | - | - |
| `chat_messages` | `read_at` | `timestamp with time zone` | sim | - | - |
| `chat_messages` | `first_staff_response_at` | `timestamp with time zone` | sim | - | - |
| `chat_messages` | `product` | `text` | não | - | `'vanguard'::text` |
| `chat_messages` | `edited_at` | `timestamp with time zone` | sim | - | - |
| `chat_messages` | `reply_to_id` | `uuid` | sim | FK | - |
| `chat_messages` | `mentions` | `uuid[]` | não | - | `'{}'::uuid[]` |
| `chat_messages` | `deleted_at` | `timestamp with time zone` | sim | - | - |
| `chat_messages` | `deleted_by` | `uuid` | sim | - | - |
| `chat_participants` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `chat_participants` | `company_id` | `uuid` | não | FK | - |
| `chat_participants` | `user_id` | `uuid` | não | FK | - |
| `chat_participants` | `added_by` | `uuid` | sim | FK | - |
| `chat_participants` | `role` | `text` | não | - | `'consultant'::text` |
| `chat_participants` | `joined_at` | `timestamp with time zone` | não | - | `now()` |
| `chat_participants` | `left_at` | `timestamp with time zone` | sim | - | - |
| `chat_participants` | `product` | `text` | não | - | `'vanguard'::text` |
| `client_invites` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `client_invites` | `token` | `text` | não | - | - |
| `client_invites` | `sent_by` | `uuid` | não | FK | - |
| `client_invites` | `client_email` | `text` | não | - | - |
| `client_invites` | `client_name` | `text` | sim | - | - |
| `client_invites` | `products` | `product_name[]` | não | - | `'{}'::product_name[]` |
| `client_invites` | `sent_at` | `timestamp with time zone` | não | - | `now()` |
| `client_invites` | `opened_at` | `timestamp with time zone` | sim | - | - |
| `client_invites` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `clint_forwarded_deals` | `deal_id` | `text` | não | PK | - |
| `clint_forwarded_deals` | `sent_at` | `timestamp with time zone` | não | - | `now()` |
| `clint_forwarded_deals` | `contact_phone` | `text` | sim | - | - |
| `clint_forwarded_deals` | `outcome` | `text` | não | - | `'sent'::text` |
| `clint_forwarded_deals` | `attempts` | `integer` | não | - | `0` |
| `clint_forwarded_deals` | `last_status` | `text` | sim | - | - |
| `clint_forwarded_deals` | `last_attempt_at` | `timestamp with time zone` | sim | - | - |
| `clint_forwarded_deals` | `contact_name` | `text` | sim | - | - |
| `clint_forwarded_deals` | `tags` | `text[]` | não | - | `'{}'::text[]` |
| `clint_sync_state` | `id` | `boolean` | não | PK | `true` |
| `clint_sync_state` | `last_seen_created_at` | `timestamp with time zone` | não | - | - |
| `clint_sync_state` | `seen_lead_ids` | `uuid[]` | não | - | `'{}'::uuid[]` |
| `clint_sync_state` | `last_run_at` | `timestamp with time zone` | sim | - | - |
| `clint_sync_state` | `last_run_status` | `text` | sim | - | - |
| `clint_sync_state` | `last_run_error` | `text` | sim | - | - |
| `clint_sync_state` | `last_run_processed` | `integer` | não | - | `0` |
| `clint_sync_state` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `clint_sync_state` | `is_running` | `boolean` | não | - | `false` |
| `clint_sync_state` | `run_started_at` | `timestamp with time zone` | sim | - | - |
| `clint_sync_state` | descrição | Singleton cursor for clint-poll edge function. Tracks last_seen_created_at + seen ids at that timestamp. | - | - | - |
| `company_contacts` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `company_contacts` | `company_id` | `uuid` | não | FK | - |
| `company_contacts` | `name` | `text` | não | - | - |
| `company_contacts` | `email` | `text` | sim | - | - |
| `company_contacts` | `phone` | `text` | sim | - | - |
| `company_contacts` | `role` | `text` | sim | - | - |
| `company_contacts` | `is_primary` | `boolean` | sim | - | `false` |
| `company_contacts` | `is_decision_maker` | `boolean` | sim | - | `false` |
| `company_contacts` | `notes` | `text` | sim | - | - |
| `company_contacts` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `company_contacts` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `company_contacts` | `instagram_handle` | `text` | sim | - | - |
| `company_contacts` | `birth_date` | `date` | sim | - | - |
| `company_contacts` | `address` | `text` | sim | - | - |
| `company_contacts` | `marital_status` | `text` | sim | - | - |
| `company_contacts` | `children` | `boolean` | sim | - | - |
| `company_contacts` | `profile_photo_url` | `text` | sim | - | - |
| `company_contacts` | `last_name` | `text` | sim | - | - |
| `company_contacts` | `custom_fields` | `jsonb` | não | - | `'{}'::jsonb` |
| `company_notes` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `company_notes` | `company_id` | `uuid` | não | FK | - |
| `company_notes` | `content` | `text` | não | - | - |
| `company_notes` | `note_type` | `text` | sim | - | `'general'::text` |
| `company_notes` | `is_pinned` | `boolean` | sim | - | `false` |
| `company_notes` | `created_by` | `uuid` | não | - | - |
| `company_notes` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `company_notes` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `company_tasks` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `company_tasks` | `company_id` | `uuid` | não | FK | - |
| `company_tasks` | `title` | `text` | não | - | - |
| `company_tasks` | `description` | `text` | sim | - | - |
| `company_tasks` | `status` | `text` | não | - | `'pending'::text` |
| `company_tasks` | `priority` | `text` | sim | - | `'medium'::text` |
| `company_tasks` | `due_date` | `date` | sim | - | - |
| `company_tasks` | `assigned_to` | `uuid` | sim | - | - |
| `company_tasks` | `created_by` | `uuid` | não | - | - |
| `company_tasks` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `company_tasks` | `completed_by` | `uuid` | sim | - | - |
| `company_tasks` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `company_tasks` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `company_team_members` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `company_team_members` | `company_id` | `uuid` | não | FK | - |
| `company_team_members` | `user_id` | `uuid` | não | - | - |
| `company_team_members` | `role` | `text` | não | - | - |
| `company_team_members` | `is_primary` | `boolean` | sim | - | `false` |
| `company_team_members` | `assigned_at` | `timestamp with time zone` | não | - | `now()` |
| `company_team_members` | `notes` | `text` | sim | - | - |
| `company_team_members` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `company_team_members` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `company_timeline_events` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `company_timeline_events` | `company_id` | `uuid` | não | FK | - |
| `company_timeline_events` | `event_type` | `text` | não | - | - |
| `company_timeline_events` | `title` | `text` | não | - | - |
| `company_timeline_events` | `description` | `text` | sim | - | - |
| `company_timeline_events` | `metadata` | `jsonb` | sim | - | `'{}'::jsonb` |
| `company_timeline_events` | `actor_id` | `uuid` | sim | - | - |
| `company_timeline_events` | `actor_type` | `text` | sim | - | `'staff'::text` |
| `company_timeline_events` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `consultant_holiday_overrides` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `consultant_holiday_overrides` | `consultant_id` | `uuid` | não | FK | - |
| `consultant_holiday_overrides` | `override_date` | `date` | não | - | - |
| `consultant_holiday_overrides` | `created_by` | `uuid` | sim | FK | - |
| `consultant_holiday_overrides` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `consulting_sessions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `consulting_sessions` | `company_id` | `uuid` | não | FK | - |
| `consulting_sessions` | `scheduled_by` | `uuid` | sim | FK | - |
| `consulting_sessions` | `session_date` | `date` | não | - | - |
| `consulting_sessions` | `start_time` | `time without time zone` | não | - | - |
| `consulting_sessions` | `end_time` | `time without time zone` | não | - | - |
| `consulting_sessions` | `status` | `text` | sim | - | `'scheduled'::text` |
| `consulting_sessions` | `session_type` | `text` | sim | - | `'devolutiva'::text` |
| `consulting_sessions` | `notes` | `text` | sim | - | - |
| `consulting_sessions` | `meeting_url` | `text` | sim | - | - |
| `consulting_sessions` | `ai_insights` | `jsonb` | sim | - | `'{}'::jsonb` |
| `consulting_sessions` | `created_at` | `timestamp with time zone` | sim | - | `now()` |
| `consulting_sessions` | `updated_at` | `timestamp with time zone` | sim | - | `now()` |
| `consulting_sessions` | `ai_report_status` | `text` | sim | - | - |
| `consulting_sessions` | `executive_report` | `jsonb` | sim | - | - |
| `consulting_sessions` | `executive_report_status` | `text` | sim | - | - |
| `consulting_sessions` | `implementation_timeline` | `jsonb` | sim | - | - |
| `consulting_sessions` | `implementation_timeline_status` | `text` | sim | - | - |
| `consulting_sessions` | `reports_published_at` | `timestamp with time zone` | sim | - | - |
| `consulting_sessions` | `planning_progress` | `jsonb` | sim | - | `'{}'::jsonb` |
| `consulting_sessions` | `consultant_id` | `uuid` | não | FK | - |
| `consulting_sessions` | `google_calendar_event_id` | `text` | sim | - | - |
| `consulting_sessions` | `kr_number` | `smallint` | sim | - | - |
| `consulting_sessions` | `auto_scheduled` | `boolean` | sim | - | `false` |
| `consulting_sessions` | `meeting_code` | `text` | sim | - | - |
| `consulting_sessions` | `recording_status` | `text` | sim | - | - |
| `consulting_sessions` | `recording_url` | `text` | sim | - | - |
| `consulting_sessions` | `recording_drive_file_id` | `text` | sim | - | - |
| `consulting_sessions` | `transcript_status` | `text` | sim | - | - |
| `consulting_sessions` | `transcript_text` | `text` | sim | - | - |
| `consulting_sessions` | `transcript_entries` | `jsonb` | sim | - | - |
| `consulting_sessions` | `meeting_artifacts_fetched_at` | `timestamp with time zone` | sim | - | - |
| `consulting_sessions` | `ai_insights_original` | `jsonb` | sim | - | - |
| `consulting_sessions` | `implementation_timeline_original` | `jsonb` | sim | - | - |
| `consulting_sessions` | `executive_report_original` | `jsonb` | sim | - | - |
| `consulting_sessions` | `ata` | `jsonb` | sim | - | - |
| `consulting_sessions` | `ata_generated_at` | `timestamp with time zone` | sim | - | - |
| `consulting_sessions` | `nps_unlocked` | `boolean` | não | - | `false` |
| `consulting_sessions` | `nps_unlocked_at` | `timestamp with time zone` | sim | - | - |
| `consulting_sessions` | `nps_unlocked_by` | `uuid` | sim | FK | - |
| `consulting_sessions` | `ata_status` | `text` | sim | - | - |
| `consulting_sessions` | `ata_approved_at` | `timestamp with time zone` | sim | - | - |
| `consulting_sessions` | `ata_approved_by` | `uuid` | sim | FK | - |
| `consulting_sessions` | `ata_original` | `jsonb` | sim | - | - |
| `consulting_sessions` | `was_rescheduled` | `boolean` | não | - | `false` |
| `consulting_sessions` | `implementation_timeline_tools` | `jsonb` | não | - | `'{}'::jsonb` |
| `email_events` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `email_events` | `svix_id` | `text` | sim | - | - |
| `email_events` | `event_type` | `text` | não | - | - |
| `email_events` | `email_id` | `text` | sim | - | - |
| `email_events` | `recipient` | `text[]` | sim | - | - |
| `email_events` | `sender` | `text` | sim | - | - |
| `email_events` | `subject` | `text` | sim | - | - |
| `email_events` | `bounce_type` | `text` | sim | - | - |
| `email_events` | `payload` | `jsonb` | não | - | - |
| `email_events` | `occurred_at` | `timestamp with time zone` | sim | - | - |
| `email_events` | `received_at` | `timestamp with time zone` | não | - | `now()` |
| `email_events` | descrição | Resend webhook delivery events (delivered/bounced/complained/...). Written by the resend-webhook edge function. | - | - | - |
| `event_consultation_bookings` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `event_consultation_bookings` | `consultant` | `text` | não | - | - |
| `event_consultation_bookings` | `event_date` | `date` | não | FK | - |
| `event_consultation_bookings` | `start_time` | `time without time zone` | não | - | - |
| `event_consultation_bookings` | `end_time` | `time without time zone` | não | - | - |
| `event_consultation_bookings` | `client_name` | `text` | não | - | - |
| `event_consultation_bookings` | `company_name` | `text` | não | - | - |
| `event_consultation_bookings` | `monthly_revenue` | `text` | não | - | - |
| `event_consultation_bookings` | `client_email` | `text` | sim | - | - |
| `event_consultation_bookings` | `client_phone` | `text` | sim | - | - |
| `event_consultation_bookings` | `created_at` | `timestamp with time zone` | sim | - | `now()` |
| `event_consultation_bookings` | `pain_point` | `text` | sim | - | - |
| `event_consultation_bookings` | `status` | `text` | sim | - | `'pendente'::text` |
| `event_consultation_bookings` | `consultant_notes` | `text` | sim | - | - |
| `event_consultation_days` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `event_consultation_days` | `event_date` | `date` | não | - | - |
| `event_consultation_days` | `label` | `text` | sim | - | - |
| `event_consultation_days` | `created_at` | `timestamp with time zone` | sim | - | `now()` |
| `gsengage_sync_state` | `id` | `boolean` | não | PK | `true` |
| `gsengage_sync_state` | `last_seen_created_at` | `timestamp with time zone` | não | - | - |
| `gsengage_sync_state` | `seen_deal_ids` | `text[]` | não | - | `'{}'::text[]` |
| `gsengage_sync_state` | `last_run_at` | `timestamp with time zone` | sim | - | - |
| `gsengage_sync_state` | `last_run_status` | `text` | sim | - | - |
| `gsengage_sync_state` | `last_run_error` | `text` | sim | - | - |
| `gsengage_sync_state` | `last_run_processed` | `integer` | não | - | `0` |
| `gsengage_sync_state` | `is_running` | `boolean` | não | - | `false` |
| `gsengage_sync_state` | `run_started_at` | `timestamp with time zone` | sim | - | - |
| `gsengage_sync_state` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `gsengage_sync_state` | descrição | Singleton cursor for the gsengage-sync edge function. Tracks last_seen_created_at + the deal ids seen at exactly that timestamp. | - | - | - |
| `gsengage_synced_leads` | `clint_deal_id` | `text` | não | PK | - |
| `gsengage_synced_leads` | `clint_contact_phone` | `text` | sim | - | - |
| `gsengage_synced_leads` | `gs_lead_id` | `text` | sim | - | - |
| `gsengage_synced_leads` | `gs_prospection_id` | `text` | sim | - | - |
| `gsengage_synced_leads` | `current_stage_order` | `integer` | não | - | `0` |
| `gsengage_synced_leads` | `outcome` | `text` | não | - | `'pending'::text` |
| `gsengage_synced_leads` | `attempts` | `integer` | não | - | `0` |
| `gsengage_synced_leads` | `last_status` | `text` | sim | - | - |
| `gsengage_synced_leads` | `last_attempt_at` | `timestamp with time zone` | sim | - | - |
| `gsengage_synced_leads` | `synced_at` | `timestamp with time zone` | sim | - | - |
| `gsengage_synced_leads` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `gsengage_synced_leads` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `gsengage_synced_leads` | descrição | One row per Clint deal pushed to GS Engage. PK is the idempotency gate; current_stage_order is the monotonic high-watermark that stops out-of-order webhooks moving a card backwards. | - | - | - |
| `gsengage_webhook_deliveries` | `delivery_id` | `text` | não | PK | - |
| `gsengage_webhook_deliveries` | `event` | `text` | não | - | - |
| `gsengage_webhook_deliveries` | `is_test` | `boolean` | não | - | `false` |
| `gsengage_webhook_deliveries` | `clint_deal_id` | `text` | sim | - | - |
| `gsengage_webhook_deliveries` | `applied` | `boolean` | não | - | `false` |
| `gsengage_webhook_deliveries` | `note` | `text` | sim | - | - |
| `gsengage_webhook_deliveries` | `received_at` | `timestamp with time zone` | não | - | `now()` |
| `gsengage_webhook_deliveries` | descrição | Idempotency log for inbound GS Engage webhooks, keyed on the envelope id (retries reuse it). `applied` records whether the delivery actually moved a Clint stage. | - | - | - |
| `products` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `products` | `name` | `text` | não | - | - |
| `products` | `slug` | `text` | não | - | - |
| `products` | `description` | `text` | sim | - | - |
| `products` | `logo_url` | `text` | sim | - | - |
| `products` | `is_active` | `boolean` | não | - | `true` |
| `products` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `products` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `staff_profiles` | `id` | `uuid` | não | PK, FK | - |
| `staff_profiles` | `bio` | `text` | sim | - | - |
| `staff_profiles` | `specialties` | `text[]` | sim | - | - |
| `staff_profiles` | `google_calendar_id` | `text` | sim | - | - |
| `staff_profiles` | `google_refresh_token` | `text` | sim | - | - |
| `staff_profiles` | `google_calendar_connected` | `boolean` | sim | - | `false` |
| `staff_profiles` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `staff_profiles` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `turing_events` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `turing_events` | `name` | `text` | não | - | - |
| `turing_events` | `status` | `text` | não | - | `'draft'::text` |
| `turing_events` | `starts_at` | `timestamp with time zone` | sim | - | - |
| `turing_events` | `ends_at` | `timestamp with time zone` | sim | - | - |
| `turing_events` | `reveal_at` | `timestamp with time zone` | sim | - | - |
| `turing_events` | `created_by` | `uuid` | sim | FK | - |
| `turing_events` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `turing_events` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `turing_messages` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `turing_messages` | `participant_id` | `uuid` | não | FK | - |
| `turing_messages` | `sender_type` | `text` | não | - | - |
| `turing_messages` | `content` | `text` | sim | - | - |
| `turing_messages` | `audio_path` | `text` | sim | - | - |
| `turing_messages` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `turing_participant_state` | `participant_id` | `uuid` | não | PK, FK | - |
| `turing_participant_state` | `responder_typing` | `boolean` | não | - | `false` |
| `turing_participant_state` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `turing_participant_state` | `responder_status` | `text` | sim | - | - |
| `turing_participant_state` | `responder_recording` | `boolean` | não | - | `false` |
| `turing_participants` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `turing_participants` | `event_id` | `uuid` | não | FK | - |
| `turing_participants` | `client_user_id` | `uuid` | não | FK | - |
| `turing_participants` | `persona_id` | `uuid` | não | FK | - |
| `turing_participants` | `mode` | `text` | não | - | - |
| `turing_participants` | `routed_human_user_id` | `uuid` | sim | FK | - |
| `turing_participants` | `joined_at` | `timestamp with time zone` | não | - | `now()` |
| `turing_participants` | `last_seen_at` | `timestamp with time zone` | sim | - | - |
| `turing_participants` | `ai_audio_count` | `integer` | não | - | `0` |
| `turing_participants` | `is_lucky` | `boolean` | não | - | `false` |
| `turing_personas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `turing_personas` | `event_id` | `uuid` | não | FK | - |
| `turing_personas` | `display_name` | `text` | não | - | - |
| `turing_personas` | `avatar_url` | `text` | sim | - | - |
| `turing_personas` | `system_prompt` | `text` | não | - | - |
| `turing_personas` | `human_user_id` | `uuid` | sim | FK | - |
| `turing_personas` | `human_capacity` | `integer` | não | - | `3` |
| `turing_personas` | `elevenlabs_voice_id` | `text` | sim | - | - |
| `turing_personas` | `audio_mode_until` | `timestamp with time zone` | sim | - | - |
| `turing_personas` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `turing_personas` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `turing_tts_quota` | `window_start` | `timestamp with time zone` | não | PK | - |
| `turing_tts_quota` | `calls_used` | `integer` | não | - | `0` |
| `turing_tts_quota` | `max_calls` | `integer` | não | - | `500` |
| `whatsapp_instances` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `whatsapp_instances` | `name` | `text` | não | - | - |
| `whatsapp_instances` | `api_url` | `text` | não | - | - |
| `whatsapp_instances` | `api_key` | `text` | não | - | - |
| `whatsapp_instances` | `status` | `text` | não | - | `'disconnected'::text` |
| `whatsapp_instances` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `whatsapp_instances` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `whatsapp_instances` | descrição | uazapi WhatsApp instances used by edge functions. api_key is sensitive — service role only. | - | - | - |

### Schema shared

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `checkout_coupons` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `checkout_coupons` | `offer_id` | `uuid` | não | FK | - |
| `checkout_coupons` | `code` | `text` | não | - | - |
| `checkout_coupons` | `discount_type` | `text` | não | - | - |
| `checkout_coupons` | `discount_value` | `integer` | não | - | - |
| `checkout_coupons` | `max_uses` | `integer` | sim | - | - |
| `checkout_coupons` | `used_count` | `integer` | não | - | `0` |
| `checkout_coupons` | `valid_until` | `timestamp with time zone` | sim | - | - |
| `checkout_coupons` | `is_active` | `boolean` | não | - | `true` |
| `checkout_coupons` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `checkout_coupons` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `checkout_coupons` | descrição | Cupons por evento. O desconto é aplicado no servidor — o navegador manda só o código. | - | - | - |
| `checkout_offers` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `checkout_offers` | `slug` | `text` | não | - | - |
| `checkout_offers` | `name` | `text` | não | - | - |
| `checkout_offers` | `description` | `text` | sim | - | - |
| `checkout_offers` | `product` | `product_name` | sim | - | - |
| `checkout_offers` | `plan_id` | `text` | sim | FK | - |
| `checkout_offers` | `amount_cents` | `integer` | não | - | - |
| `checkout_offers` | `access_days` | `integer` | sim | - | - |
| `checkout_offers` | `is_active` | `boolean` | não | - | `true` |
| `checkout_offers` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `checkout_offers` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `checkout_offers` | `banner_url` | `text` | sim | - | - |
| `checkout_offers` | `headline` | `text` | sim | - | - |
| `checkout_offers` | `cta_label` | `text` | não | - | `'Pagar e Receber Agora'::text` |
| `checkout_offers` | `seller_name` | `text` | sim | - | - |
| `checkout_offers` | `support_email` | `text` | sim | - | - |
| `checkout_offers` | `event_starts_at` | `timestamp with time zone` | sim | - | - |
| `checkout_offers` | `event_ends_at` | `timestamp with time zone` | sim | - | - |
| `checkout_offers` | `event_location` | `text` | sim | - | - |
| `checkout_offers` | `payment_methods` | `text[]` | não | - | `ARRAY['pix'::text]` |
| `checkout_offers` | `max_installments` | `integer` | não | - | `1` |
| `checkout_offers` | `interest_free_installments` | `integer` | não | - | `1` |
| `checkout_offers` | `monthly_interest` | `numeric(6,4)` | não | - | `0.0292` |
| `checkout_offers` | `max_quantity` | `integer` | não | - | `1` |
| `checkout_offers` | `quantity_label` | `text` | não | - | `'Quantidade'::text` |
| `checkout_offers` | `bundle_id` | `text` | sim | FK | - |
| `checkout_offers` | descrição | Catálogo de ofertas do checkout público. Preço vive aqui porque shared.product_plans não tem coluna de preço. O slug é o que as LPs externas linkam. | - | - | - |
| `companies` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `companies` | `name` | `text` | não | - | - |
| `companies` | `trading_name` | `text` | sim | - | - |
| `companies` | `cnpj` | `text` | sim | - | - |
| `companies` | `segment` | `text` | sim | - | - |
| `companies` | `number_employees` | `text` | sim | - | - |
| `companies` | `website` | `text` | sim | - | - |
| `companies` | `logo_url` | `text` | sim | - | - |
| `companies` | `journey_status` | `journey_status` | não | - | `'client_pending_approval'::journey_status` |
| `companies` | `source` | `text` | sim | - | - |
| `companies` | `notes` | `text` | sim | - | - |
| `companies` | `is_active` | `boolean` | sim | - | `true` |
| `companies` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `companies` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `companies` | `health_score` | `integer` | sim | - | - |
| `companies` | `chat_recipient_user_id` | `uuid` | sim | - | - |
| `companies` | `instagram_handle` | `text` | sim | - | - |
| `companies` | `years_in_business` | `numeric` | sim | - | - |
| `companies` | `business_units` | `integer` | sim | - | - |
| `companies` | `has_partners` | `boolean` | sim | - | - |
| `companies` | `services_description` | `text` | sim | - | - |
| `companies` | `current_monthly_revenue` | `numeric` | sim | - | - |
| `companies` | `projected_annual_revenue` | `numeric` | sim | - | - |
| `companies` | `average_ticket` | `numeric` | sim | - | - |
| `companies` | `linkedin_handle` | `text` | sim | - | - |
| `companies` | `tiktok_handle` | `text` | sim | - | - |
| `company_entitlements` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `company_entitlements` | `company_id` | `uuid` | não | FK | - |
| `company_entitlements` | `product` | `product_name` | não | - | - |
| `company_entitlements` | `plan_id` | `text` | não | FK | - |
| `company_entitlements` | `status` | `text` | não | - | `'active'::text` |
| `company_entitlements` | `started_at` | `timestamp with time zone` | não | - | `now()` |
| `company_entitlements` | `expires_at` | `timestamp with time zone` | sim | - | - |
| `company_entitlements` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `company_entitlements` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `consultant_blocked_times` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `consultant_blocked_times` | `consultant_id` | `uuid` | não | FK | - |
| `consultant_blocked_times` | `block_date` | `date` | não | - | - |
| `consultant_blocked_times` | `start_time` | `time without time zone` | não | - | - |
| `consultant_blocked_times` | `end_time` | `time without time zone` | não | - | - |
| `consultant_blocked_times` | `reason` | `text` | sim | - | - |
| `consultant_blocked_times` | `created_by` | `uuid` | sim | FK | - |
| `consultant_blocked_times` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `consultant_blocked_times` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `consultant_blocked_times` | `product` | `product_name` | não | - | - |
| `consultant_blocked_times` | descrição | Bloqueios manuais de horário escopados ao CORE. Não afetam disponibilidade do Vanguard (e vice-versa). Consultados por core.compute_host_availability. | - | - | - |
| `consultant_specialties` | `user_id` | `uuid` | não | PK, FK | - |
| `consultant_specialties` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `consultant_specialties` | `specialty` | `text` | não | PK, FK | - |
| `consultant_specialties` | descrição | Especialidades de cada consultor (FK para shared.specialties). N:N — um consultor pode ter mais de uma especialidade. O pilar coberto é derivado via shared.specialty_pillars. | - | - | - |
| `email_change_requests` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `email_change_requests` | `user_id` | `uuid` | não | FK | - |
| `email_change_requests` | `old_email` | `text` | não | - | - |
| `email_change_requests` | `new_email` | `text` | não | - | - |
| `email_change_requests` | `token_hash` | `text` | não | - | - |
| `email_change_requests` | `expires_at` | `timestamp with time zone` | não | - | - |
| `email_change_requests` | `confirmed_at` | `timestamp with time zone` | sim | - | - |
| `email_change_requests` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `glossario_termos` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `glossario_termos` | `produto` | `product_name` | não | - | - |
| `glossario_termos` | `termo` | `text` | não | - | - |
| `glossario_termos` | `definicao` | `text` | não | - | - |
| `glossario_termos` | `categoria` | `text` | sim | - | - |
| `glossario_termos` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `glossario_termos` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `glossario_termos` | descrição | Glossário de termos por produto exibido ao cliente (GlossaryTerm/GlossaryText). | - | - | - |
| `pagarme_webhook_deliveries` | `id` | `text` | não | PK | - |
| `pagarme_webhook_deliveries` | `type` | `text` | sim | - | - |
| `pagarme_webhook_deliveries` | `order_id` | `text` | sim | - | - |
| `pagarme_webhook_deliveries` | `applied` | `boolean` | não | - | `false` |
| `pagarme_webhook_deliveries` | `note` | `text` | sim | - | - |
| `pagarme_webhook_deliveries` | `payload` | `jsonb` | sim | - | - |
| `pagarme_webhook_deliveries` | `received_at` | `timestamp with time zone` | não | - | `now()` |
| `pagarme_webhook_deliveries` | descrição | Dedup e auditoria das entregas de webhook da pagar.me. A PK (hook id) é o gate de idempotência: INSERT com conflito = entrega repetida. | - | - | - |
| `payment_orders` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `payment_orders` | `offer_id` | `uuid` | não | FK | - |
| `payment_orders` | `pagarme_order_id` | `text` | sim | - | - |
| `payment_orders` | `pagarme_charge_id` | `text` | sim | - | - |
| `payment_orders` | `status` | `text` | não | - | `'pending'::text` |
| `payment_orders` | `amount_cents` | `integer` | não | - | - |
| `payment_orders` | `buyer_name` | `text` | não | - | - |
| `payment_orders` | `buyer_email` | `text` | não | - | - |
| `payment_orders` | `buyer_document` | `text` | sim | - | - |
| `payment_orders` | `buyer_phone` | `text` | sim | - | - |
| `payment_orders` | `buyer_ip` | `text` | sim | - | - |
| `payment_orders` | `status_token` | `text` | não | - | - |
| `payment_orders` | `qr_code` | `text` | sim | - | - |
| `payment_orders` | `qr_code_url` | `text` | sim | - | - |
| `payment_orders` | `expires_at` | `timestamp with time zone` | sim | - | - |
| `payment_orders` | `paid_at` | `timestamp with time zone` | sim | - | - |
| `payment_orders` | `granted_user_id` | `uuid` | sim | FK | - |
| `payment_orders` | `granted_company_id` | `uuid` | sim | FK | - |
| `payment_orders` | `granted_at` | `timestamp with time zone` | sim | - | - |
| `payment_orders` | `raw_webhook` | `jsonb` | sim | - | - |
| `payment_orders` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `payment_orders` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `payment_orders` | `quantity` | `integer` | não | - | `1` |
| `payment_orders` | `unit_amount_cents` | `integer` | sim | - | - |
| `payment_orders` | `discount_cents` | `integer` | não | - | `0` |
| `payment_orders` | `coupon_id` | `uuid` | sim | FK | - |
| `payment_orders` | `coupon_code` | `text` | sim | - | - |
| `payment_orders` | `payment_method` | `text` | não | - | `'pix'::text` |
| `payment_orders` | `installments` | `integer` | não | - | `1` |
| `payment_orders` | `boleto_url` | `text` | sim | - | - |
| `payment_orders` | `boleto_line` | `text` | sim | - | - |
| `payment_orders` | `lp_answers` | `jsonb` | sim | - | - |
| `payment_orders` | `email_status` | `text` | sim | - | - |
| `payment_orders` | `email_error` | `text` | sim | - | - |
| `payment_orders` | `email_sent_at` | `timestamp with time zone` | sim | - | - |
| `payment_orders` | descrição | Um pedido por tentativa de compra no checkout público. status só vira paid depois que o webhook re-consultou GET /orders/{id} na pagar.me — o corpo do webhook nunca é fonte da verdade. | - | - | - |
| `product_bundle_items` | `bundle_id` | `text` | não | PK, FK | - |
| `product_bundle_items` | `product` | `product_name` | não | PK | - |
| `product_bundle_items` | `plan_id` | `text` | não | FK | - |
| `product_bundle_items` | `sort_order` | `integer` | não | - | `0` |
| `product_bundle_items` | descrição | Produtos que cada programa libera. Um plano por produto — a PK impede duas linhas do mesmo produto, que colidiriam no upsert de company_entitlements. | - | - | - |
| `product_bundles` | `id` | `text` | não | PK | - |
| `product_bundles` | `name` | `text` | não | - | - |
| `product_bundles` | `description` | `text` | sim | - | - |
| `product_bundles` | `is_active` | `boolean` | não | - | `true` |
| `product_bundles` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `product_bundles` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `product_bundles` | descrição | Programas vendáveis da BRL (IRON, Vanguard). Fonte única do que cada programa libera — lida tanto pelo checkout (pagarme-webhook) quanto pela assinatura de contrato (onboarding-form-submit). | - | - | - |
| `product_plans` | `id` | `text` | não | PK | - |
| `product_plans` | `product` | `product_name` | não | - | - |
| `product_plans` | `name` | `text` | não | - | - |
| `product_plans` | `tier` | `text` | sim | - | - |
| `product_plans` | `business_limit` | `integer` | sim | - | - |
| `product_plans` | `allow_business_delete` | `boolean` | não | - | `true` |
| `product_plans` | `is_active` | `boolean` | não | - | `true` |
| `product_plans` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `product_plans` | descrição | Plan catalog. Slug IDs (e.g. maestro:pro) make backfill / seed predictable. | - | - | - |
| `product_visibility` | `product_name` | `text` | não | PK | - |
| `product_visibility` | `is_enabled` | `boolean` | não | - | `true` |
| `product_visibility` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `product_visibility` | `updated_by` | `uuid` | sim | FK | - |
| `profiles` | `id` | `uuid` | não | PK, FK | - |
| `profiles` | `email` | `text` | não | - | - |
| `profiles` | `full_name` | `text` | sim | - | - |
| `profiles` | `avatar_url` | `text` | sim | - | - |
| `profiles` | `phone` | `text` | sim | - | - |
| `profiles` | `is_active` | `boolean` | sim | - | `true` |
| `profiles` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `profiles` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `profiles` | `bio` | `text` | sim | - | - |
| `profiles` | `specialties` | `text[]` | sim | - | - |
| `profiles` | `google_calendar_id` | `text` | sim | - | - |
| `profiles` | `google_refresh_token` | `text` | sim | - | - |
| `profiles` | `google_calendar_connected` | `boolean` | sim | - | `false` |
| `profiles` | `is_active_core` | `boolean` | não | - | `true` |
| `profiles` | `last_client_seen_at` | `timestamp with time zone` | sim | - | - |
| `profiles` | `instagram_personal` | `text` | sim | - | - |
| `profiles` | `linkedin_personal` | `text` | sim | - | - |
| `profiles` | `tiktok_personal` | `text` | sim | - | - |
| `profiles` | `accepted_terms_at` | `timestamp with time zone` | sim | - | - |
| `profiles` | descrição | Perfil canônico (fonte única de pessoa). Desde a Fase 3 (TI-390) NÃO tem mais company_id: pertença usuário↔empresa vive exclusivamente em shared.users_companies. | - | - | - |
| `specialties` | `slug` | `text` | não | PK | - |
| `specialties` | `nome` | `text` | não | - | - |
| `specialties` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `specialties` | descrição | Catálogo de especialidades de consultor. O pilar coberto por cada especialidade vive em shared.specialty_pillars. | - | - | - |
| `specialty_pillars` | `specialty_slug` | `text` | não | PK, FK | - |
| `specialty_pillars` | `pilar` | `text` | não | PK | - |
| `specialty_pillars` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `specialty_pillars` | descrição | Pilar(es) cobertos por cada especialidade. Espelhado no frontend em src/lib/consultant-specialties.ts — manter os dois em sincronia. | - | - | - |
| `user_roles_v2` | `user_id` | `uuid` | não | PK, FK | - |
| `user_roles_v2` | `product` | `product_name` | não | PK | - |
| `user_roles_v2` | `role` | `shared.app_role_v2` | não | PK | - |
| `user_roles_v2` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `user_roles_v2` | descrição | Product-scoped role assignments. Replaces shared.user_roles + maestro.user_roles. | - | - | - |
| `users_companies` | `company_id` | `uuid` | não | PK, FK | - |
| `users_companies` | `user_id` | `uuid` | não | PK, FK | - |
| `users_companies` | `granted_at` | `timestamp with time zone` | não | - | `now()` |
| `users_companies` | `granted_by` | `uuid` | sim | FK | - |
| `users_companies` | descrição | Pertença usuário↔empresa (Fase 1 da unificação de entitlements, TI-390). Substitui shared.company_products: sem coluna product — membro herda os produtos do dono dinamicamente (co-propriedade, mig 20260626160000). Inclui os donos (backfill de profiles.company_id); o gate de acesso segue em product_access até a Fase 2. | - | - | - |

### Schema maestro

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `activity_definitions` | `activity_key` | `text` | não | PK | - |
| `activity_definitions` | `scope` | `maestro.activity_scope` | não | - | - |
| `activity_definitions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_definitions` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_definitions` | descrição | Catalog of Maestro 16-week activities and their scope. Frontend reads scope to know whether a submission must be tagged with business_id or product_id, and how many times the activity multiplies for multi-business / multi-product paid users. | - | - | - |
| `activity_submissions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `activity_submissions` | `user_id` | `uuid` | não | FK | - |
| `activity_submissions` | `activity_key` | `text` | não | - | - |
| `activity_submissions` | `day` | `integer` | não | - | - |
| `activity_submissions` | `bloco_id` | `integer` | não | - | - |
| `activity_submissions` | `input` | `jsonb` | não | - | - |
| `activity_submissions` | `output` | `jsonb` | não | - | - |
| `activity_submissions` | `model` | `text` | sim | - | - |
| `activity_submissions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_submissions` | `business_id` | `uuid` | sim | - | - |
| `activity_submissions` | `product_id` | `uuid` | sim | FK | - |
| `activity_submissions` | `status` | `text` | não | - | `'completed'::text` |
| `activity_submissions` | `error_message` | `text` | sim | - | - |
| `activity_submissions` | `company_id` | `uuid` | sim | - | - |
| `activity_submissions_archive` | `archive_id` | `uuid` | não | PK | `gen_random_uuid()` |
| `activity_submissions_archive` | `submission_id` | `uuid` | não | - | - |
| `activity_submissions_archive` | `user_id` | `uuid` | não | - | - |
| `activity_submissions_archive` | `activity_key` | `text` | não | - | - |
| `activity_submissions_archive` | `day` | `integer` | sim | - | - |
| `activity_submissions_archive` | `bloco_id` | `integer` | sim | - | - |
| `activity_submissions_archive` | `input` | `jsonb` | sim | - | - |
| `activity_submissions_archive` | `output` | `jsonb` | sim | - | - |
| `activity_submissions_archive` | `model` | `text` | sim | - | - |
| `activity_submissions_archive` | `created_at` | `timestamp with time zone` | sim | - | - |
| `activity_submissions_archive` | `business_id` | `uuid` | sim | - | - |
| `activity_submissions_archive` | `product_id` | `uuid` | sim | - | - |
| `activity_submissions_archive` | `reset_by` | `uuid` | sim | - | - |
| `activity_submissions_archive` | `reset_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_submissions_archive` | `reset_reason` | `text` | sim | - | - |
| `activity_submissions_archive` | `status` | `text` | sim | - | - |
| `checkins` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `checkins` | `user_id` | `uuid` | não | FK | - |
| `checkins` | `day_number` | `smallint` | não | - | - |
| `checkins` | `method` | `text` | não | - | - |
| `checkins` | `verified_at` | `timestamp with time zone` | não | - | `now()` |
| `checkins` | `metadata` | `jsonb` | sim | - | - |
| `checkins` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `enrollment_events` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `enrollment_events` | `slug` | `text` | não | - | - |
| `enrollment_events` | `name` | `text` | não | - | - |
| `enrollment_events` | `access_code` | `text` | não | - | - |
| `enrollment_events` | `active` | `boolean` | não | - | `true` |
| `enrollment_events` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `enrollment_events` | `created_by` | `uuid` | sim | FK | - |
| `enrollment_events` | `venue_name` | `text` | sim | - | - |
| `enrollment_events` | `latitude` | `double precision` | sim | - | - |
| `enrollment_events` | `longitude` | `double precision` | sim | - | - |
| `enrollment_events` | `radius_meters` | `integer` | sim | - | - |
| `event_config` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `event_config` | `venue_name` | `text` | não | - | `''::text` |
| `event_config` | `latitude` | `double precision` | não | - | - |
| `event_config` | `longitude` | `double precision` | não | - | - |
| `event_config` | `radius_meters` | `integer` | não | - | `500` |
| `event_config` | `active_day` | `smallint` | não | - | `1` |
| `event_config` | `code_secret` | `text` | não | - | `encode(gen_random_bytes(32), 'hex'::text)` |
| `event_config` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `event_config` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `event_enrollments` | `user_id` | `uuid` | não | PK, FK | - |
| `event_enrollments` | `event_id` | `uuid` | não | FK | - |
| `event_enrollments` | `enrolled_at` | `timestamp with time zone` | não | - | `now()` |
| `event_enrollments` | descrição | Cohort metadata: a Maestro user enrolled via a specific event. Mutually exclusive with paid_subscriptions (XOR via constraint trigger). | - | - | - |
| `google_reviews_analyses` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `google_reviews_analyses` | `user_id` | `uuid` | não | FK | - |
| `google_reviews_analyses` | `search_query` | `text` | não | - | - |
| `google_reviews_analyses` | `place_name` | `text` | sim | - | - |
| `google_reviews_analyses` | `place_url` | `text` | sim | - | - |
| `google_reviews_analyses` | `place_id` | `text` | sim | - | - |
| `google_reviews_analyses` | `status` | `text` | não | - | `'pending'::text` |
| `google_reviews_analyses` | `scraped_data` | `jsonb` | sim | - | - |
| `google_reviews_analyses` | `analysis_result` | `jsonb` | sim | - | - |
| `google_reviews_analyses` | `error_message` | `text` | sim | - | - |
| `google_reviews_analyses` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `google_reviews_analyses` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `instagram_analyses` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `instagram_analyses` | `user_id` | `uuid` | não | FK | - |
| `instagram_analyses` | `instagram_username` | `text` | não | - | - |
| `instagram_analyses` | `status` | `text` | não | - | `'pending'::text` |
| `instagram_analyses` | `scraped_data` | `jsonb` | sim | - | - |
| `instagram_analyses` | `analysis_result` | `jsonb` | sim | - | - |
| `instagram_analyses` | `error_message` | `text` | sim | - | - |
| `instagram_analyses` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `instagram_analyses` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `linkedin_analyses` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `linkedin_analyses` | `user_id` | `uuid` | não | FK | - |
| `linkedin_analyses` | `linkedin_url` | `text` | não | - | - |
| `linkedin_analyses` | `status` | `text` | não | - | `'pending'::text` |
| `linkedin_analyses` | `scraped_data` | `jsonb` | sim | - | - |
| `linkedin_analyses` | `analysis_result` | `jsonb` | sim | - | - |
| `linkedin_analyses` | `error_message` | `text` | sim | - | - |
| `linkedin_analyses` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `linkedin_analyses` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `paid_subscriptions` | `user_id` | `uuid` | não | PK, FK | - |
| `paid_subscriptions` | `granted_at` | `timestamp with time zone` | não | - | `now()` |
| `paid_subscriptions` | `granted_by` | `uuid` | sim | FK | - |
| `paid_subscriptions` | `notes` | `text` | sim | - | - |
| `paid_subscriptions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `paid_subscriptions` | descrição | Cohort metadata: a Maestro user provisioned by an admin (paid / direct). Mutually exclusive with event_enrollments. | - | - | - |
| `plans` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `plans` | `code` | `text` | não | - | - |
| `plans` | `name` | `text` | não | - | - |
| `plans` | `description` | `text` | sim | - | - |
| `plans` | `max_businesses` | `integer` | sim | - | - |
| `plans` | `max_products` | `integer` | sim | - | - |
| `plans` | `price_cents` | `integer` | sim | - | - |
| `plans` | `is_consulting` | `boolean` | não | - | `false` |
| `plans` | `is_active` | `boolean` | não | - | `true` |
| `plans` | `display_order` | `integer` | não | - | `0` |
| `plans` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `plans` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `plans` | descrição | Maestro subscription plan catalog. NULL max_businesses / max_products = unenforced (Enterprise / consulting tier). | - | - | - |
| `products` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `products` | `user_id` | `uuid` | não | FK | `auth.uid()` |
| `products` | `name` | `text` | não | - | - |
| `products` | `is_primary` | `boolean` | não | - | `false` |
| `products` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `products` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `products` | `description` | `text` | sim | - | - |
| `products` | `average_ticket` | `numeric` | sim | - | - |
| `products` | `company_id` | `uuid` | não | FK | - |
| `products` | descrição | Products offered under a maestro.businesses row. user_id denormalized from businesses.user_id (kept in sync by trigger). | - | - | - |
| `program_state` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `program_state` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `program_state` | `updated_by` | `uuid` | sim | FK | - |
| `program_state` | `unlocked_modules` | `integer[]` | não | - | `'{}'::integer[]` |
| `program_state` | `unlocked_tools` | `integer[]` | não | - | `'{}'::integer[]` |
| `program_state` | `retry_bonus_event_ids` | `uuid[]` | não | - | `'{}'::uuid[]` |
| `saved_venues` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `saved_venues` | `name` | `text` | não | - | - |
| `saved_venues` | `latitude` | `double precision` | não | - | - |
| `saved_venues` | `longitude` | `double precision` | não | - | - |
| `saved_venues` | `radius_meters` | `integer` | não | - | `500` |
| `saved_venues` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `subscriptions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `subscriptions` | `user_id` | `uuid` | não | FK | - |
| `subscriptions` | `plan_id` | `uuid` | não | FK | - |
| `subscriptions` | `status` | `maestro.subscription_status` | não | - | `'active'::maestro.subscription_status` |
| `subscriptions` | `started_at` | `timestamp with time zone` | não | - | `now()` |
| `subscriptions` | `current_period_start` | `timestamp with time zone` | não | - | `now()` |
| `subscriptions` | `current_period_end` | `timestamp with time zone` | sim | - | - |
| `subscriptions` | `cancelled_at` | `timestamp with time zone` | sim | - | - |
| `subscriptions` | `granted_by` | `uuid` | sim | FK | - |
| `subscriptions` | `notes` | `text` | sim | - | - |
| `subscriptions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `subscriptions` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `subscriptions` | descrição | Maestro subscription lifecycle. One live (active\|past_due) row per user enforced by partial unique index. | - | - | - |
| `tiktok_analyses` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `tiktok_analyses` | `user_id` | `uuid` | não | FK | - |
| `tiktok_analyses` | `tiktok_username` | `text` | não | - | - |
| `tiktok_analyses` | `status` | `text` | não | - | `'pending'::text` |
| `tiktok_analyses` | `scraped_data` | `jsonb` | sim | - | - |
| `tiktok_analyses` | `analysis_result` | `jsonb` | sim | - | - |
| `tiktok_analyses` | `error_message` | `text` | sim | - | - |
| `tiktok_analyses` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `tiktok_analyses` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `website_analyses` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `website_analyses` | `user_id` | `uuid` | não | FK | - |
| `website_analyses` | `website_url` | `text` | não | - | - |
| `website_analyses` | `status` | `text` | não | - | `'pending'::text` |
| `website_analyses` | `scraped_data` | `jsonb` | sim | - | - |
| `website_analyses` | `analysis_result` | `jsonb` | sim | - | - |
| `website_analyses` | `error_message` | `text` | sim | - | - |
| `website_analyses` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `website_analyses` | `completed_at` | `timestamp with time zone` | sim | - | - |

### Schema core

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `artifacts` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `artifacts` | `cycle_id` | `uuid` | não | FK | - |
| `artifacts` | `fase` | `text` | não | - | - |
| `artifacts` | `artifact_type` | `text` | não | - | - |
| `artifacts` | `title` | `text` | não | - | - |
| `artifacts` | `content` | `jsonb` | não | - | `'{}'::jsonb` |
| `artifacts` | `status` | `text` | não | - | `'draft'::text` |
| `artifacts` | `pilar` | `text` | sim | - | - |
| `artifacts` | `signed_by` | `uuid` | sim | FK | - |
| `artifacts` | `signed_at` | `timestamp with time zone` | sim | - | - |
| `artifacts` | `file_url` | `text` | sim | - | - |
| `artifacts` | `created_by` | `uuid` | não | FK | - |
| `artifacts` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `artifacts` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `artifacts` | `source_meeting_id` | `uuid` | sim | FK | - |
| `artifacts` | descrição | Artefatos produzidos no ciclo CORE (termo, diagnóstico, matrizes, blueprint, OKR, RACI, plano 16 semanas, relatório final). content JSONB carrega a estrutura específica de cada tipo. | - | - | - |
| `booking_tokens` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `booking_tokens` | `token` | `text` | não | - | - |
| `booking_tokens` | `purpose` | `text` | não | - | `'entrevista_lider'::text` |
| `booking_tokens` | `leader_contact_id` | `uuid` | não | FK | - |
| `booking_tokens` | `engagement_id` | `uuid` | não | FK | - |
| `booking_tokens` | `cycle_id` | `uuid` | não | FK | - |
| `booking_tokens` | `host_user_id` | `uuid` | sim | FK | - |
| `booking_tokens` | `expires_at` | `timestamp with time zone` | não | - | `(now() + '14 days'::interval)` |
| `booking_tokens` | `consumed_at` | `timestamp with time zone` | sim | - | - |
| `booking_tokens` | `consumed_meeting_id` | `uuid` | sim | FK | - |
| `booking_tokens` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `booking_tokens` | `opened_at` | `timestamp with time zone` | sim | - | - |
| `booking_tokens` | `superseded_at` | `timestamp with time zone` | sim | - | - |
| `booking_tokens` | descrição | Public-URL tokens emailed to leader_contacts so they can self-book their entrevista with the cycle CS. One token per contact at creation time; consumed exactly once. | - | - | - |
| `cs_pool` | `user_id` | `uuid` | não | PK, FK | - |
| `cs_pool` | `active` | `boolean` | não | - | `true` |
| `cs_pool` | `notes` | `text` | sim | - | - |
| `cs_pool` | `added_at` | `timestamp with time zone` | não | - | `now()` |
| `cycles` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `cycles` | `engagement_id` | `uuid` | não | FK | - |
| `cycles` | `cycle_number` | `integer` | não | - | - |
| `cycles` | `ciclo_maturidade` | `text` | sim | - | - |
| `cycles` | `current_fase` | `text` | não | - | `'imersao'::text` |
| `cycles` | `status` | `text` | não | - | `'active'::text` |
| `cycles` | `consultant_user_id` | `uuid` | sim | FK | - |
| `cycles` | `cs_user_id` | `uuid` | sim | FK | - |
| `cycles` | `pilar_principal` | `text` | sim | - | - |
| `cycles` | `pilar_secundario` | `text` | sim | - | - |
| `cycles` | `started_at` | `timestamp with time zone` | não | - | `now()` |
| `cycles` | `expected_end_at` | `timestamp with time zone` | sim | - | - |
| `cycles` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `cycles` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `cycles` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `cycles` | `imersao_docs_confirmed_at` | `timestamp with time zone` | sim | - | - |
| `cycles` | `lideres_skipped` | `boolean` | não | - | `false` |
| `cycles` | `priorizacao_published_at` | `timestamp with time zone` | sim | - | - |
| `cycles` | `arquitetura_published_at` | `timestamp with time zone` | sim | - | - |
| `cycles` | `imersao_docs_validated_at` | `timestamp with time zone` | sim | - | - |
| `cycles` | `execucao_concluida_at` | `timestamp with time zone` | sim | - | - |
| `cycles` | `execucao_concluida_by` | `uuid` | sim | FK | - |
| `cycles` | descrição | A 6-month ciclo of the CORE program. Multiple cycles per engagement as the client progresses through the 3 ciclos de maturidade. | - | - | - |
| `diagnostico_pool` | `user_id` | `uuid` | não | PK, FK | - |
| `diagnostico_pool` | `active` | `boolean` | não | - | `true` |
| `diagnostico_pool` | `notes` | `text` | sim | - | - |
| `diagnostico_pool` | `added_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_pool` | descrição | Consultoras que apresentam o Diagnóstico Estrutural (reunião kind=devolutiva). Roster próprio, separado de core.cs_pool, que atende entrevista do dono e de líderes. A carga é distribuída entre as ativas. | - | - | - |
| `engagement_participants` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `engagement_participants` | `engagement_id` | `uuid` | não | FK | - |
| `engagement_participants` | `user_id` | `uuid` | não | FK | - |
| `engagement_participants` | `pilar_responsavel` | `text[]` | sim | - | - |
| `engagement_participants` | `cargo` | `text` | sim | - | - |
| `engagement_participants` | `active` | `boolean` | não | - | `true` |
| `engagement_participants` | `added_at` | `timestamp with time zone` | não | - | `now()` |
| `engagement_participants` | `removed_at` | `timestamp with time zone` | sim | - | - |
| `engagement_participants` | `notes` | `text` | sim | - | - |
| `engagement_participants` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `engagement_participants` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `engagement_participants` | descrição | Líderes do cliente participando do engagement. Cada líder é um usuário autenticado (auth.users) ligado à mesma empresa do dono, com um pilar_responsavel atribuído. | - | - | - |
| `engagements` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `engagements` | `company_id` | `uuid` | não | FK | - |
| `engagements` | `owner_user_id` | `uuid` | não | FK | - |
| `engagements` | `status` | `text` | não | - | `'onboarding'::text` |
| `engagements` | `started_at` | `timestamp with time zone` | sim | - | - |
| `engagements` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `engagements` | `notes` | `text` | sim | - | - |
| `engagements` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `engagements` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `engagements` | `cs_user_id` | `uuid` | sim | FK | - |
| `engagements` | descrição | One CORE relationship per company. owner_user_id is the cliente/dono who signed the contract. | - | - | - |
| `kpi_measurements` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `kpi_measurements` | `cycle_id` | `uuid` | não | FK | - |
| `kpi_measurements` | `pilar` | `text` | não | - | - |
| `kpi_measurements` | `kpi_name` | `text` | não | - | - |
| `kpi_measurements` | `value` | `numeric` | não | - | - |
| `kpi_measurements` | `unit` | `text` | sim | - | - |
| `kpi_measurements` | `target_value` | `numeric` | sim | - | - |
| `kpi_measurements` | `status` | `text` | não | - | `'on_track'::text` |
| `kpi_measurements` | `note` | `text` | sim | - | - |
| `kpi_measurements` | `measured_at` | `timestamp with time zone` | não | - | `now()` |
| `kpi_measurements` | `measured_by` | `uuid` | não | FK | - |
| `kpi_measurements` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `kpi_measurements` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `kpi_measurements` | descrição | Time-series of KPI measurements during execution (Fase 5/6). | - | - | - |
| `leader_contacts` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `leader_contacts` | `engagement_id` | `uuid` | não | FK | - |
| `leader_contacts` | `full_name` | `text` | não | - | - |
| `leader_contacts` | `email` | `text` | não | - | - |
| `leader_contacts` | `phone` | `text` | sim | - | - |
| `leader_contacts` | `cargo` | `text[]` | sim | - | - |
| `leader_contacts` | `status` | `text` | não | - | `'pending_interview'::text` |
| `leader_contacts` | `promoted_participant_id` | `uuid` | sim | FK | - |
| `leader_contacts` | `added_by` | `uuid` | não | FK | - |
| `leader_contacts` | `added_at` | `timestamp with time zone` | não | - | `now()` |
| `leader_contacts` | `removed_at` | `timestamp with time zone` | sim | - | - |
| `leader_contacts` | `notes` | `text` | sim | - | - |
| `leader_contacts` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `leader_contacts` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `leader_contacts` | `invited_at` | `timestamp with time zone` | sim | - | - |
| `leader_contacts` | descrição | Stage-1 leader interview contacts. NOT platform users. Captured by the owner after the dono entrevista. Promoted to core.engagement_participants in stage 2 by staff. | - | - | - |
| `matriz_decisao` | `cycle_id` | `uuid` | não | PK, FK | - |
| `matriz_decisao` | `pilar_scores` | `jsonb` | não | - | - |
| `matriz_decisao` | `indice_core` | `numeric(3,2)` | sim | - | - |
| `matriz_decisao` | `indice_classificacao` | `text` | sim | - | - |
| `matriz_decisao` | `financeiro_score` | `numeric(3,2)` | sim | - | - |
| `matriz_decisao` | `filtro_financeiro_by_pilar` | `jsonb` | não | - | `'{}'::jsonb` |
| `matriz_decisao` | `impacto_by_pilar` | `jsonb` | não | - | `'{}'::jsonb` |
| `matriz_decisao` | `viabilidade` | `jsonb` | sim | - | - |
| `matriz_decisao` | `sustentacao` | `jsonb` | sim | - | - |
| `matriz_decisao` | `travado` | `boolean` | não | - | `false` |
| `matriz_decisao` | `corte` | `text` | sim | - | - |
| `matriz_decisao` | `pilar_principal` | `text` | sim | - | - |
| `matriz_decisao` | `pilar_secundario` | `text` | sim | - | - |
| `matriz_decisao` | `desempate_por_efeito_dominio` | `boolean` | não | - | `false` |
| `matriz_decisao` | `warnings` | `jsonb` | não | - | `'[]'::jsonb` |
| `matriz_decisao` | `computed_at` | `timestamp with time zone` | não | - | `now()` |
| `matriz_decisao` | `computed_by_model` | `text` | sim | - | - |
| `matriz_decisao` | descrição | CORE_Ref_Calculo §A2-A9 output: aggregates subcriterio_scores into pilar averages, Índice CORE, impacto/viabilidade/sustentação and the final pilar principal/secundário decision per cycle. | - | - | - |
| `meetings` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `meetings` | `cycle_id` | `uuid` | não | FK | - |
| `meetings` | `engagement_id` | `uuid` | não | FK | - |
| `meetings` | `kind` | `text` | não | - | - |
| `meetings` | `pilar` | `text` | sim | - | - |
| `meetings` | `title` | `text` | não | - | - |
| `meetings` | `participant_user_id` | `uuid` | sim | FK | - |
| `meetings` | `consultant_user_id` | `uuid` | não | FK | - |
| `meetings` | `session_date` | `date` | não | - | - |
| `meetings` | `start_time` | `time without time zone` | não | - | - |
| `meetings` | `end_time` | `time without time zone` | não | - | - |
| `meetings` | `status` | `text` | não | - | `'scheduled'::text` |
| `meetings` | `meeting_url` | `text` | sim | - | - |
| `meetings` | `meeting_code` | `text` | sim | - | - |
| `meetings` | `google_calendar_event_id` | `text` | sim | - | - |
| `meetings` | `notes` | `text` | sim | - | - |
| `meetings` | `recording_url` | `text` | sim | - | - |
| `meetings` | `scheduled_by` | `uuid` | não | FK | - |
| `meetings` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `meetings` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `meetings` | `transcript` | `text` | sim | - | - |
| `meetings` | `extraction` | `jsonb` | sim | - | - |
| `meetings` | `extraction_status` | `text` | sim | - | `'pending'::text` |
| `meetings` | `extracted_at` | `timestamp with time zone` | sim | - | - |
| `meetings` | `leader_contact_id` | `uuid` | sim | FK | - |
| `meetings` | `was_rescheduled` | `boolean` | não | - | `false` |
| `meetings` | `transcript_entries` | `jsonb` | sim | - | - |
| `meetings` | `transcript_pulled_at` | `timestamp with time zone` | sim | - | - |
| `meetings` | `transcript_status` | `text` | sim | - | - |
| `meetings` | `attendance_answer` | `text` | sim | - | - |
| `meetings` | `attendance_marked_by` | `uuid` | sim | - | - |
| `meetings` | `attendance_marked_at` | `timestamp with time zone` | sim | - | - |
| `meetings` | `extraction_started_at` | `timestamp with time zone` | sim | - | - |
| `meetings` | descrição | Google Meet–backed scheduled meetings inside a CORE cycle. kind discriminates entrevista_dono / entrevista_lider / reuniao_quinzenal / devolutiva / consolidacao. meeting_url is filled by the core-create-meeting edge function. | - | - | - |
| `nps_responses` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `nps_responses` | `cycle_id` | `uuid` | não | FK | - |
| `nps_responses` | `respondent_user_id` | `uuid` | não | FK | - |
| `nps_responses` | `score` | `integer` | não | - | - |
| `nps_responses` | `comment` | `text` | sim | - | - |
| `nps_responses` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `nps_responses` | descrição | Formal NPS captured in the Consolidação reunion (Fase 7). | - | - | - |
| `onboarding_documents` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `onboarding_documents` | `engagement_id` | `uuid` | não | FK | - |
| `onboarding_documents` | `cycle_id` | `uuid` | sim | FK | - |
| `onboarding_documents` | `slot` | `text` | não | - | - |
| `onboarding_documents` | `file_path` | `text` | sim | - | - |
| `onboarding_documents` | `file_name` | `text` | sim | - | - |
| `onboarding_documents` | `mime_type` | `text` | sim | - | - |
| `onboarding_documents` | `size_bytes` | `bigint` | sim | - | - |
| `onboarding_documents` | `notes` | `text` | sim | - | - |
| `onboarding_documents` | `uploaded_by` | `uuid` | não | FK | - |
| `onboarding_documents` | `uploaded_at` | `timestamp with time zone` | não | - | `now()` |
| `onboarding_documents` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `onboarding_documents` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `onboarding_documents` | `analysis_status` | `text` | não | - | `'pending'::text` |
| `onboarding_documents` | `analysis_findings` | `jsonb` | sim | - | - |
| `onboarding_documents` | `analyzed_at` | `timestamp with time zone` | sim | - | - |
| `onboarding_documents` | `approved_by` | `uuid` | sim | FK | - |
| `onboarding_documents` | `approved_at` | `timestamp with time zone` | sim | - | - |
| `onboarding_documents` | `rejected_reason` | `text` | sim | - | - |
| `onboarding_documents` | `review_feedback` | `text` | sim | - | - |
| `onboarding_documents` | descrição | Documentos frios (faturamento, DRE, organograma, processos, indicadores) carregados pelo cliente na fase de Onboarding do ciclo CORE. Arquivos ficam no bucket core-documents; esta tabela guarda metadados + slot. | - | - | - |
| `perfil_ideal_area_views` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `perfil_ideal_area_views` | `cycle_id` | `uuid` | não | FK | - |
| `perfil_ideal_area_views` | `area_id` | `text` | não | - | - |
| `perfil_ideal_area_views` | `viewer_user_id` | `uuid` | não | FK | - |
| `perfil_ideal_area_views` | `viewed_at` | `timestamp with time zone` | não | - | `now()` |
| `plan_action_evidence_rejections` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `plan_action_evidence_rejections` | `progress_id` | `uuid` | não | FK | - |
| `plan_action_evidence_rejections` | `cycle_id` | `uuid` | não | FK | - |
| `plan_action_evidence_rejections` | `pilar` | `text` | não | - | - |
| `plan_action_evidence_rejections` | `evidence_note` | `text` | sim | - | - |
| `plan_action_evidence_rejections` | `evidence_url` | `text` | sim | - | - |
| `plan_action_evidence_rejections` | `evidence_file_paths` | `text[]` | sim | - | - |
| `plan_action_evidence_rejections` | `evidence_submitted_at` | `timestamp with time zone` | sim | - | - |
| `plan_action_evidence_rejections` | `rejection_reason` | `text` | não | - | - |
| `plan_action_evidence_rejections` | `rejected_by` | `uuid` | sim | - | - |
| `plan_action_evidence_rejections` | `rejected_at` | `timestamp with time zone` | não | - | `now()` |
| `plan_action_evidence_rejections` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `plan_action_evidence_rejections` | descrição | Snapshot de cada prova de execução rejeitada pelo consultor (Kanban Fase 5). Inserido por trigger em plan_action_progress; clients só leem. | - | - | - |
| `plan_action_progress` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `plan_action_progress` | `cycle_id` | `uuid` | não | FK | - |
| `plan_action_progress` | `pilar` | `text` | não | - | - |
| `plan_action_progress` | `action_key` | `text` | não | - | - |
| `plan_action_progress` | `week_number` | `integer` | não | - | - |
| `plan_action_progress` | `title` | `text` | não | - | - |
| `plan_action_progress` | `owner_name` | `text` | sim | - | - |
| `plan_action_progress` | `status` | `text` | não | - | `'pending'::text` |
| `plan_action_progress` | `evidence_url` | `text` | sim | - | - |
| `plan_action_progress` | `evidence_note` | `text` | sim | - | - |
| `plan_action_progress` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `plan_action_progress` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `plan_action_progress` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `plan_action_progress` | `evidence_file_paths` | `text[]` | sim | - | - |
| `plan_action_progress` | `evidence_status` | `text` | sim | - | - |
| `plan_action_progress` | `evidence_rejection_reason` | `text` | sim | - | - |
| `plan_action_progress` | `evidence_submitted_at` | `timestamp with time zone` | sim | - | - |
| `plan_action_progress` | `evidence_reviewed_at` | `timestamp with time zone` | sim | - | - |
| `plan_action_progress` | `evidence_reviewed_by` | `uuid` | sim | - | - |
| `plan_action_progress` | descrição | Rolling state of each action from Plano de 16 Semanas. | - | - | - |
| `subcriterio_scores` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `subcriterio_scores` | `cycle_id` | `uuid` | não | FK | - |
| `subcriterio_scores` | `pilar` | `text` | não | - | - |
| `subcriterio_scores` | `subcriterio` | `text` | não | - | - |
| `subcriterio_scores` | `respondent_kind` | `text` | não | - | - |
| `subcriterio_scores` | `respondent_id` | `uuid` | sim | - | - |
| `subcriterio_scores` | `nota` | `smallint` | não | - | - |
| `subcriterio_scores` | `rationale` | `text` | sim | - | - |
| `subcriterio_scores` | `confidence` | `text` | não | - | `'medium'::text` |
| `subcriterio_scores` | `scored_at` | `timestamp with time zone` | não | - | `now()` |
| `subcriterio_scores` | `scored_by_model` | `text` | sim | - | - |
| `subcriterio_scores` | descrição | Per-subcritério scores 1-5 emitted by the pilar agent consultants. Aggregation feeds core-compute-matriz (Phase 5). | - | - | - |

### Schema leads

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `leads` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `leads` | `email` | `text` | não | - | - |
| `leads` | `full_name` | `text` | sim | - | - |
| `leads` | `telefone` | `text` | sim | - | - |
| `leads` | `cargo` | `text` | sim | - | - |
| `leads` | `product_slug` | `text` | não | - | - |
| `leads` | `utm_source` | `text` | sim | - | - |
| `leads` | `utm_medium` | `text` | sim | - | - |
| `leads` | `utm_campaign` | `text` | sim | - | - |
| `leads` | `utm_content` | `text` | sim | - | - |
| `leads` | `converted_at` | `timestamp with time zone` | sim | - | - |
| `leads` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `mini_quiz_profile` | `lead_id` | `uuid` | não | PK, FK | - |
| `mini_quiz_profile` | `empresa` | `text` | sim | - | - |
| `mini_quiz_profile` | `segmento` | `text` | sim | - | - |
| `mini_quiz_profile` | `cargo` | `text` | sim | - | - |
| `mini_quiz_profile` | `numero_funcionarios` | `text` | sim | - | - |
| `mini_quiz_profile` | `funcionarios` | `text` | sim | - | - |
| `mini_quiz_profile` | `cnpj` | `text` | sim | - | - |
| `mini_quiz_profile` | `ticket_medio` | `text` | sim | - | - |
| `mini_quiz_profile` | `faturamento_medio` | `text` | sim | - | - |
| `mini_quiz_profile` | `possui_crm` | `text` | sim | - | - |
| `mini_quiz_profile` | `utiliza_ia` | `text` | sim | - | - |
| `mini_quiz_profile` | `quantos_vendedores` | `text` | sim | - | - |
| `mini_quiz_profile` | `gestor_projetos` | `text` | sim | - | - |
| `mini_quiz_profile` | `area_governanca` | `text` | sim | - | - |
| `mini_quiz_profile` | `area_sucesso_cliente` | `text` | sim | - | - |
| `mini_quiz_profile` | `trafego_pago` | `text` | sim | - | - |
| `mini_quiz_profile` | `melhor_canal_aquisicao` | `text` | sim | - | - |
| `mini_quiz_profile` | `diferencial_empresa` | `text` | sim | - | - |
| `mini_quiz_profile` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `mini_quiz_progress` | `lead_id` | `uuid` | não | PK, FK | - |
| `mini_quiz_progress` | `phase` | `text` | não | - | `'lead-form'::text` |
| `mini_quiz_progress` | `pillar_index` | `integer` | não | - | `0` |
| `mini_quiz_progress` | `question_index` | `integer` | não | - | `0` |
| `mini_quiz_progress` | `answers` | `jsonb` | não | - | `'{}'::jsonb` |
| `mini_quiz_progress` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `mini_quiz_progress` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `mini_quiz_submissions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `mini_quiz_submissions` | `lead_id` | `uuid` | sim | FK | - |
| `mini_quiz_submissions` | `respostas` | `jsonb` | não | - | - |
| `mini_quiz_submissions` | `scores` | `jsonb` | não | - | - |
| `mini_quiz_submissions` | `score_geral` | `numeric(3,1)` | não | - | - |
| `mini_quiz_submissions` | `estagio_geral` | `text` | não | - | - |
| `mini_quiz_submissions` | `gargalo_principal` | `text` | não | - | - |
| `mini_quiz_submissions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `turbo_funnel` | `phone` | `text` | não | PK | - |
| `turbo_funnel` | `nome` | `text` | sim | - | - |
| `turbo_funnel` | `stage` | `smallint` | não | - | `1` |
| `turbo_funnel` | `opted_out_at` | `timestamp with time zone` | sim | - | - |
| `turbo_funnel` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `turbo_funnel` | `tagged_at` | `timestamp with time zone` | sim | - | - |
| `turbo_funnel` | `last_error` | `text` | sim | - | - |
| `turbo_funnel` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `turbo_funnel` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `whatsapp_blast` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `whatsapp_blast` | `campaign` | `text` | não | - | - |
| `whatsapp_blast` | `nome` | `text` | sim | - | - |
| `whatsapp_blast` | `phone` | `text` | não | - | - |
| `whatsapp_blast` | `template_status` | `text` | não | - | `'pending'::text` |
| `whatsapp_blast` | `template_message_id` | `text` | sim | - | - |
| `whatsapp_blast` | `template_error` | `text` | sim | - | - |
| `whatsapp_blast` | `template_sent_at` | `timestamp with time zone` | sim | - | - |
| `whatsapp_blast` | `replied_at` | `timestamp with time zone` | sim | - | - |
| `whatsapp_blast` | `reply_message_id` | `text` | sim | - | - |
| `whatsapp_blast` | `reply_sent_at` | `timestamp with time zone` | sim | - | - |
| `whatsapp_blast` | `reply_error` | `text` | sim | - | - |
| `whatsapp_blast` | `clint_contact_id` | `text` | sim | - | - |
| `whatsapp_blast` | `clint_tagged_at` | `timestamp with time zone` | sim | - | - |
| `whatsapp_blast` | `clint_error` | `text` | sim | - | - |
| `whatsapp_blast` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `whatsapp_blast` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `whatsapp_blast` | `reply_outcome` | `text` | sim | - | - |
| `whatsapp_blast` | `clint_deal_id` | `text` | sim | - | - |
| `whatsapp_blast` | `clint_deal_at` | `timestamp with time zone` | sim | - | - |
| `whatsapp_blast` | `funnel_stage` | `smallint` | não | - | `1` |
| `whatsapp_blast` | `funnel_stage_at` | `timestamp with time zone` | sim | - | - |
| `whatsapp_blast` | `opted_out_at` | `timestamp with time zone` | sim | - | - |

### Schema match

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `banners` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `banners` | `title` | `text` | não | - | - |
| `banners` | `description` | `text` | sim | - | - |
| `banners` | `image_url` | `text` | sim | - | - |
| `banners` | `cta_label` | `text` | não | - | `'Saber mais'::text` |
| `banners` | `cta_url` | `text` | sim | - | - |
| `banners` | `starts_at` | `timestamp with time zone` | não | - | `now()` |
| `banners` | `ends_at` | `timestamp with time zone` | sim | - | - |
| `banners` | `sort_order` | `integer` | não | - | `0` |
| `banners` | `active` | `boolean` | não | - | `true` |
| `banners` | `created_by` | `uuid` | sim | FK | - |
| `banners` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `banners` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `branding` | `id` | `boolean` | não | PK | `true` |
| `branding` | `logo_url` | `text` | sim | - | - |
| `branding` | `sidebar_bg` | `text` | sim | - | - |
| `branding` | `canvas_bg` | `text` | sim | - | - |
| `branding` | `primary_color` | `text` | sim | - | - |
| `branding` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `branding` | `updated_by` | `uuid` | sim | FK | - |
| `branding` | `logo_light_url` | `text` | sim | - | - |
| `branding` | `logo_dark_url` | `text` | sim | - | - |
| `branding` | `icon_url` | `text` | sim | - | - |
| `branding` | `tagline` | `text` | sim | - | - |
| `branding` | `navy_color` | `text` | sim | - | - |
| `branding` | `navy_light_color` | `text` | sim | - | - |
| `branding` | `grey_medium_color` | `text` | sim | - | - |
| `branding` | `grey_shadow_color` | `text` | sim | - | - |
| `branding` | `page_bg_color` | `text` | sim | - | - |
| `branding` | `border_color` | `text` | sim | - | - |
| `branding` | `success_color` | `text` | sim | - | - |
| `branding` | descrição | Customizações visuais do Match (singleton). Aplicado via CSS vars no .match-theme — NÃO afeta outros produtos. | - | - | - |
| `company_recommendations` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `company_recommendations` | `from_company_id` | `uuid` | não | FK | - |
| `company_recommendations` | `to_company_id` | `uuid` | não | FK | - |
| `company_recommendations` | `target_name` | `text` | não | - | - |
| `company_recommendations` | `target_contact` | `text` | sim | - | - |
| `company_recommendations` | `note` | `text` | sim | - | - |
| `company_recommendations` | `status` | `text` | não | - | `'pending'::text` |
| `company_recommendations` | `created_by` | `uuid` | sim | FK | - |
| `company_recommendations` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `company_recommendations` | `responded_at` | `timestamp with time zone` | sim | - | - |
| `deals` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `deals` | `from_company_id` | `uuid` | não | FK | - |
| `deals` | `to_company_id` | `uuid` | não | FK | - |
| `deals` | `interest_id` | `uuid` | sim | FK | - |
| `deals` | `listing_id` | `uuid` | sim | FK | - |
| `deals` | `amount_cents` | `bigint` | não | - | - |
| `deals` | `closed_at` | `timestamp with time zone` | não | - | `now()` |
| `deals` | `confirmed_by` | `uuid` | sim | FK | - |
| `deals` | `notes` | `text` | sim | - | - |
| `deals` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `deals` | descrição | Vendas confirmadas dentro da plataforma Match (vendedor=from_company → comprador=to_company). Liga a um interest opcionalmente. amount_cents em BRL cents. | - | - | - |
| `discounts` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `discounts` | `owner_company_id` | `uuid` | não | FK | - |
| `discounts` | `terms` | `text` | não | - | - |
| `discounts` | `eligibility` | `text` | sim | - | - |
| `discounts` | `is_active` | `boolean` | não | - | `false` |
| `discounts` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `discounts` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `discounts` | descrição | STUB FASE 2 — modelo de descontos entre empresas-membro. Sem uso no MVP. Staff-only até a fase 2 expandir as policies. | - | - | - |
| `dm_messages` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `dm_messages` | `thread_id` | `uuid` | não | FK | - |
| `dm_messages` | `sender_company_id` | `uuid` | não | FK | - |
| `dm_messages` | `sender_user_id` | `uuid` | não | FK | - |
| `dm_messages` | `body` | `text` | não | - | - |
| `dm_messages` | `read_at` | `timestamp with time zone` | sim | - | - |
| `dm_messages` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `dm_messages` | `attachment_path` | `text` | sim | - | - |
| `dm_messages` | `attachment_name` | `text` | sim | - | - |
| `dm_messages` | `attachment_type` | `text` | sim | - | - |
| `dm_messages` | `attachment_size` | `bigint` | sim | - | - |
| `dm_messages` | descrição | Mensagens das DM threads. Ordenadas por created_at. read_at é stamp do destinatário. | - | - | - |
| `dm_threads` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `dm_threads` | `company_a_id` | `uuid` | não | FK | - |
| `dm_threads` | `company_b_id` | `uuid` | não | FK | - |
| `dm_threads` | `last_message_at` | `timestamp with time zone` | sim | - | - |
| `dm_threads` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `dm_threads` | descrição | DM thread entre duas empresas matchadas. Canonical ordering (company_a_id < company_b_id) evita duplicatas. | - | - | - |
| `featured_companies` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `featured_companies` | `company_id` | `uuid` | não | FK | - |
| `featured_companies` | `starts_at` | `timestamp with time zone` | não | - | `now()` |
| `featured_companies` | `ends_at` | `timestamp with time zone` | sim | - | - |
| `featured_companies` | `sort_order` | `integer` | não | - | `0` |
| `featured_companies` | `active` | `boolean` | não | - | `true` |
| `featured_companies` | `notes` | `text` | sim | - | - |
| `featured_companies` | `created_by` | `uuid` | sim | FK | - |
| `featured_companies` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `featured_companies` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `industries` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `industries` | `name` | `text` | não | - | - |
| `industries` | `name_normalized` | `text` | não | - | - |
| `industries` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `industries` | `created_by` | `uuid` | sim | FK | - |
| `industries` | descrição | Catálogo único de indústrias pro Match. Só admin/cs/consultor escrevem. Unicidade case-insensitive via name_normalized. | - | - | - |
| `interests` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `interests` | `from_company_id` | `uuid` | não | FK | - |
| `interests` | `to_company_id` | `uuid` | não | FK | - |
| `interests` | `from_user_id` | `uuid` | não | FK | - |
| `interests` | `status` | `text` | não | - | `'pending'::text` |
| `interests` | `notified_at` | `timestamp with time zone` | sim | - | - |
| `interests` | `mutual_at` | `timestamp with time zone` | sim | - | - |
| `interests` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `interests` | `read_at` | `timestamp with time zone` | sim | - | - |
| `interests` | `listing_id` | `uuid` | sim | FK | - |
| `interests` | `notify_email_status` | `text` | sim | - | - |
| `interests` | `notify_whatsapp_status` | `text` | sim | - | - |
| `interests` | `deal_status` | `text` | não | - | `'pending'::text` |
| `interests` | `deal_amount` | `numeric(14,2)` | sim | - | - |
| `interests` | `deal_updated_at` | `timestamp with time zone` | sim | - | - |
| `interests` | `deal_updated_by` | `uuid` | sim | FK | - |
| `interests` | descrição | Match clicks. UNIQUE(from,to) prevents duplicates. Reciprocal pair auto-flips to mutual via trigger. | - | - | - |
| `notification_templates` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `notification_templates` | `key` | `text` | não | - | - |
| `notification_templates` | `channel` | `text` | não | - | - |
| `notification_templates` | `subject` | `text` | sim | - | - |
| `notification_templates` | `body` | `text` | sim | - | - |
| `notification_templates` | `variables` | `jsonb` | não | - | `'[]'::jsonb` |
| `notification_templates` | `enabled` | `boolean` | não | - | `true` |
| `notification_templates` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `notification_templates` | `updated_by` | `uuid` | sim | FK | - |
| `notification_templates` | `title` | `text` | sim | - | - |
| `notification_templates` | `intro` | `text` | sim | - | - |
| `notification_templates` | `cta_label` | `text` | sim | - | - |
| `notification_templates` | `footer_note` | `text` | sim | - | - |
| `notification_templates` | descrição | Templates editáveis pelo admin pra notificações automáticas do Match (email/WhatsApp). | - | - | - |
| `product_images` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `product_images` | `product_id` | `uuid` | não | FK | - |
| `product_images` | `url` | `text` | não | - | - |
| `product_images` | `sort_order` | `integer` | não | - | `0` |
| `product_images` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `product_images` | descrição | Imagens por produto (até 8 enforcadas no front). A imagem com menor sort_order é a principal. | - | - | - |
| `profile_products` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `profile_products` | `profile_id` | `uuid` | não | FK | - |
| `profile_products` | `name` | `text` | não | - | - |
| `profile_products` | `description` | `text` | sim | - | - |
| `profile_products` | `sort_order` | `integer` | não | - | `0` |
| `profile_products` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `profile_products` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `profile_products` | `price` | `numeric` | sim | - | - |
| `profile_products` | `external_url` | `text` | sim | - | - |
| `profile_products` | `category` | `text` | sim | - | - |
| `profile_products` | `status` | `text` | não | - | `'active'::text` |
| `profile_products` | descrição | Produtos/serviços de cada perfil. N produtos por profile. | - | - | - |
| `profile_tags` | `profile_id` | `uuid` | não | PK, FK | - |
| `profile_tags` | `tag_id` | `uuid` | não | PK, FK | - |
| `profile_tags` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `profile_tags` | descrição | N:N entre perfis e o catálogo de tags. Limite de 5 por perfil enforced via trigger. | - | - | - |
| `profile_views` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `profile_views` | `profile_id` | `uuid` | não | FK | - |
| `profile_views` | `viewer_user_id` | `uuid` | sim | FK | - |
| `profile_views` | `viewer_company_id` | `uuid` | sim | FK | - |
| `profile_views` | `source` | `text` | sim | - | - |
| `profile_views` | `viewed_at` | `timestamp with time zone` | não | - | `now()` |
| `profiles` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `profiles` | `company_id` | `uuid` | não | FK | - |
| `profiles` | `pitch` | `text` | sim | - | - |
| `profiles` | `categories` | `text[]` | não | - | `'{}'::text[]` |
| `profiles` | `looking_for` | `text` | sim | - | - |
| `profiles` | `featured_image_url` | `text` | sim | - | - |
| `profiles` | `whatsapp_contact` | `text` | sim | - | - |
| `profiles` | `email_contact` | `text` | sim | - | - |
| `profiles` | `website` | `text` | sim | - | - |
| `profiles` | `instagram` | `text` | sim | - | - |
| `profiles` | `is_published` | `boolean` | não | - | `false` |
| `profiles` | `unpublished_at` | `timestamp with time zone` | sim | - | - |
| `profiles` | `last_edited_by` | `uuid` | sim | FK | - |
| `profiles` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `profiles` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `profiles` | `industry_id` | `uuid` | sim | FK | - |
| `profiles` | `google_place_id` | `text` | sim | - | - |
| `profiles` | `google_place_name` | `text` | sim | - | - |
| `profiles` | `google_place_address` | `text` | sim | - | - |
| `profiles` | `google_place_url` | `text` | sim | - | - |
| `profiles` | `place_ra` | `text` | sim | - | - |
| `profiles` | `banner_image_url` | `text` | sim | - | - |
| `profiles` | `display_name` | `text` | sim | - | - |
| `profiles` | `referral_code` | `text` | sim | - | - |
| `profiles` | `referred_by_user_id` | `uuid` | sim | FK | - |
| `profiles` | `program` | `text` | sim | - | - |
| `profiles` | descrição | Networking profile per company. Curated by owner; admins/cs/consultor can edit any. | - | - | - |
| `referrals` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `referrals` | `referrer_user_id` | `uuid` | não | FK | - |
| `referrals` | `referral_code` | `text` | não | - | - |
| `referrals` | `invited_email` | `text` | sim | - | - |
| `referrals` | `invited_user_id` | `uuid` | sim | FK | - |
| `referrals` | `status` | `text` | não | - | `'pending'::text` |
| `referrals` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `referrals` | `joined_at` | `timestamp with time zone` | sim | - | - |
| `referrals` | descrição | Log de convites. Uma linha por invite. status=pending até o convidado se cadastrar (vira joined + joined_at preenchido). | - | - | - |
| `tags` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `tags` | `name` | `text` | não | - | - |
| `tags` | `name_normalized` | `text` | não | - | - |
| `tags` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `tags` | `created_by` | `uuid` | sim | FK | - |
| `tags` | descrição | Catálogo único de tags pro Match. Só admin/cs/consultor escrevem. Unicidade case-insensitive via name_normalized. | - | - | - |
| `team` | `user_id` | `uuid` | não | PK, FK | - |
| `team` | `level` | `match.team_level` | não | - | - |
| `team` | `granted_at` | `timestamp with time zone` | não | - | `now()` |
| `team` | `granted_by` | `uuid` | sim | FK | - |
| `team` | `notes` | `text` | sim | - | - |
| `team` | descrição | Membros do time admin do Match (acesso a /match/admin). 3 levels: super_admin > admin > moderator. Ortogonal ao public.user_roles global. | - | - | - |

### Schema atlas

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `activity_definitions` | `activity_key` | `text` | não | PK | - |
| `activity_definitions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_definitions` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_definitions` | `kind` | `text` | não | - | - |
| `activity_definitions` | `day` | `integer` | não | - | - |
| `activity_definitions` | `bloco_id` | `integer` | não | - | - |
| `activity_definitions` | `order_in_block` | `integer` | não | - | - |
| `activity_definitions` | `title` | `text` | não | - | - |
| `activity_definitions` | `system_prompt` | `text` | sim | - | - |
| `activity_submissions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `activity_submissions` | `user_id` | `uuid` | não | FK | - |
| `activity_submissions` | `activity_key` | `text` | não | FK | - |
| `activity_submissions` | `day` | `integer` | não | - | - |
| `activity_submissions` | `bloco_id` | `integer` | não | - | - |
| `activity_submissions` | `input` | `jsonb` | não | - | - |
| `activity_submissions` | `output` | `jsonb` | não | - | - |
| `activity_submissions` | `model` | `text` | sim | - | - |
| `activity_submissions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_submissions` | descrição | Per-attempt history of Atlas activity submissions. activity_key references the catalog in atlas.activity_definitions. | - | - | - |
| `activity_submissions_archive` | `archive_id` | `uuid` | não | PK | `gen_random_uuid()` |
| `activity_submissions_archive` | `submission_id` | `uuid` | não | - | - |
| `activity_submissions_archive` | `user_id` | `uuid` | não | - | - |
| `activity_submissions_archive` | `activity_key` | `text` | não | - | - |
| `activity_submissions_archive` | `day` | `integer` | sim | - | - |
| `activity_submissions_archive` | `bloco_id` | `integer` | sim | - | - |
| `activity_submissions_archive` | `input` | `jsonb` | sim | - | - |
| `activity_submissions_archive` | `output` | `jsonb` | sim | - | - |
| `activity_submissions_archive` | `model` | `text` | sim | - | - |
| `activity_submissions_archive` | `created_at` | `timestamp with time zone` | sim | - | - |
| `activity_submissions_archive` | `reset_by` | `uuid` | sim | - | - |
| `activity_submissions_archive` | `reset_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_submissions_archive` | `reset_reason` | `text` | sim | - | - |
| `business_profiles` | `user_id` | `uuid` | não | PK, FK | - |
| `business_profiles` | `email` | `text` | não | - | - |
| `business_profiles` | `full_name` | `text` | não | - | - |
| `business_profiles` | `phone` | `text` | sim | - | - |
| `business_profiles` | `company_name` | `text` | sim | - | - |
| `business_profiles` | `segment` | `text` | sim | - | - |
| `business_profiles` | `main_product` | `text` | sim | - | - |
| `business_profiles` | `years_in_business` | `integer` | sim | - | - |
| `business_profiles` | `number_employees` | `integer` | sim | - | - |
| `business_profiles` | `current_monthly_revenue` | `text` | sim | - | - |
| `business_profiles` | `projected_annual_revenue` | `numeric` | sim | - | - |
| `business_profiles` | `average_ticket` | `numeric` | sim | - | - |
| `business_profiles` | `has_partners` | `boolean` | sim | - | - |
| `business_profiles` | `main_pain_points` | `text` | sim | - | - |
| `business_profiles` | `atlas_expectations` | `text` | sim | - | - |
| `business_profiles` | `website` | `text` | sim | - | - |
| `business_profiles` | `instagram_enterprise` | `text` | sim | - | - |
| `business_profiles` | `instagram_personal` | `text` | sim | - | - |
| `business_profiles` | `linkedin_personal` | `text` | sim | - | - |
| `business_profiles` | `linkedin_company` | `text` | sim | - | - |
| `business_profiles` | `tiktok_enterprise` | `text` | sim | - | - |
| `business_profiles` | `tiktok_personal` | `text` | sim | - | - |
| `business_profiles` | `profile_edits_used` | `integer` | não | - | `0` |
| `business_profiles` | `accepted_terms_at` | `timestamp with time zone` | sim | - | - |
| `business_profiles` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `business_profiles` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `business_profiles` | descrição | LEGADA (Fase 2c, 24/08/2026): não é mais lida nem escrita. O cadastro vive em shared.profiles + shared.companies e as dores/expectativas na atividade onboarding-atlas. Mantida temporariamente para conferência do backfill; quarentena no corte final. | - | - | - |
| `enrollment_events` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `enrollment_events` | `slug` | `text` | não | - | - |
| `enrollment_events` | `name` | `text` | não | - | - |
| `enrollment_events` | `access_code` | `text` | não | - | - |
| `enrollment_events` | `active` | `boolean` | não | - | `true` |
| `enrollment_events` | `venue_name` | `text` | sim | - | - |
| `enrollment_events` | `latitude` | `double precision` | sim | - | - |
| `enrollment_events` | `longitude` | `double precision` | sim | - | - |
| `enrollment_events` | `radius_meters` | `integer` | sim | - | - |
| `enrollment_events` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `enrollment_events` | `created_by` | `uuid` | sim | FK | - |
| `enrollment_events` | descrição | Atlas event catalog. One row per live cohort event. access_code retained for parity with Maestro tooling; Atlas login is standard BRL Labs auth. | - | - | - |
| `event_enrollments` | `user_id` | `uuid` | não | PK, FK | - |
| `event_enrollments` | `event_id` | `uuid` | não | FK | - |
| `event_enrollments` | `enrolled_at` | `timestamp with time zone` | não | - | `now()` |
| `event_enrollments` | descrição | Cohort metadata: an Atlas user enrolled via a specific event. | - | - | - |
| `program_state` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `program_state` | `unlocked_modules` | `integer[]` | não | - | `'{}'::integer[]` |
| `program_state` | `unlocked_tools` | `integer[]` | não | - | `'{}'::integer[]` |
| `program_state` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `program_state` | `updated_by` | `uuid` | sim | FK | - |
| `program_state` | `blocked_essenciais` | `integer[]` | não | - | `'{}'::integer[]` |
| `program_state` | descrição | Singleton row. unlocked_modules / unlocked_tools are arrays of 1-based positions admins toggle on/off. Realtime-published so all student clients see unlock changes immediately. | - | - | - |

### Schema salus

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `activity_definitions` | `activity_key` | `text` | não | PK | - |
| `activity_definitions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_definitions` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_definitions` | `kind` | `text` | não | - | - |
| `activity_definitions` | `day` | `integer` | não | - | - |
| `activity_definitions` | `bloco_id` | `integer` | não | - | - |
| `activity_definitions` | `order_in_block` | `integer` | não | - | - |
| `activity_definitions` | `title` | `text` | não | - | - |
| `activity_definitions` | `system_prompt` | `text` | sim | - | - |
| `activity_submissions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `activity_submissions` | `user_id` | `uuid` | não | FK | - |
| `activity_submissions` | `activity_key` | `text` | não | FK | - |
| `activity_submissions` | `day` | `integer` | não | - | - |
| `activity_submissions` | `bloco_id` | `integer` | não | - | - |
| `activity_submissions` | `input` | `jsonb` | não | - | - |
| `activity_submissions` | `output` | `jsonb` | não | - | - |
| `activity_submissions` | `model` | `text` | sim | - | - |
| `activity_submissions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_submissions` | descrição | Per-attempt history of Salus activity submissions. activity_key references the catalog in salus.activity_definitions. | - | - | - |
| `activity_submissions_archive` | `archive_id` | `uuid` | não | PK | `gen_random_uuid()` |
| `activity_submissions_archive` | `submission_id` | `uuid` | não | - | - |
| `activity_submissions_archive` | `user_id` | `uuid` | não | - | - |
| `activity_submissions_archive` | `activity_key` | `text` | não | - | - |
| `activity_submissions_archive` | `day` | `integer` | sim | - | - |
| `activity_submissions_archive` | `bloco_id` | `integer` | sim | - | - |
| `activity_submissions_archive` | `input` | `jsonb` | sim | - | - |
| `activity_submissions_archive` | `output` | `jsonb` | sim | - | - |
| `activity_submissions_archive` | `model` | `text` | sim | - | - |
| `activity_submissions_archive` | `created_at` | `timestamp with time zone` | sim | - | - |
| `activity_submissions_archive` | `reset_by` | `uuid` | sim | - | - |
| `activity_submissions_archive` | `reset_at` | `timestamp with time zone` | não | - | `now()` |
| `activity_submissions_archive` | `reset_reason` | `text` | sim | - | - |
| `business_profiles` | `user_id` | `uuid` | não | PK, FK | - |
| `business_profiles` | `email` | `text` | não | - | - |
| `business_profiles` | `full_name` | `text` | não | - | - |
| `business_profiles` | `phone` | `text` | sim | - | - |
| `business_profiles` | `company_name` | `text` | sim | - | - |
| `business_profiles` | `segment` | `text` | sim | - | - |
| `business_profiles` | `main_product` | `text` | sim | - | - |
| `business_profiles` | `years_in_business` | `integer` | sim | - | - |
| `business_profiles` | `number_employees` | `integer` | sim | - | - |
| `business_profiles` | `current_monthly_revenue` | `text` | sim | - | - |
| `business_profiles` | `projected_annual_revenue` | `numeric` | sim | - | - |
| `business_profiles` | `average_ticket` | `numeric` | sim | - | - |
| `business_profiles` | `has_partners` | `boolean` | sim | - | - |
| `business_profiles` | `main_pain_points` | `text` | sim | - | - |
| `business_profiles` | `salus_expectations` | `text` | sim | - | - |
| `business_profiles` | `website` | `text` | sim | - | - |
| `business_profiles` | `instagram_enterprise` | `text` | sim | - | - |
| `business_profiles` | `instagram_personal` | `text` | sim | - | - |
| `business_profiles` | `linkedin_personal` | `text` | sim | - | - |
| `business_profiles` | `linkedin_company` | `text` | sim | - | - |
| `business_profiles` | `tiktok_enterprise` | `text` | sim | - | - |
| `business_profiles` | `tiktok_personal` | `text` | sim | - | - |
| `business_profiles` | `profile_edits_used` | `integer` | não | - | `0` |
| `business_profiles` | `accepted_terms_at` | `timestamp with time zone` | sim | - | - |
| `business_profiles` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `business_profiles` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `business_profiles` | descrição | LEGADA (Fase 2c, 20/07/2026): não é mais lida nem escrita. O cadastro vive em shared.profiles + shared.companies e as dores/expectativas na atividade onboarding-salus. Mantida temporariamente para conferência do backfill; quarentena no corte final. | - | - | - |
| `enrollment_events` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `enrollment_events` | `slug` | `text` | não | - | - |
| `enrollment_events` | `name` | `text` | não | - | - |
| `enrollment_events` | `access_code` | `text` | não | - | - |
| `enrollment_events` | `active` | `boolean` | não | - | `true` |
| `enrollment_events` | `venue_name` | `text` | sim | - | - |
| `enrollment_events` | `latitude` | `double precision` | sim | - | - |
| `enrollment_events` | `longitude` | `double precision` | sim | - | - |
| `enrollment_events` | `radius_meters` | `integer` | sim | - | - |
| `enrollment_events` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `enrollment_events` | `created_by` | `uuid` | sim | FK | - |
| `enrollment_events` | descrição | Salus event catalog. One row per live cohort event. access_code retained for parity with Maestro tooling; Salus login is standard BRL Labs auth. | - | - | - |
| `event_enrollments` | `user_id` | `uuid` | não | PK, FK | - |
| `event_enrollments` | `event_id` | `uuid` | não | FK | - |
| `event_enrollments` | `enrolled_at` | `timestamp with time zone` | não | - | `now()` |
| `event_enrollments` | descrição | Cohort metadata: an Salus user enrolled via a specific event. | - | - | - |
| `program_state` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `program_state` | `unlocked_modules` | `integer[]` | não | - | `'{}'::integer[]` |
| `program_state` | `unlocked_tools` | `integer[]` | não | - | `'{}'::integer[]` |
| `program_state` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `program_state` | `updated_by` | `uuid` | sim | FK | - |
| `program_state` | `blocked_essenciais` | `integer[]` | não | - | `'{}'::integer[]` |
| `program_state` | descrição | Singleton row. unlocked_modules / unlocked_tools are arrays of 1-based positions admins toggle on/off. Realtime-published so all student clients see unlock changes immediately. | - | - | - |

### Schema vanguard

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `brand_audit_sessions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `brand_audit_sessions` | `company_id` | `uuid` | não | FK | - |
| `brand_audit_sessions` | `user_id` | `uuid` | não | FK | - |
| `brand_audit_sessions` | `instagram_username` | `text` | sim | - | - |
| `brand_audit_sessions` | `instagram_data` | `jsonb` | sim | - | - |
| `brand_audit_sessions` | `website_url` | `text` | sim | - | - |
| `brand_audit_sessions` | `segment` | `text` | sim | - | - |
| `brand_audit_sessions` | `main_product` | `text` | sim | - | - |
| `brand_audit_sessions` | `answers` | `jsonb` | não | - | `'{}'::jsonb` |
| `brand_audit_sessions` | `overall_score` | `numeric(3,1)` | sim | - | - |
| `brand_audit_sessions` | `overall_classification` | `text` | sim | - | - |
| `brand_audit_sessions` | `dimension_results` | `jsonb` | sim | - | - |
| `brand_audit_sessions` | `ai_insights` | `jsonb` | sim | - | - |
| `brand_audit_sessions` | `ai_status` | `text` | não | - | `'pending'::text` |
| `brand_audit_sessions` | `ai_error` | `text` | sim | - | - |
| `brand_audit_sessions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `brand_audit_sessions` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `brand_audit_sessions` | `logo_storage_path` | `text` | sim | - | - |
| `brand_audit_sessions` | `marketing_planning_progress` | `jsonb` | sim | - | - |
| `company_data` | `company_id` | `uuid` | não | PK, FK | - |
| `company_data` | `main_pain_points` | `text` | sim | - | - |
| `company_data` | `vanguard_expectations` | `text` | sim | - | - |
| `company_data` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `company_data` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `company_data` | `onboarding_completed_at` | `timestamp with time zone` | sim | - | - |
| `company_data` | `diagnostic_completed_at` | `timestamp with time zone` | sim | - | - |
| `company_data` | `devolutiva_completed_at` | `timestamp with time zone` | sim | - | - |
| `contacts_intake_pending` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `contacts_intake_pending` | `source` | `text` | não | - | `'brl_mail'::text` |
| `contacts_intake_pending` | `list_name` | `text` | sim | - | - |
| `contacts_intake_pending` | `email` | `text` | não | - | - |
| `contacts_intake_pending` | `name` | `text` | sim | - | - |
| `contacts_intake_pending` | `last_name` | `text` | sim | - | - |
| `contacts_intake_pending` | `phone` | `text` | sim | - | - |
| `contacts_intake_pending` | `company_text` | `text` | sim | - | - |
| `contacts_intake_pending` | `custom_fields` | `jsonb` | não | - | `'{}'::jsonb` |
| `contacts_intake_pending` | `imported_at` | `timestamp with time zone` | não | - | `now()` |
| `contacts_intake_pending` | `reviewed_by` | `uuid` | sim | FK | - |
| `contacts_intake_pending` | `reviewed_at` | `timestamp with time zone` | sim | - | - |
| `contacts_intake_pending` | `conversion_company_id` | `uuid` | sim | FK | - |
| `contacts_intake_pending` | `conversion_contact_id` | `uuid` | sim | FK | - |
| `contacts_intake_pending` | `notes` | `text` | sim | - | - |
| `contacts_intake_pending` | descrição | Contatos importados do BRL Mail que ainda não foram vinculados a uma empresa/contato no BRL-Labs. CS revisa e converte caso a caso. | - | - | - |
| `cs_cronograma_event_attendees` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `cs_cronograma_event_attendees` | `event_id` | `uuid` | não | FK | - |
| `cs_cronograma_event_attendees` | `consultant_id` | `uuid` | não | FK | - |
| `cs_cronograma_event_attendees` | `added_by` | `uuid` | sim | FK | - |
| `cs_cronograma_event_attendees` | `added_at` | `timestamp with time zone` | não | - | `now()` |
| `cs_cronograma_events` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `cs_cronograma_events` | `owner_id` | `uuid` | não | FK | - |
| `cs_cronograma_events` | `title` | `text` | não | - | - |
| `cs_cronograma_events` | `description` | `text` | sim | - | - |
| `cs_cronograma_events` | `event_date` | `date` | não | - | - |
| `cs_cronograma_events` | `start_time` | `time without time zone` | sim | - | - |
| `cs_cronograma_events` | `end_time` | `time without time zone` | sim | - | - |
| `cs_cronograma_events` | `location` | `text` | sim | - | - |
| `cs_cronograma_events` | `color` | `text` | sim | - | - |
| `cs_cronograma_events` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `cs_cronograma_events` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `cs_cronograma_events` | `team` | `text` | não | - | - |
| `cs_notification_state` | `user_id` | `uuid` | não | PK, FK | - |
| `cs_notification_state` | `last_seen_at` | `timestamp with time zone` | não | - | `now()` |
| `cs_notification_state` | `dismissed_keys` | `text[]` | não | - | `'{}'::text[]` |
| `cs_notification_state` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `cs_notification_state` | `product` | `text` | não | PK | `'vanguard'::text` |
| `diagnostic_answers` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostic_answers` | `session_id` | `uuid` | não | FK | - |
| `diagnostic_answers` | `question_id` | `uuid` | não | FK | - |
| `diagnostic_answers` | `value` | `jsonb` | não | - | - |
| `diagnostic_answers` | `raw_score` | `numeric(3,2)` | sim | - | - |
| `diagnostic_answers` | `adjusted_score` | `numeric(3,2)` | sim | - | - |
| `diagnostic_answers` | `evidence_url` | `text` | sim | - | - |
| `diagnostic_answers` | `evidence_verified` | `boolean` | sim | - | `false` |
| `diagnostic_answers` | `notes` | `text` | sim | - | - |
| `diagnostic_answers` | `answered_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostic_block_scores` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostic_block_scores` | `session_id` | `uuid` | não | FK | - |
| `diagnostic_block_scores` | `block_id` | `uuid` | não | FK | - |
| `diagnostic_block_scores` | `raw_score` | `numeric(3,2)` | sim | - | - |
| `diagnostic_block_scores` | `weighted_score` | `numeric(3,2)` | sim | - | - |
| `diagnostic_block_scores` | `maturity_level` | `text` | sim | - | - |
| `diagnostic_block_scores` | `calculated_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostic_blocks` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostic_blocks` | `diagnostic_id` | `uuid` | não | FK | - |
| `diagnostic_blocks` | `name` | `text` | não | - | - |
| `diagnostic_blocks` | `slug` | `text` | não | - | - |
| `diagnostic_blocks` | `description` | `text` | sim | - | - |
| `diagnostic_blocks` | `icon` | `text` | sim | - | - |
| `diagnostic_blocks` | `order_index` | `integer` | sim | - | `0` |
| `diagnostic_blocks` | `weight` | `numeric(3,2)` | sim | - | `1.0` |
| `diagnostic_blocks` | `config` | `jsonb` | sim | - | `'{}'::jsonb` |
| `diagnostic_blocks` | `is_active` | `boolean` | sim | - | `true` |
| `diagnostic_blocks` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostic_blocks` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostic_questions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostic_questions` | `block_id` | `uuid` | não | FK | - |
| `diagnostic_questions` | `text` | `text` | não | - | - |
| `diagnostic_questions` | `description` | `text` | sim | - | - |
| `diagnostic_questions` | `input_type` | `text` | não | - | - |
| `diagnostic_questions` | `order_index` | `integer` | sim | - | `0` |
| `diagnostic_questions` | `is_required` | `boolean` | sim | - | `true` |
| `diagnostic_questions` | `weight` | `numeric(3,2)` | sim | - | `1.0` |
| `diagnostic_questions` | `config` | `jsonb` | sim | - | `'{}'::jsonb` |
| `diagnostic_questions` | `requires_evidence` | `boolean` | sim | - | `false` |
| `diagnostic_questions` | `evidence_description` | `text` | sim | - | - |
| `diagnostic_questions` | `is_active` | `boolean` | sim | - | `true` |
| `diagnostic_questions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostic_questions` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostic_sessions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostic_sessions` | `company_id` | `uuid` | não | FK | - |
| `diagnostic_sessions` | `diagnostic_id` | `uuid` | não | FK | - |
| `diagnostic_sessions` | `respondent_id` | `uuid` | sim | FK | - |
| `diagnostic_sessions` | `status` | `diagnostic_status` | não | - | `'not_started'::diagnostic_status` |
| `diagnostic_sessions` | `current_block_id` | `uuid` | sim | FK | - |
| `diagnostic_sessions` | `current_question_index` | `integer` | sim | - | `0` |
| `diagnostic_sessions` | `overall_score` | `numeric(5,1)` | sim | - | - |
| `diagnostic_sessions` | `maturity_level` | `text` | sim | - | - |
| `diagnostic_sessions` | `started_at` | `timestamp with time zone` | sim | - | - |
| `diagnostic_sessions` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `diagnostic_sessions` | `reviewed_at` | `timestamp with time zone` | sim | - | - |
| `diagnostic_sessions` | `reviewed_by` | `uuid` | sim | FK | - |
| `diagnostic_sessions` | `notes` | `text` | sim | - | - |
| `diagnostic_sessions` | `metadata` | `jsonb` | sim | - | `'{}'::jsonb` |
| `diagnostic_sessions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostic_sessions` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostic_templates` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostic_templates` | `name` | `text` | não | - | - |
| `diagnostic_templates` | `slug` | `text` | não | - | - |
| `diagnostic_templates` | `description` | `text` | sim | - | - |
| `diagnostic_templates` | `version` | `text` | sim | - | `'1.0'::text` |
| `diagnostic_templates` | `is_active` | `boolean` | sim | - | `true` |
| `diagnostic_templates` | `config` | `jsonb` | sim | - | `'{}'::jsonb` |
| `diagnostic_templates` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostic_templates` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `health_score_events` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `health_score_events` | `company_id` | `uuid` | não | FK | - |
| `health_score_events` | `delta` | `integer` | não | - | - |
| `health_score_events` | `reason` | `text` | não | - | - |
| `health_score_events` | `source_table` | `text` | não | - | - |
| `health_score_events` | `source_id` | `uuid` | sim | - | - |
| `health_score_events` | `source_event` | `text` | não | - | - |
| `health_score_events` | `created_by` | `uuid` | sim | - | - |
| `health_score_events` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `health_score_events` | `reversed_at` | `timestamp with time zone` | sim | - | - |
| `health_score_events` | `reversed_by` | `uuid` | sim | - | - |
| `health_score_events` | `reversed_reason` | `text` | sim | - | - |
| `kr_evidence_feedback` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `kr_evidence_feedback` | `review_id` | `uuid` | sim | FK | - |
| `kr_evidence_feedback` | `company_id` | `uuid` | não | FK | - |
| `kr_evidence_feedback` | `consulting_session_id` | `uuid` | não | FK | - |
| `kr_evidence_feedback` | `kr_number` | `integer` | não | - | - |
| `kr_evidence_feedback` | `action_index` | `integer` | não | - | - |
| `kr_evidence_feedback` | `decision` | `text` | sim | - | - |
| `kr_evidence_feedback` | `feedback_text` | `text` | sim | - | - |
| `kr_evidence_feedback` | `links` | `jsonb` | não | - | `'[]'::jsonb` |
| `kr_evidence_feedback` | `attachments` | `jsonb` | não | - | `'[]'::jsonb` |
| `kr_evidence_feedback` | `created_by` | `uuid` | sim | FK | - |
| `kr_evidence_feedback` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `kr_evidence_feedback` | descrição | Feedback do consultor (texto + links + documentos) por ação de KR (Vanguard), em thread. Acompanha aprovação ou reprovação. Só staff escreve; cliente lê. BRL-145. | - | - | - |
| `kr_evidence_rejections` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `kr_evidence_rejections` | `review_id` | `uuid` | não | FK | - |
| `kr_evidence_rejections` | `company_id` | `uuid` | não | - | - |
| `kr_evidence_rejections` | `consulting_session_id` | `uuid` | não | - | - |
| `kr_evidence_rejections` | `kr_number` | `integer` | não | - | - |
| `kr_evidence_rejections` | `action_index` | `integer` | não | - | - |
| `kr_evidence_rejections` | `action_title` | `text` | sim | - | - |
| `kr_evidence_rejections` | `evidence_note` | `text` | sim | - | - |
| `kr_evidence_rejections` | `evidence_file_url` | `text` | sim | - | - |
| `kr_evidence_rejections` | `evidence_file_name` | `text` | sim | - | - |
| `kr_evidence_rejections` | `evidence_submitted_at` | `timestamp with time zone` | sim | - | - |
| `kr_evidence_rejections` | `rejection_reason` | `text` | não | - | - |
| `kr_evidence_rejections` | `rejected_by` | `uuid` | sim | - | - |
| `kr_evidence_rejections` | `rejected_at` | `timestamp with time zone` | não | - | `now()` |
| `kr_evidence_rejections` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `kr_evidence_rejections` | descrição | Snapshot de cada prova de KR reprovada pelo consultor (Vanguard). Inserido por trigger em kr_evidence_review; clients só leem. | - | - | - |
| `kr_evidence_review` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `kr_evidence_review` | `company_id` | `uuid` | não | FK | - |
| `kr_evidence_review` | `consulting_session_id` | `uuid` | não | FK | - |
| `kr_evidence_review` | `kr_number` | `integer` | não | - | - |
| `kr_evidence_review` | `action_index` | `integer` | não | - | - |
| `kr_evidence_review` | `action_title` | `text` | sim | - | - |
| `kr_evidence_review` | `evidence_note` | `text` | sim | - | - |
| `kr_evidence_review` | `evidence_file_url` | `text` | sim | - | - |
| `kr_evidence_review` | `evidence_file_name` | `text` | sim | - | - |
| `kr_evidence_review` | `evidence_status` | `text` | não | - | `'submitted'::text` |
| `kr_evidence_review` | `evidence_rejection_reason` | `text` | sim | - | - |
| `kr_evidence_review` | `evidence_submitted_at` | `timestamp with time zone` | sim | - | `now()` |
| `kr_evidence_review` | `evidence_reviewed_at` | `timestamp with time zone` | sim | - | - |
| `kr_evidence_review` | `evidence_reviewed_by` | `uuid` | sim | FK | - |
| `kr_evidence_review` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `kr_evidence_review` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `kr_evidence_review` | descrição | Revisão da prova de execução de cada ação de KR (Vanguard). submitted → approved \| rejected. Espelha o fluxo do Kanban Fase 5 do CORE. | - | - | - |
| `monitoria_presencas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `monitoria_presencas` | `monitoria_id` | `uuid` | não | FK | - |
| `monitoria_presencas` | `user_id` | `uuid` | não | FK | - |
| `monitoria_presencas` | `created_at` | `timestamp with time zone` | sim | - | `now()` |
| `monitorias` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `monitorias` | `tema` | `text` | não | - | - |
| `monitorias` | `descricao` | `text` | sim | - | - |
| `monitorias` | `data` | `date` | não | - | - |
| `monitorias` | `horario` | `time without time zone` | não | - | - |
| `monitorias` | `apresentador_id` | `uuid` | sim | FK | - |
| `monitorias` | `link` | `text` | sim | - | - |
| `monitorias` | `imagem_url` | `text` | sim | - | - |
| `monitorias` | `is_active` | `boolean` | sim | - | `true` |
| `monitorias` | `created_at` | `timestamp with time zone` | sim | - | `now()` |
| `monitorias` | `updated_at` | `timestamp with time zone` | sim | - | `now()` |
| `monitorias` | `material_path` | `text` | sim | - | - |
| `monitorias` | `material_released` | `boolean` | não | - | `false` |
| `nps_questions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `nps_questions` | `survey_type` | `text` | não | - | `'consulting'::text` |
| `nps_questions` | `question_key` | `text` | não | - | - |
| `nps_questions` | `question_text` | `text` | não | - | - |
| `nps_questions` | `question_type` | `text` | não | - | `'scale'::text` |
| `nps_questions` | `is_required` | `boolean` | não | - | `true` |
| `nps_questions` | `scale_min` | `integer` | sim | - | - |
| `nps_questions` | `scale_max` | `integer` | sim | - | - |
| `nps_questions` | `low_label` | `text` | sim | - | - |
| `nps_questions` | `high_label` | `text` | sim | - | - |
| `nps_questions` | `sort_order` | `integer` | não | - | `0` |
| `nps_questions` | `is_active` | `boolean` | não | - | `true` |
| `nps_questions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `nps_surveys` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `nps_surveys` | `company_id` | `uuid` | não | FK | - |
| `nps_surveys` | `user_id` | `uuid` | não | FK | - |
| `nps_surveys` | `consultant_id` | `uuid` | sim | FK | - |
| `nps_surveys` | `diagnostic_session_id` | `uuid` | sim | FK | - |
| `nps_surveys` | `program_indication` | `smallint` | não | - | - |
| `nps_surveys` | `consultoria` | `smallint` | sim | - | - |
| `nps_surveys` | `feedback` | `text` | sim | - | - |
| `nps_surveys` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `nps_surveys` | `survey_type` | `text` | não | - | `'consulting'::text` |
| `nps_surveys` | `monitoria_id` | `uuid` | sim | FK | - |
| `nps_surveys` | `feedback_extra` | `text` | sim | - | - |
| `nps_surveys` | `consulting_session_id` | `uuid` | sim | FK | - |
| `report_diffs` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `report_diffs` | `session_id` | `uuid` | não | FK | - |
| `report_diffs` | `report_type` | `text` | não | - | - |
| `report_diffs` | `original` | `jsonb` | não | - | - |
| `report_diffs` | `edited` | `jsonb` | não | - | - |
| `report_diffs` | `diff` | `jsonb` | não | - | - |
| `report_diffs` | `diff_summary` | `text` | sim | - | - |
| `report_diffs` | `change_count` | `integer` | sim | - | `0` |
| `report_diffs` | `approved_by` | `uuid` | sim | - | - |
| `report_diffs` | `company_id` | `uuid` | sim | - | - |
| `report_diffs` | `created_at` | `timestamp with time zone` | sim | - | `now()` |
| `trilha_aula_comments` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilha_aula_comments` | `aula_id` | `uuid` | não | FK | - |
| `trilha_aula_comments` | `user_id` | `uuid` | não | FK | - |
| `trilha_aula_comments` | `content` | `text` | não | - | - |
| `trilha_aula_comments` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `trilha_aula_completions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilha_aula_completions` | `aula_id` | `uuid` | não | FK | - |
| `trilha_aula_completions` | `user_id` | `uuid` | não | FK | - |
| `trilha_aula_completions` | `completed_at` | `timestamp with time zone` | não | - | `now()` |
| `trilha_aula_completions` | `attempts_used` | `smallint` | não | - | `0` |
| `trilha_aula_likes` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilha_aula_likes` | `aula_id` | `uuid` | não | FK | - |
| `trilha_aula_likes` | `user_id` | `uuid` | não | FK | - |
| `trilha_aula_likes` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `trilha_aula_ratings` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilha_aula_ratings` | `aula_id` | `uuid` | não | FK | - |
| `trilha_aula_ratings` | `user_id` | `uuid` | não | FK | - |
| `trilha_aula_ratings` | `rating` | `smallint` | não | - | - |
| `trilha_aula_ratings` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `trilha_aula_video_progress` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilha_aula_video_progress` | `aula_id` | `uuid` | não | FK | - |
| `trilha_aula_video_progress` | `user_id` | `uuid` | não | FK | - |
| `trilha_aula_video_progress` | `percent_watched` | `integer` | não | - | `0` |
| `trilha_aula_video_progress` | `reached_50` | `boolean` | não | - | `false` |
| `trilha_aula_video_progress` | `reached_100` | `boolean` | não | - | `false` |
| `trilha_aula_video_progress` | `last_updated_at` | `timestamp with time zone` | não | - | `now()` |
| `trilha_aula_video_progress` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `trilha_aulas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilha_aulas` | `module_id` | `uuid` | não | FK | - |
| `trilha_aulas` | `title` | `text` | não | - | - |
| `trilha_aulas` | `description` | `text` | sim | - | - |
| `trilha_aulas` | `duration` | `text` | sim | - | - |
| `trilha_aulas` | `panda_video_url` | `text` | não | - | - |
| `trilha_aulas` | `thumbnail_url` | `text` | sim | - | - |
| `trilha_aulas` | `sort_order` | `integer` | não | - | `0` |
| `trilha_aulas` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `trilha_aulas` | `panda_video_id` | `text` | sim | - | - |
| `trilha_aulas` | `alpaclass_lesson_id` | `bigint` | sim | - | - |
| `trilha_materiais` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilha_materiais` | `modulo_id` | `uuid` | não | FK | - |
| `trilha_materiais` | `aula_id` | `uuid` | sim | FK | - |
| `trilha_materiais` | `title` | `text` | não | - | - |
| `trilha_materiais` | `file_path` | `text` | não | - | - |
| `trilha_materiais` | `file_name` | `text` | não | - | - |
| `trilha_materiais` | `file_size` | `bigint` | sim | - | - |
| `trilha_materiais` | `mime_type` | `text` | não | - | `'application/pdf'::text` |
| `trilha_materiais` | `sort_order` | `integer` | não | - | `0` |
| `trilha_materiais` | `alpaclass_content_id` | `bigint` | sim | - | - |
| `trilha_materiais` | `alpaclass_module_id` | `bigint` | sim | - | - |
| `trilha_materiais` | `alpaclass_lesson_id` | `bigint` | sim | - | - |
| `trilha_materiais` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `trilha_materiais` | descrição | PDFs para download (ebooks/apostilas) de uma trilha, por módulo e opcionalmente por aula. Arquivos no bucket vanguard-course-materials. | - | - | - |
| `trilha_modulos` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilha_modulos` | `title` | `text` | não | - | - |
| `trilha_modulos` | `description` | `text` | sim | - | - |
| `trilha_modulos` | `sort_order` | `integer` | não | - | `0` |
| `trilha_modulos` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `trilha_modulos` | `panda_folder_id` | `text` | sim | - | - |
| `trilha_modulos` | `alpaclass_content_id` | `bigint` | sim | - | - |
| `trilha_modulos` | `alpaclass_module_id` | `bigint` | sim | - | - |
| `trilhas_questions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilhas_questions` | `aula_id` | `uuid` | não | FK | - |
| `trilhas_questions` | `text` | `text` | não | - | - |
| `trilhas_questions` | `description` | `text` | sim | - | - |
| `trilhas_questions` | `input_type` | `text` | não | - | `'text'::text` |
| `trilhas_questions` | `config` | `jsonb` | sim | - | `'{}'::jsonb` |
| `trilhas_questions` | `order_index` | `integer` | não | - | `0` |
| `trilhas_questions` | `is_required` | `boolean` | não | - | `true` |
| `trilhas_questions` | `is_active` | `boolean` | não | - | `true` |
| `trilhas_questions` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `trilhas_responses` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilhas_responses` | `question_id` | `uuid` | não | FK | - |
| `trilhas_responses` | `user_id` | `uuid` | não | FK | - |
| `trilhas_responses` | `value` | `jsonb` | não | - | - |
| `trilhas_responses` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `trilhas_responses_archive` | `archive_id` | `uuid` | não | PK | `gen_random_uuid()` |
| `trilhas_responses_archive` | `response_id` | `uuid` | não | - | - |
| `trilhas_responses_archive` | `question_id` | `uuid` | não | - | - |
| `trilhas_responses_archive` | `user_id` | `uuid` | não | - | - |
| `trilhas_responses_archive` | `value` | `jsonb` | sim | - | - |
| `trilhas_responses_archive` | `created_at` | `timestamp with time zone` | sim | - | - |
| `trilhas_responses_archive` | `reset_by` | `uuid` | sim | - | - |
| `trilhas_responses_archive` | `reset_at` | `timestamp with time zone` | não | - | `now()` |
| `trilhas_responses_archive` | `reset_reason` | `text` | sim | - | - |
| `user_onboarding` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `user_onboarding` | `user_id` | `uuid` | não | - | - |
| `user_onboarding` | `boas_vindas_completed` | `boolean` | sim | - | `false` |
| `user_onboarding` | `palavras_ceo_completed` | `boolean` | sim | - | `false` |
| `user_onboarding` | `modo_trabalho_completed` | `boolean` | sim | - | `false` |
| `user_onboarding` | `sobre_programa_completed` | `boolean` | sim | - | `false` |
| `user_onboarding` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `user_onboarding` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `user_onboarding` | `updated_at` | `timestamp with time zone` | não | - | `now()` |

### Schema academia

| Entidade | Atributo | Tipo PostgreSQL | Aceita nulo | Chave | Default |
| --- | --- | --- | --- | --- | --- |
| `acessos_diarios` | `matricula_id` | `uuid` | não | PK, FK | - |
| `acessos_diarios` | `dia` | `date` | não | PK | - |
| `acessos_diarios` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `acessos_diarios` | descrição | Um dia de acesso do aluno, uma linha. É a fonte da verdade da sequência: `academia.sequencia` é derivada daqui e pode ser reconstruída a partir daqui se a regra da sequência mudar. | - | - | - |
| `atividade_log` | `id` | `bigint` | não | PK | - |
| `atividade_log` | `matricula_id` | `uuid` | sim | FK | - |
| `atividade_log` | `user_id` | `uuid` | não | - | - |
| `atividade_log` | `company_id` | `uuid` | não | - | - |
| `atividade_log` | `event_type` | `text` | não | - | - |
| `atividade_log` | `ref_schema` | `text` | sim | - | - |
| `atividade_log` | `ref_table` | `text` | sim | - | - |
| `atividade_log` | `ref_id` | `uuid` | sim | - | - |
| `atividade_log` | `payload` | `jsonb` | não | - | `'{}'::jsonb` |
| `atividade_log` | `occurred_at` | `timestamp with time zone` | não | - | `now()` |
| `aula_completions` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `aula_completions` | `aula_id` | `uuid` | não | FK | - |
| `aula_completions` | `matricula_id` | `uuid` | não | FK | - |
| `aula_completions` | `user_id` | `uuid` | não | - | - |
| `aula_completions` | `company_id` | `uuid` | não | - | - |
| `aula_completions` | `completed_at` | `timestamp with time zone` | não | - | `now()` |
| `aula_completions` | `attempts_used` | `smallint` | não | - | `0` |
| `aula_video_progress` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `aula_video_progress` | `aula_id` | `uuid` | não | FK | - |
| `aula_video_progress` | `matricula_id` | `uuid` | não | FK | - |
| `aula_video_progress` | `user_id` | `uuid` | não | - | - |
| `aula_video_progress` | `company_id` | `uuid` | não | - | - |
| `aula_video_progress` | `percent_watched` | `integer` | não | - | `0` |
| `aula_video_progress` | `last_position_seconds` | `integer` | não | - | `0` |
| `aula_video_progress` | `reached_50` | `boolean` | não | - | `false` |
| `aula_video_progress` | `reached_100` | `boolean` | não | - | `false` |
| `aula_video_progress` | `watch_seconds` | `integer` | não | - | `0` |
| `aula_video_progress` | `first_started_at` | `timestamp with time zone` | não | - | `now()` |
| `aula_video_progress` | `last_updated_at` | `timestamp with time zone` | não | - | `now()` |
| `aulas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `aulas` | `modulo_id` | `uuid` | não | FK | - |
| `aulas` | `title` | `text` | não | - | - |
| `aulas` | `description` | `text` | sim | - | - |
| `aulas` | `duration` | `text` | sim | - | - |
| `aulas` | `duration_seconds` | `integer` | sim | - | - |
| `aulas` | `panda_video_url` | `text` | não | - | - |
| `aulas` | `panda_video_id` | `text` | sim | - | - |
| `aulas` | `thumbnail_url` | `text` | sim | - | - |
| `aulas` | `sort_order` | `integer` | não | - | `0` |
| `aulas` | `is_published` | `boolean` | não | - | `false` |
| `aulas` | `deleted_at` | `timestamp with time zone` | sim | - | - |
| `aulas` | `alpaclass_lesson_id` | `bigint` | sim | - | - |
| `aulas` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `aulas` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `aulas` | `created_by` | `uuid` | sim | FK | - |
| `aulas` | `capa_url` | `text` | sim | - | - |
| `avaliacoes` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `avaliacoes` | `scope` | `academia.avaliacao_scope` | não | - | - |
| `avaliacoes` | `kind` | `academia.avaliacao_kind` | não | - | - |
| `avaliacoes` | `modulo_id` | `uuid` | sim | FK | - |
| `avaliacoes` | `aula_id` | `uuid` | sim | FK | - |
| `avaliacoes` | `title` | `text` | não | - | - |
| `avaliacoes` | `description` | `text` | sim | - | - |
| `avaliacoes` | `instructions` | `text` | sim | - | - |
| `avaliacoes` | `trigger_at_seconds` | `integer` | sim | - | - |
| `avaliacoes` | `trigger_at_percent` | `smallint` | sim | - | - |
| `avaliacoes` | `blocks_video` | `boolean` | não | - | `true` |
| `avaliacoes` | `passing_score` | `numeric(5,2)` | sim | - | - |
| `avaliacoes` | `max_attempts` | `smallint` | sim | - | - |
| `avaliacoes` | `time_limit_seconds` | `integer` | sim | - | - |
| `avaliacoes` | `shuffle_questions` | `boolean` | não | - | `false` |
| `avaliacoes` | `show_feedback` | `text` | não | - | `'after_submit'::text` |
| `avaliacoes` | `is_published` | `boolean` | não | - | `false` |
| `avaliacoes` | `sort_order` | `integer` | não | - | `0` |
| `avaliacoes` | `config` | `jsonb` | não | - | `'{}'::jsonb` |
| `avaliacoes` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `avaliacoes` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `avaliacoes` | `created_by` | `uuid` | sim | FK | - |
| `avaliacoes` | `disciplina_id` | `uuid` | sim | FK | - |
| `avaliacoes` | `require_correct` | `boolean` | não | - | `false` |
| `boas_vindas_passos` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `boas_vindas_passos` | `title` | `text` | não | - | - |
| `boas_vindas_passos` | `subtitle` | `text` | sim | - | - |
| `boas_vindas_passos` | `body` | `text` | sim | - | - |
| `boas_vindas_passos` | `panda_video_url` | `text` | não | - | - |
| `boas_vindas_passos` | `panda_video_id` | `text` | sim | - | - |
| `boas_vindas_passos` | `thumbnail_url` | `text` | sim | - | - |
| `boas_vindas_passos` | `order_index` | `integer` | não | - | `0` |
| `boas_vindas_passos` | `is_published` | `boolean` | não | - | `true` |
| `boas_vindas_passos` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `boas_vindas_passos` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `boas_vindas_passos` | `created_by` | `uuid` | sim | FK | - |
| `boas_vindas_progresso` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `boas_vindas_progresso` | `passo_id` | `uuid` | não | FK | - |
| `boas_vindas_progresso` | `matricula_id` | `uuid` | não | FK | - |
| `boas_vindas_progresso` | `user_id` | `uuid` | não | - | - |
| `boas_vindas_progresso` | `company_id` | `uuid` | não | - | - |
| `boas_vindas_progresso` | `confirmed_at` | `timestamp with time zone` | não | - | `now()` |
| `certificado_modelo` | `id` | `boolean` | não | PK | `true` |
| `certificado_modelo` | `file_path` | `text` | não | - | - |
| `certificado_modelo` | `file_name` | `text` | não | - | - |
| `certificado_modelo` | `uploaded_by` | `uuid` | sim | FK | - |
| `certificado_modelo` | `uploaded_at` | `timestamp with time zone` | não | - | `now()` |
| `certificado_modelo` | `nome_topo_pct` | `numeric(5,2)` | não | - | `52` |
| `certificado_modelo` | `nome_tamanho` | `integer` | não | - | `28` |
| `certificado_modelo` | `nome_x_pct` | `numeric(5,2)` | não | - | `50` |
| `certificado_modelo` | descrição | PDF do certificado, subido pela equipe e entregue igual a todo aluno que concluir. Uma linha só, por construção. | - | - | - |
| `cs_pool` | `user_id` | `uuid` | não | PK, FK | - |
| `cs_pool` | `active` | `boolean` | não | - | `true` |
| `cs_pool` | `notes` | `text` | sim | - | - |
| `cs_pool` | `added_at` | `timestamp with time zone` | não | - | `now()` |
| `cs_pool` | `papel` | `text` | não | PK | `'professor'::text` |
| `cs_pool` | descrição | Professores que atendem as reuniões da Academia. A mesma pessoa PODE estar nos rosters do CORE: desde 20260828 a disponibilidade é calculada sobre a agenda da pessoa nos três produtos (shared.horario_ocupado_da_pessoa), então reunião num produto bloqueia o horário nos outros. | - | - | - |
| `diagnostico_bloco_scores` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostico_bloco_scores` | `sessao_id` | `uuid` | não | FK | - |
| `diagnostico_bloco_scores` | `bloco_id` | `uuid` | não | FK | - |
| `diagnostico_bloco_scores` | `raw_score` | `numeric(5,2)` | sim | - | - |
| `diagnostico_bloco_scores` | `weighted_score` | `numeric(5,2)` | sim | - | - |
| `diagnostico_bloco_scores` | `maturity_level` | `text` | sim | - | - |
| `diagnostico_bloco_scores` | `calculated_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_blocos` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostico_blocos` | `title` | `text` | não | - | - |
| `diagnostico_blocos` | `slug` | `text` | não | - | - |
| `diagnostico_blocos` | `description` | `text` | sim | - | - |
| `diagnostico_blocos` | `icon` | `text` | sim | - | - |
| `diagnostico_blocos` | `order_index` | `integer` | não | - | `0` |
| `diagnostico_blocos` | `weight` | `numeric(3,2)` | não | - | `1.0` |
| `diagnostico_blocos` | `is_published` | `boolean` | não | - | `false` |
| `diagnostico_blocos` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_blocos` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_importacoes` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostico_importacoes` | `storage_bucket` | `text` | não | - | `'academia-materiais'::text` |
| `diagnostico_importacoes` | `storage_path` | `text` | não | - | - |
| `diagnostico_importacoes` | `file_name` | `text` | não | - | - |
| `diagnostico_importacoes` | `file_size_bytes` | `bigint` | sim | - | - |
| `diagnostico_importacoes` | `status` | `text` | não | - | `'pendente'::text` |
| `diagnostico_importacoes` | `error_message` | `text` | sim | - | - |
| `diagnostico_importacoes` | `resultado` | `jsonb` | sim | - | - |
| `diagnostico_importacoes` | `rascunho` | `jsonb` | sim | - | - |
| `diagnostico_importacoes` | `model` | `text` | sim | - | - |
| `diagnostico_importacoes` | `usage` | `jsonb` | sim | - | - |
| `diagnostico_importacoes` | `applied_bloco_ids` | `uuid[]` | sim | - | - |
| `diagnostico_importacoes` | `started_at` | `timestamp with time zone` | sim | - | - |
| `diagnostico_importacoes` | `finished_at` | `timestamp with time zone` | sim | - | - |
| `diagnostico_importacoes` | `applied_at` | `timestamp with time zone` | sim | - | - |
| `diagnostico_importacoes` | `created_by` | `uuid` | sim | FK | - |
| `diagnostico_importacoes` | `applied_by` | `uuid` | sim | FK | - |
| `diagnostico_importacoes` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_importacoes` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_importacoes` | descrição | Job de importação do questionário do diagnóstico a partir de um PDF. É também a trilha de auditoria da importação (created_by/applied_by/applied_bloco_ids/usage) — academia.log_evento não serve aqui, porque resolve o usuário a partir de matricula_id e retorna em silêncio quando ela é nula, como acontece com toda ação de admin. | - | - | - |
| `diagnostico_perguntas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostico_perguntas` | `bloco_id` | `uuid` | não | FK | - |
| `diagnostico_perguntas` | `text` | `text` | não | - | - |
| `diagnostico_perguntas` | `description` | `text` | sim | - | - |
| `diagnostico_perguntas` | `input_type` | `text` | não | - | - |
| `diagnostico_perguntas` | `config` | `jsonb` | não | - | `'{}'::jsonb` |
| `diagnostico_perguntas` | `order_index` | `integer` | não | - | `0` |
| `diagnostico_perguntas` | `is_required` | `boolean` | não | - | `true` |
| `diagnostico_perguntas` | `weight` | `numeric(3,2)` | não | - | `1.0` |
| `diagnostico_perguntas` | `is_active` | `boolean` | não | - | `true` |
| `diagnostico_perguntas` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_perguntas` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_respostas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostico_respostas` | `sessao_id` | `uuid` | não | FK | - |
| `diagnostico_respostas` | `pergunta_id` | `uuid` | não | FK | - |
| `diagnostico_respostas` | `value` | `jsonb` | não | - | - |
| `diagnostico_respostas` | `raw_score` | `numeric(3,2)` | sim | - | - |
| `diagnostico_respostas` | `answered_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_sessoes` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `diagnostico_sessoes` | `matricula_id` | `uuid` | não | FK | - |
| `diagnostico_sessoes` | `user_id` | `uuid` | não | - | - |
| `diagnostico_sessoes` | `company_id` | `uuid` | não | - | - |
| `diagnostico_sessoes` | `status` | `text` | não | - | `'em_andamento'::text` |
| `diagnostico_sessoes` | `current_bloco_id` | `uuid` | sim | FK | - |
| `diagnostico_sessoes` | `current_question_index` | `integer` | não | - | `0` |
| `diagnostico_sessoes` | `overall_score` | `numeric(5,1)` | sim | - | - |
| `diagnostico_sessoes` | `maturity_level` | `text` | sim | - | - |
| `diagnostico_sessoes` | `started_at` | `timestamp with time zone` | não | - | `now()` |
| `diagnostico_sessoes` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `diagnostico_sessoes` | `metadata` | `jsonb` | não | - | `'{}'::jsonb` |
| `diagnostico_sessoes` | `relatorio` | `jsonb` | sim | - | - |
| `diagnostico_sessoes` | `relatorio_original` | `jsonb` | sim | - | - |
| `diagnostico_sessoes` | `relatorio_status` | `text` | sim | - | - |
| `diagnostico_sessoes` | `relatorio_generated_at` | `timestamp with time zone` | sim | - | - |
| `diagnostico_sessoes` | `relatorio_approved_at` | `timestamp with time zone` | sim | - | - |
| `diagnostico_sessoes` | `relatorio_approved_by` | `uuid` | sim | FK | - |
| `disciplinas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `disciplinas` | `title` | `text` | não | - | - |
| `disciplinas` | `subtitle` | `text` | sim | - | - |
| `disciplinas` | `description` | `text` | sim | - | - |
| `disciplinas` | `cover_url` | `text` | sim | - | - |
| `disciplinas` | `sort_order` | `integer` | não | - | `0` |
| `disciplinas` | `is_published` | `boolean` | não | - | `false` |
| `disciplinas` | `deleted_at` | `timestamp with time zone` | sim | - | - |
| `disciplinas` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `disciplinas` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `disciplinas` | `created_by` | `uuid` | sim | FK | - |
| `disciplinas` | descrição | Camada acima do módulo. Disciplina → módulos → aulas. A prova da disciplina é o que libera a disciplina seguinte. | - | - | - |
| `especialidade_da_area` | `area` | `text` | não | PK | - |
| `especialidade_da_area` | `specialty` | `text` | não | PK, FK | - |
| `especialidade_da_area` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `especialidade_da_area` | descrição | Que especialidade (shared.specialties) atende cada área de dor do diagnóstico da Academia. Área sem nenhum professor com a especialidade correspondente TRAVA o agendamento de quem tem aquela dor — o painel do pool avisa. | - | - | - |
| `materiais` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `materiais` | `modulo_id` | `uuid` | não | FK | - |
| `materiais` | `aula_id` | `uuid` | sim | FK | - |
| `materiais` | `kind` | `academia.material_kind` | não | - | `'pratico'::academia.material_kind` |
| `materiais` | `title` | `text` | não | - | - |
| `materiais` | `file_path` | `text` | não | - | - |
| `materiais` | `file_name` | `text` | não | - | - |
| `materiais` | `file_size` | `bigint` | sim | - | - |
| `materiais` | `mime_type` | `text` | não | - | `'application/pdf'::text` |
| `materiais` | `sort_order` | `integer` | não | - | `0` |
| `materiais` | `is_published` | `boolean` | não | - | `true` |
| `materiais` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `materiais` | `created_by` | `uuid` | sim | FK | - |
| `matriculas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `matriculas` | `user_id` | `uuid` | não | FK | - |
| `matriculas` | `company_id` | `uuid` | não | FK | - |
| `matriculas` | `status` | `academia.matricula_status` | não | - | `'ativa'::academia.matricula_status` |
| `matriculas` | `started_at` | `timestamp with time zone` | não | - | `now()` |
| `matriculas` | `completed_at` | `timestamp with time zone` | sim | - | - |
| `matriculas` | `progresso_pct` | `numeric(5,2)` | não | - | `0` |
| `matriculas` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `matriculas` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `matriculas` | `etapa` | `academia.etapa` | não | - | `'boas_vindas'::academia.etapa` |
| `matriculas` | `trilha_aberta_em` | `timestamp with time zone` | sim | - | - |
| `matriculas` | `cs_user_id` | `uuid` | sim | FK | - |
| `meetings` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `meetings` | `matricula_id` | `uuid` | não | FK | - |
| `meetings` | `user_id` | `uuid` | não | FK | - |
| `meetings` | `company_id` | `uuid` | não | - | - |
| `meetings` | `kind` | `text` | não | - | `'devolutiva'::text` |
| `meetings` | `title` | `text` | não | - | - |
| `meetings` | `consultant_user_id` | `uuid` | não | FK | - |
| `meetings` | `session_date` | `date` | não | - | - |
| `meetings` | `start_time` | `time without time zone` | não | - | - |
| `meetings` | `end_time` | `time without time zone` | não | - | - |
| `meetings` | `status` | `text` | não | - | `'scheduled'::text` |
| `meetings` | `meeting_url` | `text` | sim | - | - |
| `meetings` | `meeting_code` | `text` | sim | - | - |
| `meetings` | `google_calendar_event_id` | `text` | sim | - | - |
| `meetings` | `notes` | `text` | sim | - | - |
| `meetings` | `scheduled_by` | `uuid` | não | - | - |
| `meetings` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `meetings` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `meetings` | `transcript` | `text` | sim | - | - |
| `meetings` | `transcript_entries` | `jsonb` | sim | - | - |
| `meetings` | `transcript_pulled_at` | `timestamp with time zone` | sim | - | - |
| `meetings` | `transcript_status` | `text` | sim | - | - |
| `meetings` | `recording_url` | `text` | sim | - | - |
| `meetings` | `ata` | `jsonb` | sim | - | - |
| `meetings` | `ata_original` | `jsonb` | sim | - | - |
| `meetings` | `ata_status` | `text` | sim | - | - |
| `meetings` | `ata_generated_at` | `timestamp with time zone` | sim | - | - |
| `meetings` | `ata_approved_at` | `timestamp with time zone` | sim | - | - |
| `meetings` | `ata_approved_by` | `uuid` | sim | FK | - |
| `meetings` | `attendance_answer` | `text` | sim | - | - |
| `meetings` | `attendance_marked_by` | `uuid` | sim | FK | - |
| `meetings` | `attendance_marked_at` | `timestamp with time zone` | sim | - | - |
| `meetings` | `was_rescheduled` | `boolean` | não | - | `false` |
| `meetings` | `guest_user_id` | `uuid` | sim | FK | - |
| `meetings` | `area_dor` | `text` | sim | - | - |
| `meetings` | descrição | Reuniões da Academia. O GRANT de SELECT é por coluna DE PROPÓSITO: transcript, transcript_entries, ata, ata_original, recording_url e notes ficam de fora, porque a policy do aluno dá acesso à LINHA inteira e o gate de "ata aprovada" mora só na RPC. Quem precisa desses campos passa por função SECURITY DEFINER. | - | - | - |
| `mensagem_leituras` | `mensagem_id` | `uuid` | não | PK, FK | - |
| `mensagem_leituras` | `user_id` | `uuid` | não | PK, FK | - |
| `mensagem_leituras` | `read_at` | `timestamp with time zone` | não | - | `now()` |
| `mensagens` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `mensagens` | `matricula_id` | `uuid` | não | FK | - |
| `mensagens` | `sender_id` | `uuid` | não | FK | - |
| `mensagens` | `sender_type` | `text` | não | - | - |
| `mensagens` | `content` | `text` | sim | - | - |
| `mensagens` | `attachment_path` | `text` | sim | - | - |
| `mensagens` | `attachment_name` | `text` | sim | - | - |
| `mensagens` | `attachment_type` | `text` | sim | - | - |
| `mensagens` | `attachment_size` | `bigint` | sim | - | - |
| `mensagens` | `reply_to_id` | `uuid` | sim | FK | - |
| `mensagens` | `mentions` | `uuid[]` | não | - | `'{}'::uuid[]` |
| `mensagens` | `edited_at` | `timestamp with time zone` | sim | - | - |
| `mensagens` | `deleted_at` | `timestamp with time zone` | sim | - | - |
| `mensagens` | `deleted_by` | `uuid` | sim | - | - |
| `mensagens` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `modulos` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `modulos` | `title` | `text` | não | - | - |
| `modulos` | `subtitle` | `text` | sim | - | - |
| `modulos` | `description` | `text` | sim | - | - |
| `modulos` | `cover_url` | `text` | sim | - | - |
| `modulos` | `sort_order` | `integer` | não | - | `0` |
| `modulos` | `is_published` | `boolean` | não | - | `false` |
| `modulos` | `deleted_at` | `timestamp with time zone` | sim | - | - |
| `modulos` | `panda_folder_id` | `text` | sim | - | - |
| `modulos` | `alpaclass_content_id` | `bigint` | sim | - | - |
| `modulos` | `alpaclass_module_id` | `bigint` | sim | - | - |
| `modulos` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `modulos` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `modulos` | `created_by` | `uuid` | sim | FK | - |
| `modulos` | `disciplina_id` | `uuid` | não | FK | - |
| `questoes` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `questoes` | `avaliacao_id` | `uuid` | não | FK | - |
| `questoes` | `text` | `text` | não | - | - |
| `questoes` | `description` | `text` | sim | - | - |
| `questoes` | `input_type` | `text` | não | - | `'radio'::text` |
| `questoes` | `config` | `jsonb` | não | - | `'{}'::jsonb` |
| `questoes` | `points` | `numeric(5,2)` | não | - | `1` |
| `questoes` | `order_index` | `integer` | não | - | `0` |
| `questoes` | `is_required` | `boolean` | não | - | `true` |
| `questoes` | `is_active` | `boolean` | não | - | `true` |
| `questoes` | `created_at` | `timestamp with time zone` | não | - | `now()` |
| `questoes` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `questoes` | `trigger_at_seconds` | `integer` | sim | - | - |
| `respostas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `respostas` | `tentativa_id` | `uuid` | não | FK | - |
| `respostas` | `questao_id` | `uuid` | não | FK | - |
| `respostas` | `value` | `jsonb` | não | - | - |
| `respostas` | `is_correct` | `boolean` | sim | - | - |
| `respostas` | `points_awarded` | `numeric(5,2)` | sim | - | - |
| `respostas` | `feedback` | `text` | sim | - | - |
| `respostas` | `answered_at` | `timestamp with time zone` | não | - | `now()` |
| `sequencia` | `matricula_id` | `uuid` | não | PK, FK | - |
| `sequencia` | `ultimo_dia` | `date` | não | - | - |
| `sequencia` | `streak_atual` | `integer` | não | - | `1` |
| `sequencia` | `streak_recorde` | `integer` | não | - | `1` |
| `sequencia` | `total_dias` | `integer` | não | - | `1` |
| `sequencia` | `ultimo_marco_celebrado` | `integer` | não | - | `0` |
| `sequencia` | `updated_at` | `timestamp with time zone` | não | - | `now()` |
| `sequencia` | descrição | Agregado por matrícula, mantido por academia.registrar_acesso(). Derivado de academia.acessos_diarios. | - | - | - |
| `tentativas` | `id` | `uuid` | não | PK | `gen_random_uuid()` |
| `tentativas` | `avaliacao_id` | `uuid` | não | FK | - |
| `tentativas` | `matricula_id` | `uuid` | não | FK | - |
| `tentativas` | `user_id` | `uuid` | não | - | - |
| `tentativas` | `company_id` | `uuid` | não | - | - |
| `tentativas` | `attempt_number` | `smallint` | não | - | `1` |
| `tentativas` | `status` | `academia.tentativa_status` | não | - | `'em_andamento'::academia.tentativa_status` |
| `tentativas` | `started_at` | `timestamp with time zone` | não | - | `now()` |
| `tentativas` | `submitted_at` | `timestamp with time zone` | sim | - | - |
| `tentativas` | `graded_at` | `timestamp with time zone` | sim | - | - |
| `tentativas` | `score` | `numeric(5,2)` | sim | - | - |
| `tentativas` | `max_score` | `numeric(5,2)` | sim | - | - |
| `tentativas` | `passed` | `boolean` | sim | - | - |
| `tentativas` | `graded_by` | `uuid` | sim | FK | - |
| `tentativas` | `snapshot` | `jsonb` | sim | - | - |

