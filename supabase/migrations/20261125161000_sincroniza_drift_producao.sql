-- ============================================================================
-- Sincroniza com o repo o que só existe em produção no schema (Fase 0 Railway)
-- ============================================================================
--
-- `supabase db diff --linked` (2026-11-25) comparou o banco montado pelas
-- migrations com produção e devolveu 408 comandos (mais o preâmbulo
-- `set check_function_bodies = off`). Analisados um a um, contra o texto das
-- policies no banco montado pelas migrations:
--
--   * 183 pares drop/create de policy: mesma policy, só muda a forma. Em prod a
--     reescrita de 20261018120000_rls_initplan_envolver_auth_uid rodou DUAS
--     vezes, e as chamadas `fn(auth.uid(), ...)` ficaram com o sub-SELECT
--     aninhado: `( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS
--     is_internal_staff) AS is_internal_staff)`. Desfeito o aninhamento, o
--     texto é idêntico ao do repo. Mesmo resultado e mesmo plano (InitPlan).
--   * 4 pares em public.event_consultation_bookings/_days: só a ordem dos
--     papéis (`TO anon, authenticated` x `TO authenticated, anon`).
--   * 2 funções (public.admin_event_products_state e
--     public.admin_set_event_product): corpo idêntico ao de
--     20261017120000_hub_admin_produtos_de_evento; em prod o texto foi gravado
--     com quebra de linha CRLF.
--   * 4 triggers em storage.buckets (enforce_versioning_status_transition,
--     protect_active_lifecycle_states, wake_lifecycle_on_*): são do próprio
--     serviço Storage, numa versão mais nova em prod do que a do stack local.
--     Não são nossos e não entram em migration.
--
-- Sobra uma diferença real: 28 policies em storage.objects que existem em prod
-- e nenhuma migration ativa cria, para os buckets images, diagnostic-materials,
-- monitorias, chat-attachments (as antigas, além das "Chat attachments: ..." de
-- 20260721150000), turing-audio e core-documents. 19 vêm das migrations
-- anteriores ao baseline (supabase/migrations_archive_20260608, que não roda),
-- e o baseline não as trouxe porque não inclui o schema storage. As outras 9
-- (as 5 de core-documents e 4 de monitorias) foram criadas direto em prod.
-- O repo já depende delas: 20261028150000_core_documentos_externos conta com a
-- "staff read all" do core-documents.
--
-- Esta migration cria essas 28 SÓ SE FALTAREM. Em prod todas já existem: nada é
-- recriado, nenhum lock é pedido em storage.objects, nada muda. No banco
-- montado pelas migrations elas nascem com o texto exato de prod, inclusive o
-- sub-SELECT aninhado das 11 que chamam is_internal_staff, para o `db diff`
-- não acusá-las de novo.
--
-- Só espelha prod, sem mudar o acesso de ninguém. Algumas são largas (qualquer
-- usuário logado envia e atualiza qualquer arquivo de chat-attachments) ou
-- duplicadas (monitorias); revisar isso é outra decisão. Os buckets (linhas de
-- storage.buckets) também ficam fora: são dado, não schema.
-- ============================================================================

-- Helper temporário (removido no fim do arquivo): cria a policy em
-- storage.objects se não houver uma com o mesmo nome.
create or replace function pg_temp.policy_storage_se_faltar(
  p_nome text,
  p_comando text,
  p_papeis text,
  p_using text default null,
  p_check text default null
) returns void
language plpgsql
as $fn$
begin
  if exists (
    select 1 from pg_policy
     where polrelid = 'storage.objects'::regclass
       and polname = p_nome
  ) then
    return;
  end if;

  execute format('create policy %I on storage.objects as permissive for %s to %s',
                 p_nome, p_comando, p_papeis)
       || case when p_using is not null then format(' using (%s)', p_using) else '' end
       || case when p_check is not null then format(' with check (%s)', p_check) else '' end;
end
$fn$;

-- images ----------------------------------------------------------------------
select pg_temp.policy_storage_se_faltar('Anyone can view images', 'select', 'public',
  p_using => $e$(bucket_id = 'images'::text)$e$);
