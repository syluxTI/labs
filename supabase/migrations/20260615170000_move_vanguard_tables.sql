-- Move 26 Vanguard-exclusive tables from `public` to `vanguard`.
--
-- Scope decision: `consulting_sessions` STAYS in public because core.compute_host_availability
-- (a Core-schema function) reads it. Its FK-dependents `report_diffs` and `nps_surveys` DO move,
-- keeping legal cross-schema FKs back to public.consulting_sessions.
--
-- Order: (1) move tables, (2) re-point function bodies that hard-code `public.<movetable>` to
-- `vanguard.<movetable>`, (3) extend search_path on functions that reference moved tables
-- unqualified. Functions stay in `public`; RLS policies + grants ride along with their tables.
-- See work-logs/junho/26-06-15/public-to-vanguard-MOVE-plan.md.

-- ─────────────────────────────────────────────────────────────────────────────
-- Step 1 — move the tables (FKs, indexes, triggers, RLS policies move with them)
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE "public"."diagnostic_templates"          SET SCHEMA "vanguard";
ALTER TABLE "public"."diagnostic_blocks"             SET SCHEMA "vanguard";
ALTER TABLE "public"."diagnostic_questions"          SET SCHEMA "vanguard";
ALTER TABLE "public"."diagnostic_answers"            SET SCHEMA "vanguard";
ALTER TABLE "public"."diagnostic_block_scores"       SET SCHEMA "vanguard";
ALTER TABLE "public"."diagnostic_sessions"           SET SCHEMA "vanguard";
ALTER TABLE "public"."monitorias"                    SET SCHEMA "vanguard";
ALTER TABLE "public"."monitoria_presencas"           SET SCHEMA "vanguard";
ALTER TABLE "public"."nps_surveys"                   SET SCHEMA "vanguard";
ALTER TABLE "public"."nps_questions"                 SET SCHEMA "vanguard";
ALTER TABLE "public"."report_diffs"                  SET SCHEMA "vanguard";
ALTER TABLE "public"."trilha_modulos"                SET SCHEMA "vanguard";
ALTER TABLE "public"."trilha_aulas"                  SET SCHEMA "vanguard";
ALTER TABLE "public"."trilha_aula_comments"          SET SCHEMA "vanguard";
ALTER TABLE "public"."trilha_aula_completions"       SET SCHEMA "vanguard";
ALTER TABLE "public"."trilha_aula_likes"             SET SCHEMA "vanguard";
ALTER TABLE "public"."trilha_aula_ratings"           SET SCHEMA "vanguard";
ALTER TABLE "public"."trilha_aula_video_progress"    SET SCHEMA "vanguard";
ALTER TABLE "public"."trilhas_questions"             SET SCHEMA "vanguard";
ALTER TABLE "public"."trilhas_responses"             SET SCHEMA "vanguard";
ALTER TABLE "public"."cs_cronograma_events"          SET SCHEMA "vanguard";
ALTER TABLE "public"."cs_cronograma_event_attendees" SET SCHEMA "vanguard";
ALTER TABLE "public"."brand_audit_sessions"          SET SCHEMA "vanguard";
ALTER TABLE "public"."health_score_events"           SET SCHEMA "vanguard";
ALTER TABLE "public"."user_onboarding"               SET SCHEMA "vanguard";
ALTER TABLE "public"."contacts_intake_pending"       SET SCHEMA "vanguard";

-- ─────────────────────────────────────────────────────────────────────────────
-- Step 2 — re-point functions that hard-code `public.<movetable>` references.
-- Only references to MOVED tables change; refs to kept tables (public.profiles,
-- public.consulting_sessions, shared.companies, etc.) are left as-is.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION "public"."_brl_mail_merge_batch"("p_batch_id" integer) RETURNS TABLE("updated" bigint, "created" bigint, "staged" bigint)
    LANGUAGE "plpgsql"
    AS $_$
DECLARE
  v_json text;
