-- Unificação de entitlements — Fase 3 (TI-390):
-- shared.profiles.company_id morre; pertença única em shared.users_companies.
--
-- ROLLBACK: reverter a branch e restaurar a coluna a partir do snapshot:
--   ALTER TABLE shared.profiles ADD COLUMN company_id uuid
--     REFERENCES shared.companies(id);
--   UPDATE shared.profiles p SET company_id = s.company_id
--     FROM quarantine._shared_profiles_fase3_20260730 s WHERE s.id = p.id;
--   (e recriar view/policies/funções com os corpos das migrações anteriores)
--
-- Compat para código antigo:
--   * A view public.profiles MANTÉM a coluna company_id, agora sintetizada:
--     a pertença mais antiga do usuário (shared.user_first_company). Leitores
--     antigos (front e edge functions) continuam funcionando.
--   * A view ganha INSTEAD OF triggers (a subquery a torna não-auto-atualizável);
--     writes de company_id através dela são ignorados silenciosamente.
--   * Policies que escopavam por "minha empresa (singular)" passam a aceitar
--     QUALQUER empresa do usuário (shared.my_company_ids) — é o comportamento
--     correto para clientes multi-empresa.

-- ===========================================================================
-- (00) Locks upfront em ordem canônica (mesma justificativa da Fase 1 — o
--      deadlock 40P01 da 1ª aplicação): profiles (DROP COLUMN + triggers +
--      view), users_companies (UPDATE de granted_at), chat e tabelas do
--      match (recriação de policies). storage.objects fica de fora (as
--      policies lá são statements únicos e rápidos; LOCK exigiria privilégio
--      de owner que o role da migração pode não ter).
-- ===========================================================================
-- Em DO block: o runner pode aplicar statements em autocommit (reset local),
-- onde LOCK nu falha; dentro da transação única do apply de prod, os locks
-- adquiridos aqui persistem até o commit da migração.
DO $lock$ BEGIN
  LOCK TABLE shared.profiles, shared.users_companies, public.chat_messages,
  match.company_recommendations, match.deals, match.dm_messages,
  match.dm_threads, match.interests, match.product_images,
  match.profile_products, match.profile_views, match.profiles
    IN ACCESS EXCLUSIVE MODE;
END $lock$;

-- ===========================================================================
-- (0) Snapshot integral de shared.profiles (a coluna some no passo final).
-- ===========================================================================
CREATE TABLE IF NOT EXISTS quarantine._shared_profiles_fase3_20260730 AS
  SELECT * FROM shared.profiles;
COMMENT ON TABLE quarantine._shared_profiles_fase3_20260730 IS
  'TI-390 Fase 3: snapshot integral de shared.profiles antes do DROP COLUMN company_id (2026-07-30). Restore da coluna: ADD COLUMN + UPDATE FROM este snapshot. Política: ~30 dias sem regressão em prod → drop.';

-- ===========================================================================
-- (1) Determinismo da "primeira empresa": a pertença que veio da antiga
--     primária (profiles.company_id) recebe granted_at = created_at do perfil
--     (anterior a qualquer vínculo), garantindo que a ex-primária continue
--     sendo a 1ª na ordenação por granted_at — é ela que a view sintetiza.
-- ===========================================================================
UPDATE shared.users_companies uc
   SET granted_at = LEAST(uc.granted_at, pr.created_at)
  FROM shared.profiles pr
 WHERE pr.company_id = uc.company_id
   AND pr.id = uc.user_id;

-- ===========================================================================
-- (2) Helpers de pertença.
-- ===========================================================================
CREATE OR REPLACE FUNCTION shared.my_company_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'pg_temp'
AS $$
  SELECT company_id FROM shared.users_companies WHERE user_id = auth.uid();
$$;
COMMENT ON FUNCTION shared.my_company_ids() IS
  'TI-390 Fase 3: empresas do usuário logado (pertença). Base das policies multi-empresa; substitui "(SELECT company_id FROM profiles WHERE id = auth.uid())".';
GRANT EXECUTE ON FUNCTION shared.my_company_ids() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION shared.user_first_company(_user_id uuid)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'pg_temp'
AS $$
  SELECT company_id FROM shared.users_companies
  WHERE user_id = _user_id
  ORDER BY granted_at, company_id
  LIMIT 1;