select pg_temp.policy_storage_se_faltar('Staff can manage all images', 'all', 'public',
  p_using => $e$((bucket_id = 'images'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);
select pg_temp.policy_storage_se_faltar('Users can upload own profile images', 'insert', 'public',
  p_check => $e$((bucket_id = 'images'::text) AND (( SELECT auth.uid() AS uid) IS NOT NULL) AND ((storage.foldername(name))[1] = 'profiles'::text) AND starts_with(storage.filename(name), (( SELECT auth.uid() AS uid))::text))$e$);

-- diagnostic-materials --------------------------------------------------------
select pg_temp.policy_storage_se_faltar('Staff can manage all materials', 'all', 'public',
  p_using => $e$((bucket_id = 'diagnostic-materials'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);
select pg_temp.policy_storage_se_faltar('Users can delete own materials', 'delete', 'public',
  p_using => $e$((bucket_id = 'diagnostic-materials'::text) AND ((( SELECT auth.uid() AS uid))::text = (storage.foldername(name))[1]))$e$);
select pg_temp.policy_storage_se_faltar('Users can update own materials', 'update', 'public',
  p_using => $e$((bucket_id = 'diagnostic-materials'::text) AND ((( SELECT auth.uid() AS uid))::text = (storage.foldername(name))[1]))$e$);
select pg_temp.policy_storage_se_faltar('Users can upload diagnostic materials', 'insert', 'public',
  p_check => $e$((bucket_id = 'diagnostic-materials'::text) AND (( SELECT auth.uid() AS uid) IS NOT NULL))$e$);

-- monitorias ------------------------------------------------------------------
select pg_temp.policy_storage_se_faltar('Authenticated users can read monitorias files', 'select', 'authenticated',
  p_using => $e$(bucket_id = 'monitorias'::text)$e$);
select pg_temp.policy_storage_se_faltar('Authenticated users can view monitorias files', 'select', 'authenticated',
  p_using => $e$(bucket_id = 'monitorias'::text)$e$);
select pg_temp.policy_storage_se_faltar('Internal staff can delete monitorias files', 'delete', 'authenticated',
  p_using => $e$((bucket_id = 'monitorias'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);
select pg_temp.policy_storage_se_faltar('Internal staff can update monitorias files', 'update', 'authenticated',
  p_using => $e$((bucket_id = 'monitorias'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);
select pg_temp.policy_storage_se_faltar('Internal staff can upload monitorias files', 'insert', 'authenticated',
  p_check => $e$((bucket_id = 'monitorias'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);
select pg_temp.policy_storage_se_faltar('Staff can delete monitorias files', 'delete', 'authenticated',
  p_using => $e$((bucket_id = 'monitorias'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);
select pg_temp.policy_storage_se_faltar('Staff can update monitorias files', 'update', 'authenticated',
  p_using => $e$((bucket_id = 'monitorias'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);
select pg_temp.policy_storage_se_faltar('Staff can upload monitorias files', 'insert', 'authenticated',
  p_check => $e$((bucket_id = 'monitorias'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);

-- chat-attachments ------------------------------------------------------------
select pg_temp.policy_storage_se_faltar('Authenticated users can update chat attachments', 'update', 'authenticated',
  p_using => $e$(bucket_id = 'chat-attachments'::text)$e$,
  p_check => $e$(bucket_id = 'chat-attachments'::text)$e$);
select pg_temp.policy_storage_se_faltar('Authenticated users can upload chat attachments', 'insert', 'authenticated',
  p_check => $e$(bucket_id = 'chat-attachments'::text)$e$);
select pg_temp.policy_storage_se_faltar('Staff can delete chat attachments', 'delete', 'authenticated',
  p_using => $e$((bucket_id = 'chat-attachments'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);

-- turing-audio ----------------------------------------------------------------
select pg_temp.policy_storage_se_faltar('Clients read own participant folder', 'select', 'authenticated',
  p_using => $e$((bucket_id = 'turing-audio'::text) AND ((storage.foldername(name))[2] IN ( SELECT (turing_participants.id)::text AS id FROM public.turing_participants WHERE (turing_participants.client_user_id = ( SELECT auth.uid() AS uid)))))$e$);
select pg_temp.policy_storage_se_faltar('Clients upload to own participant folder', 'insert', 'authenticated',
  p_check => $e$((bucket_id = 'turing-audio'::text) AND ((storage.foldername(name))[2] IN ( SELECT (turing_participants.id)::text AS id FROM public.turing_participants WHERE (turing_participants.client_user_id = ( SELECT auth.uid() AS uid)))))$e$);
select pg_temp.policy_storage_se_faltar('Consultors read own queue folders', 'select', 'authenticated',
  p_using => $e$((bucket_id = 'turing-audio'::text) AND ((storage.foldername(name))[2] IN ( SELECT (turing_participants.id)::text AS id FROM public.turing_participants WHERE (turing_participants.routed_human_user_id = ( SELECT auth.uid() AS uid)))))$e$);
select pg_temp.policy_storage_se_faltar('Consultors upload in own queue', 'insert', 'authenticated',
  p_check => $e$((bucket_id = 'turing-audio'::text) AND ((storage.foldername(name))[2] IN ( SELECT (turing_participants.id)::text AS id FROM public.turing_participants WHERE ((turing_participants.routed_human_user_id = ( SELECT auth.uid() AS uid)) AND (turing_participants.mode = 'human'::text)))))$e$);
select pg_temp.policy_storage_se_faltar('Staff full access on turing-audio', 'all', 'authenticated',
  p_using => $e$((bucket_id = 'turing-audio'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$,
  p_check => $e$((bucket_id = 'turing-audio'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);

-- core-documents --------------------------------------------------------------
select pg_temp.policy_storage_se_faltar('core-documents: owner delete own folder', 'delete', 'public',
  p_using => $e$((bucket_id = 'core-documents'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))$e$);
select pg_temp.policy_storage_se_faltar('core-documents: owner read own folder', 'select', 'public',
  p_using => $e$((bucket_id = 'core-documents'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))$e$);
select pg_temp.policy_storage_se_faltar('core-documents: owner update own folder', 'update', 'public',
  p_using => $e$((bucket_id = 'core-documents'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))$e$,
  p_check => $e$((bucket_id = 'core-documents'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))$e$);
select pg_temp.policy_storage_se_faltar('core-documents: owner write own folder', 'insert', 'public',
  p_check => $e$((bucket_id = 'core-documents'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))$e$);
select pg_temp.policy_storage_se_faltar('core-documents: staff read all', 'select', 'public',
  p_using => $e$((bucket_id = 'core-documents'::text) AND ( SELECT ( SELECT public.is_internal_staff(auth.uid()) AS is_internal_staff) AS is_internal_staff))$e$);

drop function pg_temp.policy_storage_se_faltar(text, text, text, text, text);