BEGIN
  SELECT string_agg(chunk, '' ORDER BY seq) INTO v_json
  FROM public._brl_mail_chunks WHERE batch_id = p_batch_id;

  IF v_json IS NULL THEN
    RAISE EXCEPTION 'No chunks for batch %', p_batch_id;
  END IF;

  RETURN QUERY
  WITH
  payload AS (
    SELECT * FROM jsonb_to_recordset(v_json::jsonb)
    AS x(email text, name text, last_name text, phone text, company text, list_name text, custom_fields jsonb)
  ),
  payload_norm AS (
    SELECT
      lower(p.email) AS email,
      nullif(trim(p.name), '') AS name,
      nullif(trim(p.last_name), '') AS last_name,
      nullif(trim(p.phone), '') AS phone,
      nullif(trim(p.company), '') AS company_text,
      p.list_name,
      (p.custom_fields - '_formats') || jsonb_build_object('_formats',
        COALESCE((
          SELECT jsonb_object_agg(k,
            CASE
              WHEN k ~ '^_' THEN 'text'
              WHEN k ~ 'telefone|whatsapp|contato_de_emergencia' THEN 'phone'
              WHEN k ~ 'data_de_nascimento|data_nascimento|submit_date|aniversari|birthday|^dob$' THEN 'date'
              WHEN k ~ 'faturamento|previsao_de_faturamento|ticket_medio|ticket_compra|revenue|^mrr$|^arr$|volume_negocios' THEN 'currency'
              WHEN k ~ 'instagram|linkedin|twitter|facebook|tiktok|youtube|nos_envie_a_logo|nos_envie_uma_foto|nos_mande_alguma_foto|website|site_empresa|url_empresa' THEN 'url'
              WHEN k ~ '^email$|^email_' THEN 'email'
              WHEN k ~ 'escreva_um_breve|faca_uma_breve|cite_as_tres|cite_3_hobbies|como_voce_acha|quais_sao_os_seus_hobbies|pratica_esportes|endereco_residencial|^address$|main_pain|vanguard_expectations|deseja_complementar|services_description|^notes$|observacoes' THEN 'long_text'
              WHEN k ~ 'idade|^qtd_|quantos_|tamanho_de_camiseta|numero_de_calcado|business_units|^age$|_count$' THEN 'number'
              ELSE 'text'
            END
          )
          FROM jsonb_object_keys(p.custom_fields - '_formats') k
        ), '{}'::jsonb)
      ) AS custom_fields
    FROM payload p
  ),
  upd AS (
    UPDATE public.company_contacts cc SET
      last_name = COALESCE(cc.last_name, p.last_name),
      phone = COALESCE(cc.phone, p.phone),
      custom_fields = (
        (cc.custom_fields - '_formats') || (p.custom_fields - '_formats') || jsonb_build_object('_formats',
          COALESCE(cc.custom_fields->'_formats', '{}'::jsonb) || COALESCE(p.custom_fields->'_formats', '{}'::jsonb)
        )
      ),
      updated_at = now()
    FROM payload_norm p
    WHERE lower(cc.email) = p.email
    RETURNING cc.id
  ),
  ins AS (
    INSERT INTO public.company_contacts (company_id, name, last_name, email, phone, is_primary, is_decision_maker, custom_fields)
    SELECT
      sp.company_id,
      COALESCE(p.name, split_part(p.email, '@', 1)),
      p.last_name,
      p.email,
      p.phone,
      false,
      false,
      p.custom_fields
    FROM payload_norm p
    JOIN shared.profiles sp ON lower(sp.email) = p.email
    WHERE NOT EXISTS (SELECT 1 FROM public.company_contacts cc WHERE lower(cc.email) = p.email)
      AND sp.company_id IS NOT NULL
    RETURNING id
  ),
  stg AS (
    INSERT INTO vanguard.contacts_intake_pending (source, list_name, email, name, last_name, phone, company_text, custom_fields)
    SELECT 'brl_mail', p.list_name, p.email, p.name, p.last_name, p.phone, p.company_text, p.custom_fields
    FROM payload_norm p
    WHERE NOT EXISTS (SELECT 1 FROM public.company_contacts cc WHERE lower(cc.email) = p.email)
      AND NOT EXISTS (
        SELECT 1 FROM shared.profiles sp
        WHERE lower(sp.email) = p.email AND sp.company_id IS NOT NULL
      )
    ON CONFLICT (source, email) DO UPDATE SET
      list_name = EXCLUDED.list_name,
      name = COALESCE(vanguard.contacts_intake_pending.name, EXCLUDED.name),
      last_name = COALESCE(vanguard.contacts_intake_pending.last_name, EXCLUDED.last_name),
      phone = COALESCE(vanguard.contacts_intake_pending.phone, EXCLUDED.phone),
      company_text = COALESCE(vanguard.contacts_intake_pending.company_text, EXCLUDED.company_text),
      custom_fields = (
        (vanguard.contacts_intake_pending.custom_fields - '_formats') ||
        (EXCLUDED.custom_fields - '_formats') ||
        jsonb_build_object('_formats',
          COALESCE(vanguard.contacts_intake_pending.custom_fields->'_formats', '{}'::jsonb) ||
          COALESCE(EXCLUDED.custom_fields->'_formats', '{}'::jsonb)
        )
      )
    RETURNING id
  )
  SELECT
    (SELECT count(*) FROM upd)::bigint AS updated,
    (SELECT count(*) FROM ins)::bigint AS created,
    (SELECT count(*) FROM stg)::bigint AS staged;