$$;
COMMENT ON FUNCTION shared.user_first_company(uuid) IS
  'TI-390 Fase 3: pertença mais antiga do usuário (ex-empresa primária). Alimenta a coluna sintetizada company_id da view public.profiles.';
GRANT EXECUTE ON FUNCTION shared.user_first_company(uuid) TO authenticated, service_role;

-- ===========================================================================
-- (3) Funções que liam profiles.company_id → users_companies.
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.create_my_company(p_name text, p_segment text DEFAULT NULL::text, p_services_description text DEFAULT NULL::text, p_website text DEFAULT NULL::text, p_cnpj text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
DECLARE
  v_id   uuid;
  v_cnpj text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF COALESCE(btrim(p_name), '') = '' THEN
    RAISE EXCEPTION 'nome da empresa é obrigatório';
  END IF;

  v_cnpj := NULLIF(regexp_replace(COALESCE(p_cnpj, ''), '\D', '', 'g'), '');
  IF v_cnpj IS NOT NULL THEN
    IF length(v_cnpj) <> 14 THEN
      RAISE EXCEPTION 'CNPJ inválido (14 dígitos)'
        USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM shared.companies c WHERE c.cnpj = v_cnpj) THEN
      RAISE EXCEPTION 'este CNPJ já possui cadastro na plataforma'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  IF EXISTS (
    SELECT 1 FROM shared.companies c
    WHERE lower(btrim(c.name)) = lower(btrim(p_name))
      AND EXISTS (SELECT 1 FROM shared.users_companies uc
                   WHERE uc.company_id = c.id AND uc.user_id = auth.uid())
  ) THEN
    RAISE EXCEPTION 'você já está vinculado a uma empresa com esse nome'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO shared.companies (name, cnpj, segment, services_description, website,
                                source, journey_status, is_active)
  VALUES (btrim(p_name), v_cnpj, p_segment, p_services_description, p_website,
          'conta', 'client_registered', false)
  RETURNING id INTO v_id;

  INSERT INTO shared.users_companies (company_id, user_id)
  VALUES (v_id, auth.uid())
  ON CONFLICT (company_id, user_id) DO NOTHING;

  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION public.create_my_company IS
  'Criação de empresa pelo próprio usuário (/selecionar-empresa): cria a empresa (fora do pipeline CS) e vincula por pertença em shared.users_companies (Fase 3 TI-390 — sem empresa primária). p_cnpj opcional com checagem de duplicata.';

CREATE OR REPLACE FUNCTION public.can_view_profile(_viewer_id uuid, _profile_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
  SELECT
    _viewer_id = _profile_id
    OR
    shared.is_staff_v2(_viewer_id)
    OR
    -- Cliente vê o chat_recipient de qualquer empresa sua
    EXISTS (
      SELECT 1 FROM companies c
      JOIN shared.users_companies uc ON uc.company_id = c.id AND uc.user_id = _viewer_id
      WHERE c.chat_recipient_user_id = _profile_id
    )
    OR
    (
      EXISTS (
        SELECT 1 FROM shared.user_roles_v2 ur
        WHERE ur.user_id = _profile_id
          AND ur.product = 'vanguard'
          AND ur.role = 'consultant'
      )
      AND (SELECT is_active FROM profiles WHERE id = _profile_id) = true
    )
    OR
    EXISTS (
      SELECT 1
      FROM core.engagements e
      WHERE e.owner_user_id = _viewer_id
        AND e.cs_user_id = _profile_id
    )
    OR
    EXISTS (
      SELECT 1
      FROM core.engagement_participants ep
      JOIN core.engagements e ON e.id = ep.engagement_id
      WHERE ep.user_id = _profile_id
        AND e.owner_user_id = _viewer_id
    )
    OR
    -- Co-domínio (Fase 3 TI-390): colegas de qualquer empresa em comum se veem.
    EXISTS (
      SELECT 1
      FROM shared.users_companies a
      JOIN shared.users_companies b USING (company_id)
      WHERE a.user_id = _viewer_id AND b.user_id = _profile_id
    )
$$;

-- Trigger em public.company_contacts: contato com e-mail de um usuário sem
-- NENHUMA empresa ganha pertença na empresa do contato (antes: setava a
-- primária de perfis órfãos).
CREATE OR REPLACE FUNCTION public.link_orphan_profile_to_company()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.company_id IS NOT NULL THEN
    INSERT INTO shared.users_companies (company_id, user_id)
    SELECT NEW.company_id, p.id
      FROM shared.profiles p
     WHERE lower(p.email) = lower(NEW.email)
       AND NOT EXISTS (
         SELECT 1 FROM shared.users_companies uc WHERE uc.user_id = p.id
       )
    ON CONFLICT (company_id, user_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.mark_chat_messages_read_for_client(p_company_id uuid, p_product text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'shared', 'pg_temp'
AS $$
DECLARE
  v_updated int;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM shared.users_companies uc
    WHERE uc.user_id = auth.uid() AND uc.company_id = p_company_id
  ) THEN
    RAISE EXCEPTION 'Not authorized to mark messages read for this company';
  END IF;

  UPDATE public.chat_messages
  SET is_read = true, read_at = now()
  WHERE company_id = p_company_id
    AND product = p_product
    AND sender_type = 'staff'
    AND is_read = false;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_my_company_onboarding_complete()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $$
  select exists (
    select 1
    from vanguard.user_onboarding uo
    join shared.users_companies colega on colega.user_id = uo.user_id
    where colega.company_id in (select shared.my_company_ids())
      and (
        uo.completed_at is not null
        or (uo.palavras_ceo_completed and uo.modo_trabalho_completed and uo.sobre_programa_completed)
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.pipeline_company_last_logins(p_company_ids uuid[])
 RETURNS TABLE(company_id uuid, last_sign_in_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF NOT public.is_internal_staff(auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT uc.company_id, MAX(p.last_client_seen_at)::timestamptz
    FROM shared.users_companies uc
    JOIN shared.profiles p ON p.id = uc.user_id
    JOIN shared.user_roles_v2 ur
      ON ur.user_id = p.id AND ur.product = 'vanguard' AND ur.role = 'client'
    WHERE uc.company_id = ANY(p_company_ids)
    GROUP BY uc.company_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_planning_progress(p_session_id uuid, p_progress jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $$
BEGIN
  UPDATE consulting_sessions
  SET planning_progress = p_progress, updated_at = now()
  WHERE id = p_session_id
    AND company_id IN (SELECT shared.my_company_ids());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found or access denied';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION match.update_interest_deal(p_interest_id uuid, p_status text, p_amount numeric DEFAULT NULL::numeric)
 RETURNS match.interests
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'match', 'public'
AS $$
DECLARE
  v_row match.interests;
BEGIN
  SELECT * INTO v_row FROM match.interests WHERE id = p_interest_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'interest_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF NOT (
    public.is_internal_staff(auth.uid())
    OR EXISTS (
      SELECT 1 FROM shared.users_companies uc
      WHERE uc.user_id = auth.uid()
        AND uc.company_id IN (v_row.from_company_id, v_row.to_company_id)
    )
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF p_status NOT IN ('pending', 'closed', 'not_closed') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;

  IF p_status = 'closed' THEN
    IF p_amount IS NULL OR p_amount < 0 THEN
      RAISE EXCEPTION 'amount_required' USING ERRCODE = '22023';
    END IF;
  ELSE
    p_amount := NULL;
  END IF;

  UPDATE match.interests
  SET deal_status      = p_status,
      deal_amount      = p_amount,
      deal_updated_at  = now(),
      deal_updated_by  = auth.uid()
  WHERE id = p_interest_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

-- Health events: a empresa do evento é a empresa vanguard do usuário
-- (pertença com entitlement vanguard ativo; fallback: pertença mais antiga).
CREATE OR REPLACE FUNCTION public.aula_completed_to_health_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE
  v_company_id UUID;
  v_aula_title TEXT;
BEGIN
  SELECT uc.company_id INTO v_company_id
  FROM shared.users_companies uc
  LEFT JOIN shared.company_entitlements ce
    ON ce.company_id = uc.company_id AND ce.product = 'vanguard'
   AND ce.status IN ('active','trialing')
  WHERE uc.user_id = NEW.user_id
  ORDER BY (ce.company_id IS NULL), uc.granted_at, uc.company_id
  LIMIT 1;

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

CREATE OR REPLACE FUNCTION public.trilha_response_to_health_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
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

  SELECT uc.company_id INTO v_company_id
  FROM shared.users_companies uc
  LEFT JOIN shared.company_entitlements ce
    ON ce.company_id = uc.company_id AND ce.product = 'vanguard'
   AND ce.status IN ('active','trialing')
  WHERE uc.user_id = NEW.user_id
  ORDER BY (ce.company_id IS NULL), uc.granted_at, uc.company_id
  LIMIT 1;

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

CREATE OR REPLACE FUNCTION public.video_progress_to_health_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
DECLARE
  v_company_id UUID;
  v_aula_title TEXT;
  v_old_50 BOOLEAN := COALESCE(OLD.reached_50, false);
  v_old_100 BOOLEAN := COALESCE(OLD.reached_100, false);
BEGIN
  SELECT uc.company_id INTO v_company_id
  FROM shared.users_companies uc
  LEFT JOIN shared.company_entitlements ce
    ON ce.company_id = uc.company_id AND ce.product = 'vanguard'
   AND ce.status IN ('active','trialing')
  WHERE uc.user_id = NEW.user_id
  ORDER BY (ce.company_id IS NULL), uc.granted_at, uc.company_id
  LIMIT 1;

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

CREATE OR REPLACE FUNCTION shared.sync_profile_email_from_auth()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  UPDATE "shared"."profiles"
     SET "email" = NEW."email"
   WHERE "id" = NEW."id"
     AND "email" IS DISTINCT FROM NEW."email";

  -- Propaga para os contatos das empresas do usuário (todas as pertenças).
  UPDATE "public"."company_contacts" cc
     SET "email" = NEW."email",
         "updated_at" = now()
    FROM "shared"."users_companies" uc
   WHERE uc."user_id" = NEW."id"
     AND cc."company_id" = uc."company_id"
     AND lower(cc."email") = lower(OLD."email");

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public._brl_mail_merge_jsonb(p_payload jsonb)
 RETURNS TABLE(updated bigint, created bigint, staged bigint)
 LANGUAGE sql
AS $$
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
      shared.user_first_company(sp.id),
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
      AND shared.user_first_company(sp.id) IS NOT NULL
    RETURNING id
  ),
  stg AS (
    INSERT INTO vanguard.contacts_intake_pending (source, list_name, email, name, last_name, phone, company_text, custom_fields)
    SELECT 'brl_mail', p.list_name, p.email, p.name, p.last_name, p.phone, p.company_text, p.custom_fields
    FROM payload_norm p
    WHERE NOT EXISTS (SELECT 1 FROM public.company_contacts cc WHERE lower(cc.email) = p.email)
      AND NOT EXISTS (
        SELECT 1 FROM shared.profiles sp
        WHERE lower(sp.email) = p.email
          AND shared.user_first_company(sp.id) IS NOT NULL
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
$$;

CREATE OR REPLACE FUNCTION public._brl_mail_merge_batch(p_batch_id integer)
 RETURNS TABLE(updated bigint, created bigint, staged bigint)
 LANGUAGE plpgsql
AS $$
DECLARE
  v_json text;
BEGIN
  SELECT string_agg(chunk, '' ORDER BY seq) INTO v_json
  FROM public._brl_mail_chunks WHERE batch_id = p_batch_id;

  IF v_json IS NULL THEN
    RAISE EXCEPTION 'No chunks for batch %', p_batch_id;
  END IF;

  RETURN QUERY SELECT * FROM public._brl_mail_merge_jsonb(v_json::jsonb);
END;
$$;

-- ===========================================================================
-- (4) Policies que escopavam pela empresa primária → shared.my_company_ids().
-- ===========================================================================
-- match (via view profiles)
DROP POLICY IF EXISTS "Receiver updates status" ON match.company_recommendations;
CREATE POLICY "Receiver updates status" ON match.company_recommendations
  FOR UPDATE
  USING (to_company_id IN (SELECT shared.my_company_ids()) OR public.is_internal_staff(auth.uid()))
  WITH CHECK (to_company_id IN (SELECT shared.my_company_ids()) OR public.is_internal_staff(auth.uid()));

DROP POLICY IF EXISTS "Sender and receiver read recommendations" ON match.company_recommendations;
CREATE POLICY "Sender and receiver read recommendations" ON match.company_recommendations
  FOR SELECT
  USING (public.is_internal_staff(auth.uid())
         OR from_company_id IN (SELECT shared.my_company_ids())
         OR to_company_id IN (SELECT shared.my_company_ids()));

DROP POLICY IF EXISTS "Sender creates recommendation" ON match.company_recommendations;
CREATE POLICY "Sender creates recommendation" ON match.company_recommendations
  FOR INSERT
  WITH CHECK (from_company_id IN (SELECT shared.my_company_ids()) AND created_by = auth.uid());

DROP POLICY IF EXISTS "Involved companies read own deals" ON match.deals;
CREATE POLICY "Involved companies read own deals" ON match.deals
  FOR SELECT
  USING (from_company_id IN (SELECT shared.my_company_ids())
         OR to_company_id IN (SELECT shared.my_company_ids()));

DROP POLICY IF EXISTS "Active members see own thread messages" ON match.dm_messages;
CREATE POLICY "Active members see own thread messages" ON match.dm_messages
  FOR SELECT
  USING (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid()) AND EXISTS (
    SELECT 1 FROM match.dm_threads t
    WHERE t.id = dm_messages.thread_id
      AND (t.company_a_id IN (SELECT shared.my_company_ids())
           OR t.company_b_id IN (SELECT shared.my_company_ids())))));

DROP POLICY IF EXISTS "Active members send messages" ON match.dm_messages;
CREATE POLICY "Active members send messages" ON match.dm_messages
  FOR INSERT
  WITH CHECK (public.is_active_member(auth.uid()) AND sender_user_id = auth.uid()
    AND sender_company_id IN (SELECT shared.my_company_ids())
    AND EXISTS (
      SELECT 1 FROM match.dm_threads t
      WHERE t.id = dm_messages.thread_id
        AND (t.company_a_id = dm_messages.sender_company_id
             OR t.company_b_id = dm_messages.sender_company_id)));

DROP POLICY IF EXISTS "Active recipient marks messages as read" ON match.dm_messages;
CREATE POLICY "Active recipient marks messages as read" ON match.dm_messages
  FOR UPDATE
  USING (public.is_active_member(auth.uid()) AND sender_user_id <> auth.uid() AND EXISTS (
    SELECT 1 FROM match.dm_threads t
    WHERE t.id = dm_messages.thread_id
      AND (t.company_a_id IN (SELECT shared.my_company_ids())
           OR t.company_b_id IN (SELECT shared.my_company_ids()))))
  WITH CHECK (public.is_active_member(auth.uid()) AND sender_user_id <> auth.uid());

DROP POLICY IF EXISTS "Active members see own threads" ON match.dm_threads;
CREATE POLICY "Active members see own threads" ON match.dm_threads
  FOR SELECT
  USING (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid())
    AND (company_a_id IN (SELECT shared.my_company_ids())
         OR company_b_id IN (SELECT shared.my_company_ids()))));

DROP POLICY IF EXISTS "Active mutual matches can open a thread" ON match.dm_threads;
CREATE POLICY "Active mutual matches can open a thread" ON match.dm_threads
  FOR INSERT
  WITH CHECK (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid())
    AND (company_a_id IN (SELECT shared.my_company_ids())
         OR company_b_id IN (SELECT shared.my_company_ids()))
    AND match.companies_are_mutually_matched(company_a_id, company_b_id)));

DROP POLICY IF EXISTS "Active members see own interests" ON match.interests;
CREATE POLICY "Active members see own interests" ON match.interests
  FOR SELECT
  USING (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid())
    AND (from_company_id IN (SELECT shared.my_company_ids())
         OR to_company_id IN (SELECT shared.my_company_ids()))));