END;
$_$;

CREATE OR REPLACE FUNCTION "public"."_brl_mail_merge_jsonb"("p_payload" "jsonb") RETURNS TABLE("updated" bigint, "created" bigint, "staged" bigint)
    LANGUAGE "sql"
    AS $_$
  WITH
  payload AS (
    SELECT * FROM jsonb_to_recordset(p_payload)
    AS x(email text, name text, last_name text, phone text, company text, list_name text, custom_fields jsonb)
  ),
  payload_norm AS (
    SELECT
      lower(p.email) AS email,
      nullif(trim(p.name), '') AS name,
      nullif(trim(p.last_name), '') AS last_name,
      nullif(trim(p.phone), '') AS phone,
      nullif(trim(p.company), '') AS company_text,
      p.list_name,
      (p.custom_fields - '_formats') || jsonb_build_object('_formats',
        COALESCE((
          SELECT jsonb_object_agg(k,
            CASE
              WHEN k ~ '^_' THEN 'text'
              WHEN k ~ 'telefone|whatsapp|contato_de_emergencia' THEN 'phone'
              WHEN k ~ 'data_de_nascimento|data_nascimento|submit_date|aniversari|birthday|^dob$' THEN 'date'
              WHEN k ~ 'faturamento|previsao_de_faturamento|ticket_medio|ticket_compra|revenue|^mrr$|^arr$|volume_negocios' THEN 'currency'
              WHEN k ~ 'instagram|linkedin|twitter|facebook|tiktok|youtube|nos_envie_a_logo|nos_envie_uma_foto|nos_mande_alguma_foto|website|site_empresa|url_empresa' THEN 'url'
              WHEN k ~ '^email$|^email_' THEN 'email'
              WHEN k ~ 'escreva_um_breve|faca_uma_breve|cite_as_tres|cite_3_hobbies|como_voce_acha|quais_sao_os_seus_hobbies|pratica_esportes|endereco_residencial|^address$|main_pain|vanguard_expectations|deseja_complementar|services_description|^notes$|observacoes' THEN 'long_text'
              WHEN k ~ 'idade|^qtd_|quantos_|tamanho_de_camiseta|numero_de_calcado|business_units|^age$|_count$' THEN 'number'
              ELSE 'text'
            END
          )
          FROM jsonb_object_keys(p.custom_fields - '_formats') k
        ), '{}'::jsonb)
      ) AS custom_fields
    FROM payload p
  ),
  upd AS (
    UPDATE public.company_contacts cc SET
      last_name = COALESCE(cc.last_name, p.last_name),
      phone = COALESCE(cc.phone, p.phone),
      custom_fields = (
        (cc.custom_fields - '_formats') || (p.custom_fields - '_formats') || jsonb_build_object('_formats',
          COALESCE(cc.custom_fields->'_formats', '{}'::jsonb) || COALESCE(p.custom_fields->'_formats', '{}'::jsonb)
        )
      ),
      updated_at = now()
    FROM payload_norm p
    WHERE lower(cc.email) = p.email
    RETURNING cc.id
  ),
  ins AS (
    INSERT INTO public.company_contacts (company_id, name, last_name, email, phone, is_primary, is_decision_maker, custom_fields)
    SELECT
      sp.company_id,
      COALESCE(p.name, split_part(p.email, '@', 1)),
      p.last_name,
      p.email,
      p.phone,
      false,
      false,
      p.custom_fields
    FROM payload_norm p
    JOIN shared.profiles sp ON lower(sp.email) = p.email
    WHERE NOT EXISTS (SELECT 1 FROM public.company_contacts cc WHERE lower(cc.email) = p.email)
      AND sp.company_id IS NOT NULL
    RETURNING id
  ),
  stg AS (
    INSERT INTO vanguard.contacts_intake_pending (source, list_name, email, name, last_name, phone, company_text, custom_fields)
    SELECT 'brl_mail', p.list_name, p.email, p.name, p.last_name, p.phone, p.company_text, p.custom_fields
    FROM payload_norm p
    WHERE NOT EXISTS (SELECT 1 FROM public.company_contacts cc WHERE lower(cc.email) = p.email)
      AND NOT EXISTS (
        SELECT 1 FROM shared.profiles sp
        WHERE lower(sp.email) = p.email AND sp.company_id IS NOT NULL
      )
    ON CONFLICT (source, email) DO UPDATE SET
      list_name = EXCLUDED.list_name,
      name = COALESCE(vanguard.contacts_intake_pending.name, EXCLUDED.name),
      last_name = COALESCE(vanguard.contacts_intake_pending.last_name, EXCLUDED.last_name),
      phone = COALESCE(vanguard.contacts_intake_pending.phone, EXCLUDED.phone),
      company_text = COALESCE(vanguard.contacts_intake_pending.company_text, EXCLUDED.company_text),
      custom_fields = (
        (vanguard.contacts_intake_pending.custom_fields - '_formats') ||
        (EXCLUDED.custom_fields - '_formats') ||
        jsonb_build_object('_formats',
          COALESCE(vanguard.contacts_intake_pending.custom_fields->'_formats', '{}'::jsonb) ||
          COALESCE(EXCLUDED.custom_fields->'_formats', '{}'::jsonb)
        )
      )
    RETURNING id
  )
  SELECT
    (SELECT count(*) FROM upd)::bigint AS updated,
    (SELECT count(*) FROM ins)::bigint AS created,
    (SELECT count(*) FROM stg)::bigint AS staged;