DROP POLICY IF EXISTS "Active sender cancels own interest" ON match.interests;
CREATE POLICY "Active sender cancels own interest" ON match.interests
  FOR DELETE
  USING (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid())
    AND from_company_id IN (SELECT shared.my_company_ids())));

DROP POLICY IF EXISTS "Active members see images of visible active products" ON match.product_images;
CREATE POLICY "Active members see images of visible active products" ON match.product_images
  FOR SELECT
  USING (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid()) AND EXISTS (
    SELECT 1 FROM match.profile_products pr
    JOIN match.profiles p ON p.id = pr.profile_id
    WHERE pr.id = product_images.product_id
      AND (p.company_id IN (SELECT shared.my_company_ids())
           OR (p.is_published = true AND pr.status = 'active'::text)))));

DROP POLICY IF EXISTS "Owner and staff manage product images" ON match.product_images;
CREATE POLICY "Owner and staff manage product images" ON match.product_images
  FOR ALL
  USING (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid()) AND EXISTS (
    SELECT 1 FROM match.profile_products pr
    JOIN match.profiles p ON p.id = pr.profile_id
    WHERE pr.id = product_images.product_id
      AND p.company_id IN (SELECT shared.my_company_ids()))))
  WITH CHECK (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid()) AND EXISTS (
    SELECT 1 FROM match.profile_products pr
    JOIN match.profiles p ON p.id = pr.profile_id
    WHERE pr.id = product_images.product_id
      AND p.company_id IN (SELECT shared.my_company_ids()))));

DROP POLICY IF EXISTS "Active members see active products of visible profiles" ON match.profile_products;
CREATE POLICY "Active members see active products of visible profiles" ON match.profile_products
  FOR SELECT
  USING (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid()) AND EXISTS (
    SELECT 1 FROM match.profiles p
    WHERE p.id = profile_products.profile_id
      AND (p.company_id IN (SELECT shared.my_company_ids())
           OR (p.is_published = true AND profile_products.status = 'active'::text)))));

DROP POLICY IF EXISTS "Owner and staff manage products" ON match.profile_products;
CREATE POLICY "Owner and staff manage products" ON match.profile_products
  FOR ALL
  USING (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid()) AND EXISTS (
    SELECT 1 FROM match.profiles p
    WHERE p.id = profile_products.profile_id
      AND p.company_id IN (SELECT shared.my_company_ids()))))
  WITH CHECK (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid()) AND EXISTS (
    SELECT 1 FROM match.profiles p
    WHERE p.id = profile_products.profile_id
      AND p.company_id IN (SELECT shared.my_company_ids()))));

DROP POLICY IF EXISTS "Profile owner reads own views" ON match.profile_views;
CREATE POLICY "Profile owner reads own views" ON match.profile_views
  FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM match.profiles p
    WHERE p.id = profile_views.profile_id
      AND (public.is_internal_staff(auth.uid())
           OR p.company_id IN (SELECT shared.my_company_ids()))));