$_$;

CREATE OR REPLACE FUNCTION "public"."apply_daily_health_decay"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  inserted_count INTEGER := 0;
BEGIN
  WITH eligible AS (
    SELECT c.id AS company_id
    FROM shared.companies c
    WHERE c.created_at < now() - INTERVAL '14 days'
      AND COALESCE(c.health_score, 50) > 0
      AND c.journey_status NOT IN ('lead', 'qualified', 'proposal', 'negotiation', 'churned')
      AND NOT EXISTS (
        SELECT 1 FROM vanguard.health_score_events e
        WHERE e.company_id = c.id
          AND e.delta > 0
          AND e.reversed_at IS NULL
          AND e.created_at >= now() - INTERVAL '7 days'
      )
  )
  INSERT INTO vanguard.health_score_events (
    company_id, delta, reason, source_table, source_id, source_event, created_by
  )
  SELECT
    e.company_id,
    -2,
    'Inatividade: 7+ dias sem engajamento',
    'decay',
    NULL,
    'inactivity_' || to_char(CURRENT_DATE, 'YYYY-MM-DD'),
    NULL
  FROM eligible e
  ON CONFLICT DO NOTHING;

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."aula_completed_to_health_event"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_company_id UUID;
  v_aula_title TEXT;
BEGIN
  SELECT company_id INTO v_company_id
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF v_company_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT title INTO v_aula_title
  FROM vanguard.trilha_aulas
  WHERE id = NEW.aula_id;

  INSERT INTO vanguard.health_score_events (
    company_id, delta, reason, source_table, source_id, source_event, created_by
  ) VALUES (
    v_company_id,
    3,
    'Aula concluída: ' || COALESCE(v_aula_title, 'sem título'),
    'trilha_completion',
    NEW.id,
    'aula_completed',
    NEW.user_id
  )
  ON CONFLICT (source_table, source_id, source_event)
    WHERE source_id IS NOT NULL
    DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."cs_adjust_health_score"("p_company_id" "uuid", "p_delta" integer, "p_reason" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_event_id UUID;
BEGIN
  IF NOT public.is_internal_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Apenas staff interno pode ajustar health score';
  END IF;

  IF p_delta IS NULL OR p_delta < -20 OR p_delta > 20 OR p_delta = 0 THEN
    RAISE EXCEPTION 'Delta deve estar entre -20 e +20 e diferente de zero';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Justificativa obrigatória';
  END IF;

  INSERT INTO vanguard.health_score_events (
    company_id, delta, reason, source_table, source_id, source_event, created_by
  ) VALUES (
    p_company_id,
    p_delta,
    trim(p_reason),
    'cs_adjustment',
    NULL,
    'manual',
    auth.uid()
  )
  RETURNING id INTO v_event_id;

  RETURN v_event_id;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."cs_reverse_health_event"("p_event_id" "uuid", "p_reason" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_already_reversed TIMESTAMPTZ;
BEGIN
  IF NOT public.is_internal_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Apenas staff interno pode reverter health score';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
    RAISE EXCEPTION 'Justificativa obrigatória';
  END IF;

  SELECT reversed_at INTO v_already_reversed
  FROM vanguard.health_score_events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Evento não encontrado';
  END IF;

  IF v_already_reversed IS NOT NULL THEN
    RAISE EXCEPTION 'Evento já foi revertido';
  END IF;

  UPDATE vanguard.health_score_events
  SET reversed_at = now(),
      reversed_by = auth.uid(),
      reversed_reason = trim(p_reason)
  WHERE id = p_event_id;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."get_consultant_internal_busy_times"("p_consultant_ids" "uuid"[], "p_date_from" "date", "p_date_to" "date") RETURNS TABLE("consultant_id" "uuid", "block_date" "date", "start_time" time without time zone, "end_time" time without time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH src AS (
    SELECT owner_id AS consultant_id, event_date, start_time, end_time
    FROM vanguard.cs_cronograma_events
    WHERE team = 'consultant'
      AND event_date BETWEEN p_date_from AND p_date_to
      AND start_time IS NOT NULL
      AND end_time   IS NOT NULL
    UNION ALL
    SELECT a.consultant_id, e.event_date, e.start_time, e.end_time
    FROM vanguard.cs_cronograma_event_attendees a
    JOIN vanguard.cs_cronograma_events e ON e.id = a.event_id
    WHERE e.team = 'consultant'
      AND e.event_date BETWEEN p_date_from AND p_date_to
      AND e.start_time IS NOT NULL
      AND e.end_time   IS NOT NULL
  )
  SELECT consultant_id, event_date AS block_date, start_time, end_time
  FROM src
  WHERE consultant_id = ANY(p_consultant_ids);
$$;

CREATE OR REPLACE FUNCTION "public"."is_my_company_onboarding_complete"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (
    select 1
    from vanguard.user_onboarding uo
    join public.profiles p on p.id = uo.user_id
    where p.company_id = (select company_id from public.profiles where id = auth.uid())
      and (
        uo.completed_at is not null
        or (uo.palavras_ceo_completed and uo.modo_trabalho_completed and uo.sobre_programa_completed)
      )
  );
$$;

CREATE OR REPLACE FUNCTION "public"."planning_progress_to_health_event"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_phase_key TEXT;
  v_new_arr JSONB;
  v_old_arr JSONB;
  v_idx INT;
  v_new_entry JSONB;
  v_old_entry JSONB;
  v_company_id UUID;
BEGIN
  v_company_id := NEW.company_id;
  IF v_company_id IS NULL THEN
    RETURN NEW;
  END IF;

  IF NEW.planning_progress IS NULL THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND NEW.planning_progress IS NOT DISTINCT FROM OLD.planning_progress THEN
    RETURN NEW;
  END IF;

  FOR v_phase_key IN SELECT k FROM jsonb_object_keys(NEW.planning_progress) k LOOP
    v_new_arr := NEW.planning_progress -> v_phase_key;
    v_old_arr := COALESCE(OLD.planning_progress -> v_phase_key, '[]'::jsonb);

    IF jsonb_typeof(v_new_arr) <> 'array' THEN
      CONTINUE;
    END IF;

    FOR v_idx IN 0..jsonb_array_length(v_new_arr) - 1 LOOP
      v_new_entry := v_new_arr -> v_idx;

      IF jsonb_typeof(v_old_arr) = 'array' AND v_idx < jsonb_array_length(v_old_arr) THEN
        v_old_entry := v_old_arr -> v_idx;
      ELSE
        v_old_entry := NULL;
      END IF;

      IF public.health_planning_entry_completed(v_new_entry)
         AND NOT public.health_planning_entry_completed(v_old_entry) THEN

        INSERT INTO vanguard.health_score_events (
          company_id, delta, reason, source_table, source_id, source_event, created_by
        ) VALUES (
          v_company_id,
          5,
          'Ação concluída no plano (Fase ' || v_phase_key || ', Ação ' || (v_idx + 1) || ')',
          'planning_action',
          NEW.id,
          'planning:phase_' || v_phase_key || ':action_' || v_idx,
          auth.uid()
        )
        ON CONFLICT (source_table, source_id, source_event)
          WHERE source_id IS NOT NULL
          DO NOTHING;
      END IF;
    END LOOP;
  END LOOP;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."recompute_company_health_score"("p_company_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  total INTEGER;
BEGIN
  SELECT COALESCE(SUM(delta), 0) INTO total
  FROM vanguard.health_score_events
  WHERE company_id = p_company_id
    AND reversed_at IS NULL;

  total := GREATEST(0, LEAST(100, 50 + total));

  UPDATE shared.companies
  SET health_score = total
  WHERE id = p_company_id;

  RETURN total;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."trilha_response_to_health_event"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_aula_id UUID;
  v_company_id UUID;
  v_aula_title TEXT;
  v_required_total INT;
  v_answered INT;
BEGIN
  SELECT aula_id INTO v_aula_id
  FROM vanguard.trilhas_questions
  WHERE id = NEW.question_id;

  IF v_aula_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT company_id INTO v_company_id
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF v_company_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO v_required_total
  FROM vanguard.trilhas_questions
  WHERE aula_id = v_aula_id
    AND is_required = true
    AND is_active = true;

  IF v_required_total = 0 THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(DISTINCT q.id) INTO v_answered
  FROM vanguard.trilhas_questions q
  JOIN vanguard.trilhas_responses r ON r.question_id = q.id
  WHERE q.aula_id = v_aula_id
    AND q.is_required = true
    AND q.is_active = true
    AND r.user_id = NEW.user_id;

  IF v_answered < v_required_total THEN
    RETURN NEW;
  END IF;

  SELECT title INTO v_aula_title
  FROM vanguard.trilha_aulas
  WHERE id = v_aula_id;

  INSERT INTO vanguard.health_score_events (
    company_id, delta, reason, source_table, source_id, source_event, created_by
  ) VALUES (
    v_company_id,
    2,
    'Atividades concluídas: ' || COALESCE(v_aula_title, 'sem título'),
    'trilha_atividade',
    v_aula_id,
    'all_required_completed:user_' || NEW.user_id::text,
    NEW.user_id
  )
  ON CONFLICT (source_table, source_id, source_event)
    WHERE source_id IS NOT NULL
    DO NOTHING;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION "public"."video_progress_to_health_event"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_company_id UUID;
  v_aula_title TEXT;
  v_old_50 BOOLEAN := COALESCE(OLD.reached_50, false);
  v_old_100 BOOLEAN := COALESCE(OLD.reached_100, false);
BEGIN
  SELECT company_id INTO v_company_id
  FROM public.profiles
  WHERE id = NEW.user_id;

  IF v_company_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT title INTO v_aula_title
  FROM vanguard.trilha_aulas
  WHERE id = NEW.aula_id;

  IF NEW.reached_50 AND NOT v_old_50 THEN
    INSERT INTO vanguard.health_score_events (
      company_id, delta, reason, source_table, source_id, source_event, created_by
    ) VALUES (
      v_company_id,
      1,
      'Vídeo assistido até 50%: ' || COALESCE(v_aula_title, 'sem título'),
      'trilha_video_progress',
      NEW.id,
      'video:50_percent',
      NEW.user_id
    )
    ON CONFLICT (source_table, source_id, source_event)
      WHERE source_id IS NOT NULL
      DO NOTHING;
  END IF;

  IF NEW.reached_100 AND NOT v_old_100 THEN
    INSERT INTO vanguard.health_score_events (
      company_id, delta, reason, source_table, source_id, source_event, created_by
    ) VALUES (
      v_company_id,
      2,
      'Vídeo assistido até 100%: ' || COALESCE(v_aula_title, 'sem título'),
      'trilha_video_progress',
      NEW.id,
      'video:100_percent',
      NEW.user_id
    )
    ON CONFLICT (source_table, source_id, source_event)
      WHERE source_id IS NOT NULL
      DO NOTHING;
  END IF;

  RETURN NEW;
END;
$$;

-- ─────────────────────────────────────────────────────────────────────────────
-- Step 3 — extend search_path so functions that reference moved tables UNqualified
-- resolve them in `vanguard` (the table is no longer in `public`).
-- ─────────────────────────────────────────────────────────────────────────────
ALTER FUNCTION "public"."check_monitoria_spacing"() SET "search_path" TO 'public', 'vanguard', 'pg_temp';
ALTER FUNCTION "public"."devolutiva_prompt_context"("p_company_id" "uuid") SET "search_path" TO 'public', 'vanguard', 'pg_temp';
ALTER FUNCTION "public"."gather_brand_audit_data"("p_session_id" "uuid") SET "search_path" TO 'public', 'vanguard', 'pg_temp';
ALTER FUNCTION "public"."gather_devolutiva_data"("p_company_id" "uuid") SET "search_path" TO 'public', 'vanguard', 'pg_temp';
ALTER FUNCTION "public"."get_brand_audit_report"("p_session_id" "uuid") SET "search_path" TO 'public', 'vanguard', 'pg_temp';
ALTER FUNCTION "public"."get_maturity_by_pillar"() SET "search_path" TO 'public', 'vanguard', 'pg_temp';
ALTER FUNCTION "public"."merge_brand_audit_phase"("p_session_id" "uuid", "p_phase_report" "jsonb") SET "search_path" TO 'public', 'vanguard', 'pg_temp';