DROP POLICY IF EXISTS "Active members insert own match profile" ON match.profiles;
CREATE POLICY "Active members insert own match profile" ON match.profiles
  FOR INSERT
  WITH CHECK (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid())
    AND company_id IN (SELECT shared.my_company_ids())));

DROP POLICY IF EXISTS "Active members update own match profile, staff any" ON match.profiles;
CREATE POLICY "Active members update own match profile, staff any" ON match.profiles
  FOR UPDATE
  USING (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid())
    AND company_id IN (SELECT shared.my_company_ids())))
  WITH CHECK (public.is_internal_staff(auth.uid()) OR (public.is_active_member(auth.uid())
    AND company_id IN (SELECT shared.my_company_ids())));

DROP POLICY IF EXISTS "Active members view published profiles" ON match.profiles;
CREATE POLICY "Active members view published profiles" ON match.profiles
  FOR SELECT
  USING (public.is_internal_staff(auth.uid())
         OR (public.is_active_member(auth.uid()) AND is_published = true)
         OR (public.is_active_member(auth.uid())
             AND company_id IN (SELECT shared.my_company_ids())));

DROP POLICY IF EXISTS "Match partner can view profile" ON match.profiles;
CREATE POLICY "Match partner can view profile" ON match.profiles
  FOR SELECT
  USING (public.is_active_member(auth.uid()) AND EXISTS (
    SELECT 1 FROM match.interests i
    WHERE (i.from_company_id = profiles.company_id
           AND i.to_company_id IN (SELECT shared.my_company_ids()))
       OR (i.to_company_id = profiles.company_id
           AND i.from_company_id IN (SELECT shared.my_company_ids()))));

-- chat
DROP POLICY IF EXISTS "Clients can edit own messages" ON public.chat_messages;
CREATE POLICY "Clients can edit own messages" ON public.chat_messages
  FOR UPDATE
  USING (sender_id = auth.uid() AND sender_type = 'client'::text
         AND company_id IN (SELECT shared.my_company_ids()))
  WITH CHECK (sender_id = auth.uid() AND sender_type = 'client'::text
         AND company_id IN (SELECT shared.my_company_ids()));

-- storage
DROP POLICY IF EXISTS "Chat attachments: read own company folder" ON storage.objects;
CREATE POLICY "Chat attachments: read own company folder" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'chat-attachments'::text AND (public.is_internal_staff(auth.uid())
    OR (storage.foldername(objects.name))[1] IN (SELECT (shared.my_company_ids())::text)));

DROP POLICY IF EXISTS "Chat attachments: upload to own company folder" ON storage.objects;
CREATE POLICY "Chat attachments: upload to own company folder" ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'chat-attachments'::text AND (public.is_internal_staff(auth.uid())
    OR (storage.foldername(objects.name))[1] IN (SELECT (shared.my_company_ids())::text)));

DROP POLICY IF EXISTS "Match DM: participants read own thread" ON storage.objects;
CREATE POLICY "Match DM: participants read own thread" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'match-dm'::text AND (public.is_internal_staff(auth.uid()) OR EXISTS (
    SELECT 1 FROM match.dm_threads t
    WHERE (t.id)::text = (storage.foldername(objects.name))[1]
      AND (t.company_a_id IN (SELECT shared.my_company_ids())
           OR t.company_b_id IN (SELECT shared.my_company_ids())))));

DROP POLICY IF EXISTS "Match DM: participants upload to own thread" ON storage.objects;
CREATE POLICY "Match DM: participants upload to own thread" ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'match-dm'::text AND (public.is_internal_staff(auth.uid()) OR EXISTS (
    SELECT 1 FROM match.dm_threads t
    WHERE (t.id)::text = (storage.foldername(objects.name))[1]
      AND (t.company_a_id IN (SELECT shared.my_company_ids())
           OR t.company_b_id IN (SELECT shared.my_company_ids())))));

DROP POLICY IF EXISTS "Match Vanguard: client uploads own company folder" ON storage.objects;
CREATE POLICY "Match Vanguard: client uploads own company folder" ON storage.objects
  FOR INSERT
  WITH CHECK (bucket_id = 'match-vanguard'::text AND (public.is_internal_staff(auth.uid())
    OR (storage.foldername(name))[1] IN (SELECT (shared.my_company_ids())::text)));

DROP POLICY IF EXISTS "Match Vanguard: client updates own company folder" ON storage.objects;
CREATE POLICY "Match Vanguard: client updates own company folder" ON storage.objects
  FOR UPDATE
  USING (bucket_id = 'match-vanguard'::text AND (public.is_internal_staff(auth.uid())
    OR (storage.foldername(name))[1] IN (SELECT (shared.my_company_ids())::text)));

DROP POLICY IF EXISTS "Match Vanguard: client deletes own company folder" ON storage.objects;
CREATE POLICY "Match Vanguard: client deletes own company folder" ON storage.objects
  FOR DELETE
  USING (bucket_id = 'match-vanguard'::text AND (public.is_internal_staff(auth.uid())
    OR (storage.foldername(name))[1] IN (SELECT (shared.my_company_ids())::text)));

-- Policies que só existem em PROD (drift vs. o baseline local, medido em
-- 2026-07-30 via pg_depend): sem tratá-las o DROP COLUMN abaixo abortaria lá.
-- IF EXISTS mantém o replay local (onde elas não existem) funcionando.
--   * "Clients can view own company chat attachments": duplicata legada de
--     "Chat attachments: read own company folder" (mesmo bucket e mesmo
--     predicado, recriada acima) — morre sem substituta.
--   * diagnostic-materials (view/update/delete): acesso do cliente aos
--     próprios materiais de diagnóstico — recriadas por pertença.
DROP POLICY IF EXISTS "Clients can view own company chat attachments" ON storage.objects;

DROP POLICY IF EXISTS "Users can view own company materials" ON storage.objects;
CREATE POLICY "Users can view own company materials" ON storage.objects
  FOR SELECT
  USING (bucket_id = 'diagnostic-materials'::text
    AND (storage.foldername(name))[1] IN (SELECT (shared.my_company_ids())::text));

DROP POLICY IF EXISTS "Users can update own company materials" ON storage.objects;
CREATE POLICY "Users can update own company materials" ON storage.objects
  FOR UPDATE
  USING (bucket_id = 'diagnostic-materials'::text
    AND (storage.foldername(name))[1] IN (SELECT (shared.my_company_ids())::text));

DROP POLICY IF EXISTS "Users can delete own company materials" ON storage.objects;
CREATE POLICY "Users can delete own company materials" ON storage.objects
  FOR DELETE
  USING (bucket_id = 'diagnostic-materials'::text
    AND (storage.foldername(name))[1] IN (SELECT (shared.my_company_ids())::text));

-- ===========================================================================
-- (5) Triggers de profiles ligados a company_id morrem.
-- ===========================================================================
DROP TRIGGER IF EXISTS "enforce_profile_company_immutable" ON shared.profiles;
DROP FUNCTION IF EXISTS shared.enforce_profile_company_immutable();

DROP TRIGGER IF EXISTS "dw_profile_company_to_users_companies" ON shared.profiles;
DROP FUNCTION IF EXISTS shared.dw_profile_company_to_users_companies();

-- ===========================================================================
-- (6) View public.profiles: company_id vira coluna SINTETIZADA (primeira
--     pertença) e a view ganha INSTEAD OF triggers (writes de company_id via
--     view são ignorados).
-- ===========================================================================
CREATE OR REPLACE VIEW public.profiles
WITH (security_invoker = true) AS
  SELECT p.id,
         p.email,
         p.full_name,
         p.avatar_url,
         p.phone,
         shared.user_first_company(p.id) AS company_id,
         p.is_active,
         p.created_at,
         p.updated_at,
         p.bio,
         p.specialties,
         p.google_calendar_id,
         p.google_refresh_token,
         p.google_calendar_connected,
         p.is_active_core,
         p.last_client_seen_at,
         p.instagram_personal,
         p.linkedin_personal,
         p.tiktok_personal,
         p.accepted_terms_at
    FROM shared.profiles p;

COMMENT ON VIEW public.profiles IS
  'Espelho de shared.profiles. Desde a Fase 3 (TI-390), company_id é SINTETIZADA (primeira pertença em users_companies via shared.user_first_company) — a coluna física morreu. Writes passam pelos INSTEAD OF triggers e ignoram company_id.';

CREATE OR REPLACE FUNCTION public.profiles_view_dml()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'shared', 'public', 'pg_temp'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.profiles (
      id, email, full_name, avatar_url, phone, is_active, bio, specialties,
      google_calendar_id, google_refresh_token, google_calendar_connected,
      is_active_core, last_client_seen_at, instagram_personal,
      linkedin_personal, tiktok_personal, accepted_terms_at
    ) VALUES (
      COALESCE(NEW.id, gen_random_uuid()), NEW.email, NEW.full_name,
      NEW.avatar_url, NEW.phone, COALESCE(NEW.is_active, true), NEW.bio,
      NEW.specialties, NEW.google_calendar_id, NEW.google_refresh_token,
      COALESCE(NEW.google_calendar_connected, false), NEW.is_active_core,
      NEW.last_client_seen_at, NEW.instagram_personal, NEW.linkedin_personal,
      NEW.tiktok_personal, NEW.accepted_terms_at
    );
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.profiles SET
      email                     = NEW.email,
      full_name                 = NEW.full_name,
      avatar_url                = NEW.avatar_url,
      phone                     = NEW.phone,
      is_active                 = NEW.is_active,
      bio                       = NEW.bio,
      specialties               = NEW.specialties,
      google_calendar_id        = NEW.google_calendar_id,
      google_refresh_token      = NEW.google_refresh_token,
      google_calendar_connected = NEW.google_calendar_connected,
      is_active_core            = NEW.is_active_core,
      last_client_seen_at       = NEW.last_client_seen_at,
      instagram_personal        = NEW.instagram_personal,
      linkedin_personal         = NEW.linkedin_personal,
      tiktok_personal           = NEW.tiktok_personal,
      accepted_terms_at         = NEW.accepted_terms_at
    WHERE id = OLD.id;
    RETURN NEW;
  ELSE
    DELETE FROM shared.profiles WHERE id = OLD.id;
    RETURN OLD;
  END IF;
END;
$$;

CREATE TRIGGER profiles_view_dml
  INSTEAD OF INSERT OR UPDATE OR DELETE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_view_dml();

-- ===========================================================================
-- (7) O drop.
-- ===========================================================================
ALTER TABLE shared.profiles DROP COLUMN company_id;

COMMENT ON TABLE shared.profiles IS
  'Perfil canônico (fonte única de pessoa). Desde a Fase 3 (TI-390) NÃO tem mais company_id: pertença usuário↔empresa vive exclusivamente em shared.users_companies.';
