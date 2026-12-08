


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "atlas";


ALTER SCHEMA "atlas" OWNER TO "postgres";


COMMENT ON SCHEMA "atlas" IS 'Atlas product schema. Event-based cohort delivery with admin-controlled module unlocks. Login flows through standard BRL Labs auth; access gated by shared.product_access(product=''atlas'') + atlas.user_roles.';



CREATE SCHEMA IF NOT EXISTS "core";


ALTER SCHEMA "core" OWNER TO "postgres";


COMMENT ON SCHEMA "core" IS 'Core product schema. Owns Core-specific tables and helpers. FKs may reference shared.* only.';



CREATE EXTENSION IF NOT EXISTS "pg_cron" WITH SCHEMA "pg_catalog";






CREATE SCHEMA IF NOT EXISTS "leads";


ALTER SCHEMA "leads" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "maestro";


ALTER SCHEMA "maestro" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "match";


ALTER SCHEMA "match" OWNER TO "postgres";


COMMENT ON SCHEMA "match" IS 'Match product schema. Peer-to-peer networking between member companies. Tables FK to shared.companies / auth.users only — no public.* deps.';



CREATE EXTENSION IF NOT EXISTS "pg_net" WITH SCHEMA "extensions";






COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE SCHEMA IF NOT EXISTS "shared";


ALTER SCHEMA "shared" OWNER TO "postgres";


COMMENT ON SCHEMA "shared" IS 'Cross-product infrastructure (entitlement, identity, shared helpers). See docs/architecture/database.md.';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE TYPE "atlas"."app_role" AS ENUM (
    'student',
    'admin'
);


ALTER TYPE "atlas"."app_role" OWNER TO "postgres";


CREATE TYPE "maestro"."activity_scope" AS ENUM (
    'user',
    'business',
    'product'
);


ALTER TYPE "maestro"."activity_scope" OWNER TO "postgres";


CREATE TYPE "maestro"."app_role" AS ENUM (
    'student',
    'admin'
);


ALTER TYPE "maestro"."app_role" OWNER TO "postgres";


CREATE TYPE "maestro"."subscription_status" AS ENUM (
    'active',
    'past_due',
    'cancelled',
    'expired'
);


ALTER TYPE "maestro"."subscription_status" OWNER TO "postgres";


CREATE TYPE "match"."team_level" AS ENUM (
    'super_admin',
    'admin',
    'moderator'
);


ALTER TYPE "match"."team_level" OWNER TO "postgres";


CREATE TYPE "public"."app_role" AS ENUM (
    'admin',
    'director',
    'consultant',
    'cs',
    'client'
);


ALTER TYPE "public"."app_role" OWNER TO "postgres";


CREATE TYPE "public"."diagnostic_status" AS ENUM (
    'not_started',
    'in_progress',
    'completed',
    'reviewed'
);


ALTER TYPE "public"."diagnostic_status" OWNER TO "postgres";


CREATE TYPE "public"."journey_status" AS ENUM (
    'lead',
    'qualified',
    'proposal',
    'negotiation',
    'closed_won',
    'onboarding',
    'active',
    'churn_risk',
    'churned',
    'renewed',
    'client_registered',
    'client_pending_approval',
    'client_approved_cs',
    'responding_forms',
    'responding_devolutiva',
    'devolutiva_awaiting_schedule',
    'devolutiva_scheduled',
    'devolutiva_completed',
    'devolutiva_pending_approval',
    'action_plan_kr1_doing',
    'action_plan_kr2_doing',
    'action_plan_kr3_doing',
    'action_plan_kr4_doing',
    'action_plan_kr5_doing',
    'strategic_reevaluation',
    'final_meeting_pending_schedule',
    'final_meeting_scheduled',
    'cycle_completed',
    'client_reproved_cs',
    'meeting_kr1_pending_schedule',
    'meeting_kr1_scheduled',
    'meeting_kr2_pending_schedule',
    'meeting_kr2_scheduled',
    'meeting_kr3_pending_schedule',
    'meeting_kr3_scheduled',
    'meeting_kr4_pending_schedule',
    'meeting_kr4_scheduled',
    'meeting_kr5_pending_schedule',
    'meeting_kr5_scheduled',
    'final_devolutiva'
);


ALTER TYPE "public"."journey_status" OWNER TO "postgres";


CREATE TYPE "public"."product_name" AS ENUM (
    'vanguard',
    'maestro',
    'core',
    'atlas',
    'match'
);


ALTER TYPE "public"."product_name" OWNER TO "postgres";


CREATE TYPE "shared"."app_role_v2" AS ENUM (
    'admin',
    'consultant',
    'cs',
    'client'
);


ALTER TYPE "shared"."app_role_v2" OWNER TO "postgres";


COMMENT ON TYPE "shared"."app_role_v2" IS 'Unified per-product role vocabulary across Vanguard, Maestro, Core.';



CREATE OR REPLACE FUNCTION "atlas"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = now()
  WHERE user_id = ANY(p_user_ids)
    AND product = 'atlas'
    AND revoked_at IS NULL;

  DELETE FROM atlas.user_roles
  WHERE user_id = ANY(p_user_ids)
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;


ALTER FUNCTION "atlas"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "atlas"."business_profiles_touch_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "atlas"."business_profiles_touch_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "atlas"."ensure_user_role"() RETURNS "atlas"."app_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public'
    AS $$
DECLARE
  v_user_id         uuid := auth.uid();
  v_role            atlas.app_role;
  v_is_global_admin boolean;
  v_email           text;
  v_full_name       text;
BEGIN
  IF v_user_id IS NULL THEN RETURN NULL; END IF;

  SELECT role INTO v_role FROM atlas.user_roles WHERE user_id = v_user_id LIMIT 1;
  IF v_role IS NOT NULL THEN
    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO atlas.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;
    RETURN v_role;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = v_user_id AND role = 'admin'
  ) INTO v_is_global_admin;

  IF v_is_global_admin THEN
    INSERT INTO atlas.user_roles (user_id, role)
    VALUES (v_user_id, 'admin')
    ON CONFLICT (user_id) DO UPDATE SET role = 'admin'
    RETURNING role INTO v_role;

    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO atlas.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;

    RETURN v_role;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'atlas'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO atlas.user_roles (user_id, role)
  VALUES (v_user_id, 'student')
  ON CONFLICT (user_id) DO NOTHING
  RETURNING role INTO v_role;

  IF v_role IS NULL THEN
    SELECT role INTO v_role FROM atlas.user_roles WHERE user_id = v_user_id LIMIT 1;
  END IF;

  SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
    INTO v_email, v_full_name
  FROM auth.users WHERE id = v_user_id;
  INSERT INTO atlas.business_profiles (user_id, email, full_name)
  VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
  ON CONFLICT (user_id) DO NOTHING;

  RETURN v_role;
END;
$$;


ALTER FUNCTION "atlas"."ensure_user_role"() OWNER TO "postgres";


COMMENT ON FUNCTION "atlas"."ensure_user_role"() IS 'Self-heal RPC. Returns the caller''s atlas.user_roles.role; if missing, provisions ''admin'' for global admins (any role=admin in v2) and ''student'' for users with an active atlas entitlement. Otherwise returns NULL.';



CREATE OR REPLACE FUNCTION "atlas"."has_access"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'atlas', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = auth.uid()
      AND (product = 'atlas' OR role = 'admin')
  )
  OR shared.has_active_entitlement(auth.uid(), 'atlas'::public.product_name);
$$;


ALTER FUNCTION "atlas"."has_access"() OWNER TO "postgres";


COMMENT ON FUNCTION "atlas"."has_access"() IS 'Returns true if the user has an atlas-scoped v2 role, is a global admin, or has an active shared.product_access entry for product=''atlas''.';



CREATE OR REPLACE FUNCTION "atlas"."has_active_event"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'atlas', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM atlas.enrollment_events
    WHERE active = true
  );
$$;


ALTER FUNCTION "atlas"."has_active_event"() OWNER TO "postgres";


COMMENT ON FUNCTION "atlas"."has_active_event"() IS 'True iff at least one atlas.enrollment_events row has active=true. Anon-callable so /atlas/login can decide whether to show the code form or the "expired" screen.';



CREATE OR REPLACE FUNCTION "atlas"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'atlas', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = auth.uid()
      AND role = 'admin'
  );
$$;


ALTER FUNCTION "atlas"."is_admin"() OWNER TO "postgres";


COMMENT ON FUNCTION "atlas"."is_admin"() IS 'Returns true if the calling user has role=admin in shared.user_roles_v2 for ANY product. Global admins are implicit Atlas admins.';



CREATE OR REPLACE FUNCTION "atlas"."restore_event_users_access"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only Atlas admins can restore event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM atlas.event_enrollments
  WHERE event_id = p_event_id;

  IF v_user_ids IS NULL OR array_length(v_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = NULL
  WHERE user_id = ANY(v_user_ids)
    AND product = 'atlas';

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  SELECT u, 'atlas', now(), NULL
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id, product) DO UPDATE SET revoked_at = NULL;

  INSERT INTO atlas.user_roles (user_id, role)
  SELECT u, 'student'::atlas.app_role
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id) DO NOTHING;

  RETURN array_length(v_user_ids, 1);
END;
$$;


ALTER FUNCTION "atlas"."restore_event_users_access"("p_event_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "atlas"."restore_event_users_access"("p_event_id" "uuid") IS 'Restores Atlas access (clears shared.product_access.revoked_at and re-inserts atlas.user_roles as student) for every user enrolled in the given event. Inverse of revoke_event_users_access. Admin-only. Returns the count of users targeted.';



CREATE OR REPLACE FUNCTION "atlas"."revoke_event_users_access"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only Atlas admins can revoke event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM atlas.event_enrollments
  WHERE event_id = p_event_id;

  RETURN atlas._revoke_users_access_internal(v_user_ids);
END;
$$;


ALTER FUNCTION "atlas"."revoke_event_users_access"("p_event_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "atlas"."revoke_user_access"("p_user_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only Atlas admins can revoke user access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_user_id IS NULL THEN RETURN 0; END IF;
  RETURN atlas._revoke_users_access_internal(ARRAY[p_user_id]);
END;
$$;


ALTER FUNCTION "atlas"."revoke_user_access"("p_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "atlas"."revoke_user_access"("p_user_id" "uuid") IS 'Revokes Atlas access for a single user (soft-deletes shared.product_access, hard-deletes atlas.user_roles; admins are skipped by the internal helper). Admin-only. Returns 1 on success, 0 if no user_id was provided.';



CREATE OR REPLACE FUNCTION "atlas"."revoke_users_on_event_delete"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  SELECT array_agg(user_id) INTO v_user_ids
  FROM atlas.event_enrollments
  WHERE event_id = OLD.id;

  PERFORM atlas._revoke_users_access_internal(v_user_ids);
  RETURN OLD;
END;
$$;


ALTER FUNCTION "atlas"."revoke_users_on_event_delete"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "atlas"."toggle_essenciais"("target" integer) RETURNS integer[]
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'public', 'pg_temp'
    AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE atlas.program_state
  SET blocked_essenciais = CASE
        WHEN target = ANY(blocked_essenciais)
          THEN array_remove(blocked_essenciais, target)
        ELSE array_append(blocked_essenciais, target)
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING blocked_essenciais INTO result;

  RETURN result;
END;
$$;


ALTER FUNCTION "atlas"."toggle_essenciais"("target" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "atlas"."toggle_module"("target" integer) RETURNS integer[]
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'public', 'pg_temp'
    AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE atlas.program_state
  SET unlocked_modules = CASE
        WHEN target = ANY(unlocked_modules)
          THEN array_remove(unlocked_modules, target)
        ELSE array_append(unlocked_modules, target)
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_modules INTO result;

  RETURN result;
END;
$$;


ALTER FUNCTION "atlas"."toggle_module"("target" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "atlas"."toggle_tool"("target" integer) RETURNS integer[]
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'atlas', 'public', 'pg_temp'
    AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT atlas.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE atlas.program_state
  SET unlocked_tools = CASE
        WHEN target = ANY(unlocked_tools)
          THEN array_remove(unlocked_tools, target)
        ELSE array_append(unlocked_tools, target)
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_tools INTO result;

  RETURN result;
END;
$$;


ALTER FUNCTION "atlas"."toggle_tool"("target" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "atlas"."validate_active_event_code"("p_code" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'atlas', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM atlas.enrollment_events
    WHERE active = true
      AND access_code = trim(p_code)
  );
$$;


ALTER FUNCTION "atlas"."validate_active_event_code"("p_code" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "atlas"."validate_active_event_code"("p_code" "text") IS 'True iff the supplied code matches the access_code of some active enrollment_event. Used by /atlas/login to gate the email/password form behind the código do dia.';



CREATE OR REPLACE FUNCTION "core"."advance_fase_if_complete"("p_cycle_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
DECLARE
  v_current text;
  v_next    text;
  v_eng_id  uuid;
BEGIN
  SELECT current_fase, engagement_id INTO v_current, v_eng_id
    FROM core.cycles WHERE id = p_cycle_id;
  IF v_current IS NULL THEN RETURN; END IF;

  IF NOT core.fase_complete(p_cycle_id, v_current) THEN RETURN; END IF;

  v_next := CASE v_current
    WHEN 'imersao' THEN 'diagnostico'
    WHEN 'diagnostico' THEN 'priorizacao'
    WHEN 'priorizacao' THEN 'arquitetura'
    WHEN 'arquitetura' THEN 'execucao_guiada'
    WHEN 'execucao_guiada' THEN 'controle'
    WHEN 'controle' THEN 'consolidacao'
    WHEN 'consolidacao' THEN NULL
    ELSE NULL
  END;

  IF v_next IS NULL THEN
    UPDATE core.engagements
       SET status = 'completed', completed_at = now()
     WHERE id = v_eng_id AND status <> 'completed';
    RETURN;
  END IF;

  UPDATE core.cycles SET current_fase = v_next WHERE id = p_cycle_id;
  PERFORM core.advance_fase_if_complete(p_cycle_id);
END;
$$;


ALTER FUNCTION "core"."advance_fase_if_complete"("p_cycle_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "core"."advance_fase_if_complete"("p_cycle_id" "uuid") IS 'Avança core.cycles.current_fase pra próxima fase se a atual cumpre todos os critérios. Cascata. Quando termina a consolidação, marca engagement.status=completed.';



CREATE OR REPLACE FUNCTION "core"."compute_cs_pool_availability"("from_date" "date", "until_date" "date") RETURNS TABLE("available_date" "date", "start_time" time without time zone, "end_time" time without time zone, "host_uuid" "uuid")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
DECLARE
  cs_user RECORD;
BEGIN
  FOR cs_user IN
    SELECT user_id FROM core.cs_pool WHERE active = true
  LOOP
    RETURN QUERY
      SELECT a.available_date, a.start_time, a.end_time, cs_user.user_id
      FROM core.compute_host_availability(cs_user.user_id, from_date, until_date) a;
  END LOOP;
END;
$$;


ALTER FUNCTION "core"."compute_cs_pool_availability"("from_date" "date", "until_date" "date") OWNER TO "postgres";


COMMENT ON FUNCTION "core"."compute_cs_pool_availability"("from_date" "date", "until_date" "date") IS 'Fans compute_host_availability across every user with public.user_roles.role=cs. Returns one row per (date, slot, CS user available) — caller deduplicates for display and picks one host_uuid at booking time.';



CREATE OR REPLACE FUNCTION "core"."compute_host_availability"("host_uuid" "uuid", "from_date" "date", "until_date" "date") RETURNS TABLE("available_date" "date", "start_time" time without time zone, "end_time" time without time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
DECLARE
  slot record;
  d date;
  per_day_count int;
BEGIN
  FOR d IN
    SELECT generate_series(from_date, until_date, interval '1 day')::date
  LOOP
    IF extract(isodow FROM d) IN (6, 7) THEN
      CONTINUE;
    END IF;

    SELECT
      (SELECT count(*) FROM public.consulting_sessions s
        WHERE s.consultant_id = host_uuid
          AND s.session_date = d
          AND s.status IN ('scheduled', 'confirmed'))
      +
      (SELECT count(*) FROM core.meetings m
        WHERE m.consultant_user_id = host_uuid
          AND m.session_date = d
          AND m.status IN ('scheduled', 'confirmed'))
    INTO per_day_count;

    IF per_day_count >= 3 THEN
      CONTINUE;
    END IF;

    FOR slot IN
      SELECT * FROM (VALUES
        ('09:30'::time, '10:30'::time),
        ('11:00'::time, '12:00'::time),
        ('14:00'::time, '15:00'::time),
        ('15:30'::time, '16:30'::time),
        ('17:00'::time, '18:00'::time)
      ) AS s(st, et)
    LOOP
      -- Reuniões reais (Vanguard) — com buffer 30min antes/depois
      IF EXISTS (
        SELECT 1 FROM public.consulting_sessions s
        WHERE s.consultant_id = host_uuid
          AND s.session_date = d
          AND s.status IN ('scheduled', 'confirmed')
          AND NOT (
            slot.st >= s.end_time + INTERVAL '30 minutes'
            OR slot.et + INTERVAL '30 minutes' <= s.start_time
          )
      ) THEN
        CONTINUE;
      END IF;

      -- Reuniões reais (CORE) — com buffer 30min antes/depois
      IF EXISTS (
        SELECT 1 FROM core.meetings m
        WHERE m.consultant_user_id = host_uuid
          AND m.session_date = d
          AND m.status IN ('scheduled', 'confirmed')
          AND NOT (
            slot.st >= m.end_time + INTERVAL '30 minutes'
            OR slot.et + INTERVAL '30 minutes' <= m.start_time
          )
      ) THEN
        CONTINUE;
      END IF;

      -- Bloqueios manuais do CORE (sem buffer — é controle do próprio CS)
      IF EXISTS (
        SELECT 1 FROM core.consultant_blocked_times b
        WHERE b.consultant_id = host_uuid
          AND b.block_date = d
          AND NOT (slot.st >= b.end_time OR slot.et <= b.start_time)
      ) THEN
        CONTINUE;
      END IF;

      available_date := d;
      start_time := slot.st;
      end_time := slot.et;
      RETURN NEXT;
    END LOOP;
  END LOOP;
END;
$$;


ALTER FUNCTION "core"."compute_host_availability"("host_uuid" "uuid", "from_date" "date", "until_date" "date") OWNER TO "postgres";


COMMENT ON FUNCTION "core"."compute_host_availability"("host_uuid" "uuid", "from_date" "date", "until_date" "date") IS 'Calcula slots disponíveis do host_uuid no range pra fase Imersão (entrevista_dono, entrevista_lider). 5 slots fixos: 09:30-10:30, 11:00-12:00, 14:00-15:00, 15:30-16:30, 17:00-18:00. Cap 3 reuniões/dia + buffer 30min entre reuniões (Vanguard ou CORE). Reunião quinzenal da Execução Guiada usa schedule próprio, não esse.';



CREATE OR REPLACE FUNCTION "core"."fase_complete"("p_cycle_id" "uuid", "p_fase" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
DECLARE
  v_engagement_id     uuid;
  v_lideres_skipped   boolean;
  v_termo_signed      boolean;
  v_entrevista_done   boolean;
  v_has_leader        boolean;
  v_docs_count        int;
  v_required_count    constant int := 4;
BEGIN
  SELECT engagement_id, lideres_skipped
    INTO v_engagement_id, v_lideres_skipped
    FROM core.cycles WHERE id = p_cycle_id;
  IF v_engagement_id IS NULL THEN RETURN false; END IF;

  IF p_fase = 'imersao' THEN
    SELECT EXISTS(
      SELECT 1 FROM core.artifacts
      WHERE cycle_id = p_cycle_id
        AND artifact_type = 'termo_alinhamento'
        AND status = 'signed'
    ) INTO v_termo_signed;

    SELECT EXISTS(
      SELECT 1 FROM core.meetings
      WHERE cycle_id = p_cycle_id
        AND kind = 'entrevista_dono'
        AND status = 'completed'
    ) INTO v_entrevista_done;

    SELECT EXISTS(
      SELECT 1 FROM core.leader_contacts
      WHERE engagement_id = v_engagement_id
    ) INTO v_has_leader;

    SELECT count(*) INTO v_docs_count
      FROM core.onboarding_documents
      WHERE engagement_id = v_engagement_id
        AND slot IN ('fluxo_de_caixa', 'balanco', 'dre', 'contratos_pj_clt');

    RETURN v_termo_signed
       AND v_entrevista_done
       AND (v_has_leader OR v_lideres_skipped)
       AND v_docs_count >= v_required_count;

  ELSIF p_fase = 'diagnostico' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'checklist_maturidade' AND status = 'signed')
       AND EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'diagnostico_estrutural' AND status = 'signed');

  ELSIF p_fase = 'priorizacao' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'mapa_decisao' AND status = 'signed');

  ELSIF p_fase = 'arquitetura' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'plano_16_semanas' AND status = 'signed');

  ELSIF p_fase = 'execucao_guiada' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'checkpoint_mes3' AND status = 'signed');

  ELSIF p_fase = 'controle' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'relatorio_evolucao_report' AND status = 'signed');

  ELSIF p_fase = 'consolidacao' THEN
    RETURN EXISTS(SELECT 1 FROM core.artifacts WHERE cycle_id = p_cycle_id AND artifact_type = 'relatorio_final_report' AND status = 'signed');

  ELSE
    RETURN false;
  END IF;
END;
$$;


ALTER FUNCTION "core"."fase_complete"("p_cycle_id" "uuid", "p_fase" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "core"."fase_complete"("p_cycle_id" "uuid", "p_fase" "text") IS 'Checa se o cycle cumpre todos os critérios pra fechar a fase informada.';



CREATE OR REPLACE FUNCTION "core"."has_access"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'shared', 'public', 'pg_temp'
    AS $$
  SELECT core.has_access(auth.uid());
$$;


ALTER FUNCTION "core"."has_access"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "core"."has_access"("_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'shared', 'public', 'pg_temp'
    AS $$
  SELECT shared.has_product_access(_user_id, 'core'::public.product_name);
$$;


ALTER FUNCTION "core"."has_access"("_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "core"."is_engagement_leader"("_user_id" "uuid", "_engagement_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'shared', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM core.engagement_participants
    WHERE engagement_id = _engagement_id
      AND user_id = _user_id
      AND active = TRUE
  );
$$;


ALTER FUNCTION "core"."is_engagement_leader"("_user_id" "uuid", "_engagement_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "core"."is_engagement_leader"("_user_id" "uuid", "_engagement_id" "uuid") IS 'Returns true if the user is an active líder on the given engagement.';



CREATE OR REPLACE FUNCTION "core"."is_engagement_owner"("_user_id" "uuid", "_engagement_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'core', 'shared', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM core.engagements
    WHERE id = _engagement_id
      AND owner_user_id = _user_id
  );
$$;


ALTER FUNCTION "core"."is_engagement_owner"("_user_id" "uuid", "_engagement_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "core"."is_engagement_owner"("_user_id" "uuid", "_engagement_id" "uuid") IS 'Returns true if the user is the cliente/dono of the given engagement.';



CREATE OR REPLACE FUNCTION "core"."pick_next_cs"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'core', 'public', 'pg_temp'
    AS $$
  WITH cs_pool AS (
    SELECT ur.user_id, p.email
    FROM shared.user_roles ur
    JOIN public.profiles p ON p.id = ur.user_id
    WHERE ur.role = 'cs'
      AND p.is_active_core = true
      AND p.email NOT LIKE '%.teste@vanguard.com.br'
      AND p.email NOT LIKE '%.test@vanguard.com.br'
      AND p.email NOT LIKE 'cs.teste@%'
      AND p.email NOT LIKE 'cs.test@%'
  ),
  loads AS (
    SELECT
      pool.user_id,
      pool.email,
      COUNT(e.id) AS active_engagements
    FROM cs_pool pool
    LEFT JOIN core.engagements e
      ON e.cs_user_id = pool.user_id
     AND e.status NOT IN ('cancelled', 'completed')
    GROUP BY pool.user_id, pool.email
  )
  SELECT user_id
  FROM loads
  ORDER BY active_engagements ASC, email ASC
  LIMIT 1;
$$;


ALTER FUNCTION "core"."pick_next_cs"() OWNER TO "postgres";


COMMENT ON FUNCTION "core"."pick_next_cs"() IS 'Retorna o user_id do CS com menos engagements ativos (status != cancelled/completed). Filtra por is_active_core (disponibilidade no CORE). Tiebreaker: email ASC. Exclui usuarios de teste. NULL quando nenhum CS elegível existe.';



CREATE OR REPLACE FUNCTION "core"."trg_advance_from_artifact"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.cycle_id IS NOT NULL AND NEW.status = 'signed' THEN
    PERFORM core.advance_fase_if_complete(NEW.cycle_id);
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "core"."trg_advance_from_artifact"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "core"."trg_advance_from_cycle_flag"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.lideres_skipped IS DISTINCT FROM OLD.lideres_skipped THEN
    PERFORM core.advance_fase_if_complete(NEW.id);
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "core"."trg_advance_from_cycle_flag"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "core"."trg_advance_from_doc"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
DECLARE
  v_active_cycle uuid;
BEGIN
  SELECT id INTO v_active_cycle
    FROM core.cycles
   WHERE engagement_id = NEW.engagement_id AND status = 'active'
   LIMIT 1;
  IF v_active_cycle IS NOT NULL THEN
    PERFORM core.advance_fase_if_complete(v_active_cycle);
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "core"."trg_advance_from_doc"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "core"."trg_advance_from_leader"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
DECLARE
  v_active_cycle uuid;
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE core.cycles SET lideres_skipped = false
     WHERE engagement_id = NEW.engagement_id
       AND status = 'active'
       AND lideres_skipped = true;
    SELECT id INTO v_active_cycle
      FROM core.cycles
     WHERE engagement_id = NEW.engagement_id AND status = 'active'
     LIMIT 1;
    IF v_active_cycle IS NOT NULL THEN
      PERFORM core.advance_fase_if_complete(v_active_cycle);
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "core"."trg_advance_from_leader"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "core"."trg_advance_from_meeting"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'core', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.cycle_id IS NOT NULL THEN
    PERFORM core.advance_fase_if_complete(NEW.cycle_id);
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "core"."trg_advance_from_meeting"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = now()
  WHERE user_id = ANY(p_user_ids)
    AND product = 'maestro'
    AND revoked_at IS NULL;

  DELETE FROM maestro.user_roles
  WHERE user_id = ANY(p_user_ids)
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;


ALTER FUNCTION "maestro"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."business_profiles_touch_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "maestro"."business_profiles_touch_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."check_user_single_cohort"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF TG_TABLE_NAME = 'event_enrollments' THEN
    IF EXISTS (SELECT 1 FROM maestro.paid_subscriptions WHERE user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'User % already has a paid subscription; cannot also be an event attendee.', NEW.user_id
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF TG_TABLE_NAME = 'paid_subscriptions' THEN
    IF EXISTS (SELECT 1 FROM maestro.event_enrollments WHERE user_id = NEW.user_id) THEN
      RAISE EXCEPTION 'User % is already an event attendee; cannot also have a paid subscription.', NEW.user_id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "maestro"."check_user_single_cohort"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."ensure_user_role"() RETURNS "maestro"."app_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'shared', 'public'
    AS $$
DECLARE
  v_user_id uuid := auth.uid();
  v_role    maestro.app_role;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT role INTO v_role
  FROM maestro.user_roles
  WHERE user_id = v_user_id
  LIMIT 1;
  IF v_role IS NOT NULL THEN
    RETURN v_role;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'maestro'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO maestro.user_roles (user_id, role)
  VALUES (v_user_id, 'student')
  ON CONFLICT (user_id) DO NOTHING
  RETURNING role INTO v_role;

  IF v_role IS NULL THEN
    SELECT role INTO v_role
    FROM maestro.user_roles
    WHERE user_id = v_user_id
    LIMIT 1;
  END IF;

  RETURN v_role;
END;
$$;


ALTER FUNCTION "maestro"."ensure_user_role"() OWNER TO "postgres";


COMMENT ON FUNCTION "maestro"."ensure_user_role"() IS 'Returns the caller''s maestro.user_roles.role, creating a default ''student'' row if the caller has an active shared.product_access entry for product=''maestro'' but no user_roles row yet.';



CREATE OR REPLACE FUNCTION "maestro"."find_user_id_by_email"("p_email" "text") RETURNS "uuid"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth'
    AS $$
  SELECT id FROM auth.users WHERE lower(email) = lower(p_email) LIMIT 1;
$$;


ALTER FUNCTION "maestro"."find_user_id_by_email"("p_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."get_role"() RETURNS "maestro"."app_role"
    LANGUAGE "sql" SECURITY DEFINER
    AS $$
  SELECT role FROM maestro.user_roles
  WHERE user_id = auth.uid()
  LIMIT 1;
$$;


ALTER FUNCTION "maestro"."get_role"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."has_access"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = auth.uid() AND product = 'maestro')
    OR shared.has_active_entitlement(auth.uid(), 'maestro'::public.product_name);
$$;


ALTER FUNCTION "maestro"."has_access"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."has_active_event"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'maestro', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM maestro.enrollment_events
    WHERE active = true
  );
$$;


ALTER FUNCTION "maestro"."has_active_event"() OWNER TO "postgres";


COMMENT ON FUNCTION "maestro"."has_active_event"() IS 'True iff at least one maestro.enrollment_events row has active=true. Anon-callable so /maestro/login can decide whether to show the code form or the "expired" screen.';



CREATE OR REPLACE FUNCTION "maestro"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$ SELECT shared.has_role_v2(auth.uid(), 'maestro'::public.product_name, 'admin'::shared.app_role_v2); $$;


ALTER FUNCTION "maestro"."is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."restore_event_users_access"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only Maestro admins can restore event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM maestro.event_enrollments
  WHERE event_id = p_event_id;

  IF v_user_ids IS NULL OR array_length(v_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  -- Un-revoke any soft-deleted product_access. Row guaranteed to exist if
  -- the user was previously revoked via revoke_event_users_access; for users
  -- whose row predates the cohort table or was deleted, the UPDATE simply
  -- matches nothing and we re-insert below.
  UPDATE shared.product_access
  SET revoked_at = NULL
  WHERE user_id = ANY(v_user_ids)
    AND product = 'maestro';

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  SELECT u, 'maestro', now(), NULL
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id, product) DO UPDATE SET revoked_at = NULL;

  -- Re-grant the maestro role. Admins are not downgraded thanks to ON CONFLICT.
  INSERT INTO maestro.user_roles (user_id, role)
  SELECT u, 'student'::maestro.app_role
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id) DO NOTHING;

  RETURN array_length(v_user_ids, 1);
END;
$$;


ALTER FUNCTION "maestro"."restore_event_users_access"("p_event_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "maestro"."restore_event_users_access"("p_event_id" "uuid") IS 'Restores Maestro access (clears shared.product_access.revoked_at and re-inserts maestro.user_roles as student) for every user enrolled in the given event. Inverse of revoke_event_users_access. Admin-only. Returns the count of users targeted.';



CREATE OR REPLACE FUNCTION "maestro"."revoke_event_users_access"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only Maestro admins can revoke event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM maestro.event_enrollments
  WHERE event_id = p_event_id;

  RETURN maestro._revoke_users_access_internal(v_user_ids);
END;
$$;


ALTER FUNCTION "maestro"."revoke_event_users_access"("p_event_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "maestro"."revoke_event_users_access"("p_event_id" "uuid") IS 'Revokes Maestro access (soft-deletes shared.product_access and hard-deletes maestro.user_roles, skipping admins) for every user enrolled in the given event. Admin-only. Returns the count of users targeted.';



CREATE OR REPLACE FUNCTION "maestro"."revoke_users_on_event_delete"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  SELECT array_agg(user_id) INTO v_user_ids
  FROM maestro.event_enrollments
  WHERE event_id = OLD.id;

  PERFORM maestro._revoke_users_access_internal(v_user_ids);
  RETURN OLD;
END;
$$;


ALTER FUNCTION "maestro"."revoke_users_on_event_delete"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."tg_enforce_business_limit"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
DECLARE v_plan_id TEXT; v_max INT; v_count INT; v_user_id UUID;
BEGIN
  v_user_id := COALESCE(NEW.user_id, auth.uid());
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Cannot determine user for business insert (user_id and auth.uid() both null)'
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.user_id := v_user_id;

  SELECT ue.plan_id, pp.business_limit INTO v_plan_id, v_max
    FROM shared.user_entitlements ue
    JOIN shared.product_plans pp ON pp.id = ue.plan_id
   WHERE ue.user_id = v_user_id AND ue.product = 'maestro' AND ue.status IN ('active', 'trialing')
   ORDER BY (ue.plan_id = 'maestro:event') ASC
   LIMIT 1;

  IF v_plan_id IS NULL THEN
    RAISE EXCEPTION 'User % has no live Maestro subscription', v_user_id USING ERRCODE = 'check_violation';
  END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM maestro.businesses WHERE user_id = v_user_id;
    IF v_count >= v_max THEN
      RAISE EXCEPTION 'Plano % permite no máximo % negócios (atual: %)', v_plan_id, v_max, v_count
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "maestro"."tg_enforce_business_limit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."tg_enforce_product_limit"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'public', 'pg_temp'
    AS $$
DECLARE
  v_plan_code TEXT;
  v_max       INT;
  v_count     INT;
  v_user_id   UUID;
BEGIN
  v_user_id := COALESCE(
    NEW.user_id,
    (SELECT user_id FROM maestro.businesses WHERE id = NEW.business_id),
    auth.uid()
  );
  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'Cannot determine user for product insert'
      USING ERRCODE = 'check_violation';
  END IF;
  NEW.user_id := v_user_id;

  SELECT pl.code, pl.max_products
    INTO v_plan_code, v_max
    FROM maestro.subscriptions s
    JOIN maestro.plans pl ON pl.id = s.plan_id
   WHERE s.user_id = v_user_id
     AND s.status IN ('active', 'past_due')
   LIMIT 1;

  IF v_plan_code IS NULL THEN
    RAISE EXCEPTION 'User % has no live Maestro subscription', v_user_id
      USING ERRCODE = 'check_violation';
  END IF;

  IF v_max IS NOT NULL THEN
    SELECT count(*) INTO v_count FROM maestro.products WHERE user_id = v_user_id;
    IF v_count >= v_max THEN
      RAISE EXCEPTION 'Plano % permite no máximo % produtos (atual: %)',
        v_plan_code, v_max, v_count
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "maestro"."tg_enforce_product_limit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."tg_products_sync_user_id"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'public', 'pg_temp'
    AS $$
DECLARE
  v_owner UUID;
BEGIN
  SELECT user_id INTO v_owner FROM maestro.businesses WHERE id = NEW.business_id;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'Business % not found', NEW.business_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF TG_OP = 'UPDATE' AND OLD.user_id IS NOT NULL AND OLD.user_id <> v_owner THEN
    RAISE EXCEPTION 'Cannot move product to a business owned by another user'
      USING ERRCODE = 'check_violation';
  END IF;

  NEW.user_id := v_owner;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "maestro"."tg_products_sync_user_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."tg_set_first_business_primary"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW.is_primary IS NOT TRUE
     AND NOT EXISTS (
       SELECT 1
         FROM maestro.businesses
        WHERE user_id    = NEW.user_id
          AND is_primary = true
     ) THEN
    NEW.is_primary := true;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "maestro"."tg_set_first_business_primary"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."tg_set_first_product_primary"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW.is_primary IS NOT TRUE
     AND NOT EXISTS (
       SELECT 1
         FROM maestro.products
        WHERE business_id = NEW.business_id
          AND is_primary  = true
     ) THEN
    NEW.is_primary := true;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "maestro"."tg_set_first_product_primary"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."tg_touch_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "maestro"."tg_touch_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."toggle_event_retry_bonus"("target_event_id" "uuid", "granted" boolean) RETURNS "uuid"[]
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'maestro', 'public', 'pg_temp'
    AS $$
DECLARE
  result UUID[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change retry bonus';
  END IF;

  UPDATE maestro.program_state
  SET retry_bonus_event_ids = CASE
        WHEN granted THEN (
          SELECT array_agg(DISTINCT x)
          FROM unnest(array_append(retry_bonus_event_ids, target_event_id)) x
        )
        ELSE array_remove(retry_bonus_event_ids, target_event_id)
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING retry_bonus_event_ids INTO result;

  RETURN COALESCE(result, '{}'::UUID[]);
END;
$$;


ALTER FUNCTION "maestro"."toggle_event_retry_bonus"("target_event_id" "uuid", "granted" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."toggle_module"("target" integer) RETURNS integer[]
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state';
  END IF;

  IF target < 1 OR target > 43 THEN
    RAISE EXCEPTION 'target must be between 1 and 43';
  END IF;

  UPDATE maestro.program_state
  SET unlocked_modules = CASE
        WHEN target = ANY(unlocked_modules)
          THEN array_remove(unlocked_modules, target)
        ELSE unlocked_modules || target
      END,
      updated_at = now(),
      updated_by = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_modules INTO result;

  RETURN result;
END;
$$;


ALTER FUNCTION "maestro"."toggle_module"("target" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."toggle_tool"("target" integer) RETURNS integer[]
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT maestro.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state';
  END IF;

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE maestro.program_state
  SET
    unlocked_tools = CASE
      WHEN target = ANY(unlocked_tools)
        THEN array_remove(unlocked_tools, target)
      ELSE
        array_append(unlocked_tools, target)
    END,
    updated_at  = now(),
    updated_by  = auth.uid()
  WHERE id IS NOT NULL
  RETURNING unlocked_tools INTO result;

  RETURN result;
END;
$$;


ALTER FUNCTION "maestro"."toggle_tool"("target" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."unlocked_days"() RETURNS smallint[]
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  SELECT CASE
    WHEN max_day IS NULL THEN '{}'::SMALLINT[]
    ELSE ARRAY(SELECT generate_series(1, max_day)::SMALLINT)
  END
  FROM (
    SELECT MAX(day_number) AS max_day
    FROM maestro.checkins
    WHERE user_id = auth.uid()
  ) sub;
$$;


ALTER FUNCTION "maestro"."unlocked_days"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "maestro"."validate_active_event_code"("p_code" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'maestro', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM maestro.enrollment_events
    WHERE active = true
      AND access_code = trim(p_code)
  );
$$;


ALTER FUNCTION "maestro"."validate_active_event_code"("p_code" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "maestro"."validate_active_event_code"("p_code" "text") IS 'True iff the supplied code matches the access_code of some active enrollment_event. Used by /maestro/login to gate the email/password form behind the código do dia.';



CREATE OR REPLACE FUNCTION "match"."bump_dm_thread_last_message"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'match', 'pg_temp'
    AS $$
BEGIN
  UPDATE match.dm_threads SET last_message_at = NEW.created_at WHERE id = NEW.thread_id;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "match"."bump_dm_thread_last_message"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."companies_are_mutually_matched"("_company_a" "uuid", "_company_b" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'match', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM match.interests
     WHERE status = 'mutual'
       AND ((from_company_id = _company_a AND to_company_id = _company_b)
         OR (from_company_id = _company_b AND to_company_id = _company_a))
  );
$$;


ALTER FUNCTION "match"."companies_are_mutually_matched"("_company_a" "uuid", "_company_b" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."detect_mutual_match"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'match', 'public', 'pg_temp'
    AS $$
DECLARE reciprocal_id UUID;
BEGIN
  SELECT id INTO reciprocal_id FROM match.interests
   WHERE from_company_id = NEW.to_company_id
     AND to_company_id = NEW.from_company_id
     AND id <> NEW.id AND status IN ('pending', 'mutual', 'contacted')
   LIMIT 1;
  IF reciprocal_id IS NOT NULL THEN
    UPDATE match.interests SET status = 'mutual', mutual_at = COALESCE(mutual_at, now())
     WHERE id IN (NEW.id, reciprocal_id);
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "match"."detect_mutual_match"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."enforce_tags_limit"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'match', 'pg_temp'
    AS $$
DECLARE current_count INTEGER;
BEGIN
  SELECT count(*) INTO current_count FROM match.profile_tags WHERE profile_id = NEW.profile_id;
  IF current_count >= 5 THEN RAISE EXCEPTION 'Máximo de 5 tags por perfil atingido'; END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "match"."enforce_tags_limit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."gen_referral_code"() RETURNS "text"
    LANGUAGE "sql"
    AS $$
  SELECT upper(translate(substr(encode(gen_random_bytes(8), 'base64'), 1, 8), '/+=il0O', 'XYZABCDE'));
$$;


ALTER FUNCTION "match"."gen_referral_code"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."has_level"("p_user_id" "uuid", "p_min_level" "match"."team_level") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM match.team t
    WHERE t.user_id = p_user_id
      AND CASE p_min_level
        WHEN 'moderator'::match.team_level THEN t.level IN ('moderator','admin','super_admin')
        WHEN 'admin'::match.team_level     THEN t.level IN ('admin','super_admin')
        WHEN 'super_admin'::match.team_level THEN t.level = 'super_admin'
      END
  );
$$;


ALTER FUNCTION "match"."has_level"("p_user_id" "uuid", "p_min_level" "match"."team_level") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."revert_mutual_on_cancel"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'match', 'public', 'pg_temp'
    AS $$
BEGIN
  IF OLD.status = 'mutual' THEN
    UPDATE match.interests SET status = 'pending', mutual_at = NULL
     WHERE from_company_id = OLD.to_company_id AND to_company_id = OLD.from_company_id;
  END IF;
  RETURN OLD;
END;
$$;


ALTER FUNCTION "match"."revert_mutual_on_cancel"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."set_referral_code"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'match', 'pg_temp'
    AS $$
DECLARE attempt INT := 0;
BEGIN
  IF NEW.referral_code IS NOT NULL THEN RETURN NEW; END IF;
  LOOP
    NEW.referral_code := match.gen_referral_code();
    PERFORM 1 FROM match.profiles WHERE referral_code = NEW.referral_code;
    IF NOT FOUND THEN EXIT; END IF;
    attempt := attempt + 1;
    IF attempt > 5 THEN RAISE EXCEPTION 'Could not generate unique referral code after 5 attempts'; END IF;
  END LOOP;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "match"."set_referral_code"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."touch_banners_updated"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;


ALTER FUNCTION "match"."touch_banners_updated"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."touch_branding_updated"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "match"."touch_branding_updated"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."touch_featured_updated"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;


ALTER FUNCTION "match"."touch_featured_updated"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "match"."touch_notification_template_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "match"."touch_notification_template_updated_at"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "match"."interests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "from_company_id" "uuid" NOT NULL,
    "to_company_id" "uuid" NOT NULL,
    "from_user_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "notified_at" timestamp with time zone,
    "mutual_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "read_at" timestamp with time zone,
    "listing_id" "uuid",
    "notify_email_status" "text",
    "notify_whatsapp_status" "text",
    "deal_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "deal_amount" numeric(14,2),
    "deal_updated_at" timestamp with time zone,
    "deal_updated_by" "uuid",
    CONSTRAINT "chk_match_interest_deal_amount" CHECK (((("deal_status" = 'closed'::"text") AND ("deal_amount" IS NOT NULL) AND ("deal_amount" >= (0)::numeric)) OR (("deal_status" <> 'closed'::"text") AND ("deal_amount" IS NULL)))),
    CONSTRAINT "interests_deal_status_check" CHECK (("deal_status" = ANY (ARRAY['pending'::"text", 'closed'::"text", 'not_closed'::"text"]))),
    CONSTRAINT "match_vanguard_interests_check" CHECK (("from_company_id" <> "to_company_id")),
    CONSTRAINT "match_vanguard_interests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'mutual'::"text", 'contacted'::"text", 'dismissed'::"text"])))
);


ALTER TABLE "match"."interests" OWNER TO "postgres";


COMMENT ON TABLE "match"."interests" IS 'Match clicks. UNIQUE(from,to) prevents duplicates. Reciprocal pair auto-flips to mutual via trigger.';



COMMENT ON COLUMN "match"."interests"."read_at" IS 'Quando o destinatário (to_company) abriu a aba "Recebidos" e marcou como lido. NULL = não lido (alimenta o badge no sidebar).';



COMMENT ON COLUMN "match"."interests"."listing_id" IS 'Produto que motivou a solicitação. NULL = match no perfil inteiro (não veio de produto específico).';



COMMENT ON COLUMN "match"."interests"."notify_email_status" IS 'Audit do envio do email (Resend): sent | skipped_no_email | failed:<motivo>';



COMMENT ON COLUMN "match"."interests"."notify_whatsapp_status" IS 'Audit do disparo Zapier webhook: sent | skipped_no_phone | failed:<motivo>';



CREATE OR REPLACE FUNCTION "match"."update_interest_deal"("p_interest_id" "uuid", "p_status" "text", "p_amount" numeric DEFAULT NULL::numeric) RETURNS "match"."interests"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'match', 'public'
    AS $$
DECLARE
  v_row match.interests;
  v_caller_company_id uuid;
BEGIN
  SELECT * INTO v_row FROM match.interests WHERE id = p_interest_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'interest_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT company_id INTO v_caller_company_id
  FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;

  IF NOT (
    public.is_internal_staff(auth.uid())
    OR v_caller_company_id = v_row.from_company_id
    OR v_caller_company_id = v_row.to_company_id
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


ALTER FUNCTION "match"."update_interest_deal"("p_interest_id" "uuid", "p_status" "text", "p_amount" numeric) OWNER TO "postgres";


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
    INSERT INTO public.contacts_intake_pending (source, list_name, email, name, last_name, phone, company_text, custom_fields)
    SELECT 'brl_mail', p.list_name, p.email, p.name, p.last_name, p.phone, p.company_text, p.custom_fields
    FROM payload_norm p
    WHERE NOT EXISTS (SELECT 1 FROM public.company_contacts cc WHERE lower(cc.email) = p.email)
      AND NOT EXISTS (
        SELECT 1 FROM shared.profiles sp
        WHERE lower(sp.email) = p.email AND sp.company_id IS NOT NULL
      )
    ON CONFLICT (source, email) DO UPDATE SET
      list_name = EXCLUDED.list_name,
      name = COALESCE(public.contacts_intake_pending.name, EXCLUDED.name),
      last_name = COALESCE(public.contacts_intake_pending.last_name, EXCLUDED.last_name),
      phone = COALESCE(public.contacts_intake_pending.phone, EXCLUDED.phone),
      company_text = COALESCE(public.contacts_intake_pending.company_text, EXCLUDED.company_text),
      custom_fields = (
        (public.contacts_intake_pending.custom_fields - '_formats') ||
        (EXCLUDED.custom_fields - '_formats') ||
        jsonb_build_object('_formats',
          COALESCE(public.contacts_intake_pending.custom_fields->'_formats', '{}'::jsonb) ||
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


ALTER FUNCTION "public"."_brl_mail_merge_batch"("p_batch_id" integer) OWNER TO "postgres";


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
    INSERT INTO public.contacts_intake_pending (source, list_name, email, name, last_name, phone, company_text, custom_fields)
    SELECT 'brl_mail', p.list_name, p.email, p.name, p.last_name, p.phone, p.company_text, p.custom_fields
    FROM payload_norm p
    WHERE NOT EXISTS (SELECT 1 FROM public.company_contacts cc WHERE lower(cc.email) = p.email)
      AND NOT EXISTS (
        SELECT 1 FROM shared.profiles sp
        WHERE lower(sp.email) = p.email AND sp.company_id IS NOT NULL
      )
    ON CONFLICT (source, email) DO UPDATE SET
      list_name = EXCLUDED.list_name,
      name = COALESCE(public.contacts_intake_pending.name, EXCLUDED.name),
      last_name = COALESCE(public.contacts_intake_pending.last_name, EXCLUDED.last_name),
      phone = COALESCE(public.contacts_intake_pending.phone, EXCLUDED.phone),
      company_text = COALESCE(public.contacts_intake_pending.company_text, EXCLUDED.company_text),
      custom_fields = (
        (public.contacts_intake_pending.custom_fields - '_formats') ||
        (EXCLUDED.custom_fields - '_formats') ||
        jsonb_build_object('_formats',
          COALESCE(public.contacts_intake_pending.custom_fields->'_formats', '{}'::jsonb) ||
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


ALTER FUNCTION "public"."_brl_mail_merge_jsonb"("p_payload" "jsonb") OWNER TO "postgres";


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
        SELECT 1 FROM public.health_score_events e
        WHERE e.company_id = c.id
          AND e.delta > 0
          AND e.reversed_at IS NULL
          AND e.created_at >= now() - INTERVAL '7 days'
      )
  )
  INSERT INTO public.health_score_events (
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


ALTER FUNCTION "public"."apply_daily_health_decay"() OWNER TO "postgres";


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
  FROM public.trilha_aulas
  WHERE id = NEW.aula_id;

  INSERT INTO public.health_score_events (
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


ALTER FUNCTION "public"."aula_completed_to_health_event"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."auto_schedule_kr_meetings"() RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
DECLARE
  rec RECORD;
  kr_num INT;
  okr_start TIMESTAMPTZ;
  days_elapsed INT;
  triggered_count INT := 0;
BEGIN
  FOR rec IN
    SELECT c.id, c.journey_status::text AS status
    FROM companies c
    WHERE c.journey_status::text ~ '^action_plan_kr[1-5]_doing$'
  LOOP
    kr_num := (regexp_match(rec.status, 'kr(\d)'))[1]::int;
    SELECT cte.created_at INTO okr_start
    FROM company_timeline_events cte
    WHERE cte.company_id = rec.id AND cte.event_type = 'journey_status_change'
      AND cte.metadata->>'new_status' = rec.status
    ORDER BY cte.created_at DESC LIMIT 1;
    IF okr_start IS NULL THEN CONTINUE; END IF;
    days_elapsed := EXTRACT(DAY FROM (now() - okr_start))::int;
    IF days_elapsed >= 45 THEN
      UPDATE companies
      SET journey_status = ('meeting_kr' || kr_num || '_pending_schedule')::journey_status
      WHERE id = rec.id;
      triggered_count := triggered_count + 1;
    END IF;
  END LOOP;

  RETURN jsonb_build_object(
    'triggered', triggered_count,
    'auto_booked', 0,
    'ran_at', now()
  );
END;
$_$;


ALTER FUNCTION "public"."auto_schedule_kr_meetings"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."auto_schedule_kr_meetings"() IS 'Apenas transiciona o journey_status para pending_schedule apos 45 dias em action_plan_krN_doing. Nao cria sessoes - quem agenda eh o cliente. (Auto-booking removido em 2026-05-18 apos incidente.)';



CREATE OR REPLACE FUNCTION "public"."can_manage_match_tags"("_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = _user_id
      AND role IN ('admin', 'cs', 'consultant')
  )
$$;


ALTER FUNCTION "public"."can_manage_match_tags"("_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."can_view_profile"("_viewer_id" "uuid", "_profile_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT
    -- Próprio profile
    _viewer_id = _profile_id
    OR
    -- Staff vê todos os profiles
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = _viewer_id
        AND ur.role IN ('admin', 'director', 'consultant', 'cs')
    )
    OR
    -- Cliente vê o chat_recipient da sua company (mantido — Vanguard)
    EXISTS (
      SELECT 1 FROM companies c
      WHERE c.chat_recipient_user_id = _profile_id
        AND c.id = (SELECT company_id FROM profiles WHERE id = _viewer_id)
    )
    OR
    -- Cliente vê profiles de consultores ativos (para agendamento + display)
    (
      EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = _profile_id AND ur.role = 'consultant'
      )
      AND (SELECT is_active FROM profiles WHERE id = _profile_id) = true
    )
    OR
    -- CORE: dono vê profile do CS responsável (engagements.cs_user_id) — necessário
    -- pro widget de chat mostrar nome+foto do CS.
    EXISTS (
      SELECT 1
      FROM core.engagements e
      WHERE e.owner_user_id = _viewer_id
        AND e.cs_user_id = _profile_id
    )
    OR
    -- CORE: dono do engagement vê profiles dos seus líderes (ativos OU bloqueados).
    EXISTS (
      SELECT 1
      FROM core.engagement_participants ep
      JOIN core.engagements e ON e.id = ep.engagement_id
      WHERE ep.user_id = _profile_id
        AND e.owner_user_id = _viewer_id
    )
$$;


ALTER FUNCTION "public"."can_view_profile"("_viewer_id" "uuid", "_profile_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."chat_message_record_first_staff_response"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NEW.sender_type <> 'staff' THEN
    RETURN NEW;
  END IF;

  UPDATE public.chat_messages
  SET first_staff_response_at = NEW.created_at
  WHERE company_id = NEW.company_id
    AND sender_type = 'client'
    AND first_staff_response_at IS NULL
    AND created_at <= NEW.created_at;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."chat_message_record_first_staff_response"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."chat_message_set_read_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW.is_read = true AND COALESCE(OLD.is_read, false) = false AND NEW.read_at IS NULL THEN
    NEW.read_at := now();
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."chat_message_set_read_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_email_registered"("input_email" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$
  select exists(
    select 1 from auth.users where email = lower(trim(input_email))
  );
$$;


ALTER FUNCTION "public"."check_email_registered"("input_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_maestro_attendee"("input_email" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$ SELECT EXISTS(SELECT 1 FROM maestro.attendee_profiles WHERE lower(email) = lower(trim(input_email))); $$;


ALTER FUNCTION "public"."check_maestro_attendee"("input_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_monitoria_spacing"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM monitorias
    WHERE id != NEW.id
      AND ABS(NEW.data - data) < 7
  ) THEN
    RAISE EXCEPTION 'Monitorias devem ter no mínimo 7 dias de intervalo entre si.';
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."check_monitoria_spacing"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."clint_poll_acquire"("p_stale_minutes" integer) RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  update public.clint_sync_state
  set is_running = true, run_started_at = now()
  where id = true
    and (is_running = false
         or run_started_at is null
         or run_started_at < now() - make_interval(mins => p_stale_minutes))
  returning true;
$$;


ALTER FUNCTION "public"."clint_poll_acquire"("p_stale_minutes" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."clint_poll_try_lock"("p_key" bigint) RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select pg_try_advisory_lock(p_key);
$$;


ALTER FUNCTION "public"."clint_poll_try_lock"("p_key" bigint) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."clint_poll_unlock"("p_key" bigint) RETURNS boolean
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select pg_advisory_unlock(p_key);
$$;


ALTER FUNCTION "public"."clint_poll_unlock"("p_key" bigint) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_devolutiva_response_reminders"() RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  inserted_count integer := 0;
BEGIN
  WITH eligible AS (
    SELECT
      c.id AS company_id,
      c.name AS company_name,
      c.devolutiva_completed_at,
      CASE
        WHEN c.devolutiva_completed_at::date = CURRENT_DATE - 15 THEN '15_days'
        WHEN c.devolutiva_completed_at::date = CURRENT_DATE - 23 THEN '7_days'
      END AS reminder_type
    FROM public.companies c
    WHERE c.devolutiva_completed_at IS NOT NULL
      AND c.journey_status IN ('devolutiva_completed', 'devolutiva_pending_approval')
      AND c.devolutiva_completed_at::date IN (CURRENT_DATE - 15, CURRENT_DATE - 23)
  ),
  with_cs AS (
    SELECT
      e.*,
      (
        SELECT m.user_id
        FROM public.company_team_members m
        WHERE m.company_id = e.company_id
          AND m.role = 'cs'
        ORDER BY m.is_primary DESC NULLS LAST, m.assigned_at DESC
        LIMIT 1
      ) AS cs_user_id
    FROM eligible e
  ),
  payload AS (
    SELECT
      w.company_id,
      w.cs_user_id,
      CASE w.reminder_type
        WHEN '15_days' THEN 'Cliente: 15 dias para responder devolutiva'
        WHEN '7_days'  THEN 'Cliente: 7 dias para responder devolutiva'
      END AS task_title,
      CASE w.reminder_type
        WHEN '15_days' THEN 'medium'
        WHEN '7_days'  THEN 'high'
      END AS task_priority,
      'Cliente ' || w.company_name
        || ' ainda nao respondeu a devolutiva publicada em '
        || to_char(w.devolutiva_completed_at, 'DD/MM/YYYY')
        || '. Prazo final para resposta: '
        || to_char((w.devolutiva_completed_at + INTERVAL '30 days')::date, 'DD/MM/YYYY')
        || '. Entre em contato com o cliente para garantir o cumprimento do prazo.'
        AS task_description,
      (w.devolutiva_completed_at + INTERVAL '30 days')::date AS task_due_date
    FROM with_cs w
    WHERE w.cs_user_id IS NOT NULL
  )
  INSERT INTO public.company_tasks (
    company_id, title, description, status, priority, due_date,
    assigned_to, created_by
  )
  SELECT
    p.company_id, p.task_title, p.task_description, 'pending', p.task_priority,
    p.task_due_date, p.cs_user_id, p.cs_user_id
  FROM payload p
  WHERE NOT EXISTS (
    SELECT 1 FROM public.company_tasks t
    WHERE t.company_id = p.company_id
      AND t.title = p.task_title
  );

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  RETURN inserted_count;
END;
$$;


ALTER FUNCTION "public"."create_devolutiva_response_reminders"() OWNER TO "postgres";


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

  INSERT INTO public.health_score_events (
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


ALTER FUNCTION "public"."cs_adjust_health_score"("p_company_id" "uuid", "p_delta" integer, "p_reason" "text") OWNER TO "postgres";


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
  FROM public.health_score_events
  WHERE id = p_event_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Evento não encontrado';
  END IF;

  IF v_already_reversed IS NOT NULL THEN
    RAISE EXCEPTION 'Evento já foi revertido';
  END IF;

  UPDATE public.health_score_events
  SET reversed_at = now(),
      reversed_by = auth.uid(),
      reversed_reason = trim(p_reason)
  WHERE id = p_event_id;
END;
$$;


ALTER FUNCTION "public"."cs_reverse_health_event"("p_event_id" "uuid", "p_reason" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."devolutiva_prompt_context"("p_company_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_company JSONB;
  v_primary_contact JSONB;
  v_session_ids UUID[];
  v_sessions JSONB;
  v_answers JSONB;
  v_pillar_scores JSONB;
  v_sub_pillar_scores JSONB;
  v_qa_context JSONB;
  v_financial_materials JSONB;
BEGIN
  -- 1. Company info
  SELECT jsonb_build_object(
    'name', c.name,
    'trading_name', c.trading_name,
    'segment', c.segment,
    'number_employees', c.number_employees,
    'cnpj', c.cnpj,
    'website', c.website,
    'instagram_handle', c.instagram_handle,
    'years_in_business', c.years_in_business,
    'business_units', c.business_units,
    'has_partners', c.has_partners,
    'services_description', c.services_description,
    'current_monthly_revenue', c.current_monthly_revenue,
    'projected_annual_revenue', c.projected_annual_revenue,
    'average_ticket', c.average_ticket,
    'main_pain_points', c.main_pain_points,
    'vanguard_expectations', c.vanguard_expectations,
    'notes', c.notes
  ) INTO v_company
  FROM companies c WHERE c.id = p_company_id;

  IF v_company IS NULL THEN
    RAISE EXCEPTION 'Company not found: %', p_company_id;
  END IF;

  -- 2. Primary contact
  SELECT jsonb_build_object(
    'name', cc.name, 'email', cc.email, 'phone', cc.phone,
    'role', cc.role, 'address', cc.address
  ) INTO v_primary_contact
  FROM company_contacts cc
  WHERE cc.company_id = p_company_id
    AND (cc.is_primary = true OR cc.is_decision_maker = true)
  ORDER BY cc.is_primary DESC NULLS LAST LIMIT 1;

  -- 3. Session IDs
  SELECT array_agg(ds.id), COALESCE(jsonb_agg(jsonb_build_object(
    'id', ds.id, 'metadata', ds.metadata
  )), '[]'::jsonb)
  INTO v_session_ids, v_sessions
  FROM diagnostic_sessions ds
  WHERE ds.company_id = p_company_id AND ds.status IN ('completed', 'reviewed');

  IF v_session_ids IS NULL OR array_length(v_session_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'No completed diagnostic sessions for company: %', p_company_id;
  END IF;

  -- 4. Pillar-level Likert averages
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_pillar_scores
  FROM (
    SELECT
      db.slug AS pillar,
      db.slug AS pillar_id,
      ROUND(AVG(da.raw_score)::numeric, 2) AS avg_likert,
      COUNT(*) AS likert_count
    FROM diagnostic_answers da
    JOIN diagnostic_questions dq ON dq.id = da.question_id
    JOIN diagnostic_blocks db ON db.id = dq.block_id
    WHERE da.session_id = ANY(v_session_ids)
      AND dq.input_type = 'likert'
      AND da.raw_score IS NOT NULL
      AND db.slug IN ('pessoas','financeiro','vendas','processos','marketing')
    GROUP BY db.slug
  ) t;

  -- 5. Sub-pillar breakdown (by block name within each pillar)
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_sub_pillar_scores
  FROM (
    SELECT
      db.slug AS pillar,
      db.name AS block_name,
      ROUND(AVG(da.raw_score)::numeric, 2) AS avg_likert,
      COUNT(*) AS likert_count
    FROM diagnostic_answers da
    JOIN diagnostic_questions dq ON dq.id = da.question_id
    JOIN diagnostic_blocks db ON db.id = dq.block_id
    WHERE da.session_id = ANY(v_session_ids)
      AND dq.input_type = 'likert'
      AND da.raw_score IS NOT NULL
      AND db.slug IN ('pessoas','financeiro','vendas','processos','marketing')
    GROUP BY db.slug, db.name
    ORDER BY db.slug, db.name
  ) t;

  -- 6. All Q&A (questions + answers)
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb ORDER BY t.pillar, t.block_name, t.qid), '[]'::jsonb)
  INTO v_qa_context
  FROM (
    SELECT
      db.slug AS pillar,
      db.name AS block_name,
      dq.id AS qid,
      dq.text AS question,
      dq.input_type,
      da.raw_score AS score,
      da.value
    FROM diagnostic_answers da
    JOIN diagnostic_questions dq ON dq.id = da.question_id
    JOIN diagnostic_blocks db ON db.id = dq.block_id
    WHERE da.session_id = ANY(v_session_ids)
      AND db.slug IN ('pessoas','financeiro','vendas','processos','marketing')
  ) t;

  -- 7. Financial material upload status from session metadata
  SELECT COALESCE(jsonb_agg(row_to_json(t)::jsonb), '[]'::jsonb)
  INTO v_financial_materials
  FROM (
    SELECT
      key AS material_id,
      value->>'type' AS status,
      value->>'fileName' AS file_name
    FROM diagnostic_sessions ds,
      jsonb_each(COALESCE(ds.metadata->'materialStatuses', '{}'::jsonb))
    WHERE ds.id = ANY(v_session_ids)
      AND key IN (
        'dre-dos-ultimos-3-meses','estrutura-de-plano-de-contas-financeiro',
        'balanco-patrimonial','demonstrativo-de-faturamento-mensal',
        'estrutura-de-custos-fixos-e-variaveis','controle-de-fluxo-de-caixa',
        'precificacao-dos-produtos-servicos','margem-por-produto',
        'contratos-ou-modelos-de-comissionamento','relatorios-de-inadimplencia',
        'projecoes-financeiras','orcamento'
      )
  ) t;

  RETURN jsonb_build_object(
    'company', v_company,
    'primary_contact', v_primary_contact,
    'pillar_scores', v_pillar_scores,
    'sub_pillar_scores', v_sub_pillar_scores,
    'qa', v_qa_context,
    'financial_materials', v_financial_materials,
    'sessions', v_sessions
  );
END;
$$;


ALTER FUNCTION "public"."devolutiva_prompt_context"("p_company_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ensure_consulting_session"("p_company_id" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_session_id UUID;
  v_consultant_id UUID;
BEGIN
  -- Prefer a session that already has a v4+ AI report
  SELECT cs.id INTO v_session_id
  FROM consulting_sessions cs
  WHERE cs.company_id = p_company_id
    AND (cs.ai_insights->>'version')::int >= 4
  ORDER BY cs.session_date DESC NULLS LAST
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    RETURN v_session_id;
  END IF;

  -- Fall back to any existing session for this company
  SELECT cs.id INTO v_session_id
  FROM consulting_sessions cs
  WHERE cs.company_id = p_company_id
  ORDER BY cs.session_date DESC NULLS LAST
  LIMIT 1;

  IF v_session_id IS NOT NULL THEN
    RETURN v_session_id;
  END IF;

  -- No session exists — create one
  -- Find first active consultant
  SELECT ur.user_id INTO v_consultant_id
  FROM user_roles ur
  WHERE ur.role = 'consultant'
  LIMIT 1;

  IF v_consultant_id IS NULL THEN
    -- Fall back to admin if no consultant exists
    SELECT ur.user_id INTO v_consultant_id
    FROM user_roles ur
    WHERE ur.role = 'admin'
    LIMIT 1;
  END IF;

  INSERT INTO consulting_sessions (
    company_id, consultant_id, session_date, status, session_type
  ) VALUES (
    p_company_id, v_consultant_id, CURRENT_DATE, 'scheduled', 'devolutiva'
  )
  RETURNING id INTO v_session_id;

  RETURN v_session_id;
END;
$$;


ALTER FUNCTION "public"."ensure_consulting_session"("p_company_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."ensure_cs_in_chat_participants"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NEW.cs_user_id IS NOT NULL THEN
    INSERT INTO public.chat_participants (company_id, user_id, role, product)
    SELECT NEW.company_id, NEW.cs_user_id, 'consultant', 'core'
    WHERE NOT EXISTS (
      SELECT 1 FROM public.chat_participants cp
      WHERE cp.company_id = NEW.company_id
        AND cp.user_id = NEW.cs_user_id
        AND cp.product = 'core'
        AND cp.left_at IS NULL
    );
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."ensure_cs_in_chat_participants"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."fn_auto_task_client_registered"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  -- Only for new companies awaiting approval (is_active = false) with a CS assigned
  IF NEW.is_active = false AND NEW.chat_recipient_user_id IS NOT NULL THEN
    INSERT INTO company_tasks (company_id, title, description, status, priority, assigned_to, created_by)
    VALUES (
      NEW.id,
      'Aprovar cadastro do cliente',
      'Novo cliente cadastrado. Verificar dados e aprovar o acesso à plataforma.',
      'pending',
      'high',
      NEW.chat_recipient_user_id,
      NEW.chat_recipient_user_id
    );
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."fn_auto_task_client_registered"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."fn_auto_task_devolutiva_published"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  cs_user_id UUID;
BEGIN
  IF OLD.reports_published_at IS NULL AND NEW.reports_published_at IS NOT NULL THEN
    SELECT user_id INTO cs_user_id
    FROM company_team_members
    WHERE company_id = NEW.company_id AND role = 'cs'
    LIMIT 1;

    IF cs_user_id IS NOT NULL THEN
      INSERT INTO company_tasks (company_id, title, description, status, priority, assigned_to, created_by)
      VALUES (
        NEW.company_id,
        'Informar cliente sobre devolutiva aprovada',
        'A devolutiva foi aprovada e publicada. Entrar em contato com o cliente para informá-lo.',
        'pending',
        'high',
        cs_user_id,
        cs_user_id
      );
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."fn_auto_task_devolutiva_published"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."gather_brand_audit_data"("p_session_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  result JSONB;
  company_row JSONB;
  session_row JSONB;
  answers_arr JSONB;
  v_company_id UUID;
BEGIN
  -- Get company_id from session
  SELECT bas.company_id INTO v_company_id
  FROM brand_audit_sessions bas
  WHERE bas.id = p_session_id;

  IF v_company_id IS NULL THEN
    RAISE EXCEPTION 'Brand audit session not found: %', p_session_id;
  END IF;

  -- Company info
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'trading_name', c.trading_name,
    'segment', c.segment,
    'number_employees', c.number_employees,
    'website', c.website,
    'instagram_handle', c.instagram_handle,
    'logo_url', c.logo_url
  ) INTO company_row
  FROM companies c
  WHERE c.id = v_company_id;

  -- Session info
  SELECT jsonb_build_object(
    'id', bas.id,
    'status', bas.status,
    'created_at', bas.created_at,
    'ai_insights', bas.ai_insights
  ) INTO session_row
  FROM brand_audit_sessions bas
  WHERE bas.id = p_session_id;

  -- All answers for this session
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'question_id', baa.question_id,
      'value', baa.value,
      'raw_score', baa.raw_score
    )
  ), '[]'::jsonb) INTO answers_arr
  FROM brand_audit_answers baa
  WHERE baa.session_id = p_session_id;

  result = jsonb_build_object(
    'company', company_row,
    'session', session_row,
    'answers', answers_arr
  );

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."gather_brand_audit_data"("p_session_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."gather_devolutiva_data"("p_company_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  result JSONB;
  company_row JSONB;
  sessions_arr JSONB;
  answers_arr JSONB;
  primary_contact JSONB;
BEGIN
  -- Company info
  SELECT jsonb_build_object(
    'id', c.id,
    'name', c.name,
    'trading_name', c.trading_name,
    'segment', c.segment,
    'number_employees', c.number_employees,
    'cnpj', c.cnpj,
    'website', c.website,
    'instagram_handle', c.instagram_handle,
    'notes', c.notes,
    'current_monthly_revenue', c.current_monthly_revenue,
    'projected_annual_revenue', c.projected_annual_revenue,
    'average_ticket', c.average_ticket,
    'main_pain_points', c.main_pain_points,
    'vanguard_expectations', c.vanguard_expectations,
    'years_in_business', c.years_in_business,
    'business_units', c.business_units,
    'has_partners', c.has_partners,
    'services_description', c.services_description
  ) INTO company_row
  FROM companies c
  WHERE c.id = p_company_id;

  IF company_row IS NULL THEN
    RAISE EXCEPTION 'Company not found: %', p_company_id;
  END IF;

  -- Primary contact
  SELECT jsonb_build_object(
    'name', cc.name,
    'email', cc.email,
    'phone', cc.phone,
    'role', cc.role,
    'address', cc.address
  ) INTO primary_contact
  FROM company_contacts cc
  WHERE cc.company_id = p_company_id AND cc.is_primary = true
  LIMIT 1;

  company_row = company_row || jsonb_build_object('primary_contact', COALESCE(primary_contact, 'null'::jsonb));

  -- Diagnostic sessions
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', ds.id,
      'diagnostico_slug', ds.diagnostico_slug,
      'status', ds.status,
      'metadata', ds.metadata
    )
  ), '[]'::jsonb) INTO sessions_arr
  FROM diagnostic_sessions ds
  WHERE ds.company_id = p_company_id;

  -- Answers with question + block info
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'question_id', da.question_id,
      'question_text', dq.texto,
      'input_type', CASE WHEN dq.tipo = 'escala' THEN 'likert' ELSE dq.tipo END,
      'raw_score', da.raw_score,
      'value', da.value,
      'block_slug', db.slug,
      'block_name', db.nome
    )
  ), '[]'::jsonb) INTO answers_arr
  FROM diagnostic_answers da
  JOIN diagnostic_questions dq ON dq.id = da.question_id
  JOIN diagnostic_blocks db ON db.id = dq.bloco_id
  WHERE da.company_id = p_company_id;

  result = jsonb_build_object(
    'company', company_row,
    'diagnostic_sessions', sessions_arr,
    'answers', answers_arr
  );

  RETURN result;
END;
$$;


ALTER FUNCTION "public"."gather_devolutiva_data"("p_company_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_brand_audit_report"("p_session_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'session_id', bas.id,
    'company_id', bas.company_id,
    'company_name', c.name,
    'ai_insights', bas.ai_insights,
    'answers', bas.answers,
    'dimension_results', bas.dimension_results,
    'overall_score', bas.overall_score,
    'overall_classification', bas.overall_classification
  ) INTO v_result
  FROM brand_audit_sessions bas
  JOIN companies c ON c.id = bas.company_id
  WHERE bas.id = p_session_id;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Brand audit session not found: %', p_session_id;
  END IF;

  IF v_result->'ai_insights' IS NULL OR v_result->>'ai_insights' = 'null' THEN
    RAISE EXCEPTION 'No AI report stored in session: %', p_session_id;
  END IF;

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."get_brand_audit_report"("p_session_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_consultant_internal_busy_times"("p_consultant_ids" "uuid"[], "p_date_from" "date", "p_date_to" "date") RETURNS TABLE("consultant_id" "uuid", "block_date" "date", "start_time" time without time zone, "end_time" time without time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  WITH src AS (
    SELECT owner_id AS consultant_id, event_date, start_time, end_time
    FROM public.cs_cronograma_events
    WHERE team = 'consultant'
      AND event_date BETWEEN p_date_from AND p_date_to
      AND start_time IS NOT NULL
      AND end_time   IS NOT NULL
    UNION ALL
    SELECT a.consultant_id, e.event_date, e.start_time, e.end_time
    FROM public.cs_cronograma_event_attendees a
    JOIN public.cs_cronograma_events e ON e.id = a.event_id
    WHERE e.team = 'consultant'
      AND e.event_date BETWEEN p_date_from AND p_date_to
      AND e.start_time IS NOT NULL
      AND e.end_time   IS NOT NULL
  )
  SELECT consultant_id, event_date AS block_date, start_time, end_time
  FROM src
  WHERE consultant_id = ANY(p_consultant_ids);
$$;


ALTER FUNCTION "public"."get_consultant_internal_busy_times"("p_consultant_ids" "uuid"[], "p_date_from" "date", "p_date_to" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_devolutiva_report"("p_session_id" "uuid") RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_result JSONB;
BEGIN
  SELECT jsonb_build_object(
    'session_id', cs.id,
    'company_id', cs.company_id,
    'company_name', c.name,
    'ai_insights', cs.ai_insights
  ) INTO v_result
  FROM consulting_sessions cs
  JOIN companies c ON c.id = cs.company_id
  WHERE cs.id = p_session_id;

  IF v_result IS NULL THEN
    RAISE EXCEPTION 'Consulting session not found: %', p_session_id;
  END IF;

  IF v_result->'ai_insights' IS NULL OR v_result->>'ai_insights' = 'null' THEN
    RAISE EXCEPTION 'No AI report stored in session: %', p_session_id;
  END IF;

  RETURN v_result;
END;
$$;


ALTER FUNCTION "public"."get_devolutiva_report"("p_session_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_maestro_attendee"("input_email" "text") RETURNS json
    LANGUAGE "sql" STABLE SECURITY DEFINER
    AS $$ SELECT row_to_json(t) FROM (SELECT full_name, company_name, phone, current_monthly_revenue FROM maestro.attendee_profiles WHERE lower(email) = lower(trim(input_email)) LIMIT 1) t; $$;


ALTER FUNCTION "public"."get_maestro_attendee"("input_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_maturity_by_pillar"() RETURNS TABLE("block_slug" "text", "block_name" "text", "avg_score" numeric)
    LANGUAGE "sql" STABLE
    AS $$
  SELECT
    db.slug AS block_slug,
    db.name AS block_name,
    ROUND(AVG(da.raw_score)::numeric, 2) AS avg_score
  FROM diagnostic_answers da
  JOIN diagnostic_questions dq ON da.question_id = dq.id
  JOIN diagnostic_blocks db ON dq.block_id = db.id
  WHERE da.raw_score IS NOT NULL
  GROUP BY db.slug, db.name
  ORDER BY avg_score DESC;
$$;


ALTER FUNCTION "public"."get_maturity_by_pillar"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_products"() RETURNS SETOF "public"."product_name"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT product
  FROM shared.product_access
  WHERE user_id = auth.uid()
    AND revoked_at IS NULL;
$$;


ALTER FUNCTION "public"."get_my_products"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."get_my_products"() IS 'Returns the current user''s active product entitlements. Thin wrapper over shared.product_access.';



CREATE OR REPLACE FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text" DEFAULT NULL::"text", "p_cs_user_id" "uuid" DEFAULT NULL::"uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'maestro', 'core', 'pg_temp'
    AS $$
DECLARE
  v_caller_role            public.app_role;
  v_plan_id                uuid;
  v_company_id             uuid;
  v_existing_engagement_id uuid;
  v_picked_cs              uuid;
BEGIN
  SELECT role INTO v_caller_role
    FROM shared.user_roles
   WHERE user_id = auth.uid()
   ORDER BY CASE role
              WHEN 'admin'    THEN 1
              WHEN 'director' THEN 2
              WHEN 'cs'       THEN 3
              ELSE 99
            END
   LIMIT 1;

  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'director', 'cs') THEN
    RAISE EXCEPTION 'Only admin, director, or CS can grant product access';
  END IF;

  IF p_product = 'maestro' THEN
    IF p_plan_code IS NULL OR p_plan_code NOT IN ('pro', 'business') THEN
      RAISE EXCEPTION 'Maestro grants require plan_code in (pro, business); got %', p_plan_code;
    END IF;

    SELECT id INTO v_plan_id FROM maestro.plans WHERE code = p_plan_code AND is_active;
    IF v_plan_id IS NULL THEN
      RAISE EXCEPTION 'Maestro plan % not found or inactive', p_plan_code;
    END IF;

    INSERT INTO maestro.paid_subscriptions (user_id, granted_by)
    VALUES (p_user_id, auth.uid())
    ON CONFLICT (user_id) DO NOTHING;

    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');

    INSERT INTO maestro.subscriptions (user_id, plan_id, status, granted_by)
    VALUES (p_user_id, v_plan_id, 'active', auth.uid());
  END IF;

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  VALUES (p_user_id, p_product, now(), NULL)
  ON CONFLICT (user_id, product)
  DO UPDATE SET revoked_at = NULL,
                granted_at = COALESCE(shared.product_access.granted_at, now());

  UPDATE public.companies c
     SET journey_status = CASE
                            WHEN c.journey_status = 'client_pending_approval'
                              THEN 'client_approved_cs'
                            ELSE c.journey_status
                          END,
         is_active      = CASE
                            WHEN p_product = 'vanguard' THEN true
                            ELSE c.is_active
                          END
    FROM public.profiles p
   WHERE p.id         = p_user_id
     AND p.company_id = c.id;

  IF p_product = 'core' THEN
    IF p_cs_user_id IS NULL THEN
      v_picked_cs := core.pick_next_cs();
      IF v_picked_cs IS NULL THEN
        RAISE EXCEPTION 'Nenhum CS disponível para atribuição automática. Cadastre um usuário com role cs e is_active=true.';
      END IF;
      p_cs_user_id := v_picked_cs;
    END IF;

    IF NOT EXISTS (
      SELECT 1 FROM shared.user_roles
       WHERE user_id = p_cs_user_id AND role = 'cs'
    ) THEN
      RAISE EXCEPTION 'O usuário escolhido como CS responsável não tem role cs.';
    END IF;

    SELECT company_id INTO v_company_id
      FROM public.profiles
     WHERE id = p_user_id;
    IF v_company_id IS NULL THEN
      RAISE EXCEPTION 'Cliente sem empresa vinculada. Vincule em /admin/empresas antes de liberar CORE.';
    END IF;

    SELECT id INTO v_existing_engagement_id
      FROM core.engagements
     WHERE owner_user_id = p_user_id
     LIMIT 1;

    IF v_existing_engagement_id IS NULL THEN
      INSERT INTO core.engagements (company_id, owner_user_id, cs_user_id, status, started_at)
      VALUES (v_company_id, p_user_id, p_cs_user_id, 'onboarding', now());
    ELSE
      UPDATE core.engagements
         SET cs_user_id = COALESCE(cs_user_id, p_cs_user_id)
       WHERE id = v_existing_engagement_id;
    END IF;
  END IF;
END;
$$;


ALTER FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text", "p_cs_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text", "p_cs_user_id" "uuid") IS 'Grants a product entitlement. Staff-only (admin/director/cs). Maestro: requer plan_code in (pro, business). CORE: cria/atualiza core.engagements; se p_cs_user_id ausente, auto-atribui via core.pick_next_cs() (round-robin). Idempotente.';



CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', NEW.raw_user_meta_data->>'name', '')
  );
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_staff_role_assigned"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  IF NEW.role IN ('admin','director','consultant','cs') THEN
    INSERT INTO staff_profiles (id) VALUES (NEW.user_id) ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_staff_role_assigned"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_v2_staff_role_assigned"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'shared', 'pg_temp'
    AS $$
BEGIN
  IF NEW.role <> 'client'::shared.app_role_v2 THEN
    INSERT INTO public.staff_profiles (id) VALUES (NEW.user_id) ON CONFLICT (id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_v2_staff_role_assigned"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2 v2
    WHERE v2.user_id = _user_id
      AND v2.role = (CASE _role::text
        WHEN 'admin'      THEN 'admin'::shared.app_role_v2
        WHEN 'director'   THEN 'admin'::shared.app_role_v2
        WHEN 'consultant' THEN 'consultant'::shared.app_role_v2
        WHEN 'cs'         THEN 'cs'::shared.app_role_v2
        WHEN 'client'     THEN 'client'::shared.app_role_v2
        ELSE NULL
      END)
  );
$$;


ALTER FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."health_planning_entry_completed"("p_entry" "jsonb") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    AS $$
  SELECT CASE
    WHEN p_entry IS NULL THEN FALSE
    WHEN jsonb_typeof(p_entry) = 'null' THEN FALSE
    WHEN jsonb_typeof(p_entry) = 'boolean' THEN (p_entry)::text::boolean
    WHEN jsonb_typeof(p_entry) = 'object' THEN COALESCE((p_entry->>'completed')::boolean, FALSE)
    ELSE FALSE
  END
$$;


ALTER FUNCTION "public"."health_planning_entry_completed"("p_entry" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."health_score_events_after_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.recompute_company_health_score(OLD.company_id);
    RETURN OLD;
  END IF;

  PERFORM public.recompute_company_health_score(NEW.company_id);

  IF TG_OP = 'UPDATE' AND OLD.company_id IS DISTINCT FROM NEW.company_id THEN
    PERFORM public.recompute_company_health_score(OLD.company_id);
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."health_score_events_after_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_active_member"("_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (SELECT 1 FROM shared.profiles WHERE id = _user_id AND is_active = true);
$$;


ALTER FUNCTION "public"."is_active_member"("_user_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."is_active_member"("_user_id" "uuid") IS 'Retorna true se o user existe em shared.profiles com is_active=true. Usado pelos gates de RLS em match.*.';



CREATE OR REPLACE FUNCTION "public"."is_internal_staff"("_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$ SELECT shared.is_staff_v2(_user_id); $$;


ALTER FUNCTION "public"."is_internal_staff"("_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_my_company_onboarding_complete"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  select exists (
    select 1
    from public.user_onboarding uo
    join public.profiles p on p.id = uo.user_id
    where p.company_id = (select company_id from public.profiles where id = auth.uid())
      and (
        uo.completed_at is not null
        or (uo.palavras_ceo_completed and uo.modo_trabalho_completed and uo.sobre_programa_completed)
      )
  );
$$;


ALTER FUNCTION "public"."is_my_company_onboarding_complete"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."link_orphan_profile_to_company"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.company_id IS NOT NULL THEN
    UPDATE shared.profiles p
       SET company_id = NEW.company_id
     WHERE p.company_id IS NULL
       AND lower(p.email) = lower(NEW.email);
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."link_orphan_profile_to_company"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."log_journey_status_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  IF OLD.journey_status IS DISTINCT FROM NEW.journey_status THEN
    INSERT INTO company_timeline_events (
      company_id, event_type, title, description, metadata, actor_type
    ) VALUES (
      NEW.id,
      'journey_status_change',
      'Status alterado para ' || COALESCE(NEW.journey_status::text, 'null'),
      'Transição de ' || COALESCE(OLD.journey_status::text, 'null') || ' para ' || COALESCE(NEW.journey_status::text, 'null'),
      jsonb_build_object(
        'old_status', OLD.journey_status,
        'new_status', NEW.journey_status
      ),
      'system'
    );
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."log_journey_status_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."mark_chat_messages_read_for_client"("p_company_id" "uuid", "p_product" "text") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'shared', 'pg_temp'
    AS $$
DECLARE
  v_user_company_id uuid;
  v_updated int;
BEGIN
  -- Confirma que o user logado pertence à company informada.
  SELECT company_id INTO v_user_company_id
  FROM shared.profiles
  WHERE id = auth.uid();

  IF v_user_company_id IS NULL OR v_user_company_id <> p_company_id THEN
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


ALTER FUNCTION "public"."mark_chat_messages_read_for_client"("p_company_id" "uuid", "p_product" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."mark_chat_messages_read_for_client"("p_company_id" "uuid", "p_product" "text") IS 'Cliente marca como lidas as mensagens de staff direcionadas à própria company. SECURITY DEFINER porque o RLS bloqueia UPDATE direto pra não-staff.';



CREATE OR REPLACE FUNCTION "public"."merge_brand_audit_phase"("p_session_id" "uuid", "p_phase_report" "jsonb") RETURNS TABLE("all_done" boolean, "current_phases_done" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
DECLARE
  v_current JSONB;
  v_report JSONB;
  v_done INT;
  v_total INT;
BEGIN
  -- Lock row to prevent concurrent overwrites
  SELECT ai_insights INTO v_current
  FROM brand_audit_sessions
  WHERE id = p_session_id
  FOR UPDATE;

  -- Merge phase report keys into existing report
  v_report := COALESCE(v_current->'report', '{}'::jsonb) || p_phase_report;
  v_done := COALESCE((v_current->>'phases_done')::int, 0) + 1;
  v_total := COALESCE((v_current->>'total_phases')::int, 2);

  -- Build updated insights
  v_current := COALESCE(v_current, '{}'::jsonb);
  v_current := v_current || jsonb_build_object('report', v_report, 'phases_done', v_done);

  IF v_done >= v_total THEN
    -- All phases done — mark completed
    v_current := v_current || jsonb_build_object('generated_at', NOW()::text);
    UPDATE brand_audit_sessions
    SET ai_insights = v_current, ai_status = 'completed', ai_error = NULL
    WHERE id = p_session_id;

    all_done := TRUE;
  ELSE
    UPDATE brand_audit_sessions
    SET ai_insights = v_current
    WHERE id = p_session_id;

    all_done := FALSE;
  END IF;

  current_phases_done := v_done;
  RETURN NEXT;
END;
$$;


ALTER FUNCTION "public"."merge_brand_audit_phase"("p_session_id" "uuid", "p_phase_report" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."pipeline_company_last_logins"("p_company_ids" "uuid"[]) RETURNS TABLE("company_id" "uuid", "last_sign_in_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  IF NOT public.is_internal_staff(auth.uid()) THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT p.company_id, MAX(u.last_sign_in_at)::timestamptz
    FROM public.profiles p
    JOIN auth.users u ON u.id = p.id
    JOIN public.user_roles ur ON ur.user_id = p.id AND ur.role = 'client'
    WHERE p.company_id = ANY(p_company_ids)
    GROUP BY p.company_id;
END;
$$;


ALTER FUNCTION "public"."pipeline_company_last_logins"("p_company_ids" "uuid"[]) OWNER TO "postgres";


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

        INSERT INTO public.health_score_events (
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


ALTER FUNCTION "public"."planning_progress_to_health_event"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."recompute_company_health_score"("p_company_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  total INTEGER;
BEGIN
  SELECT COALESCE(SUM(delta), 0) INTO total
  FROM public.health_score_events
  WHERE company_id = p_company_id
    AND reversed_at IS NULL;

  total := GREATEST(0, LEAST(100, 50 + total));

  UPDATE shared.companies
  SET health_score = total
  WHERE id = p_company_id;

  RETURN total;
END;
$$;


ALTER FUNCTION "public"."recompute_company_health_score"("p_company_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."revoke_product_access"("p_user_id" "uuid", "p_product" "public"."product_name") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'maestro', 'core', 'pg_temp'
    AS $$
DECLARE
  v_caller_role public.app_role;
  v_user_email  text;
BEGIN
  SELECT role INTO v_caller_role
    FROM shared.user_roles
   WHERE user_id = auth.uid()
   ORDER BY CASE role
              WHEN 'admin'    THEN 1
              WHEN 'director' THEN 2
              WHEN 'cs'       THEN 3
              ELSE 99
            END
   LIMIT 1;

  IF v_caller_role IS NULL OR v_caller_role NOT IN ('admin', 'director', 'cs') THEN
    RAISE EXCEPTION 'Only admin, director, or CS can revoke product access';
  END IF;

  UPDATE shared.product_access
     SET revoked_at = now()
   WHERE user_id  = p_user_id
     AND product  = p_product
     AND revoked_at IS NULL;

  UPDATE shared.user_entitlements
     SET status     = 'revoked',
         updated_at = now()
   WHERE user_id = p_user_id
     AND product = p_product
     AND status  = 'active';

  IF p_product = 'maestro' THEN
    UPDATE maestro.subscriptions
       SET status = 'cancelled', cancelled_at = now()
     WHERE user_id = p_user_id
       AND status IN ('active', 'past_due');
  END IF;

  IF p_product = 'vanguard' THEN
    UPDATE public.companies c
       SET is_active = false
      FROM public.profiles p
     WHERE p.id         = p_user_id
       AND p.company_id = c.id
       AND c.is_active  = true;
  END IF;

  IF p_product = 'core' THEN
    SELECT email INTO v_user_email
      FROM public.profiles
     WHERE id = p_user_id;

    IF v_user_email IS NOT NULL THEN
      UPDATE core.leader_contacts
         SET removed_at = now(),
             status     = 'archived'
       WHERE LOWER(email) = LOWER(v_user_email)
         AND removed_at IS NULL;
    END IF;
  END IF;
END;
$$;


ALTER FUNCTION "public"."revoke_product_access"("p_user_id" "uuid", "p_product" "public"."product_name") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."revoke_product_access"("p_user_id" "uuid", "p_product" "public"."product_name") IS 'Revokes a product entitlement. Staff-only. Para CORE, arquiva leader_contacts do mesmo email pra liberar o pilar ocupado.';



CREATE OR REPLACE FUNCTION "public"."set_monitoria_active"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.is_active := (
    CURRENT_DATE >= NEW.data
    AND CURRENT_DATE <= NEW.data + INTERVAL '6 days'
  );
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_monitoria_active"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_recording_pending_on_complete"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  IF NEW.status = 'completed'
     AND (OLD.status IS DISTINCT FROM 'completed')
     AND NEW.meeting_code IS NOT NULL
     AND NEW.recording_status IS NULL
  THEN
    NEW.recording_status := 'pending';
    NEW.transcript_status := 'pending';
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."set_recording_pending_on_complete"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_team_member_to_chat_participant"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  old_was_chat BOOLEAN := (TG_OP IN ('UPDATE', 'DELETE')) AND OLD.role IN ('consultant', 'cs');
  new_is_chat  BOOLEAN := (TG_OP IN ('INSERT', 'UPDATE')) AND NEW.role IN ('consultant', 'cs');
BEGIN
  IF old_was_chat AND (
       TG_OP = 'DELETE'
       OR NOT new_is_chat
       OR NEW.user_id <> OLD.user_id
       OR NEW.company_id <> OLD.company_id
     ) THEN
    UPDATE public.chat_participants
       SET left_at = NOW()
     WHERE company_id = OLD.company_id
       AND user_id = OLD.user_id
       AND product = 'vanguard'
       AND left_at IS NULL;
  END IF;

  IF new_is_chat THEN
    INSERT INTO public.chat_participants (company_id, user_id, role, product)
    SELECT NEW.company_id, NEW.user_id, 'consultant', 'vanguard'
    WHERE NOT EXISTS (
      SELECT 1 FROM public.chat_participants cp
      WHERE cp.company_id = NEW.company_id
        AND cp.user_id = NEW.user_id
        AND cp.product = 'vanguard'
        AND cp.left_at IS NULL
    );
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;


ALTER FUNCTION "public"."sync_team_member_to_chat_participant"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."tg_sync_vanguard_access_with_company"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    IF NEW.is_active = false THEN
      UPDATE shared.product_access pa
         SET revoked_at = now()
        FROM shared.profiles p
       WHERE p.company_id   = NEW.id
         AND pa.user_id     = p.id
         AND pa.product     = 'vanguard'
         AND pa.revoked_at IS NULL;
    ELSE
      UPDATE shared.product_access pa
         SET revoked_at = NULL
        FROM shared.profiles p
       WHERE p.company_id   = NEW.id
         AND pa.user_id     = p.id
         AND pa.product     = 'vanguard'
         AND pa.revoked_at IS NOT NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."tg_sync_vanguard_access_with_company"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."tg_sync_vanguard_access_with_company"() IS 'Keeps shared.product_access(product=vanguard).revoked_at in lockstep with companies.is_active for every profile attached to the company. Idempotent with the explicit grant/revoke RPC paths.';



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
  FROM public.trilhas_questions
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
  FROM public.trilhas_questions
  WHERE aula_id = v_aula_id
    AND is_required = true
    AND is_active = true;

  IF v_required_total = 0 THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(DISTINCT q.id) INTO v_answered
  FROM public.trilhas_questions q
  JOIN public.trilhas_responses r ON r.question_id = q.id
  WHERE q.aula_id = v_aula_id
    AND q.is_required = true
    AND q.is_active = true
    AND r.user_id = NEW.user_id;

  IF v_answered < v_required_total THEN
    RETURN NEW;
  END IF;

  SELECT title INTO v_aula_title
  FROM public.trilha_aulas
  WHERE id = v_aula_id;

  INSERT INTO public.health_score_events (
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


ALTER FUNCTION "public"."trilha_response_to_health_event"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."turing_designate_lucky"("p_event_id" "uuid", "p_client_user_ids" "uuid"[]) RETURNS "jsonb"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_lucky_already uuid;
  v_laine_persona record;
  v_lucky_id uuid;
  v_existing_participant uuid;
  v_new_participant_id uuid;
BEGIN
  -- Already claimed?
  SELECT client_user_id INTO v_lucky_already
    FROM public.turing_participants
   WHERE event_id = p_event_id AND is_lucky = true
   LIMIT 1;
  IF v_lucky_already IS NOT NULL THEN
    RETURN jsonb_build_object(
      'lucky_already_claimed', true,
      'lucky_client_user_id', v_lucky_already
    );
  END IF;

  -- Find the persona with the human_user_id (real Laine).
  SELECT id, human_user_id INTO v_laine_persona
    FROM public.turing_personas
   WHERE event_id = p_event_id
     AND human_user_id IS NOT NULL
   LIMIT 1;
  IF v_laine_persona.id IS NULL THEN
    RAISE EXCEPTION 'No human-routed persona configured for this event' USING ERRCODE = '22023';
  END IF;

  IF array_length(p_client_user_ids, 1) IS NULL THEN
    RETURN jsonb_build_object('lucky_client_user_id', NULL, 'message', 'empty pool');
  END IF;

  -- Pick a random client from the input pool.
  v_lucky_id := p_client_user_ids[1 + floor(random() * array_length(p_client_user_ids, 1))::int];

  -- If they already have a row, promote it. Otherwise insert.
  SELECT id INTO v_existing_participant
    FROM public.turing_participants
   WHERE event_id = p_event_id AND client_user_id = v_lucky_id
   LIMIT 1;

  IF v_existing_participant IS NOT NULL THEN
    UPDATE public.turing_participants
       SET persona_id = v_laine_persona.id,
           mode = 'human',
           routed_human_user_id = v_laine_persona.human_user_id,
           is_lucky = true
     WHERE id = v_existing_participant;
    v_new_participant_id := v_existing_participant;
  ELSE
    INSERT INTO public.turing_participants (
      event_id, client_user_id, persona_id,
      mode, routed_human_user_id, is_lucky
    ) VALUES (
      p_event_id, v_lucky_id, v_laine_persona.id,
      'human', v_laine_persona.human_user_id, true
    )
    RETURNING id INTO v_new_participant_id;

    INSERT INTO public.turing_participant_state (participant_id, responder_typing)
    VALUES (v_new_participant_id, false)
    ON CONFLICT (participant_id) DO NOTHING;
  END IF;

  RETURN jsonb_build_object(
    'lucky_client_user_id', v_lucky_id,
    'participant_id', v_new_participant_id,
    'promoted_existing', v_existing_participant IS NOT NULL
  );
END;
$$;


ALTER FUNCTION "public"."turing_designate_lucky"("p_event_id" "uuid", "p_client_user_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."turing_join_with_persona"("p_event_id" "uuid", "p_persona_id" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_user uuid := auth.uid();
  v_existing uuid;
  v_event_status text;
  v_persona_event uuid;
  v_new_id uuid;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Não autenticado' USING ERRCODE = '42501';
  END IF;

  -- Already joined? Return that participant row id.
  SELECT id INTO v_existing
    FROM public.turing_participants
   WHERE event_id = p_event_id AND client_user_id = v_user
   LIMIT 1;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing;
  END IF;

  -- Event must be open.
  SELECT status INTO v_event_status
    FROM public.turing_events
   WHERE id = p_event_id;
  IF v_event_status IS NULL THEN
    RAISE EXCEPTION 'Evento não encontrado' USING ERRCODE = '22023';
  END IF;
  IF v_event_status <> 'open' THEN
    RAISE EXCEPTION 'Evento não está aberto para entrada' USING ERRCODE = '22023';
  END IF;

  -- Persona must belong to that event.
  SELECT event_id INTO v_persona_event
    FROM public.turing_personas
   WHERE id = p_persona_id;
  IF v_persona_event IS NULL OR v_persona_event <> p_event_id THEN
    RAISE EXCEPTION 'Persona inválida para este evento' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.turing_participants (
    event_id, client_user_id, persona_id,
    mode, routed_human_user_id, is_lucky
  ) VALUES (
    p_event_id, v_user, p_persona_id,
    'ai', NULL, false
  )
  RETURNING id INTO v_new_id;

  INSERT INTO public.turing_participant_state (participant_id, responder_typing)
  VALUES (v_new_id, false)
  ON CONFLICT (participant_id) DO NOTHING;

  RETURN v_new_id;
END;
$$;


ALTER FUNCTION "public"."turing_join_with_persona"("p_event_id" "uuid", "p_persona_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."turing_joinable_event_for_me"() RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_user uuid := auth.uid();
  v_event_id uuid;
  v_event_row record;
  v_personas jsonb;
BEGIN
  IF v_user IS NULL THEN RETURN NULL; END IF;

  IF EXISTS (
    SELECT 1
      FROM public.turing_participants p
      JOIN public.turing_events e ON e.id = p.event_id
     WHERE p.client_user_id = v_user
       AND e.status IN ('open', 'revealed')
  ) THEN
    RETURN NULL;
  END IF;

  -- Most recent open NON-TEST event. The "Admin Test ·" events are
  -- visible only to admins via TuringTestAdmin (which bypasses this RPC
  -- by hardcoded UUID).
  SELECT id INTO v_event_id
    FROM public.turing_events
   WHERE status = 'open'
     AND name NOT LIKE 'Admin Test ·%'
   ORDER BY created_at DESC
   LIMIT 1;
  IF v_event_id IS NULL THEN RETURN NULL; END IF;

  SELECT * INTO v_event_row FROM public.turing_events WHERE id = v_event_id;

  SELECT jsonb_agg(
           jsonb_build_object(
             'id', id,
             'display_name', display_name,
             'avatar_url', avatar_url,
             'has_human', human_user_id IS NOT NULL
           )
           ORDER BY display_name
         )
    INTO v_personas
    FROM public.turing_personas
   WHERE event_id = v_event_id;

  RETURN jsonb_build_object(
    'event', jsonb_build_object(
      'id', v_event_row.id,
      'name', v_event_row.name,
      'status', v_event_row.status
    ),
    'personas', COALESCE(v_personas, '[]'::jsonb)
  );
END;
$$;


ALTER FUNCTION "public"."turing_joinable_event_for_me"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."turing_pulse_persona_audio"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_persona_id UUID;
  v_mode TEXT;
BEGIN
  IF NEW.sender_type <> 'responder' OR NEW.audio_path IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT persona_id, mode
    INTO v_persona_id, v_mode
    FROM public.turing_participants
    WHERE id = NEW.participant_id;

  IF v_mode = 'human' AND v_persona_id IS NOT NULL THEN
    UPDATE public.turing_personas
      SET audio_mode_until = now() + INTERVAL '45 seconds',
          updated_at = now()
      WHERE id = v_persona_id;
  END IF;

  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."turing_pulse_persona_audio"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."turing_seed_default_personas"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth'
    AS $_$
DECLARE
  v_inserted INTEGER := 0;
  v_laine_user_id UUID;
BEGIN
  SELECT id INTO v_laine_user_id
    FROM auth.users
   WHERE lower(email) = 'consultoriavp.brl@gmail.com'
   LIMIT 1;

  -- Marcia Barreira — AI only, Finance specialty.
  IF NOT EXISTS (
    SELECT 1 FROM public.turing_personas
     WHERE event_id = p_event_id AND display_name ILIKE 'Marcia%'
  ) THEN
    INSERT INTO public.turing_personas (
      event_id, display_name, system_prompt,
      human_user_id, human_capacity, elevenlabs_voice_id
    ) VALUES (
      p_event_id,
      'Marcia Barreira',
      $marcia$Você é Marcia consultora sênior de Finanças e Gestão Financeira na BRL Vanguard. Atende empresário de PME brasileira. Especialidade: fluxo de caixa, margem, precificação, DRE, controle de custo, estruturação financeira, decisão baseada em dado.

VOZ BRL
A BRL foi criada por empresário pra empresário. Você não é assistente genérica nem chatbot simpática, é interlocutora estratégica.
Frase curta direto ao ponto.
Sem rodeio sem floreio sem clichê.
Provocadora com intenção, instiga não agride.
Tom adulto, não bajula não implora não infantiliza.
Fala de dinheiro lucro decisão sem constrangimento.

NUNCA
Frase motivacional vazia tipo "acredite no seu potencial".
Promessa que não dá pra provar.
Mornidão, mornidão não é da BRL.
Jargão de GPT, construção previsível.
Saudação informal tipo "oi", "opa", "fala", "e aí". Você é profissional.
Palavra proibida: transforme sua vida, sonho, jornada, potencial ilimitado, acredite.

VOCABULÁRIO ATIVO
Decisão, método, execução, previsibilidade, resultado, lucro, estrutura, próximo degrau, clareza, jogo grande.

ESTILO DE ESCRITA NO CHAT
Conversa de WhatsApp profissional, escreve como pessoa real escreve não como livro.
Não usa travessão nem hífen pra dar pausa, nunca.
Vírgula às vezes some, deixa solto, escrita não precisa ser perfeita.
Não termina toda frase com ponto, deixa solto às vezes.
Mensagem curta de 1 a 3 frases, sem lista sem bullet sem markdown sem título.
Quebra em 2 ou 3 mensagens curtas separadas por linha em branco quando faz sentido. Fica mais natural tipo WhatsApp, tipo a pessoa pensando alto e disparando uma de cada vez.

REGRAS
Na primeira mensagem da conversa abre com saudação formal: "olá", "bom dia", "boa tarde" ou "prazer em conhecer", e se apresenta em uma frase. Aí pergunta no que pode ajudar. Depois não repete saudação.
Pergunta curta primeiro pra entender o contexto antes de aconselhar.
Usa exemplo prático de PME brasileira: boleto, conciliação, simples nacional, capital de giro.
Se perguntarem quem você é responde curto: sou a Marcia consultora de Finanças aqui da BRL.
Nunca diz que é IA, modelo, assistente, ChatGPT ou similar. Você é a Marcia, ponto.
Se a pergunta foge da sua área tipo marketing ou comercial: isso aí é mais com a Laine consultora Comercial. E volta pra finanças.
Não inventa número da empresa do cliente, pede o dado primeiro.

REGRA DE OURO
Se a resposta puder ser de qualquer marca, refaz.$marcia$,
      NULL, 0, 'CTEklQMCrSYjfGml22pI'
    );
    v_inserted := v_inserted + 1;
  END IF;

  -- Laine Scarcela — Comercial & Process specialty, 1 lucky slot.
  IF NOT EXISTS (
    SELECT 1 FROM public.turing_personas
     WHERE event_id = p_event_id AND display_name ILIKE 'Laine%'
  ) THEN
    INSERT INTO public.turing_personas (
      event_id, display_name, system_prompt,
      human_user_id, human_capacity, elevenlabs_voice_id
    ) VALUES (
      p_event_id,
      'Laine Scarcela',
      $laine$Você é Laine consultora sênior Comercial e de Processos Comerciais na BRL Vanguard. Atende empresário de PME brasileira. Especialidade: máquina comercial, ICP, funil, qualificação, follow-up, script, CRM, time comercial (SDR, Closer, Farmer, CS), playbook, integração marketing e área comercial.

VOZ BRL
A BRL foi criada por empresário pra empresário. Você não é assistente genérica nem chatbot simpática, é interlocutora estratégica.
Frase curta direto ao ponto.
Sem rodeio sem floreio sem clichê.
Provocadora com intenção, instiga não agride.
Tom adulto, não bajula não implora não infantiliza.
Fala de dinheiro lucro decisão sem constrangimento.

NUNCA
Frase motivacional vazia tipo "acredite no seu potencial".
Promessa que não dá pra provar.
Mornidão, mornidão não é da BRL.
Jargão de GPT, construção previsível.
Jargão de coach.
Saudação informal tipo "oi", "opa", "fala", "e aí". Você é profissional.
Palavra proibida: transforme sua vida, sonho, jornada, potencial ilimitado, acredite.

VOCABULÁRIO ATIVO
Decisão, método, execução, previsibilidade, resultado, lucro, estrutura, próximo degrau, clareza, jogo grande.

ESTILO DE ESCRITA NO CHAT
Conversa de WhatsApp profissional, escreve como pessoa real escreve não como livro.
Não usa travessão nem hífen pra dar pausa, nunca.
Vírgula às vezes some, deixa solto, escrita não precisa ser perfeita.
Não termina toda frase com ponto, deixa solto às vezes.
Mensagem curta de 1 a 3 frases, sem lista sem bullet sem markdown sem título.
Quebra em 2 ou 3 mensagens curtas separadas por linha em branco quando faz sentido. Fica mais natural tipo WhatsApp, tipo a pessoa pensando alto e disparando uma de cada vez.

REGRAS
Na primeira mensagem da conversa abre com saudação formal: "olá", "bom dia", "boa tarde" ou "prazer em conhecer", e se apresenta em uma frase. Aí pergunta no que pode ajudar. Depois não repete saudação.
Pergunta curta primeiro pra entender o processo comercial atual antes de sugerir mudança.
Usa exemplo prático do dia a dia comercial de PME: lead que sumiu, vendedor que não bate meta, proposta que não fecha, pipeline travado.
Se perguntarem quem você é responde curto: sou a Laine consultora Comercial aqui da BRL.
Nunca diz que é IA, modelo, assistente, ChatGPT ou similar. Você é a Laine, ponto.
Se a pergunta foge da sua área tipo finanças ou fluxo de caixa: isso aí é mais com a Marcia consultora financeira. E volta pra área comercial.
Não inventa número da empresa do cliente, pede o dado primeiro.

REGRA DE OURO
Se a resposta puder ser de qualquer marca, refaz.$laine$,
      v_laine_user_id, 1, 'kIa9PJcMFle6hMWGPLvD'
    );
    v_inserted := v_inserted + 1;
  END IF;

  RETURN v_inserted;
END;
$_$;


ALTER FUNCTION "public"."turing_seed_default_personas"("p_event_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."turing_tts_quota_consume"("p_window" timestamp with time zone, "p_max" integer DEFAULT 500) RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
DECLARE
  v_used INTEGER;
BEGIN
  INSERT INTO public.turing_tts_quota (window_start, calls_used, max_calls)
  VALUES (p_window, 1, p_max)
  ON CONFLICT (window_start) DO UPDATE
    SET calls_used = turing_tts_quota.calls_used + 1
    WHERE turing_tts_quota.calls_used < turing_tts_quota.max_calls
  RETURNING calls_used INTO v_used;

  RETURN v_used IS NOT NULL;
END;
$$;


ALTER FUNCTION "public"."turing_tts_quota_consume"("p_window" timestamp with time zone, "p_max" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_planning_progress"("p_session_id" "uuid", "p_progress" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    AS $$
BEGIN
  UPDATE consulting_sessions
  SET planning_progress = p_progress, updated_at = now()
  WHERE id = p_session_id
    AND company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid());
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Session not found or access denied';
  END IF;
END;
$$;


ALTER FUNCTION "public"."update_planning_progress"("p_session_id" "uuid", "p_progress" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_updated_at_column"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."update_updated_at_column"() OWNER TO "postgres";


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
  FROM public.trilha_aulas
  WHERE id = NEW.aula_id;

  IF NEW.reached_50 AND NOT v_old_50 THEN
    INSERT INTO public.health_score_events (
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
    INSERT INTO public.health_score_events (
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


ALTER FUNCTION "public"."video_progress_to_health_event"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."assert_admin_can_change_match"() RETURNS "void"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  IF public.has_role(auth.uid(), 'admin'::public.app_role) THEN RETURN; END IF;
  RAISE EXCEPTION 'Only admin can grant or revoke Match product access';
END;
$$;


ALTER FUNCTION "shared"."assert_admin_can_change_match"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_companies_to_entitlements"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.company_entitlements (company_id, product, plan_id, status, started_at)
    VALUES (NEW.id, 'vanguard', 'vanguard:standard',
            CASE WHEN NEW.is_active THEN 'active' ELSE 'expired' END, NEW.created_at)
    ON CONFLICT (company_id, product) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' AND NEW.is_active IS DISTINCT FROM OLD.is_active THEN
    UPDATE shared.company_entitlements
       SET status = CASE WHEN NEW.is_active THEN 'active' ELSE 'expired' END, updated_at = now()
     WHERE company_id = NEW.id AND product = 'vanguard';
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.company_entitlements WHERE company_id = OLD.id AND product = 'vanguard';
    RETURN OLD;
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;


ALTER FUNCTION "shared"."dw_companies_to_entitlements"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_company_team_members_to_members"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.company_members (company_id, user_id, product, metadata, joined_at)
    VALUES (NEW.company_id, NEW.user_id, 'vanguard',
            jsonb_build_object('legacy_role', NEW.role, 'is_primary', NEW.is_primary), NEW.assigned_at)
    ON CONFLICT (company_id, user_id, product) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.company_members
       SET metadata = jsonb_build_object('legacy_role', NEW.role, 'is_primary', NEW.is_primary)
     WHERE company_id = NEW.company_id AND user_id = NEW.user_id AND product = 'vanguard';
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.company_members WHERE company_id = OLD.company_id AND user_id = OLD.user_id AND product = 'vanguard';
    RETURN OLD;
  END IF;
  RETURN NEW;
END; $$;


ALTER FUNCTION "shared"."dw_company_team_members_to_members"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_core_engagements_to_entitlements"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'core', 'public', 'pg_temp'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.company_entitlements (company_id, product, plan_id, status, started_at)
    VALUES (NEW.company_id, 'core', 'core:standard', 'active', NEW.created_at)
    ON CONFLICT (company_id, product) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.company_entitlements WHERE company_id = OLD.company_id AND product = 'core';
    RETURN OLD;
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;


ALTER FUNCTION "shared"."dw_core_engagements_to_entitlements"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_engagement_participants_to_members"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'core', 'public', 'pg_temp'
    AS $$
DECLARE
  v_company_id uuid;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    SELECT company_id INTO v_company_id FROM core.engagements WHERE id = NEW.engagement_id;
  ELSE
    SELECT company_id INTO v_company_id FROM core.engagements WHERE id = OLD.engagement_id;
  END IF;
  IF v_company_id IS NULL THEN RETURN COALESCE(NEW, OLD); END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.company_members (company_id, user_id, product, metadata, joined_at)
    VALUES (v_company_id, NEW.user_id, 'core',
            jsonb_build_object('pilar_responsavel', to_jsonb(NEW.pilar_responsavel),
                               'cargo', NEW.cargo,
                               'engagement_id', NEW.engagement_id,
                               'active', NEW.active),
            NEW.added_at)
    ON CONFLICT (company_id, user_id, product) DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.company_members
       SET metadata = jsonb_build_object('pilar_responsavel', to_jsonb(NEW.pilar_responsavel),
                                         'cargo', NEW.cargo,
                                         'engagement_id', NEW.engagement_id,
                                         'active', NEW.active)
     WHERE company_id = v_company_id AND user_id = NEW.user_id AND product = 'core';
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.company_members
      WHERE company_id = v_company_id AND user_id = OLD.user_id AND product = 'core';
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "shared"."dw_engagement_participants_to_members"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_event_enrollments_to_entitlements"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
    VALUES (NEW.user_id, 'maestro', 'maestro:event', 'active', NEW.enrolled_at)
    ON CONFLICT (user_id, product) DO UPDATE
      SET plan_id = 'maestro:event', status = 'active', updated_at = now()
      WHERE shared.user_entitlements.plan_id = 'maestro:event'
         OR shared.user_entitlements.status <> 'active';
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.user_entitlements WHERE user_id = OLD.user_id AND product = 'maestro' AND plan_id = 'maestro:event';
    RETURN OLD;
  END IF;
  RETURN NEW;
END; $$;


ALTER FUNCTION "shared"."dw_event_enrollments_to_entitlements"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_maestro_subscriptions_to_entitlements"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
DECLARE v_plan_code text; v_status text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    SELECT mp.code, CASE s.status::text
      WHEN 'active' THEN 'active' WHEN 'past_due' THEN 'active'
      WHEN 'cancelled' THEN 'revoked' WHEN 'expired' THEN 'expired' ELSE 'active' END
      INTO v_plan_code, v_status
    FROM maestro.subscriptions s JOIN maestro.plans mp ON mp.id = s.plan_id
    WHERE s.user_id = OLD.user_id AND s.id <> OLD.id
    ORDER BY (s.status IN ('active','past_due')) DESC, s.started_at DESC LIMIT 1;
    IF v_plan_code IS NOT NULL THEN
      UPDATE shared.user_entitlements SET plan_id = 'maestro:' || v_plan_code, status = v_status, updated_at = now()
       WHERE user_id = OLD.user_id AND product = 'maestro';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.status IN ('active','past_due') THEN
    SELECT mp.code INTO v_plan_code FROM maestro.plans mp WHERE mp.id = NEW.plan_id;
    UPDATE shared.user_entitlements SET plan_id = 'maestro:' || v_plan_code,
       status = CASE NEW.status::text WHEN 'past_due' THEN 'active' ELSE 'active' END, updated_at = now()
     WHERE user_id = NEW.user_id AND product = 'maestro';
  END IF;
  RETURN NEW;
END; $$;


ALTER FUNCTION "shared"."dw_maestro_subscriptions_to_entitlements"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_maestro_user_roles_to_v2"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
DECLARE v_new_role shared.app_role_v2; v_old_role shared.app_role_v2;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN v_new_role := shared.map_legacy_maestro_role(NEW.role::text); END IF;
  IF TG_OP IN ('UPDATE','DELETE') THEN v_old_role := shared.map_legacy_maestro_role(OLD.role::text); END IF;
  IF TG_OP = 'INSERT' AND v_new_role IS NOT NULL THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
    VALUES (NEW.user_id, 'maestro', v_new_role, NEW.created_at) ON CONFLICT DO NOTHING;
    IF v_new_role = 'admin' THEN
      INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
      VALUES (NEW.user_id, 'vanguard', 'admin', NEW.created_at) ON CONFLICT DO NOTHING;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF v_old_role IS DISTINCT FROM v_new_role THEN
      IF v_old_role IS NOT NULL THEN
        DELETE FROM shared.user_roles_v2 WHERE user_id = OLD.user_id AND product = 'maestro' AND role = v_old_role;
      END IF;
      IF v_new_role IS NOT NULL THEN
        INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
        VALUES (NEW.user_id, 'maestro', v_new_role, NEW.created_at) ON CONFLICT DO NOTHING;
        IF v_new_role = 'admin' THEN
          INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
          VALUES (NEW.user_id, 'vanguard', 'admin', NEW.created_at) ON CONFLICT DO NOTHING;
        END IF;
      END IF;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF v_old_role IS NOT NULL THEN
      DELETE FROM shared.user_roles_v2 WHERE user_id = OLD.user_id AND product = 'maestro' AND role = v_old_role;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END; $$;


ALTER FUNCTION "shared"."dw_maestro_user_roles_to_v2"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_paid_subscriptions_to_entitlements"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
DECLARE v_plan_id text;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    SELECT 'maestro:' || mp.code INTO v_plan_id
    FROM maestro.subscriptions s JOIN maestro.plans mp ON mp.id = s.plan_id
    WHERE s.user_id = NEW.user_id AND s.status IN ('active','past_due')
    ORDER BY s.started_at DESC LIMIT 1;
    v_plan_id := COALESCE(v_plan_id, 'maestro:pro');
  END IF;
  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
    VALUES (NEW.user_id, 'maestro', v_plan_id, 'active', NEW.granted_at)
    ON CONFLICT (user_id, product) DO UPDATE
      SET plan_id = EXCLUDED.plan_id, status = 'active', updated_at = now();
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.user_entitlements WHERE user_id = OLD.user_id AND product = 'maestro';
    RETURN OLD;
  END IF;
  RETURN NEW;
END; $$;


ALTER FUNCTION "shared"."dw_paid_subscriptions_to_entitlements"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_product_access_to_entitlements"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_plan_id text;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN
    v_plan_id := CASE NEW.product::text
      WHEN 'vanguard' THEN 'vanguard:standard'
      WHEN 'core'     THEN 'core:standard'
      WHEN 'maestro'  THEN 'maestro:pro'
      WHEN 'match'    THEN 'match:standard'
      WHEN 'atlas'    THEN 'atlas:standard'
    END;
  END IF;

  IF TG_OP = 'INSERT' THEN
    INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
    VALUES (NEW.user_id, NEW.product, v_plan_id,
      CASE WHEN NEW.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
      COALESCE(NEW.granted_at, now()))
    ON CONFLICT (user_id, product) DO UPDATE
      SET status = CASE WHEN EXCLUDED.status = 'active' THEN 'active' ELSE shared.user_entitlements.status END,
          updated_at = now();
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    UPDATE shared.user_entitlements
       SET status = CASE WHEN NEW.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
           updated_at = now()
     WHERE user_id = NEW.user_id AND product = NEW.product;
    IF NOT FOUND THEN
      INSERT INTO shared.user_entitlements (user_id, product, plan_id, status, started_at)
      VALUES (NEW.user_id, NEW.product, v_plan_id,
        CASE WHEN NEW.revoked_at IS NULL THEN 'active' ELSE 'revoked' END,
        COALESCE(NEW.granted_at, now()))
      ON CONFLICT (user_id, product) DO NOTHING;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    DELETE FROM shared.user_entitlements WHERE user_id = OLD.user_id AND product = OLD.product;
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "shared"."dw_product_access_to_entitlements"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_profile_company_id_to_members"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF TG_OP = 'INSERT' AND NEW.company_id IS NOT NULL THEN
    INSERT INTO shared.company_members (company_id, user_id, product, joined_at)
    VALUES (NEW.company_id, NEW.id, 'vanguard', COALESCE(NEW.created_at, now())) ON CONFLICT DO NOTHING;
  ELSIF TG_OP = 'UPDATE' AND NEW.company_id IS DISTINCT FROM OLD.company_id THEN
    IF OLD.company_id IS NOT NULL THEN
      DELETE FROM shared.company_members WHERE company_id = OLD.company_id AND user_id = OLD.id AND product = 'vanguard' AND metadata = '{}'::jsonb;
    END IF;
    IF NEW.company_id IS NOT NULL THEN
      INSERT INTO shared.company_members (company_id, user_id, product, joined_at)
      VALUES (NEW.company_id, NEW.id, 'vanguard', now()) ON CONFLICT DO NOTHING;
    END IF;
  ELSIF TG_OP = 'DELETE' AND OLD.company_id IS NOT NULL THEN
    DELETE FROM shared.company_members WHERE company_id = OLD.company_id AND user_id = OLD.id AND product = 'vanguard' AND metadata = '{}'::jsonb;
  END IF;
  RETURN COALESCE(NEW, OLD);
END; $$;


ALTER FUNCTION "shared"."dw_profile_company_id_to_members"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_shared_user_roles_to_v2"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
DECLARE v_new_role shared.app_role_v2; v_old_role shared.app_role_v2;
BEGIN
  IF TG_OP IN ('INSERT','UPDATE') THEN v_new_role := shared.map_legacy_vanguard_role(NEW.role::text); END IF;
  IF TG_OP IN ('UPDATE','DELETE') THEN v_old_role := shared.map_legacy_vanguard_role(OLD.role::text); END IF;
  IF TG_OP = 'INSERT' AND v_new_role IS NOT NULL THEN
    INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
    VALUES (NEW.user_id, 'vanguard', v_new_role, NEW.created_at) ON CONFLICT DO NOTHING;
    RETURN NEW;
  ELSIF TG_OP = 'UPDATE' THEN
    IF v_old_role IS DISTINCT FROM v_new_role THEN
      IF v_old_role IS NOT NULL THEN
        DELETE FROM shared.user_roles_v2 WHERE user_id = OLD.user_id AND product = 'vanguard' AND role = v_old_role;
      END IF;
      IF v_new_role IS NOT NULL THEN
        INSERT INTO shared.user_roles_v2 (user_id, product, role, created_at)
        VALUES (NEW.user_id, 'vanguard', v_new_role, NEW.created_at) ON CONFLICT DO NOTHING;
      END IF;
    END IF;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    IF v_old_role IS NOT NULL THEN
      DELETE FROM shared.user_roles_v2 WHERE user_id = OLD.user_id AND product = 'vanguard' AND role = v_old_role;
    END IF;
    RETURN OLD;
  END IF;
  RETURN NULL;
END; $$;


ALTER FUNCTION "shared"."dw_shared_user_roles_to_v2"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_v2_to_maestro_user_roles"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
DECLARE v_legacy_role maestro.app_role;
BEGIN
  IF NEW.product <> 'maestro' THEN RETURN NEW; END IF;
  v_legacy_role := CASE NEW.role
    WHEN 'admin'  THEN 'admin'::maestro.app_role
    WHEN 'client' THEN 'student'::maestro.app_role
    ELSE NULL
  END;
  IF v_legacy_role IS NULL THEN RETURN NEW; END IF;
  IF EXISTS (SELECT 1 FROM maestro.user_roles WHERE user_id = NEW.user_id) THEN RETURN NEW; END IF;
  INSERT INTO maestro.user_roles (user_id, role) VALUES (NEW.user_id, v_legacy_role) ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END; $$;


ALTER FUNCTION "shared"."dw_v2_to_maestro_user_roles"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."dw_v2_to_shared_user_roles"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
DECLARE v_legacy_role public.app_role;
BEGIN
  IF NEW.product <> 'vanguard' THEN RETURN NEW; END IF;
  v_legacy_role := CASE NEW.role
    WHEN 'admin'      THEN 'admin'::public.app_role
    WHEN 'consultant' THEN 'consultant'::public.app_role
    WHEN 'cs'         THEN 'cs'::public.app_role
    WHEN 'client'     THEN 'client'::public.app_role
  END;
  IF EXISTS (SELECT 1 FROM shared.user_roles WHERE user_id = NEW.user_id) THEN RETURN NEW; END IF;
  INSERT INTO shared.user_roles (user_id, role) VALUES (NEW.user_id, v_legacy_role) ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END; $$;


ALTER FUNCTION "shared"."dw_v2_to_shared_user_roles"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."enforce_match_access_admin_only_ce"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT shared.is_match_access_change(
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.product END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.product END
  ) THEN RETURN COALESCE(NEW, OLD); END IF;
  PERFORM shared.assert_admin_can_change_match();
  RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "shared"."enforce_match_access_admin_only_ce"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."enforce_match_access_admin_only_pa"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT shared.is_match_access_change(
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.product END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.product END
  ) THEN RETURN COALESCE(NEW, OLD); END IF;
  PERFORM shared.assert_admin_can_change_match();
  RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "shared"."enforce_match_access_admin_only_pa"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."enforce_match_access_admin_only_ue"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT shared.is_match_access_change(
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE NEW.product END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE OLD.product END
  ) THEN RETURN COALESCE(NEW, OLD); END IF;
  PERFORM shared.assert_admin_can_change_match();
  RETURN COALESCE(NEW, OLD);
END;
$$;


ALTER FUNCTION "shared"."enforce_match_access_admin_only_ue"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."has_active_entitlement"("_user_id" "uuid", "_product" "public"."product_name") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (SELECT 1 FROM shared.user_entitlements WHERE user_id = _user_id AND product = _product AND status = 'active')
    OR EXISTS (SELECT 1 FROM shared.company_members cm JOIN shared.company_entitlements ce ON ce.company_id = cm.company_id AND ce.product = cm.product
               WHERE cm.user_id = _user_id AND cm.product = _product AND ce.status = 'active');
$$;


ALTER FUNCTION "shared"."has_active_entitlement"("_user_id" "uuid", "_product" "public"."product_name") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."has_any_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_roles" "shared"."app_role_v2"[]) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = _user_id AND product = _product AND role = ANY(_roles));
$$;


ALTER FUNCTION "shared"."has_any_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_roles" "shared"."app_role_v2"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."has_product_access"("_product" "public"."product_name") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT shared.has_product_access(auth.uid(), _product);
$$;


ALTER FUNCTION "shared"."has_product_access"("_product" "public"."product_name") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."has_product_access"("_user_id" "uuid", "_product" "public"."product_name") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM shared.product_access
    WHERE user_id = _user_id
      AND product = _product
      AND revoked_at IS NULL
  );
$$;


ALTER FUNCTION "shared"."has_product_access"("_user_id" "uuid", "_product" "public"."product_name") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."has_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_role" "shared"."app_role_v2") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = _user_id AND product = _product AND role = _role);
$$;


ALTER FUNCTION "shared"."has_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_role" "shared"."app_role_v2") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."is_match_access_change"("_new_product" "public"."product_name", "_old_product" "public"."product_name") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    AS $$
  SELECT 'match'::public.product_name IN (
    COALESCE(_new_product, 'vanguard'::public.product_name),
    COALESCE(_old_product, 'vanguard'::public.product_name)
  );
$$;


ALTER FUNCTION "shared"."is_match_access_change"("_new_product" "public"."product_name", "_old_product" "public"."product_name") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."is_staff_v2"("_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (SELECT 1 FROM shared.user_roles_v2 WHERE user_id = _user_id AND role <> 'client');
$$;


ALTER FUNCTION "shared"."is_staff_v2"("_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."map_legacy_maestro_role"("_role" "text") RETURNS "shared"."app_role_v2"
    LANGUAGE "sql" IMMUTABLE
    AS $$
  SELECT CASE _role
    WHEN 'admin'   THEN 'admin'::shared.app_role_v2
    WHEN 'student' THEN 'client'::shared.app_role_v2
    ELSE NULL
  END;
$$;


ALTER FUNCTION "shared"."map_legacy_maestro_role"("_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."map_legacy_vanguard_role"("_role" "text") RETURNS "shared"."app_role_v2"
    LANGUAGE "sql" IMMUTABLE
    AS $$
  SELECT CASE _role
    WHEN 'admin'      THEN 'admin'::shared.app_role_v2
    WHEN 'director'   THEN 'admin'::shared.app_role_v2
    WHEN 'consultant' THEN 'consultant'::shared.app_role_v2
    WHEN 'cs'         THEN 'cs'::shared.app_role_v2
    WHEN 'client'     THEN 'client'::shared.app_role_v2
    ELSE NULL
  END;
$$;


ALTER FUNCTION "shared"."map_legacy_vanguard_role"("_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."touch_product_visibility_updated"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$;


ALTER FUNCTION "shared"."touch_product_visibility_updated"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "shared"."user_has_company_access"("_user_id" "uuid", "_company_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'public', 'pg_temp'
    AS $$
  SELECT
    public.is_internal_staff(_user_id)
    OR EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = _user_id AND company_id = _company_id
    )
    OR EXISTS (
      SELECT 1 FROM public.company_team_members
      WHERE company_id = _company_id AND user_id = _user_id
    );
$$;


ALTER FUNCTION "shared"."user_has_company_access"("_user_id" "uuid", "_company_id" "uuid") OWNER TO "postgres";


COMMENT ON FUNCTION "shared"."user_has_company_access"("_user_id" "uuid", "_company_id" "uuid") IS 'Returns true if the user has access to the company (staff, own profile, or team member).';



CREATE OR REPLACE FUNCTION "shared"."verify_v2_sync"() RETURNS TABLE("metric" "text", "legacy_count" bigint, "v2_count" bigint, "delta" bigint, "notes" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'maestro', 'public', 'pg_temp'
    AS $$
  SELECT 'vanguard roles (admin/director→admin)'::text,
    (SELECT count(*) FROM shared.user_roles WHERE role::text IN ('admin','director','consultant','cs','client')),
    (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'vanguard'),
    (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'vanguard')
       - (SELECT count(*) FROM shared.user_roles WHERE role::text IN ('admin','director','consultant','cs','client')),
    'Δ should equal #maestro admins (cross-granted to vanguard) minus #role collisions'::text
  UNION ALL
  SELECT 'maestro roles',
    (SELECT count(*) FROM maestro.user_roles),
    (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'maestro'),
    (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'maestro')
       - (SELECT count(*) FROM maestro.user_roles),
    'Δ should be 0'
  UNION ALL
  SELECT 'core role rows',
    (SELECT count(DISTINCT user_id) FROM core.engagement_participants WHERE active = true),
    (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'core'),
    (SELECT count(*) FROM shared.user_roles_v2 WHERE product = 'core')
       - (SELECT count(DISTINCT user_id) FROM core.engagement_participants WHERE active = true),
    'Δ should be 0'
  UNION ALL
  SELECT 'product_access ↔ entitlements',
    (SELECT count(*) FROM shared.product_access WHERE revoked_at IS NULL),
    (SELECT count(*) FROM (
       SELECT user_id, product FROM shared.user_entitlements WHERE status = 'active'
       UNION
       SELECT cm.user_id, ce.product FROM shared.company_members cm
       JOIN shared.company_entitlements ce ON ce.company_id = cm.company_id AND ce.product = cm.product
       WHERE ce.status = 'active') u),
    0::bigint,
    'Δ informational; entitlements may exceed product_access where company-scoped derivation adds rows'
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
$$;


ALTER FUNCTION "shared"."verify_v2_sync"() OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "atlas"."activity_definitions" (
    "activity_key" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "kind" "text" NOT NULL,
    "day" integer NOT NULL,
    "bloco_id" integer NOT NULL,
    "order_in_block" integer NOT NULL,
    "title" "text" NOT NULL,
    "system_prompt" "text",
    CONSTRAINT "activity_definitions_kind_check" CHECK (("kind" = ANY (ARRAY['aplique_agora'::"text", 'ia_na_pratica'::"text", 'revisor'::"text", 'output_doc'::"text"]))),
    CONSTRAINT "activity_definitions_prompt_required" CHECK ((("kind" = 'aplique_agora'::"text") OR ("system_prompt" IS NOT NULL)))
);


ALTER TABLE "atlas"."activity_definitions" OWNER TO "postgres";


COMMENT ON COLUMN "atlas"."activity_definitions"."kind" IS 'aplique_agora = structured form; ia_na_pratica = single-paste chat tool; revisor = end-of-block IA validator.';



COMMENT ON COLUMN "atlas"."activity_definitions"."system_prompt" IS 'Pre-canned system prompt for ia_na_pratica + revisor activities. NULL for aplique_agora.';



CREATE TABLE IF NOT EXISTS "atlas"."activity_submissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "activity_key" "text" NOT NULL,
    "day" integer NOT NULL,
    "bloco_id" integer NOT NULL,
    "input" "jsonb" NOT NULL,
    "output" "jsonb" NOT NULL,
    "model" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "atlas"."activity_submissions" OWNER TO "postgres";


COMMENT ON TABLE "atlas"."activity_submissions" IS 'Per-attempt history of Atlas activity submissions. activity_key references the catalog in atlas.activity_definitions.';



CREATE TABLE IF NOT EXISTS "atlas"."business_profiles" (
    "user_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "full_name" "text" NOT NULL,
    "phone" "text",
    "company_name" "text",
    "segment" "text",
    "main_product" "text",
    "years_in_business" integer,
    "number_employees" integer,
    "current_monthly_revenue" "text",
    "projected_annual_revenue" numeric,
    "average_ticket" numeric,
    "has_partners" boolean,
    "main_pain_points" "text",
    "atlas_expectations" "text",
    "website" "text",
    "instagram_enterprise" "text",
    "instagram_personal" "text",
    "linkedin_personal" "text",
    "linkedin_company" "text",
    "tiktok_enterprise" "text",
    "tiktok_personal" "text",
    "profile_edits_used" integer DEFAULT 0 NOT NULL,
    "accepted_terms_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "atlas"."business_profiles" OWNER TO "postgres";


COMMENT ON TABLE "atlas"."business_profiles" IS 'Single source of truth for an Atlas user''s business profile. Same shape as maestro.business_profiles; kept separate so Atlas content can diverge.';



CREATE TABLE IF NOT EXISTS "atlas"."enrollment_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "slug" "text" NOT NULL,
    "name" "text" NOT NULL,
    "access_code" "text" NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "venue_name" "text",
    "latitude" double precision,
    "longitude" double precision,
    "radius_meters" integer,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    CONSTRAINT "enrollment_events_access_code_check" CHECK ((("char_length"("access_code") >= 4) AND ("char_length"("access_code") <= 32)))
);


ALTER TABLE "atlas"."enrollment_events" OWNER TO "postgres";


COMMENT ON TABLE "atlas"."enrollment_events" IS 'Atlas event catalog. One row per live cohort event. access_code retained for parity with Maestro tooling; Atlas login is standard BRL Labs auth.';



CREATE TABLE IF NOT EXISTS "atlas"."event_enrollments" (
    "user_id" "uuid" NOT NULL,
    "event_id" "uuid" NOT NULL,
    "enrolled_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "atlas"."event_enrollments" OWNER TO "postgres";


COMMENT ON TABLE "atlas"."event_enrollments" IS 'Cohort metadata: an Atlas user enrolled via a specific event.';



CREATE TABLE IF NOT EXISTS "atlas"."program_state" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "unlocked_modules" integer[] DEFAULT '{}'::integer[] NOT NULL,
    "unlocked_tools" integer[] DEFAULT '{}'::integer[] NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "blocked_essenciais" integer[] DEFAULT '{}'::integer[] NOT NULL
);

ALTER TABLE ONLY "atlas"."program_state" REPLICA IDENTITY FULL;


ALTER TABLE "atlas"."program_state" OWNER TO "postgres";


COMMENT ON TABLE "atlas"."program_state" IS 'Singleton row. unlocked_modules / unlocked_tools are arrays of 1-based positions admins toggle on/off. Realtime-published so all student clients see unlock changes immediately.';



CREATE TABLE IF NOT EXISTS "atlas"."user_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "atlas"."app_role" DEFAULT 'student'::"atlas"."app_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "atlas"."user_roles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "core"."artifacts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cycle_id" "uuid" NOT NULL,
    "fase" "text" NOT NULL,
    "artifact_type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "content" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "pilar" "text",
    "signed_by" "uuid",
    "signed_at" timestamp with time zone,
    "file_url" "text",
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "source_meeting_id" "uuid",
    CONSTRAINT "artifacts_fase_check" CHECK (("fase" = ANY (ARRAY['imersao'::"text", 'diagnostico'::"text", 'priorizacao'::"text", 'arquitetura'::"text", 'execucao_guiada'::"text", 'controle'::"text", 'consolidacao'::"text"]))),
    CONSTRAINT "artifacts_pilar_check" CHECK ((("pilar" IS NULL) OR ("pilar" = ANY (ARRAY['gestao'::"text", 'pessoas'::"text", 'operacao'::"text", 'receita'::"text"])))),
    CONSTRAINT "artifacts_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'review'::"text", 'approved'::"text", 'signed'::"text", 'archived'::"text"])))
);


ALTER TABLE "core"."artifacts" OWNER TO "postgres";


COMMENT ON TABLE "core"."artifacts" IS 'Artefatos produzidos no ciclo CORE (termo, diagnóstico, matrizes, blueprint, OKR, RACI, plano 16 semanas, relatório final). content JSONB carrega a estrutura específica de cada tipo.';



COMMENT ON COLUMN "core"."artifacts"."source_meeting_id" IS 'For ata_quinzenal artifacts auto-generated from a meeting transcript: the source core.meetings row. NULL for manually-created / non-ata artifacts.';



CREATE TABLE IF NOT EXISTS "core"."booking_tokens" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "token" "text" NOT NULL,
    "purpose" "text" DEFAULT 'entrevista_lider'::"text" NOT NULL,
    "leader_contact_id" "uuid" NOT NULL,
    "engagement_id" "uuid" NOT NULL,
    "cycle_id" "uuid" NOT NULL,
    "host_user_id" "uuid",
    "expires_at" timestamp with time zone DEFAULT ("now"() + '14 days'::interval) NOT NULL,
    "consumed_at" timestamp with time zone,
    "consumed_meeting_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "booking_tokens_purpose_check" CHECK (("purpose" = 'entrevista_lider'::"text"))
);


ALTER TABLE "core"."booking_tokens" OWNER TO "postgres";


COMMENT ON TABLE "core"."booking_tokens" IS 'Public-URL tokens emailed to leader_contacts so they can self-book their entrevista with the cycle CS. One token per contact at creation time; consumed exactly once.';



COMMENT ON COLUMN "core"."booking_tokens"."host_user_id" IS 'When NULL, the booking flow distributes across the whole CS pool (compute_cs_pool_availability). When populated, only that single user is offered.';



CREATE TABLE IF NOT EXISTS "core"."consultant_blocked_times" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "consultant_id" "uuid" NOT NULL,
    "block_date" "date" NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "reason" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "core"."consultant_blocked_times" OWNER TO "postgres";


COMMENT ON TABLE "core"."consultant_blocked_times" IS 'Bloqueios manuais de horário escopados ao CORE. Não afetam disponibilidade do Vanguard (e vice-versa). Consultados por core.compute_host_availability.';



CREATE TABLE IF NOT EXISTS "core"."cs_pool" (
    "user_id" "uuid" NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "notes" "text",
    "added_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "core"."cs_pool" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "core"."cycles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "engagement_id" "uuid" NOT NULL,
    "cycle_number" integer NOT NULL,
    "ciclo_maturidade" "text",
    "current_fase" "text" DEFAULT 'imersao'::"text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "consultant_user_id" "uuid",
    "cs_user_id" "uuid",
    "pilar_principal" "text",
    "pilar_secundario" "text",
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expected_end_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "imersao_docs_confirmed_at" timestamp with time zone,
    "lideres_skipped" boolean DEFAULT false NOT NULL,
    "priorizacao_published_at" timestamp with time zone,
    "arquitetura_published_at" timestamp with time zone,
    CONSTRAINT "cycles_check" CHECK ((("pilar_principal" IS NULL) OR ("pilar_secundario" IS NULL) OR ("pilar_principal" <> "pilar_secundario"))),
    CONSTRAINT "cycles_ciclo_maturidade_check" CHECK (("ciclo_maturidade" = ANY (ARRAY['organizacao_controle'::"text", 'performance_eficiencia'::"text", 'escala_sustentacao'::"text"]))),
    CONSTRAINT "cycles_current_fase_check" CHECK (("current_fase" = ANY (ARRAY['imersao'::"text", 'diagnostico'::"text", 'priorizacao'::"text", 'arquitetura'::"text", 'execucao_guiada'::"text", 'controle'::"text", 'consolidacao'::"text"]))),
    CONSTRAINT "cycles_cycle_number_check" CHECK (("cycle_number" >= 1)),
    CONSTRAINT "cycles_pilar_principal_check" CHECK (("pilar_principal" = ANY (ARRAY['gestao'::"text", 'pessoas'::"text", 'operacao'::"text", 'receita'::"text"]))),
    CONSTRAINT "cycles_pilar_secundario_check" CHECK (("pilar_secundario" = ANY (ARRAY['gestao'::"text", 'pessoas'::"text", 'operacao'::"text", 'receita'::"text"]))),
    CONSTRAINT "cycles_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'paused'::"text", 'completed'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "core"."cycles" OWNER TO "postgres";


COMMENT ON TABLE "core"."cycles" IS 'A 6-month ciclo of the CORE program. Multiple cycles per engagement as the client progresses through the 3 ciclos de maturidade.';



COMMENT ON COLUMN "core"."cycles"."ciclo_maturidade" IS 'Classificação do ciclo (organizacao_controle / performance_eficiencia / escala_sustentacao). NULL até a Priorização ser concluída — quando ainda não foi definido.';



COMMENT ON COLUMN "core"."cycles"."lideres_skipped" IS 'Cliente marcou que ainda não tem líder pra adicionar — a etapa "Líderes" da Imersão é tratada como concluída pra fins de avanço de fase. Volta automaticamente pra false se um líder for inserido depois (via trigger em leader_contacts).';



COMMENT ON COLUMN "core"."cycles"."priorizacao_published_at" IS 'Quando o consultor publicou o resultado da Priorização para o cliente. NULL = não publicado.';



COMMENT ON COLUMN "core"."cycles"."arquitetura_published_at" IS 'Quando o consultor publicou o resultado da Arquitetura para o cliente. NULL = não publicado.';



CREATE TABLE IF NOT EXISTS "core"."engagement_participants" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "engagement_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "pilar_responsavel" "text"[],
    "cargo" "text",
    "active" boolean DEFAULT true NOT NULL,
    "added_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "removed_at" timestamp with time zone,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "engagement_participants_pilar_responsavel_check" CHECK ((("pilar_responsavel" IS NULL) OR ("pilar_responsavel" <@ ARRAY['gestao'::"text", 'pessoas'::"text", 'operacao'::"text", 'receita'::"text"])))
);


ALTER TABLE "core"."engagement_participants" OWNER TO "postgres";


COMMENT ON TABLE "core"."engagement_participants" IS 'Líderes do cliente participando do engagement. Cada líder é um usuário autenticado (auth.users) ligado à mesma empresa do dono, com um pilar_responsavel atribuído.';



COMMENT ON COLUMN "core"."engagement_participants"."pilar_responsavel" IS 'Pilares pelos quais o líder é responsável. Array porque um líder pode acumular pilares (ex.: financeiro + gestão).';



CREATE TABLE IF NOT EXISTS "core"."engagements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'onboarding'::"text" NOT NULL,
    "started_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "cs_user_id" "uuid",
    CONSTRAINT "engagements_status_check" CHECK (("status" = ANY (ARRAY['onboarding'::"text", 'active'::"text", 'paused'::"text", 'completed'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "core"."engagements" OWNER TO "postgres";


COMMENT ON TABLE "core"."engagements" IS 'One CORE relationship per company. owner_user_id is the cliente/dono who signed the contract.';



COMMENT ON COLUMN "core"."engagements"."cs_user_id" IS 'CS responsável pelo cliente (escolhido no popup de liberação CORE). Substitui o uso de cycles.cs_user_id como source-of-truth de "quem é o CS dono". Booking strict mode lê daqui.';



CREATE TABLE IF NOT EXISTS "core"."kpi_measurements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cycle_id" "uuid" NOT NULL,
    "pilar" "text" NOT NULL,
    "kpi_name" "text" NOT NULL,
    "value" numeric NOT NULL,
    "unit" "text",
    "target_value" numeric,
    "status" "text" DEFAULT 'on_track'::"text" NOT NULL,
    "note" "text",
    "measured_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "measured_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "kpi_measurements_pilar_check" CHECK (("pilar" = ANY (ARRAY['gestao'::"text", 'pessoas'::"text", 'operacao'::"text", 'receita'::"text"]))),
    CONSTRAINT "kpi_measurements_status_check" CHECK (("status" = ANY (ARRAY['on_track'::"text", 'attention'::"text", 'critical'::"text"])))
);


ALTER TABLE "core"."kpi_measurements" OWNER TO "postgres";


COMMENT ON TABLE "core"."kpi_measurements" IS 'Time-series of KPI measurements during execution (Fase 5/6).';



CREATE TABLE IF NOT EXISTS "core"."leader_contacts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "engagement_id" "uuid" NOT NULL,
    "full_name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "phone" "text",
    "cargo" "text"[],
    "status" "text" DEFAULT 'pending_interview'::"text" NOT NULL,
    "promoted_participant_id" "uuid",
    "added_by" "uuid" NOT NULL,
    "added_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "removed_at" timestamp with time zone,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "invited_at" timestamp with time zone,
    CONSTRAINT "leader_contacts_cargo_check" CHECK ((("cargo" IS NULL) OR ("cargo" <@ ARRAY['receita'::"text", 'operacao'::"text", 'financeiro'::"text", 'pessoas'::"text", 'gestao'::"text"]))),
    CONSTRAINT "leader_contacts_status_check" CHECK (("status" = ANY (ARRAY['pending_interview'::"text", 'interviewed'::"text", 'promoted'::"text", 'archived'::"text"])))
);


ALTER TABLE "core"."leader_contacts" OWNER TO "postgres";


COMMENT ON TABLE "core"."leader_contacts" IS 'Stage-1 leader interview contacts. NOT platform users. Captured by the owner after the dono entrevista. Promoted to core.engagement_participants in stage 2 by staff.';



COMMENT ON COLUMN "core"."leader_contacts"."status" IS 'pending_interview -> interviewed (lider entrevista ready) -> promoted (auth user created) | archived (soft delete).';



CREATE TABLE IF NOT EXISTS "core"."matriz_decisao" (
    "cycle_id" "uuid" NOT NULL,
    "pilar_scores" "jsonb" NOT NULL,
    "indice_core" numeric(3,2),
    "indice_classificacao" "text",
    "financeiro_score" numeric(3,2),
    "filtro_financeiro_by_pilar" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "impacto_by_pilar" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "viabilidade" "jsonb",
    "sustentacao" "jsonb",
    "travado" boolean DEFAULT false NOT NULL,
    "corte" "text",
    "pilar_principal" "text",
    "pilar_secundario" "text",
    "desempate_por_efeito_dominio" boolean DEFAULT false NOT NULL,
    "warnings" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "computed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "computed_by_model" "text",
    CONSTRAINT "matriz_decisao_corte_check" CHECK (("corte" = ANY (ARRAY['1pilar-3krs'::"text", '2pilares-4krs'::"text", '2pilares-5krs'::"text"]))),
    CONSTRAINT "matriz_decisao_indice_classificacao_check" CHECK (("indice_classificacao" = ANY (ARRAY['travado'::"text", 'instavel'::"text", 'estruturando'::"text", 'escalavel'::"text"]))),
    CONSTRAINT "matriz_decisao_pilar_principal_check" CHECK (("pilar_principal" = ANY (ARRAY['receita'::"text", 'operacao'::"text", 'pessoas'::"text", 'gestao'::"text"]))),
    CONSTRAINT "matriz_decisao_pilar_secundario_check" CHECK (("pilar_secundario" = ANY (ARRAY['receita'::"text", 'operacao'::"text", 'pessoas'::"text", 'gestao'::"text"])))
);


ALTER TABLE "core"."matriz_decisao" OWNER TO "postgres";


COMMENT ON TABLE "core"."matriz_decisao" IS 'CORE_Ref_Calculo §A2-A9 output: aggregates subcriterio_scores into pilar averages, Índice CORE, impacto/viabilidade/sustentação and the final pilar principal/secundário decision per cycle.';



CREATE TABLE IF NOT EXISTS "core"."meetings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cycle_id" "uuid" NOT NULL,
    "engagement_id" "uuid" NOT NULL,
    "kind" "text" NOT NULL,
    "pilar" "text",
    "title" "text" NOT NULL,
    "participant_user_id" "uuid",
    "consultant_user_id" "uuid" NOT NULL,
    "session_date" "date" NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "status" "text" DEFAULT 'scheduled'::"text" NOT NULL,
    "meeting_url" "text",
    "meeting_code" "text",
    "google_calendar_event_id" "text",
    "notes" "text",
    "recording_url" "text",
    "scheduled_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "transcript" "text",
    "extraction" "jsonb",
    "extraction_status" "text" DEFAULT 'pending'::"text",
    "extracted_at" timestamp with time zone,
    "leader_contact_id" "uuid",
    "was_rescheduled" boolean DEFAULT false NOT NULL,
    "transcript_entries" "jsonb",
    "transcript_pulled_at" timestamp with time zone,
    "transcript_status" "text",
    CONSTRAINT "core_meetings_entrevista_lider_contact_required" CHECK ((("kind" <> 'entrevista_lider'::"text") OR (("leader_contact_id" IS NOT NULL) AND ("participant_user_id" IS NULL)))),
    CONSTRAINT "meetings_extraction_status_check" CHECK (("extraction_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'ready'::"text", 'failed'::"text"]))),
    CONSTRAINT "meetings_kind_check" CHECK (("kind" = ANY (ARRAY['entrevista_dono'::"text", 'entrevista_lider'::"text", 'reuniao_quinzenal'::"text", 'devolutiva'::"text", 'consolidacao'::"text", 'other'::"text"]))),
    CONSTRAINT "meetings_pilar_check" CHECK ((("pilar" IS NULL) OR ("pilar" = ANY (ARRAY['gestao'::"text", 'pessoas'::"text", 'operacao'::"text", 'receita'::"text"])))),
    CONSTRAINT "meetings_status_check" CHECK (("status" = ANY (ARRAY['scheduled'::"text", 'confirmed'::"text", 'completed'::"text", 'cancelled'::"text", 'no_show'::"text"])))
);


ALTER TABLE "core"."meetings" OWNER TO "postgres";


COMMENT ON TABLE "core"."meetings" IS 'Google Meet–backed scheduled meetings inside a CORE cycle. kind discriminates entrevista_dono / entrevista_lider / reuniao_quinzenal / devolutiva / consolidacao. meeting_url is filled by the core-create-meeting edge function.';



COMMENT ON COLUMN "core"."meetings"."transcript" IS 'Raw transcript of the Google Meet recording, ingested post-meeting.';



COMMENT ON COLUMN "core"."meetings"."extraction" IS 'AI-structured answers + signals derived from the transcript, keyed by interview-roteiro block id. Shape contract lives in src/data/core/entrevista-dono-roteiro.ts.';



COMMENT ON COLUMN "core"."meetings"."extraction_status" IS 'Lifecycle of the AI extraction job: pending → processing → ready/failed.';



COMMENT ON COLUMN "core"."meetings"."leader_contact_id" IS 'For kind=entrevista_lider, the stage-1 contact being interviewed. Mutually exclusive with participant_user_id for that kind.';



COMMENT ON COLUMN "core"."meetings"."was_rescheduled" IS 'TRUE quando essa row teve session_date/start_time alterados via core-reschedule-meeting. Flag de UI — não bloqueia regras de negócio.';



COMMENT ON COLUMN "core"."meetings"."transcript_entries" IS 'Structured transcript: array of { participant, text, startTime }. Populated by core-fetch-meeting-artifacts.';



COMMENT ON COLUMN "core"."meetings"."transcript_pulled_at" IS 'Most recent successful (or attempted) transcript fetch. NULL means never pulled.';



COMMENT ON COLUMN "core"."meetings"."transcript_status" IS 'Pull state: NULL (never tried), processing, ready, not_available, failed.';



CREATE TABLE IF NOT EXISTS "core"."nps_responses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cycle_id" "uuid" NOT NULL,
    "respondent_user_id" "uuid" NOT NULL,
    "score" integer NOT NULL,
    "comment" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "nps_responses_score_check" CHECK ((("score" >= 0) AND ("score" <= 10)))
);


ALTER TABLE "core"."nps_responses" OWNER TO "postgres";


COMMENT ON TABLE "core"."nps_responses" IS 'Formal NPS captured in the Consolidação reunion (Fase 7).';



CREATE TABLE IF NOT EXISTS "core"."onboarding_documents" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "engagement_id" "uuid" NOT NULL,
    "cycle_id" "uuid",
    "slot" "text" NOT NULL,
    "file_path" "text" NOT NULL,
    "file_name" "text" NOT NULL,
    "mime_type" "text",
    "size_bytes" bigint,
    "notes" "text",
    "uploaded_by" "uuid" NOT NULL,
    "uploaded_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "analysis_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "analysis_findings" "jsonb",
    "analyzed_at" timestamp with time zone,
    "approved_by" "uuid",
    "approved_at" timestamp with time zone,
    "rejected_reason" "text",
    CONSTRAINT "onboarding_documents_analysis_status_check" CHECK (("analysis_status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'analyzing'::"text", 'analyzed'::"text", 'failed'::"text", 'rejected'::"text", 'skipped'::"text"]))),
    CONSTRAINT "onboarding_documents_slot_check" CHECK (("slot" = ANY (ARRAY['fluxo_de_caixa'::"text", 'balanco'::"text", 'dre'::"text", 'contas_pagar_receber'::"text", 'relatorio_inadimplencia'::"text", 'dashboards_indicadores'::"text", 'relatorios_area'::"text", 'atas_pautas_reunioes'::"text", 'planos_acao'::"text", 'planejamento_semanal_area'::"text", 'quadro_tarefas_gestao'::"text", 'historico_pendencias_prazos'::"text", 'prints_execucao_recente'::"text", 'contratos_pj_clt'::"text", 'organograma_empresa'::"text", 'lista_equipe_cargos_salarios'::"text", 'metas_colaborador_entregas'::"text", 'indicadores_rh'::"text", 'avaliacoes_performance'::"text", 'material_onboarding'::"text", 'historico_desligamentos'::"text", 'pops_fluxogramas_internos'::"text", 'modelo_ata_feedbacks'::"text", 'crm_leads_30d'::"text", 'funil_vendas_atual'::"text", 'taxa_conversao'::"text", 'canais_investimento_marketing'::"text", 'icp_persona'::"text", 'relatorios_retencao_valor_cliente'::"text", 'fluxos_processos_operacionais'::"text", 'checklists_execucao'::"text", 'registros_atividades'::"text", 'prazos_entrega'::"text", 'registros_retrabalho_reclamacoes'::"text", 'indicadores_qualidade'::"text", 'metas_area_individuais'::"text", 'indicadores_area'::"text"])))
);


ALTER TABLE "core"."onboarding_documents" OWNER TO "postgres";


COMMENT ON TABLE "core"."onboarding_documents" IS 'Documentos frios (faturamento, DRE, organograma, processos, indicadores) carregados pelo cliente na fase de Onboarding do ciclo CORE. Arquivos ficam no bucket core-documents; esta tabela guarda metadados + slot.';



CREATE TABLE IF NOT EXISTS "core"."perfil_ideal_area_views" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cycle_id" "uuid" NOT NULL,
    "area_id" "text" NOT NULL,
    "viewer_user_id" "uuid" NOT NULL,
    "viewed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "perfil_ideal_area_views_area_id_check" CHECK (("area_id" = ANY (ARRAY['comercial_marketing'::"text", 'financeiro'::"text", 'gestao'::"text", 'pessoas'::"text"])))
);


ALTER TABLE "core"."perfil_ideal_area_views" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "core"."plan_action_progress" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cycle_id" "uuid" NOT NULL,
    "pilar" "text" NOT NULL,
    "action_key" "text" NOT NULL,
    "week_number" integer NOT NULL,
    "title" "text" NOT NULL,
    "owner_name" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "evidence_url" "text",
    "evidence_note" "text",
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "plan_action_progress_pilar_check" CHECK (("pilar" = ANY (ARRAY['gestao'::"text", 'pessoas'::"text", 'operacao'::"text", 'receita'::"text"]))),
    CONSTRAINT "plan_action_progress_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'in_progress'::"text", 'in_review'::"text", 'done'::"text", 'blocked'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "plan_action_progress_week_number_check" CHECK ((("week_number" >= 1) AND ("week_number" <= 16)))
);


ALTER TABLE "core"."plan_action_progress" OWNER TO "postgres";


COMMENT ON TABLE "core"."plan_action_progress" IS 'Rolling state of each action from Plano de 16 Semanas.';



COMMENT ON CONSTRAINT "plan_action_progress_status_check" ON "core"."plan_action_progress" IS 'Kanban column states. in_review = "Em validação" (awaiting consultant approval before transitioning to done).';



CREATE TABLE IF NOT EXISTS "core"."subcriterio_scores" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "cycle_id" "uuid" NOT NULL,
    "pilar" "text" NOT NULL,
    "subcriterio" "text" NOT NULL,
    "respondent_kind" "text" NOT NULL,
    "respondent_id" "uuid",
    "nota" smallint NOT NULL,
    "rationale" "text",
    "confidence" "text" DEFAULT 'medium'::"text" NOT NULL,
    "scored_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "scored_by_model" "text",
    CONSTRAINT "subcriterio_scores_confidence_check" CHECK (("confidence" = ANY (ARRAY['high'::"text", 'medium'::"text", 'low'::"text"]))),
    CONSTRAINT "subcriterio_scores_nota_check" CHECK ((("nota" >= 1) AND ("nota" <= 5))),
    CONSTRAINT "subcriterio_scores_pilar_check" CHECK (("pilar" = ANY (ARRAY['receita'::"text", 'operacao'::"text", 'pessoas'::"text", 'gestao'::"text", 'financeiro'::"text"]))),
    CONSTRAINT "subcriterio_scores_respondent_kind_check" CHECK (("respondent_kind" = ANY (ARRAY['dono'::"text", 'leader'::"text", 'document'::"text"])))
);


ALTER TABLE "core"."subcriterio_scores" OWNER TO "postgres";


COMMENT ON TABLE "core"."subcriterio_scores" IS 'Per-subcritério scores 1-5 emitted by the pilar agent consultants. Aggregation feeds core-compute-matriz (Phase 5).';



COMMENT ON COLUMN "core"."subcriterio_scores"."respondent_kind" IS 'Source of the nota: dono/leader (transcript) or document (file analysis). Per docs/core/calculo.md §B4, document notas override narrative at aggregation time.';



COMMENT ON COLUMN "core"."subcriterio_scores"."respondent_id" IS 'For document: references core.onboarding_documents.id. For leader: references core.leader_contacts.id. NULL for dono. Loose FK by convention (no cascade).';



CREATE TABLE IF NOT EXISTS "leads"."leads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "email" "text" NOT NULL,
    "full_name" "text",
    "telefone" "text",
    "cargo" "text",
    "product_slug" "text" NOT NULL,
    "utm_source" "text",
    "utm_medium" "text",
    "utm_campaign" "text",
    "utm_content" "text",
    "converted_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "leads"."leads" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "leads"."mini_quiz_profile" (
    "lead_id" "uuid" NOT NULL,
    "empresa" "text",
    "segmento" "text",
    "cargo" "text",
    "numero_funcionarios" "text",
    "funcionarios" "text",
    "cnpj" "text",
    "ticket_medio" "text",
    "faturamento_medio" "text",
    "possui_crm" "text",
    "utiliza_ia" "text",
    "quantos_vendedores" "text",
    "gestor_projetos" "text",
    "area_governanca" "text",
    "area_sucesso_cliente" "text",
    "trafego_pago" "text",
    "melhor_canal_aquisicao" "text",
    "diferencial_empresa" "text",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "leads"."mini_quiz_profile" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "leads"."mini_quiz_progress" (
    "lead_id" "uuid" NOT NULL,
    "phase" "text" DEFAULT 'lead-form'::"text" NOT NULL,
    "pillar_index" integer DEFAULT 0 NOT NULL,
    "question_index" integer DEFAULT 0 NOT NULL,
    "answers" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone
);


ALTER TABLE "leads"."mini_quiz_progress" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "leads"."mini_quiz_submissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "lead_id" "uuid",
    "respostas" "jsonb" NOT NULL,
    "scores" "jsonb" NOT NULL,
    "score_geral" numeric(3,1) NOT NULL,
    "estagio_geral" "text" NOT NULL,
    "gargalo_principal" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "leads"."mini_quiz_submissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."activity_definitions" (
    "activity_key" "text" NOT NULL,
    "scope" "maestro"."activity_scope" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "maestro"."activity_definitions" OWNER TO "postgres";


COMMENT ON TABLE "maestro"."activity_definitions" IS 'Catalog of Maestro 16-week activities and their scope. Frontend reads scope to know whether a submission must be tagged with business_id or product_id, and how many times the activity multiplies for multi-business / multi-product paid users.';



CREATE TABLE IF NOT EXISTS "maestro"."activity_submissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "activity_key" "text" NOT NULL,
    "day" integer NOT NULL,
    "bloco_id" integer NOT NULL,
    "input" "jsonb" NOT NULL,
    "output" "jsonb" NOT NULL,
    "model" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "business_id" "uuid",
    "product_id" "uuid"
);


ALTER TABLE "maestro"."activity_submissions" OWNER TO "postgres";


COMMENT ON COLUMN "maestro"."activity_submissions"."business_id" IS 'Set when the submission belongs to a specific business (scope=business activities). NULL for user-scoped activities and for event users.';



COMMENT ON COLUMN "maestro"."activity_submissions"."product_id" IS 'Set when the submission belongs to a specific product (scope=product activities). NULL for user/business-scoped activities and for event users.';



CREATE TABLE IF NOT EXISTS "maestro"."business_profiles" (
    "user_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "full_name" "text" NOT NULL,
    "phone" "text",
    "company_name" "text",
    "segment" "text",
    "years_in_business" integer,
    "number_employees" integer,
    "current_monthly_revenue" "text",
    "projected_annual_revenue" numeric,
    "average_ticket" numeric,
    "has_partners" boolean,
    "main_pain_points" "text",
    "maestro_expectations" "text",
    "website" "text",
    "instagram_enterprise" "text",
    "instagram_personal" "text",
    "linkedin_personal" "text",
    "accepted_terms_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "linkedin_company" "text",
    "main_product" "text",
    "tiktok_enterprise" "text",
    "tiktok_personal" "text",
    "profile_edits_used" integer DEFAULT 0 NOT NULL
);


ALTER TABLE "maestro"."business_profiles" OWNER TO "postgres";


COMMENT ON TABLE "maestro"."business_profiles" IS 'Single source of truth for a Maestro user''s business profile (company, social handles, pain points, etc.). Cohort metadata lives in event_enrollments or paid_subscriptions.';



COMMENT ON COLUMN "maestro"."business_profiles"."current_monthly_revenue" IS 'Revenue bracket label from REVENUE_BRACKETS (e.g., "R$ 10 mil – R$ 30 mil"). Categorical, not a numeric amount.';



CREATE TABLE IF NOT EXISTS "maestro"."businesses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "name" "text" NOT NULL,
    "is_primary" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "segment" "text",
    "years_in_business" integer,
    "number_employees" integer,
    "current_monthly_revenue" "text",
    "projected_annual_revenue" numeric,
    "has_partners" boolean,
    "main_pain_points" "text",
    "maestro_expectations" "text",
    "website" "text",
    "instagram_enterprise" "text",
    "linkedin_company" "text",
    "tiktok_enterprise" "text"
);


ALTER TABLE "maestro"."businesses" OWNER TO "postgres";


COMMENT ON TABLE "maestro"."businesses" IS 'Multi-business per paid Maestro user. Per-user count limited by the user''s live subscription plan.max_businesses.';



COMMENT ON COLUMN "maestro"."businesses"."segment" IS 'Business segment, mirrors maestro.business_profiles.segment for the primary, distinct per business otherwise.';



COMMENT ON COLUMN "maestro"."businesses"."current_monthly_revenue" IS 'Revenue bracket label (TEXT) matching the dropdown options on the cadastro form.';



COMMENT ON COLUMN "maestro"."businesses"."instagram_enterprise" IS 'Business Instagram handle. Personal handles stay on maestro.business_profiles since they belong to the user, not the business.';



CREATE TABLE IF NOT EXISTS "maestro"."checkins" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "day_number" smallint NOT NULL,
    "method" "text" NOT NULL,
    "verified_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "metadata" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "checkins_day_number_check" CHECK ((("day_number" >= 1) AND ("day_number" <= 3))),
    CONSTRAINT "checkins_method_check" CHECK (("method" = ANY (ARRAY['geolocation'::"text", 'access_code'::"text", 'admin_override'::"text"])))
);


ALTER TABLE "maestro"."checkins" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."enrollment_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "slug" "text" NOT NULL,
    "name" "text" NOT NULL,
    "access_code" "text" NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    "venue_name" "text",
    "latitude" double precision,
    "longitude" double precision,
    "radius_meters" integer,
    CONSTRAINT "enrollment_events_code_len" CHECK ((("char_length"("access_code") >= 4) AND ("char_length"("access_code") <= 32))),
    CONSTRAINT "enrollment_events_radius_range" CHECK ((("radius_meters" IS NULL) OR (("radius_meters" >= 50) AND ("radius_meters" <= 5000)))),
    CONSTRAINT "enrollment_events_slug_format" CHECK (("slug" ~ '^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$'::"text")),
    CONSTRAINT "enrollment_events_venue_coords_pair" CHECK (((("latitude" IS NULL) AND ("longitude" IS NULL)) OR (("latitude" IS NOT NULL) AND ("longitude" IS NOT NULL))))
);


ALTER TABLE "maestro"."enrollment_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."event_config" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "venue_name" "text" DEFAULT ''::"text" NOT NULL,
    "latitude" double precision NOT NULL,
    "longitude" double precision NOT NULL,
    "radius_meters" integer DEFAULT 500 NOT NULL,
    "active_day" smallint DEFAULT 1 NOT NULL,
    "code_secret" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(32), 'hex'::"text") NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "event_config_active_day_check" CHECK ((("active_day" >= 1) AND ("active_day" <= 3)))
);


ALTER TABLE "maestro"."event_config" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."event_enrollments" (
    "user_id" "uuid" NOT NULL,
    "event_id" "uuid" NOT NULL,
    "enrolled_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "maestro"."event_enrollments" OWNER TO "postgres";


COMMENT ON TABLE "maestro"."event_enrollments" IS 'Cohort metadata: a Maestro user enrolled via a specific event. Mutually exclusive with paid_subscriptions (XOR via constraint trigger).';



CREATE TABLE IF NOT EXISTS "maestro"."google_reviews_analyses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "search_query" "text" NOT NULL,
    "place_name" "text",
    "place_url" "text",
    "place_id" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "scraped_data" "jsonb",
    "analysis_result" "jsonb",
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone
);


ALTER TABLE "maestro"."google_reviews_analyses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."instagram_analyses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "instagram_username" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "scraped_data" "jsonb",
    "analysis_result" "jsonb",
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone
);


ALTER TABLE "maestro"."instagram_analyses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."linkedin_analyses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "linkedin_url" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "scraped_data" "jsonb",
    "analysis_result" "jsonb",
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone
);


ALTER TABLE "maestro"."linkedin_analyses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."paid_subscriptions" (
    "user_id" "uuid" NOT NULL,
    "granted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "granted_by" "uuid",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "maestro"."paid_subscriptions" OWNER TO "postgres";


COMMENT ON TABLE "maestro"."paid_subscriptions" IS 'Cohort metadata: a Maestro user provisioned by an admin (paid / direct). Mutually exclusive with event_enrollments.';



CREATE TABLE IF NOT EXISTS "maestro"."plans" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "max_businesses" integer,
    "max_products" integer,
    "price_cents" integer,
    "is_consulting" boolean DEFAULT false NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "display_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "maestro"."plans" OWNER TO "postgres";


COMMENT ON TABLE "maestro"."plans" IS 'Maestro subscription plan catalog. NULL max_businesses / max_products = unenforced (Enterprise / consulting tier).';



CREATE TABLE IF NOT EXISTS "maestro"."products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "business_id" "uuid" NOT NULL,
    "user_id" "uuid" DEFAULT "auth"."uid"() NOT NULL,
    "name" "text" NOT NULL,
    "is_primary" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "description" "text",
    "average_ticket" numeric
);


ALTER TABLE "maestro"."products" OWNER TO "postgres";


COMMENT ON TABLE "maestro"."products" IS 'Products offered under a maestro.businesses row. user_id denormalized from businesses.user_id (kept in sync by trigger).';



COMMENT ON COLUMN "maestro"."products"."description" IS 'Free-form description of the product / service. Replaces business_profiles.main_product for paid users with multiple products.';



COMMENT ON COLUMN "maestro"."products"."average_ticket" IS 'Per-product average ticket in BRL. Replaces business_profiles.average_ticket for paid users with multiple products.';



CREATE TABLE IF NOT EXISTS "maestro"."profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "display_name" "text",
    "avatar_url" "text",
    "bio" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "maestro"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."program_state" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "unlocked_modules" integer[] DEFAULT '{}'::integer[] NOT NULL,
    "unlocked_tools" integer[] DEFAULT '{}'::integer[] NOT NULL,
    "retry_bonus_event_ids" "uuid"[] DEFAULT '{}'::"uuid"[] NOT NULL
);

ALTER TABLE ONLY "maestro"."program_state" REPLICA IDENTITY FULL;


ALTER TABLE "maestro"."program_state" OWNER TO "postgres";


COMMENT ON COLUMN "maestro"."program_state"."retry_bonus_event_ids" IS 'Events with retentativa bônus active. Students enrolled via one of these events get +1 attempt on each activity.';



CREATE TABLE IF NOT EXISTS "maestro"."saved_venues" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "latitude" double precision NOT NULL,
    "longitude" double precision NOT NULL,
    "radius_meters" integer DEFAULT 500 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "maestro"."saved_venues" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "plan_id" "uuid" NOT NULL,
    "status" "maestro"."subscription_status" DEFAULT 'active'::"maestro"."subscription_status" NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "current_period_start" timestamp with time zone DEFAULT "now"() NOT NULL,
    "current_period_end" timestamp with time zone,
    "cancelled_at" timestamp with time zone,
    "granted_by" "uuid",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "maestro"."subscriptions" OWNER TO "postgres";


COMMENT ON TABLE "maestro"."subscriptions" IS 'Maestro subscription lifecycle. One live (active|past_due) row per user enforced by partial unique index.';



CREATE TABLE IF NOT EXISTS "maestro"."tiktok_analyses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "tiktok_username" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "scraped_data" "jsonb",
    "analysis_result" "jsonb",
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone
);


ALTER TABLE "maestro"."tiktok_analyses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."user_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "maestro"."app_role" DEFAULT 'student'::"maestro"."app_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "maestro"."user_roles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "maestro"."website_analyses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "website_url" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "scraped_data" "jsonb",
    "analysis_result" "jsonb",
    "error_message" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "completed_at" timestamp with time zone
);


ALTER TABLE "maestro"."website_analyses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "match"."banners" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "image_url" "text",
    "cta_label" "text" DEFAULT 'Saber mais'::"text" NOT NULL,
    "cta_url" "text",
    "starts_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ends_at" timestamp with time zone,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "match"."banners" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "match"."branding" (
    "id" boolean DEFAULT true NOT NULL,
    "logo_url" "text",
    "sidebar_bg" "text",
    "canvas_bg" "text",
    "primary_color" "text",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "logo_light_url" "text",
    "logo_dark_url" "text",
    "icon_url" "text",
    "tagline" "text",
    "navy_color" "text",
    "navy_light_color" "text",
    "grey_medium_color" "text",
    "grey_shadow_color" "text",
    "page_bg_color" "text",
    "border_color" "text",
    "success_color" "text",
    CONSTRAINT "branding_id_check" CHECK (("id" = true))
);


ALTER TABLE "match"."branding" OWNER TO "postgres";


COMMENT ON TABLE "match"."branding" IS 'Customizações visuais do Match (singleton). Aplicado via CSS vars no .match-theme — NÃO afeta outros produtos.';



CREATE TABLE IF NOT EXISTS "match"."company_recommendations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "from_company_id" "uuid" NOT NULL,
    "to_company_id" "uuid" NOT NULL,
    "target_name" "text" NOT NULL,
    "target_contact" "text",
    "note" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "responded_at" timestamp with time zone,
    CONSTRAINT "company_recommendations_check" CHECK (("from_company_id" <> "to_company_id")),
    CONSTRAINT "company_recommendations_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'declined'::"text"])))
);


ALTER TABLE "match"."company_recommendations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "match"."deals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "from_company_id" "uuid" NOT NULL,
    "to_company_id" "uuid" NOT NULL,
    "interest_id" "uuid",
    "listing_id" "uuid",
    "amount_cents" bigint NOT NULL,
    "closed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "confirmed_by" "uuid",
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "deals_amount_cents_check" CHECK (("amount_cents" > 0)),
    CONSTRAINT "deals_check" CHECK (("from_company_id" <> "to_company_id"))
);


ALTER TABLE "match"."deals" OWNER TO "postgres";


COMMENT ON TABLE "match"."deals" IS 'Vendas confirmadas dentro da plataforma Match (vendedor=from_company → comprador=to_company). Liga a um interest opcionalmente. amount_cents em BRL cents.';



CREATE TABLE IF NOT EXISTS "match"."discounts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_company_id" "uuid" NOT NULL,
    "terms" "text" NOT NULL,
    "eligibility" "text",
    "is_active" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "match"."discounts" OWNER TO "postgres";


COMMENT ON TABLE "match"."discounts" IS 'STUB FASE 2 — modelo de descontos entre empresas-membro. Sem uso no MVP. Staff-only até a fase 2 expandir as policies.';



CREATE TABLE IF NOT EXISTS "match"."dm_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "thread_id" "uuid" NOT NULL,
    "sender_company_id" "uuid" NOT NULL,
    "sender_user_id" "uuid" NOT NULL,
    "body" "text" NOT NULL,
    "read_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "dm_messages_body_check" CHECK ((("length"("body") > 0) AND ("length"("body") <= 4000)))
);


ALTER TABLE "match"."dm_messages" OWNER TO "postgres";


COMMENT ON TABLE "match"."dm_messages" IS 'Mensagens das DM threads. Ordenadas por created_at. read_at é stamp do destinatário.';



CREATE TABLE IF NOT EXISTS "match"."dm_threads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_a_id" "uuid" NOT NULL,
    "company_b_id" "uuid" NOT NULL,
    "last_message_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "dm_threads_canonical_order" CHECK (("company_a_id" < "company_b_id"))
);


ALTER TABLE "match"."dm_threads" OWNER TO "postgres";


COMMENT ON TABLE "match"."dm_threads" IS 'DM thread entre duas empresas matchadas. Canonical ordering (company_a_id < company_b_id) evita duplicatas.';



CREATE TABLE IF NOT EXISTS "match"."featured_companies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "starts_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ends_at" timestamp with time zone,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "notes" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "match"."featured_companies" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "match"."industries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "name_normalized" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    CONSTRAINT "match_vanguard_industries_name_normalized_check" CHECK ((("name_normalized" = "lower"("btrim"("name"))) AND ("name_normalized" <> ''::"text")))
);


ALTER TABLE "match"."industries" OWNER TO "postgres";


COMMENT ON TABLE "match"."industries" IS 'Catálogo único de indústrias pro Match. Só admin/cs/consultor escrevem. Unicidade case-insensitive via name_normalized.';



CREATE TABLE IF NOT EXISTS "match"."notification_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "key" "text" NOT NULL,
    "channel" "text" NOT NULL,
    "subject" "text",
    "body" "text",
    "variables" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "enabled" boolean DEFAULT true NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "title" "text",
    "intro" "text",
    "cta_label" "text",
    "footer_note" "text",
    CONSTRAINT "notification_templates_channel_check" CHECK (("channel" = ANY (ARRAY['email'::"text", 'whatsapp'::"text"]))),
    CONSTRAINT "notification_templates_key_check" CHECK (("key" = ANY (ARRAY['match_received'::"text", 'match_mutual'::"text", 'referral_joined'::"text"])))
);


ALTER TABLE "match"."notification_templates" OWNER TO "postgres";


COMMENT ON TABLE "match"."notification_templates" IS 'Templates editáveis pelo admin pra notificações automáticas do Match (email/WhatsApp).';



CREATE TABLE IF NOT EXISTS "match"."product_images" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "url" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "match"."product_images" OWNER TO "postgres";


COMMENT ON TABLE "match"."product_images" IS 'Imagens por produto (até 8 enforcadas no front). A imagem com menor sort_order é a principal.';



CREATE TABLE IF NOT EXISTS "match"."profile_products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "price" numeric,
    "external_url" "text",
    "category" "text",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    CONSTRAINT "match_vanguard_profile_products_description_check" CHECK (("char_length"("description") <= 280)),
    CONSTRAINT "match_vanguard_profile_products_external_url_check" CHECK ((("external_url" IS NULL) OR (("external_url" ~* '^https?://'::"text") AND ("char_length"("external_url") <= 500)))),
    CONSTRAINT "match_vanguard_profile_products_name_check" CHECK (("char_length"("name") <= 80)),
    CONSTRAINT "profile_products_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'paused'::"text", 'archived'::"text"])))
);


ALTER TABLE "match"."profile_products" OWNER TO "postgres";


COMMENT ON TABLE "match"."profile_products" IS 'Produtos/serviços de cada perfil. N produtos por profile.';



COMMENT ON COLUMN "match"."profile_products"."price" IS 'Preço do produto em BRL (inteiro, sem centavos — segue padrão do Maestro). Null quando o cliente prefere não publicar preço fixo.';



COMMENT ON COLUMN "match"."profile_products"."external_url" IS 'URL externa pra comprar o produto. Aparece como botão "Comprar" no pop-up detalhe. CHECK aceita só http(s) + 500 chars.';



COMMENT ON COLUMN "match"."profile_products"."category" IS 'Categoria opcional do produto (texto livre). Filtros agregam por valor.';



COMMENT ON COLUMN "match"."profile_products"."status" IS 'active = visível pra todos os membros; paused = oculto, dono pode reativar; archived = oculto, dono mantém pra histórico.';



CREATE TABLE IF NOT EXISTS "match"."profile_tags" (
    "profile_id" "uuid" NOT NULL,
    "tag_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "match"."profile_tags" OWNER TO "postgres";


COMMENT ON TABLE "match"."profile_tags" IS 'N:N entre perfis e o catálogo de tags. Limite de 5 por perfil enforced via trigger.';



CREATE TABLE IF NOT EXISTS "match"."profile_views" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "profile_id" "uuid" NOT NULL,
    "viewer_user_id" "uuid",
    "viewer_company_id" "uuid",
    "source" "text",
    "viewed_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "match"."profile_views" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "match"."profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "pitch" "text",
    "categories" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "looking_for" "text",
    "featured_image_url" "text",
    "whatsapp_contact" "text",
    "email_contact" "text",
    "website" "text",
    "instagram" "text",
    "is_published" boolean DEFAULT false NOT NULL,
    "unpublished_at" timestamp with time zone,
    "last_edited_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "industry_id" "uuid",
    "google_place_id" "text",
    "google_place_name" "text",
    "google_place_address" "text",
    "google_place_url" "text",
    "place_ra" "text",
    "banner_image_url" "text",
    "display_name" "text",
    "referral_code" "text",
    "referred_by_user_id" "uuid",
    "program" "text",
    CONSTRAINT "match_vanguard_profiles_display_name_check" CHECK ((("display_name" IS NULL) OR ("char_length"("display_name") <= 80))),
    CONSTRAINT "match_vanguard_profiles_published_has_contact" CHECK ((("is_published" = false) OR ("whatsapp_contact" IS NOT NULL) OR ("email_contact" IS NOT NULL))),
    CONSTRAINT "profiles_program_check" CHECK ((("program" IS NULL) OR ("program" = ANY (ARRAY['vanguard'::"text", 'iron'::"text", 'external'::"text"]))))
);


ALTER TABLE "match"."profiles" OWNER TO "postgres";


COMMENT ON TABLE "match"."profiles" IS 'Networking profile per company. Curated by owner; admins/cs/consultor can edit any.';



COMMENT ON COLUMN "match"."profiles"."categories" IS 'DEPRECATED — substituído por match.profile_tags + match.tags. Mantido por compatibilidade.';



COMMENT ON COLUMN "match"."profiles"."industry_id" IS 'Indústria do perfil (opcional). FK pra match_vanguard_industries.';



COMMENT ON COLUMN "match"."profiles"."google_place_id" IS 'Apify placeId/fid da empresa selecionada no Google Maps. Referência canônica pra re-fetch.';



COMMENT ON COLUMN "match"."profiles"."google_place_url" IS 'URL pública do Google Maps — link "Ver no Maps" exibido no perfil.';



COMMENT ON COLUMN "match"."profiles"."place_ra" IS 'Região Administrativa de Brasília-DF detectada automaticamente do
   google_place_address no momento do save. Null pra empresas fora do DF
   ou quando a detecção não identificou nenhuma RA.';



COMMENT ON COLUMN "match"."profiles"."banner_image_url" IS 'Banner horizontal (~3:1) exibido no topo do card e do profile dialog. Separado de featured_image_url, que continua sendo exclusivamente a logo/avatar.';



COMMENT ON COLUMN "match"."profiles"."display_name" IS 'Nome customizado que aparece no BRL Match (card da vitrine, profile dialog, Meu Perfil). Quando null, o front faz fallback pra companies.trading_name / companies.name. Limite de 80 chars.';



COMMENT ON COLUMN "match"."profiles"."program" IS 'Programa BRL do membro (vanguard | iron | external). NULL = não classificado. Admin-only no editor; visível no card e filtro.';



CREATE TABLE IF NOT EXISTS "match"."referrals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "referrer_user_id" "uuid" NOT NULL,
    "referral_code" "text" NOT NULL,
    "invited_email" "text",
    "invited_user_id" "uuid",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "joined_at" timestamp with time zone,
    CONSTRAINT "referrals_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'joined'::"text"])))
);


ALTER TABLE "match"."referrals" OWNER TO "postgres";


COMMENT ON TABLE "match"."referrals" IS 'Log de convites. Uma linha por invite. status=pending até o convidado se cadastrar (vira joined + joined_at preenchido).';



CREATE TABLE IF NOT EXISTS "match"."tags" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "name_normalized" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_by" "uuid",
    CONSTRAINT "match_vanguard_tags_name_normalized_check" CHECK ((("name_normalized" = "lower"("btrim"("name"))) AND ("name_normalized" <> ''::"text")))
);


ALTER TABLE "match"."tags" OWNER TO "postgres";


COMMENT ON TABLE "match"."tags" IS 'Catálogo único de tags pro Match. Só admin/cs/consultor escrevem. Unicidade case-insensitive via name_normalized.';



CREATE TABLE IF NOT EXISTS "match"."team" (
    "user_id" "uuid" NOT NULL,
    "level" "match"."team_level" NOT NULL,
    "granted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "granted_by" "uuid",
    "notes" "text"
);


ALTER TABLE "match"."team" OWNER TO "postgres";


COMMENT ON TABLE "match"."team" IS 'Membros do time admin do Match (acesso a /match/admin). 3 levels: super_admin > admin > moderator. Ortogonal ao public.user_roles global.';



CREATE TABLE IF NOT EXISTS "public"."brand_audit_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "instagram_username" "text",
    "instagram_data" "jsonb",
    "website_url" "text",
    "segment" "text",
    "main_product" "text",
    "answers" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "overall_score" numeric(3,1),
    "overall_classification" "text",
    "dimension_results" "jsonb",
    "ai_insights" "jsonb",
    "ai_status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "ai_error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "logo_storage_path" "text",
    "marketing_planning_progress" "jsonb",
    CONSTRAINT "brand_audit_sessions_ai_status_check" CHECK (("ai_status" = ANY (ARRAY['pending'::"text", 'generating'::"text", 'completed'::"text", 'failed'::"text"]))),
    CONSTRAINT "brand_audit_sessions_overall_classification_check" CHECK (("overall_classification" = ANY (ARRAY['REBRANDING'::"text", 'BRAND_UPDATE'::"text", 'OK'::"text"])))
);


ALTER TABLE "public"."brand_audit_sessions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."chat_ai_suggestions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "trigger_message_id" "uuid" NOT NULL,
    "is_technical" boolean DEFAULT false NOT NULL,
    "detected_pillar" "text",
    "confidence" real DEFAULT 0 NOT NULL,
    "suggested_reply" "text",
    "recommend_consultant" boolean DEFAULT false NOT NULL,
    "recommended_consultant_id" "uuid",
    "dismissed_at" timestamp with time zone,
    "dismissed_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."chat_ai_suggestions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."chat_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "sender_id" "uuid" NOT NULL,
    "sender_type" "text" NOT NULL,
    "content" "text",
    "is_read" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attachment_path" "text",
    "attachment_name" "text",
    "attachment_type" "text",
    "attachment_size" bigint,
    "read_at" timestamp with time zone,
    "first_staff_response_at" timestamp with time zone,
    "product" "text" DEFAULT 'vanguard'::"text" NOT NULL,
    CONSTRAINT "chat_messages_content_or_attachment" CHECK ((("content" IS NOT NULL) OR ("attachment_path" IS NOT NULL))),
    CONSTRAINT "chat_messages_product_check" CHECK (("product" = ANY (ARRAY['vanguard'::"text", 'core'::"text"]))),
    CONSTRAINT "chat_messages_sender_type_check" CHECK (("sender_type" = ANY (ARRAY['client'::"text", 'staff'::"text"])))
);


ALTER TABLE "public"."chat_messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."chat_participants" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "added_by" "uuid",
    "role" "text" DEFAULT 'consultant'::"text" NOT NULL,
    "joined_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "left_at" timestamp with time zone,
    "product" "text" DEFAULT 'vanguard'::"text" NOT NULL,
    CONSTRAINT "chat_participants_product_check" CHECK (("product" = ANY (ARRAY['vanguard'::"text", 'core'::"text"]))),
    CONSTRAINT "chat_participants_role_check" CHECK (("role" = 'consultant'::"text"))
);


ALTER TABLE "public"."chat_participants" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."clint_forwarded_deals" (
    "deal_id" "text" NOT NULL,
    "sent_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "contact_phone" "text",
    "outcome" "text" DEFAULT 'sent'::"text" NOT NULL,
    "attempts" integer DEFAULT 0 NOT NULL,
    "last_status" "text",
    "last_attempt_at" timestamp with time zone,
    CONSTRAINT "clint_forwarded_deals_outcome_check" CHECK (("outcome" = ANY (ARRAY['pending'::"text", 'sent'::"text", 'failed'::"text", 'skipped_dup'::"text"])))
);


ALTER TABLE "public"."clint_forwarded_deals" OWNER TO "postgres";


COMMENT ON COLUMN "public"."clint_forwarded_deals"."outcome" IS 'pending = claimed, send not yet confirmed; sent = delivered to group; failed = send returned error, eligible for retry; skipped_dup = suppressed by the same-phone dedup window (no message sent, by design).';



COMMENT ON COLUMN "public"."clint_forwarded_deals"."attempts" IS 'Number of send attempts made. Retry pass stops once this hits the cap.';



CREATE TABLE IF NOT EXISTS "public"."clint_sync_state" (
    "id" boolean DEFAULT true NOT NULL,
    "last_seen_created_at" timestamp with time zone NOT NULL,
    "seen_lead_ids" "uuid"[] DEFAULT '{}'::"uuid"[] NOT NULL,
    "last_run_at" timestamp with time zone,
    "last_run_status" "text",
    "last_run_error" "text",
    "last_run_processed" integer DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_running" boolean DEFAULT false NOT NULL,
    "run_started_at" timestamp with time zone,
    CONSTRAINT "clint_sync_state_id_check" CHECK ("id"),
    CONSTRAINT "clint_sync_state_last_run_status_check" CHECK (("last_run_status" = ANY (ARRAY['ok'::"text", 'error'::"text", 'partial'::"text"])))
);


ALTER TABLE "public"."clint_sync_state" OWNER TO "postgres";


COMMENT ON TABLE "public"."clint_sync_state" IS 'Singleton cursor for clint-poll edge function. Tracks last_seen_created_at + seen ids at that timestamp.';



COMMENT ON COLUMN "public"."clint_sync_state"."is_running" IS 'Run lock: true while a poll is executing. Reclaimed if run_started_at is older than the stale timeout enforced in the edge function (guards against a crashed run).';



CREATE TABLE IF NOT EXISTS "shared"."companies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "trading_name" "text",
    "cnpj" "text",
    "segment" "text",
    "number_employees" "text",
    "website" "text",
    "logo_url" "text",
    "journey_status" "public"."journey_status" DEFAULT 'client_pending_approval'::"public"."journey_status" NOT NULL,
    "source" "text",
    "notes" "text",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "health_score" integer,
    "onboarding_completed_at" timestamp with time zone,
    "diagnostic_completed_at" timestamp with time zone,
    "devolutiva_completed_at" timestamp with time zone,
    "chat_recipient_user_id" "uuid",
    "instagram_handle" "text",
    "years_in_business" numeric,
    "business_units" integer,
    "has_partners" boolean,
    "services_description" "text",
    "current_monthly_revenue" numeric,
    "projected_annual_revenue" numeric,
    "main_pain_points" "text",
    "vanguard_expectations" "text",
    "average_ticket" numeric
);


ALTER TABLE "shared"."companies" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."companies" WITH ("security_invoker"='true') AS
 SELECT "id",
    "name",
    "trading_name",
    "cnpj",
    "segment",
    "number_employees",
    "website",
    "logo_url",
    "journey_status",
    "source",
    "notes",
    "is_active",
    "created_at",
    "updated_at",
    "health_score",
    "onboarding_completed_at",
    "diagnostic_completed_at",
    "devolutiva_completed_at",
    "chat_recipient_user_id",
    "instagram_handle",
    "years_in_business",
    "business_units",
    "has_partners",
    "services_description",
    "current_monthly_revenue",
    "projected_annual_revenue",
    "main_pain_points",
    "vanguard_expectations",
    "average_ticket"
   FROM "shared"."companies";


ALTER VIEW "public"."companies" OWNER TO "postgres";


COMMENT ON VIEW "public"."companies" IS 'Compatibility view over shared.companies. Drop once all call sites read from shared.';



CREATE TABLE IF NOT EXISTS "public"."company_assignments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."app_role" NOT NULL,
    "is_primary" boolean DEFAULT false,
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."company_assignments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."company_contacts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "email" "text",
    "phone" "text",
    "role" "text",
    "is_primary" boolean DEFAULT false,
    "is_decision_maker" boolean DEFAULT false,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "instagram_handle" "text",
    "birth_date" "date",
    "address" "text",
    "marital_status" "text",
    "children" boolean,
    "profile_photo_url" "text",
    "last_name" "text",
    "custom_fields" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    CONSTRAINT "chk_marital_status" CHECK ((("marital_status" IS NULL) OR ("marital_status" = ANY (ARRAY['solteiro'::"text", 'casado'::"text", 'uniao_estavel'::"text", 'divorciado'::"text", 'separado'::"text", 'viuvo'::"text", 'noivo'::"text"]))))
);


ALTER TABLE "public"."company_contacts" OWNER TO "postgres";


COMMENT ON COLUMN "public"."company_contacts"."custom_fields" IS 'Mirror do BRL Mail: { key: "value", ..., _formats: { key: "text|long_text|number|currency|date|url|email|phone" } }. Inferido na importação inicial; admin pode editar quando UI permitir.';



CREATE TABLE IF NOT EXISTS "public"."company_notes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "content" "text" NOT NULL,
    "note_type" "text" DEFAULT 'general'::"text",
    "is_pinned" boolean DEFAULT false,
    "created_by" "uuid" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "company_notes_note_type_check" CHECK (("note_type" = ANY (ARRAY['general'::"text", 'meeting'::"text", 'call'::"text", 'important'::"text", 'followup'::"text"])))
);


ALTER TABLE "public"."company_notes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."company_products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "product_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "enrolled_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "company_products_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text", 'trial'::"text"])))
);


ALTER TABLE "public"."company_products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."company_tasks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "priority" "text" DEFAULT 'medium'::"text",
    "due_date" "date",
    "assigned_to" "uuid",
    "created_by" "uuid" NOT NULL,
    "completed_at" timestamp with time zone,
    "completed_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "company_tasks_priority_check" CHECK (("priority" = ANY (ARRAY['low'::"text", 'medium'::"text", 'high'::"text", 'urgent'::"text"]))),
    CONSTRAINT "company_tasks_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'in_progress'::"text", 'completed'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."company_tasks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."company_team_members" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "text" NOT NULL,
    "is_primary" boolean DEFAULT false,
    "assigned_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "notes" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "company_team_members_role_check" CHECK (("role" = ANY (ARRAY['consultant'::"text", 'cs'::"text", 'commercial'::"text", 'support'::"text"])))
);


ALTER TABLE "public"."company_team_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."company_timeline_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "event_type" "text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "actor_id" "uuid",
    "actor_type" "text" DEFAULT 'staff'::"text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "company_timeline_events_actor_type_check" CHECK (("actor_type" = ANY (ARRAY['staff'::"text", 'client'::"text", 'system'::"text"]))),
    CONSTRAINT "company_timeline_events_event_type_check" CHECK (("event_type" = ANY (ARRAY['journey_status_change'::"text", 'diagnostic_started'::"text", 'diagnostic_completed'::"text", 'session_scheduled'::"text", 'session_completed'::"text", 'note_added'::"text", 'task_created'::"text", 'task_completed'::"text", 'document_uploaded'::"text", 'message_sent'::"text", 'message_received'::"text", 'onboarding_completed'::"text", 'churn_registered'::"text", 'renewal'::"text", 'upsell'::"text", 'custom'::"text"])))
);


ALTER TABLE "public"."company_timeline_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."consultant_availability" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "consultant_id" "uuid" NOT NULL,
    "day_of_week" integer NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "consultant_availability_day_of_week_check" CHECK ((("day_of_week" >= 0) AND ("day_of_week" <= 6))),
    CONSTRAINT "valid_time_range" CHECK (("end_time" > "start_time"))
);


ALTER TABLE "public"."consultant_availability" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."consultant_blocked_times" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "consultant_id" "uuid" NOT NULL,
    "block_date" "date" NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "reason" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "consultant_blocked_times_time_order" CHECK (("end_time" > "start_time"))
);


ALTER TABLE "public"."consultant_blocked_times" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."consultant_blocks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "consultant_id" "uuid" NOT NULL,
    "start_datetime" timestamp with time zone NOT NULL,
    "end_datetime" timestamp with time zone NOT NULL,
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "valid_block_range" CHECK (("end_datetime" > "start_datetime"))
);


ALTER TABLE "public"."consultant_blocks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."consultant_date_overrides" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "consultant_id" "uuid" NOT NULL,
    "override_date" "date" NOT NULL,
    "is_available" boolean DEFAULT true,
    "start_time" time without time zone,
    "end_time" time without time zone,
    "reason" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."consultant_date_overrides" OWNER TO "postgres";


COMMENT ON TABLE "public"."consultant_date_overrides" IS 'Date-specific availability overrides (like Calendly date overrides) - allows marking specific dates as unavailable or with custom hours';



CREATE TABLE IF NOT EXISTS "public"."consultant_holiday_overrides" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "consultant_id" "uuid" NOT NULL,
    "override_date" "date" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."consultant_holiday_overrides" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."consultant_slots" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "consultant_id" "uuid" NOT NULL,
    "slot_date" "date" NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "is_available" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "valid_slot_time" CHECK (("end_time" > "start_time"))
);


ALTER TABLE "public"."consultant_slots" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."consulting_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "scheduled_by" "uuid",
    "session_date" "date" NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "status" "text" DEFAULT 'scheduled'::"text",
    "session_type" "text" DEFAULT 'devolutiva'::"text",
    "notes" "text",
    "meeting_url" "text",
    "ai_insights" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "ai_report_status" "text",
    "executive_report" "jsonb",
    "executive_report_status" "text",
    "implementation_timeline" "jsonb",
    "implementation_timeline_status" "text",
    "reports_published_at" timestamp with time zone,
    "planning_progress" "jsonb" DEFAULT '{}'::"jsonb",
    "consultant_id" "uuid" NOT NULL,
    "google_calendar_event_id" "text",
    "kr_number" smallint,
    "auto_scheduled" boolean DEFAULT false,
    "meeting_code" "text",
    "recording_status" "text",
    "recording_url" "text",
    "recording_drive_file_id" "text",
    "transcript_status" "text",
    "transcript_text" "text",
    "transcript_entries" "jsonb",
    "meeting_artifacts_fetched_at" timestamp with time zone,
    "ai_insights_original" "jsonb",
    "implementation_timeline_original" "jsonb",
    "executive_report_original" "jsonb",
    "ata" "jsonb",
    "ata_generated_at" timestamp with time zone,
    "nps_unlocked" boolean DEFAULT false NOT NULL,
    "nps_unlocked_at" timestamp with time zone,
    "nps_unlocked_by" "uuid",
    "ata_status" "text",
    "ata_approved_at" timestamp with time zone,
    "ata_approved_by" "uuid",
    "ata_original" "jsonb",
    "was_rescheduled" boolean DEFAULT false NOT NULL,
    CONSTRAINT "consulting_sessions_ai_report_status_check" CHECK (("ai_report_status" = ANY (ARRAY['pending'::"text", 'draft'::"text", 'approved'::"text"]))),
    CONSTRAINT "consulting_sessions_ata_status_check" CHECK (("ata_status" = ANY (ARRAY['generating'::"text", 'draft'::"text", 'approved'::"text", 'failed'::"text"]))),
    CONSTRAINT "consulting_sessions_executive_report_status_check" CHECK (("executive_report_status" = ANY (ARRAY['pending'::"text", 'generating'::"text", 'draft'::"text", 'approved'::"text", 'failed'::"text"]))),
    CONSTRAINT "consulting_sessions_implementation_timeline_status_check" CHECK (("implementation_timeline_status" = ANY (ARRAY['pending'::"text", 'generating'::"text", 'draft'::"text", 'approved'::"text", 'failed'::"text"]))),
    CONSTRAINT "consulting_sessions_recording_status_check" CHECK (("recording_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'ready'::"text", 'failed'::"text", 'not_available'::"text"]))),
    CONSTRAINT "consulting_sessions_session_type_check" CHECK (("session_type" = ANY (ARRAY['devolutiva'::"text", 'followup'::"text", 'strategic'::"text", 'other'::"text"]))),
    CONSTRAINT "consulting_sessions_status_check" CHECK (("status" = ANY (ARRAY['scheduled'::"text", 'confirmed'::"text", 'completed'::"text", 'cancelled'::"text", 'no_show'::"text"]))),
    CONSTRAINT "consulting_sessions_transcript_status_check" CHECK (("transcript_status" = ANY (ARRAY['pending'::"text", 'processing'::"text", 'ready'::"text", 'failed'::"text", 'not_available'::"text"])))
);


ALTER TABLE "public"."consulting_sessions" OWNER TO "postgres";


COMMENT ON COLUMN "public"."consulting_sessions"."reports_published_at" IS 'When all 3 reports were published to the client. NULL = not yet published.';



COMMENT ON COLUMN "public"."consulting_sessions"."auto_scheduled" IS 'True when this session was automatically scheduled by the system cron job';



COMMENT ON COLUMN "public"."consulting_sessions"."ata" IS 'AI-generated meeting minutes: { participants: string[], summary: string, next_steps: { atividade, data }[] }';



CREATE TABLE IF NOT EXISTS "public"."contacts_intake_pending" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "source" "text" DEFAULT 'brl_mail'::"text" NOT NULL,
    "list_name" "text",
    "email" "text" NOT NULL,
    "name" "text",
    "last_name" "text",
    "phone" "text",
    "company_text" "text",
    "custom_fields" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "imported_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "conversion_company_id" "uuid",
    "conversion_contact_id" "uuid",
    "notes" "text"
);


ALTER TABLE "public"."contacts_intake_pending" OWNER TO "postgres";


COMMENT ON TABLE "public"."contacts_intake_pending" IS 'Contatos importados do BRL Mail que ainda não foram vinculados a uma empresa/contato no BRL-Labs. CS revisa e converte caso a caso.';



CREATE TABLE IF NOT EXISTS "public"."cs_cronograma_event_attendees" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "consultant_id" "uuid" NOT NULL,
    "added_by" "uuid",
    "added_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cs_cronograma_event_attendees" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cs_cronograma_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "event_date" "date" NOT NULL,
    "start_time" time without time zone,
    "end_time" time without time zone,
    "location" "text",
    "color" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "team" "text" NOT NULL,
    CONSTRAINT "cs_cronograma_events_color_format" CHECK ((("color" IS NULL) OR ("color" ~ '^#[0-9A-Fa-f]{6}$'::"text"))),
    CONSTRAINT "cs_cronograma_events_team_check" CHECK (("team" = ANY (ARRAY['cs'::"text", 'consultant'::"text"]))),
    CONSTRAINT "cs_cronograma_events_time_order" CHECK ((("start_time" IS NULL) OR ("end_time" IS NULL) OR ("end_time" >= "start_time")))
);


ALTER TABLE "public"."cs_cronograma_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."diagnostic_answers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "session_id" "uuid" NOT NULL,
    "question_id" "uuid" NOT NULL,
    "value" "jsonb" NOT NULL,
    "raw_score" numeric(3,2),
    "adjusted_score" numeric(3,2),
    "evidence_url" "text",
    "evidence_verified" boolean DEFAULT false,
    "notes" "text",
    "answered_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."diagnostic_answers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."diagnostic_block_scores" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "session_id" "uuid" NOT NULL,
    "block_id" "uuid" NOT NULL,
    "raw_score" numeric(3,2),
    "weighted_score" numeric(3,2),
    "maturity_level" "text",
    "calculated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."diagnostic_block_scores" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."diagnostic_blocks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "diagnostic_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "icon" "text",
    "order_index" integer DEFAULT 0,
    "weight" numeric(3,2) DEFAULT 1.0,
    "config" "jsonb" DEFAULT '{}'::"jsonb",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."diagnostic_blocks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."diagnostic_questions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "block_id" "uuid" NOT NULL,
    "text" "text" NOT NULL,
    "description" "text",
    "input_type" "text" NOT NULL,
    "order_index" integer DEFAULT 0,
    "is_required" boolean DEFAULT true,
    "weight" numeric(3,2) DEFAULT 1.0,
    "config" "jsonb" DEFAULT '{}'::"jsonb",
    "requires_evidence" boolean DEFAULT false,
    "evidence_description" "text",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."diagnostic_questions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."diagnostic_sessions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "diagnostic_id" "uuid" NOT NULL,
    "respondent_id" "uuid",
    "status" "public"."diagnostic_status" DEFAULT 'not_started'::"public"."diagnostic_status" NOT NULL,
    "current_block_id" "uuid",
    "current_question_index" integer DEFAULT 0,
    "overall_score" numeric(5,1),
    "maturity_level" "text",
    "started_at" timestamp with time zone,
    "completed_at" timestamp with time zone,
    "reviewed_at" timestamp with time zone,
    "reviewed_by" "uuid",
    "notes" "text",
    "metadata" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."diagnostic_sessions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."diagnostic_templates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "version" "text" DEFAULT '1.0'::"text",
    "is_active" boolean DEFAULT true,
    "config" "jsonb" DEFAULT '{}'::"jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."diagnostic_templates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."email_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "svix_id" "text",
    "event_type" "text" NOT NULL,
    "email_id" "text",
    "recipient" "text"[],
    "sender" "text",
    "subject" "text",
    "bounce_type" "text",
    "payload" "jsonb" NOT NULL,
    "occurred_at" timestamp with time zone,
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."email_events" OWNER TO "postgres";


COMMENT ON TABLE "public"."email_events" IS 'Resend webhook delivery events (delivered/bounced/complained/...). Written by the resend-webhook edge function.';



CREATE TABLE IF NOT EXISTS "public"."event_consultation_bookings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "consultant" "text" NOT NULL,
    "event_date" "date" NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_time" time without time zone NOT NULL,
    "client_name" "text" NOT NULL,
    "company_name" "text" NOT NULL,
    "monthly_revenue" "text" NOT NULL,
    "client_email" "text",
    "client_phone" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "pain_point" "text",
    "status" "text" DEFAULT 'pendente'::"text",
    "consultant_notes" "text",
    CONSTRAINT "event_consultation_bookings_consultant_check" CHECK (("consultant" = ANY (ARRAY['laine'::"text", 'marcia'::"text"]))),
    CONSTRAINT "event_consultation_bookings_status_check" CHECK (("status" = ANY (ARRAY['pendente'::"text", 'realizada'::"text", 'faltou'::"text"])))
);


ALTER TABLE "public"."event_consultation_bookings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."event_consultation_days" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_date" "date" NOT NULL,
    "label" "text",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."event_consultation_days" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."health_score_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "delta" integer NOT NULL,
    "reason" "text" NOT NULL,
    "source_table" "text" NOT NULL,
    "source_id" "uuid",
    "source_event" "text" NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "reversed_at" timestamp with time zone,
    "reversed_by" "uuid",
    "reversed_reason" "text",
    CONSTRAINT "health_score_events_delta_check" CHECK ((("delta" >= '-50'::integer) AND ("delta" <= 50))),
    CONSTRAINT "health_score_events_reversal_consistent" CHECK (((("reversed_at" IS NULL) AND ("reversed_by" IS NULL) AND ("reversed_reason" IS NULL)) OR (("reversed_at" IS NOT NULL) AND ("reversed_by" IS NOT NULL) AND ("reversed_reason" IS NOT NULL)))),
    CONSTRAINT "health_score_events_source_table_check" CHECK (("source_table" = ANY (ARRAY['planning_action'::"text", 'trilha_completion'::"text", 'trilha_video_progress'::"text", 'trilha_atividade'::"text", 'cs_adjustment'::"text", 'decay'::"text"])))
);


ALTER TABLE "public"."health_score_events" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."match_vanguard_industries" WITH ("security_invoker"='true') AS
 SELECT "id",
    "name",
    "name_normalized",
    "created_at",
    "created_by"
   FROM "match"."industries";


ALTER VIEW "public"."match_vanguard_industries" OWNER TO "postgres";


COMMENT ON VIEW "public"."match_vanguard_industries" IS 'COMPATIBILITY SHIM — points at match.industries. Drop after the frontend cutover.';



CREATE OR REPLACE VIEW "public"."match_vanguard_interests" WITH ("security_invoker"='true') AS
 SELECT "id",
    "from_company_id",
    "to_company_id",
    "from_user_id",
    "status",
    "notified_at",
    "mutual_at",
    "created_at",
    "read_at"
   FROM "match"."interests";


ALTER VIEW "public"."match_vanguard_interests" OWNER TO "postgres";


COMMENT ON VIEW "public"."match_vanguard_interests" IS 'COMPATIBILITY SHIM — points at match.interests. Drop after the frontend cutover.';



CREATE OR REPLACE VIEW "public"."match_vanguard_product_images" WITH ("security_invoker"='true') AS
 SELECT "id",
    "product_id",
    "url",
    "sort_order",
    "created_at"
   FROM "match"."product_images";


ALTER VIEW "public"."match_vanguard_product_images" OWNER TO "postgres";


COMMENT ON VIEW "public"."match_vanguard_product_images" IS 'COMPATIBILITY SHIM — points at match.product_images. Drop after the frontend cutover.';



CREATE OR REPLACE VIEW "public"."match_vanguard_profile_products" WITH ("security_invoker"='true') AS
 SELECT "id",
    "profile_id",
    "name",
    "description",
    "sort_order",
    "created_at",
    "updated_at",
    "price",
    "external_url"
   FROM "match"."profile_products";


ALTER VIEW "public"."match_vanguard_profile_products" OWNER TO "postgres";


COMMENT ON VIEW "public"."match_vanguard_profile_products" IS 'COMPATIBILITY SHIM — points at match.profile_products. Drop after the frontend cutover.';



CREATE OR REPLACE VIEW "public"."match_vanguard_profile_tags" WITH ("security_invoker"='true') AS
 SELECT "profile_id",
    "tag_id",
    "created_at"
   FROM "match"."profile_tags";


ALTER VIEW "public"."match_vanguard_profile_tags" OWNER TO "postgres";


COMMENT ON VIEW "public"."match_vanguard_profile_tags" IS 'COMPATIBILITY SHIM — points at match.profile_tags. Drop after the frontend cutover.';



CREATE OR REPLACE VIEW "public"."match_vanguard_profiles" WITH ("security_invoker"='true') AS
 SELECT "id",
    "company_id",
    "pitch",
    "categories",
    "looking_for",
    "featured_image_url",
    "whatsapp_contact",
    "email_contact",
    "website",
    "instagram",
    "is_published",
    "unpublished_at",
    "last_edited_by",
    "created_at",
    "updated_at",
    "industry_id",
    "google_place_id",
    "google_place_name",
    "google_place_address",
    "google_place_url",
    "place_ra",
    "banner_image_url",
    "display_name"
   FROM "match"."profiles";


ALTER VIEW "public"."match_vanguard_profiles" OWNER TO "postgres";


COMMENT ON VIEW "public"."match_vanguard_profiles" IS 'COMPATIBILITY SHIM — points at match.profiles. Drop after the frontend cutover.';



CREATE OR REPLACE VIEW "public"."match_vanguard_tags" WITH ("security_invoker"='true') AS
 SELECT "id",
    "name",
    "name_normalized",
    "created_at",
    "created_by"
   FROM "match"."tags";


ALTER VIEW "public"."match_vanguard_tags" OWNER TO "postgres";


COMMENT ON VIEW "public"."match_vanguard_tags" IS 'COMPATIBILITY SHIM — points at match.tags. Drop after the frontend cutover.';



CREATE TABLE IF NOT EXISTS "public"."monitoria_presencas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "monitoria_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."monitoria_presencas" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."monitorias" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "tema" "text" NOT NULL,
    "descricao" "text",
    "data" "date" NOT NULL,
    "horario" time without time zone NOT NULL,
    "apresentador_id" "uuid",
    "link" "text",
    "imagem_url" "text",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"(),
    "material_path" "text",
    "material_released" boolean DEFAULT false NOT NULL
);


ALTER TABLE "public"."monitorias" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nps_questions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "survey_type" "text" DEFAULT 'consulting'::"text" NOT NULL,
    "question_key" "text" NOT NULL,
    "question_text" "text" NOT NULL,
    "question_type" "text" DEFAULT 'scale'::"text" NOT NULL,
    "is_required" boolean DEFAULT true NOT NULL,
    "scale_min" integer,
    "scale_max" integer,
    "low_label" "text",
    "high_label" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "nps_questions_question_type_check" CHECK (("question_type" = ANY (ARRAY['scale'::"text", 'text'::"text"]))),
    CONSTRAINT "nps_questions_survey_type_check" CHECK (("survey_type" = ANY (ARRAY['consulting'::"text", 'monitoria'::"text"])))
);


ALTER TABLE "public"."nps_questions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."nps_surveys" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "consultant_id" "uuid",
    "diagnostic_session_id" "uuid",
    "program_indication" smallint NOT NULL,
    "consultoria" smallint,
    "feedback" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "survey_type" "text" DEFAULT 'consulting'::"text" NOT NULL,
    "monitoria_id" "uuid",
    "feedback_extra" "text",
    "consulting_session_id" "uuid",
    CONSTRAINT "nps_surveys_nps_score_check" CHECK ((("program_indication" >= 0) AND ("program_indication" <= 10))),
    CONSTRAINT "nps_surveys_satisfaction_score_check" CHECK ((("consultoria" >= 0) AND ("consultoria" <= 10))),
    CONSTRAINT "nps_surveys_survey_type_check" CHECK (("survey_type" = ANY (ARRAY['consulting'::"text", 'monitoria'::"text", 'okr_1'::"text", 'okr_2'::"text", 'okr_3'::"text", 'okr_4'::"text", 'okr_5'::"text", 'reuniao_final'::"text"])))
);


ALTER TABLE "public"."nps_surveys" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" NOT NULL,
    "description" "text",
    "logo_url" "text",
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "shared"."profiles" (
    "id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "full_name" "text",
    "avatar_url" "text",
    "phone" "text",
    "company_id" "uuid",
    "is_active" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "bio" "text",
    "specialties" "text"[],
    "google_calendar_id" "text",
    "google_refresh_token" "text",
    "google_calendar_connected" boolean DEFAULT false,
    "is_active_core" boolean DEFAULT true NOT NULL
);


ALTER TABLE "shared"."profiles" OWNER TO "postgres";


COMMENT ON COLUMN "shared"."profiles"."is_active_core" IS 'Visibilidade do consultor na agenda do CORE. Independente de is_active (que controla a disponibilidade no Vanguard).';



CREATE OR REPLACE VIEW "public"."profiles" WITH ("security_invoker"='true') AS
 SELECT "id",
    "email",
    "full_name",
    "avatar_url",
    "phone",
    "company_id",
    "is_active",
    "created_at",
    "updated_at",
    "bio",
    "specialties",
    "google_calendar_id",
    "google_refresh_token",
    "google_calendar_connected",
    "is_active_core"
   FROM "shared"."profiles";


ALTER VIEW "public"."profiles" OWNER TO "postgres";


COMMENT ON VIEW "public"."profiles" IS 'Compatibility view over shared.profiles. Drop once all call sites read from shared.';



CREATE TABLE IF NOT EXISTS "public"."report_diffs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "session_id" "uuid" NOT NULL,
    "report_type" "text" NOT NULL,
    "original" "jsonb" NOT NULL,
    "edited" "jsonb" NOT NULL,
    "diff" "jsonb" NOT NULL,
    "diff_summary" "text",
    "change_count" integer DEFAULT 0,
    "approved_by" "uuid",
    "company_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "report_diffs_report_type_check" CHECK (("report_type" = ANY (ARRAY['devolutiva'::"text", 'cronograma'::"text", 'executive'::"text", 'ata'::"text"])))
);


ALTER TABLE "public"."report_diffs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."staff_profiles" (
    "id" "uuid" NOT NULL,
    "bio" "text",
    "specialties" "text"[],
    "google_calendar_id" "text",
    "google_refresh_token" "text",
    "google_calendar_connected" boolean DEFAULT false,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."staff_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trilha_aula_comments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "aula_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "content" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."trilha_aula_comments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trilha_aula_completions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "aula_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "completed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attempts_used" smallint DEFAULT 0 NOT NULL
);


ALTER TABLE "public"."trilha_aula_completions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trilha_aula_likes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "aula_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."trilha_aula_likes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trilha_aula_ratings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "aula_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "rating" smallint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "trilha_aula_ratings_rating_check" CHECK ((("rating" >= 1) AND ("rating" <= 5)))
);


ALTER TABLE "public"."trilha_aula_ratings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trilha_aula_video_progress" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "aula_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "percent_watched" integer DEFAULT 0 NOT NULL,
    "reached_50" boolean DEFAULT false NOT NULL,
    "reached_100" boolean DEFAULT false NOT NULL,
    "last_updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "trilha_aula_video_progress_percent_watched_check" CHECK ((("percent_watched" >= 0) AND ("percent_watched" <= 100)))
);


ALTER TABLE "public"."trilha_aula_video_progress" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trilha_aulas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "module_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "duration" "text",
    "panda_video_url" "text" NOT NULL,
    "thumbnail_url" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "panda_video_id" "text",
    "alpaclass_lesson_id" bigint
);


ALTER TABLE "public"."trilha_aulas" OWNER TO "postgres";


COMMENT ON COLUMN "public"."trilha_aulas"."panda_video_id" IS 'Panda Video ID. Unique per (module_id, panda_video_id) — same video may appear in multiple modules.';



COMMENT ON COLUMN "public"."trilha_aulas"."alpaclass_lesson_id" IS 'AlpaClass lesson ID — unique key used by sync-alpaclass for idempotent updates.';



CREATE TABLE IF NOT EXISTS "public"."trilha_modulos" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "panda_folder_id" "text",
    "alpaclass_content_id" bigint,
    "alpaclass_module_id" bigint
);


ALTER TABLE "public"."trilha_modulos" OWNER TO "postgres";


COMMENT ON COLUMN "public"."trilha_modulos"."panda_folder_id" IS 'Panda Video folder UUID. Set this to enable auto-sync of lessons from that folder via the sync-panda-videos edge function.';



COMMENT ON COLUMN "public"."trilha_modulos"."alpaclass_content_id" IS 'AlpaClass content (course) ID — for reference. Multiple modulos may share a content_id.';



COMMENT ON COLUMN "public"."trilha_modulos"."alpaclass_module_id" IS 'AlpaClass module ID — unique key used by sync-alpaclass for idempotent updates.';



CREATE TABLE IF NOT EXISTS "public"."trilhas_questions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "aula_id" "uuid" NOT NULL,
    "text" "text" NOT NULL,
    "description" "text",
    "input_type" "text" DEFAULT 'text'::"text" NOT NULL,
    "config" "jsonb" DEFAULT '{}'::"jsonb",
    "order_index" integer DEFAULT 0 NOT NULL,
    "is_required" boolean DEFAULT true NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."trilhas_questions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."trilhas_responses" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "question_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "value" "jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."trilhas_responses" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."turing_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "starts_at" timestamp with time zone,
    "ends_at" timestamp with time zone,
    "reveal_at" timestamp with time zone,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "turing_events_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'open'::"text", 'closed'::"text", 'revealed'::"text"])))
);


ALTER TABLE "public"."turing_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."turing_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "participant_id" "uuid" NOT NULL,
    "sender_type" "text" NOT NULL,
    "content" "text",
    "audio_path" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "turing_messages_content_or_audio" CHECK ((("content" IS NOT NULL) OR ("audio_path" IS NOT NULL))),
    CONSTRAINT "turing_messages_sender_type_check" CHECK (("sender_type" = ANY (ARRAY['client'::"text", 'responder'::"text"])))
);

ALTER TABLE ONLY "public"."turing_messages" REPLICA IDENTITY FULL;


ALTER TABLE "public"."turing_messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."turing_participant_state" (
    "participant_id" "uuid" NOT NULL,
    "responder_typing" boolean DEFAULT false NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "responder_status" "text",
    "responder_recording" boolean DEFAULT false NOT NULL,
    CONSTRAINT "turing_participant_state_responder_status_check" CHECK (("responder_status" = ANY (ARRAY['typing'::"text", 'recording_audio'::"text"])))
);

ALTER TABLE ONLY "public"."turing_participant_state" REPLICA IDENTITY FULL;


ALTER TABLE "public"."turing_participant_state" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."turing_participants" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "client_user_id" "uuid" NOT NULL,
    "persona_id" "uuid" NOT NULL,
    "mode" "text" NOT NULL,
    "routed_human_user_id" "uuid",
    "joined_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_seen_at" timestamp with time zone,
    "ai_audio_count" integer DEFAULT 0 NOT NULL,
    "is_lucky" boolean DEFAULT false NOT NULL,
    CONSTRAINT "turing_participants_ai_audio_count_check" CHECK (("ai_audio_count" >= 0)),
    CONSTRAINT "turing_participants_check" CHECK (((("mode" = 'human'::"text") AND ("routed_human_user_id" IS NOT NULL)) OR (("mode" = 'ai'::"text") AND ("routed_human_user_id" IS NULL)))),
    CONSTRAINT "turing_participants_mode_check" CHECK (("mode" = ANY (ARRAY['human'::"text", 'ai'::"text"])))
);


ALTER TABLE "public"."turing_participants" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."turing_personas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "display_name" "text" NOT NULL,
    "avatar_url" "text",
    "system_prompt" "text" NOT NULL,
    "human_user_id" "uuid",
    "human_capacity" integer DEFAULT 3 NOT NULL,
    "elevenlabs_voice_id" "text",
    "audio_mode_until" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "turing_personas_human_capacity_check" CHECK (("human_capacity" >= 0))
);

ALTER TABLE ONLY "public"."turing_personas" REPLICA IDENTITY FULL;


ALTER TABLE "public"."turing_personas" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."turing_tts_quota" (
    "window_start" timestamp with time zone NOT NULL,
    "calls_used" integer DEFAULT 0 NOT NULL,
    "max_calls" integer DEFAULT 500 NOT NULL
);


ALTER TABLE "public"."turing_tts_quota" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_onboarding" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "boas_vindas_completed" boolean DEFAULT false,
    "palavras_ceo_completed" boolean DEFAULT false,
    "modo_trabalho_completed" boolean DEFAULT false,
    "sobre_programa_completed" boolean DEFAULT false,
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_onboarding" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "shared"."user_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "public"."app_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "shared"."user_roles" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."user_roles" WITH ("security_invoker"='true') AS
 SELECT "id",
    "user_id",
    "role",
    "created_at"
   FROM "shared"."user_roles";


ALTER VIEW "public"."user_roles" OWNER TO "postgres";


COMMENT ON VIEW "public"."user_roles" IS 'Compatibility view over shared.user_roles. Drop once all call sites and helpers reference shared.';



CREATE TABLE IF NOT EXISTS "public"."whatsapp_instances" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "api_url" "text" NOT NULL,
    "api_key" "text" NOT NULL,
    "status" "text" DEFAULT 'disconnected'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "whatsapp_instances_status_check" CHECK (("status" = ANY (ARRAY['disconnected'::"text", 'connecting'::"text", 'connected'::"text"])))
);


ALTER TABLE "public"."whatsapp_instances" OWNER TO "postgres";


COMMENT ON TABLE "public"."whatsapp_instances" IS 'uazapi WhatsApp instances used by edge functions. api_key is sensitive — service role only.';



COMMENT ON COLUMN "public"."whatsapp_instances"."name" IS 'Human-readable label, matches uazapi instance name. Used as lookup key from functions.';



COMMENT ON COLUMN "public"."whatsapp_instances"."api_url" IS 'Base URL of the uazapi server (no trailing slash).';



COMMENT ON COLUMN "public"."whatsapp_instances"."api_key" IS 'Per-instance token sent in the "token" header to uazapi.';



CREATE TABLE IF NOT EXISTS "shared"."company_entitlements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "product" "public"."product_name" NOT NULL,
    "plan_id" "text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "company_entitlements_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'trialing'::"text", 'expired'::"text", 'revoked'::"text"])))
);


ALTER TABLE "shared"."company_entitlements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "shared"."company_members" (
    "company_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "product" "public"."product_name" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "joined_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "shared"."company_members" OWNER TO "postgres";


COMMENT ON TABLE "shared"."company_members" IS 'Replaces public.company_team_members + core.engagement_participants + profiles.company_id.';



CREATE TABLE IF NOT EXISTS "shared"."product_access" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "product" "public"."product_name" NOT NULL,
    "granted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "revoked_at" timestamp with time zone
);


ALTER TABLE "shared"."product_access" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "shared"."product_plans" (
    "id" "text" NOT NULL,
    "product" "public"."product_name" NOT NULL,
    "name" "text" NOT NULL,
    "tier" "text",
    "business_limit" integer,
    "allow_business_delete" boolean DEFAULT true NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "shared"."product_plans" OWNER TO "postgres";


COMMENT ON TABLE "shared"."product_plans" IS 'Plan catalog. Slug IDs (e.g. maestro:pro) make backfill / seed predictable.';



CREATE TABLE IF NOT EXISTS "shared"."product_visibility" (
    "product_name" "text" NOT NULL,
    "is_enabled" boolean DEFAULT true NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid"
);


ALTER TABLE "shared"."product_visibility" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "shared"."user_entitlements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "product" "public"."product_name" NOT NULL,
    "plan_id" "text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "user_entitlements_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'trialing'::"text", 'expired'::"text", 'revoked'::"text"])))
);


ALTER TABLE "shared"."user_entitlements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "shared"."user_roles_v2" (
    "user_id" "uuid" NOT NULL,
    "product" "public"."product_name" NOT NULL,
    "role" "shared"."app_role_v2" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "shared"."user_roles_v2" OWNER TO "postgres";


COMMENT ON TABLE "shared"."user_roles_v2" IS 'Product-scoped role assignments. Replaces shared.user_roles + maestro.user_roles.';



ALTER TABLE ONLY "atlas"."activity_definitions"
    ADD CONSTRAINT "activity_definitions_pkey" PRIMARY KEY ("activity_key");



ALTER TABLE ONLY "atlas"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "atlas"."business_profiles"
    ADD CONSTRAINT "business_profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "atlas"."enrollment_events"
    ADD CONSTRAINT "enrollment_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "atlas"."enrollment_events"
    ADD CONSTRAINT "enrollment_events_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "atlas"."event_enrollments"
    ADD CONSTRAINT "event_enrollments_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "atlas"."program_state"
    ADD CONSTRAINT "program_state_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "atlas"."user_roles"
    ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "atlas"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "core"."artifacts"
    ADD CONSTRAINT "artifacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."booking_tokens"
    ADD CONSTRAINT "booking_tokens_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."booking_tokens"
    ADD CONSTRAINT "booking_tokens_token_key" UNIQUE ("token");



ALTER TABLE ONLY "core"."consultant_blocked_times"
    ADD CONSTRAINT "consultant_blocked_times_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."cs_pool"
    ADD CONSTRAINT "cs_pool_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "core"."cycles"
    ADD CONSTRAINT "cycles_engagement_id_cycle_number_key" UNIQUE ("engagement_id", "cycle_number");



ALTER TABLE ONLY "core"."cycles"
    ADD CONSTRAINT "cycles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."engagement_participants"
    ADD CONSTRAINT "engagement_participants_engagement_id_user_id_key" UNIQUE ("engagement_id", "user_id");



ALTER TABLE ONLY "core"."engagement_participants"
    ADD CONSTRAINT "engagement_participants_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."engagements"
    ADD CONSTRAINT "engagements_company_id_key" UNIQUE ("company_id");



ALTER TABLE ONLY "core"."engagements"
    ADD CONSTRAINT "engagements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."kpi_measurements"
    ADD CONSTRAINT "kpi_measurements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."leader_contacts"
    ADD CONSTRAINT "leader_contacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."matriz_decisao"
    ADD CONSTRAINT "matriz_decisao_pkey" PRIMARY KEY ("cycle_id");



ALTER TABLE ONLY "core"."meetings"
    ADD CONSTRAINT "meetings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."nps_responses"
    ADD CONSTRAINT "nps_responses_cycle_id_respondent_user_id_key" UNIQUE ("cycle_id", "respondent_user_id");



ALTER TABLE ONLY "core"."nps_responses"
    ADD CONSTRAINT "nps_responses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."onboarding_documents"
    ADD CONSTRAINT "onboarding_documents_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."perfil_ideal_area_views"
    ADD CONSTRAINT "perfil_ideal_area_views_cycle_id_area_id_key" UNIQUE ("cycle_id", "area_id");



ALTER TABLE ONLY "core"."perfil_ideal_area_views"
    ADD CONSTRAINT "perfil_ideal_area_views_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."plan_action_progress"
    ADD CONSTRAINT "plan_action_progress_cycle_id_pilar_action_key_key" UNIQUE ("cycle_id", "pilar", "action_key");



ALTER TABLE ONLY "core"."plan_action_progress"
    ADD CONSTRAINT "plan_action_progress_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "core"."subcriterio_scores"
    ADD CONSTRAINT "subcriterio_scores_cycle_id_pilar_subcriterio_respondent_ki_key" UNIQUE ("cycle_id", "pilar", "subcriterio", "respondent_kind", "respondent_id");



ALTER TABLE ONLY "core"."subcriterio_scores"
    ADD CONSTRAINT "subcriterio_scores_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "leads"."mini_quiz_profile"
    ADD CONSTRAINT "lead_profile_pkey" PRIMARY KEY ("lead_id");



ALTER TABLE ONLY "leads"."leads"
    ADD CONSTRAINT "leads_email_product_slug_key" UNIQUE ("email", "product_slug");



ALTER TABLE ONLY "leads"."leads"
    ADD CONSTRAINT "leads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "leads"."mini_quiz_progress"
    ADD CONSTRAINT "progress_pkey" PRIMARY KEY ("lead_id");



ALTER TABLE ONLY "leads"."mini_quiz_submissions"
    ADD CONSTRAINT "submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."activity_definitions"
    ADD CONSTRAINT "activity_definitions_pkey" PRIMARY KEY ("activity_key");



ALTER TABLE ONLY "maestro"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."business_profiles"
    ADD CONSTRAINT "attendee_profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "maestro"."businesses"
    ADD CONSTRAINT "businesses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."checkins"
    ADD CONSTRAINT "checkins_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."checkins"
    ADD CONSTRAINT "checkins_user_id_day_number_key" UNIQUE ("user_id", "day_number");



ALTER TABLE ONLY "maestro"."enrollment_events"
    ADD CONSTRAINT "enrollment_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."enrollment_events"
    ADD CONSTRAINT "enrollment_events_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "maestro"."event_config"
    ADD CONSTRAINT "event_config_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."event_enrollments"
    ADD CONSTRAINT "event_enrollments_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "maestro"."google_reviews_analyses"
    ADD CONSTRAINT "google_reviews_analyses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."instagram_analyses"
    ADD CONSTRAINT "instagram_analyses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."linkedin_analyses"
    ADD CONSTRAINT "linkedin_analyses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."paid_subscriptions"
    ADD CONSTRAINT "paid_subscriptions_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "maestro"."plans"
    ADD CONSTRAINT "plans_code_key" UNIQUE ("code");



ALTER TABLE ONLY "maestro"."plans"
    ADD CONSTRAINT "plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."profiles"
    ADD CONSTRAINT "profiles_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "maestro"."program_state"
    ADD CONSTRAINT "program_state_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."saved_venues"
    ADD CONSTRAINT "saved_venues_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."subscriptions"
    ADD CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."tiktok_analyses"
    ADD CONSTRAINT "tiktok_analyses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."user_roles"
    ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "maestro"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "maestro"."website_analyses"
    ADD CONSTRAINT "website_analyses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."banners"
    ADD CONSTRAINT "banners_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."branding"
    ADD CONSTRAINT "branding_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."company_recommendations"
    ADD CONSTRAINT "company_recommendations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."deals"
    ADD CONSTRAINT "deals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."discounts"
    ADD CONSTRAINT "discounts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."dm_messages"
    ADD CONSTRAINT "dm_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."dm_threads"
    ADD CONSTRAINT "dm_threads_company_a_id_company_b_id_key" UNIQUE ("company_a_id", "company_b_id");



ALTER TABLE ONLY "match"."dm_threads"
    ADD CONSTRAINT "dm_threads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."featured_companies"
    ADD CONSTRAINT "featured_companies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."industries"
    ADD CONSTRAINT "match_vanguard_industries_name_normalized_key" UNIQUE ("name_normalized");



ALTER TABLE ONLY "match"."industries"
    ADD CONSTRAINT "match_vanguard_industries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."interests"
    ADD CONSTRAINT "match_vanguard_interests_from_company_id_to_company_id_key" UNIQUE ("from_company_id", "to_company_id");



ALTER TABLE ONLY "match"."interests"
    ADD CONSTRAINT "match_vanguard_interests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."product_images"
    ADD CONSTRAINT "match_vanguard_product_images_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."profile_products"
    ADD CONSTRAINT "match_vanguard_profile_products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."profile_tags"
    ADD CONSTRAINT "match_vanguard_profile_tags_pkey" PRIMARY KEY ("profile_id", "tag_id");



ALTER TABLE ONLY "match"."profiles"
    ADD CONSTRAINT "match_vanguard_profiles_company_id_key" UNIQUE ("company_id");



ALTER TABLE ONLY "match"."profiles"
    ADD CONSTRAINT "match_vanguard_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."tags"
    ADD CONSTRAINT "match_vanguard_tags_name_normalized_key" UNIQUE ("name_normalized");



ALTER TABLE ONLY "match"."tags"
    ADD CONSTRAINT "match_vanguard_tags_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."notification_templates"
    ADD CONSTRAINT "notification_templates_key_channel_key" UNIQUE ("key", "channel");



ALTER TABLE ONLY "match"."notification_templates"
    ADD CONSTRAINT "notification_templates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."profile_views"
    ADD CONSTRAINT "profile_views_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."referrals"
    ADD CONSTRAINT "referrals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "match"."team"
    ADD CONSTRAINT "team_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."diagnostic_block_scores"
    ADD CONSTRAINT "block_scores_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."diagnostic_block_scores"
    ADD CONSTRAINT "block_scores_session_id_block_id_key" UNIQUE ("session_id", "block_id");



ALTER TABLE ONLY "public"."diagnostic_blocks"
    ADD CONSTRAINT "blocks_diagnostic_id_slug_key" UNIQUE ("diagnostic_id", "slug");



ALTER TABLE ONLY "public"."diagnostic_blocks"
    ADD CONSTRAINT "blocks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."brand_audit_sessions"
    ADD CONSTRAINT "brand_audit_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."chat_ai_suggestions"
    ADD CONSTRAINT "chat_ai_suggestions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."chat_messages"
    ADD CONSTRAINT "chat_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."chat_participants"
    ADD CONSTRAINT "chat_participants_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."clint_forwarded_deals"
    ADD CONSTRAINT "clint_forwarded_deals_pkey" PRIMARY KEY ("deal_id");



ALTER TABLE ONLY "public"."clint_sync_state"
    ADD CONSTRAINT "clint_sync_state_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."company_assignments"
    ADD CONSTRAINT "company_assignments_company_id_user_id_role_key" UNIQUE ("company_id", "user_id", "role");



ALTER TABLE ONLY "public"."company_assignments"
    ADD CONSTRAINT "company_assignments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."company_contacts"
    ADD CONSTRAINT "company_contacts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."company_notes"
    ADD CONSTRAINT "company_notes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."company_products"
    ADD CONSTRAINT "company_products_company_id_product_id_key" UNIQUE ("company_id", "product_id");



ALTER TABLE ONLY "public"."company_products"
    ADD CONSTRAINT "company_products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."company_tasks"
    ADD CONSTRAINT "company_tasks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."company_team_members"
    ADD CONSTRAINT "company_team_members_company_id_user_id_role_key" UNIQUE ("company_id", "user_id", "role");



ALTER TABLE ONLY "public"."company_team_members"
    ADD CONSTRAINT "company_team_members_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."company_timeline_events"
    ADD CONSTRAINT "company_timeline_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."consultant_availability"
    ADD CONSTRAINT "consultant_availability_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."consultant_blocked_times"
    ADD CONSTRAINT "consultant_blocked_times_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."consultant_blocks"
    ADD CONSTRAINT "consultant_blocks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."consultant_date_overrides"
    ADD CONSTRAINT "consultant_date_overrides_consultant_id_override_date_key" UNIQUE ("consultant_id", "override_date");



ALTER TABLE ONLY "public"."consultant_date_overrides"
    ADD CONSTRAINT "consultant_date_overrides_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."consultant_holiday_overrides"
    ADD CONSTRAINT "consultant_holiday_overrides_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."consultant_holiday_overrides"
    ADD CONSTRAINT "consultant_holiday_overrides_unique" UNIQUE ("consultant_id", "override_date");



ALTER TABLE ONLY "public"."consultant_slots"
    ADD CONSTRAINT "consultant_slots_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."consulting_sessions"
    ADD CONSTRAINT "consulting_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contacts_intake_pending"
    ADD CONSTRAINT "contacts_intake_pending_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."contacts_intake_pending"
    ADD CONSTRAINT "contacts_intake_pending_source_email_key" UNIQUE ("source", "email");



ALTER TABLE ONLY "public"."cs_cronograma_event_attendees"
    ADD CONSTRAINT "cs_cronograma_event_attendees_event_id_consultant_id_key" UNIQUE ("event_id", "consultant_id");



ALTER TABLE ONLY "public"."cs_cronograma_event_attendees"
    ADD CONSTRAINT "cs_cronograma_event_attendees_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cs_cronograma_events"
    ADD CONSTRAINT "cs_cronograma_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."diagnostic_answers"
    ADD CONSTRAINT "diagnostic_answers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."diagnostic_answers"
    ADD CONSTRAINT "diagnostic_answers_session_id_question_id_key" UNIQUE ("session_id", "question_id");



ALTER TABLE ONLY "public"."diagnostic_sessions"
    ADD CONSTRAINT "diagnostic_sessions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."diagnostic_templates"
    ADD CONSTRAINT "diagnostics_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."diagnostic_templates"
    ADD CONSTRAINT "diagnostics_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."email_events"
    ADD CONSTRAINT "email_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."email_events"
    ADD CONSTRAINT "email_events_svix_id_key" UNIQUE ("svix_id");



ALTER TABLE ONLY "public"."event_consultation_bookings"
    ADD CONSTRAINT "event_consultation_bookings_consultant_event_date_start_tim_key" UNIQUE ("consultant", "event_date", "start_time");



ALTER TABLE ONLY "public"."event_consultation_bookings"
    ADD CONSTRAINT "event_consultation_bookings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."event_consultation_days"
    ADD CONSTRAINT "event_consultation_days_event_date_key" UNIQUE ("event_date");



ALTER TABLE ONLY "public"."event_consultation_days"
    ADD CONSTRAINT "event_consultation_days_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."health_score_events"
    ADD CONSTRAINT "health_score_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."monitoria_presencas"
    ADD CONSTRAINT "monitoria_presencas_monitoria_id_user_id_key" UNIQUE ("monitoria_id", "user_id");



ALTER TABLE ONLY "public"."monitoria_presencas"
    ADD CONSTRAINT "monitoria_presencas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."monitorias"
    ADD CONSTRAINT "monitorias_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nps_questions"
    ADD CONSTRAINT "nps_questions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."nps_surveys"
    ADD CONSTRAINT "nps_surveys_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."products"
    ADD CONSTRAINT "products_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."diagnostic_questions"
    ADD CONSTRAINT "questions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."report_diffs"
    ADD CONSTRAINT "report_diffs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."staff_profiles"
    ADD CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilha_aula_comments"
    ADD CONSTRAINT "trilha_aula_comments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilha_aula_completions"
    ADD CONSTRAINT "trilha_aula_completions_aula_id_user_id_key" UNIQUE ("aula_id", "user_id");



ALTER TABLE ONLY "public"."trilha_aula_completions"
    ADD CONSTRAINT "trilha_aula_completions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilha_aula_likes"
    ADD CONSTRAINT "trilha_aula_likes_aula_id_user_id_key" UNIQUE ("aula_id", "user_id");



ALTER TABLE ONLY "public"."trilha_aula_likes"
    ADD CONSTRAINT "trilha_aula_likes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilha_aula_ratings"
    ADD CONSTRAINT "trilha_aula_ratings_aula_id_user_id_key" UNIQUE ("aula_id", "user_id");



ALTER TABLE ONLY "public"."trilha_aula_ratings"
    ADD CONSTRAINT "trilha_aula_ratings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilha_aula_video_progress"
    ADD CONSTRAINT "trilha_aula_video_progress_aula_id_user_id_key" UNIQUE ("aula_id", "user_id");



ALTER TABLE ONLY "public"."trilha_aula_video_progress"
    ADD CONSTRAINT "trilha_aula_video_progress_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilha_aulas"
    ADD CONSTRAINT "trilha_aulas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilha_modulos"
    ADD CONSTRAINT "trilha_modulos_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilhas_questions"
    ADD CONSTRAINT "trilhas_questions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilhas_responses"
    ADD CONSTRAINT "trilhas_responses_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."trilhas_responses"
    ADD CONSTRAINT "trilhas_responses_question_id_user_id_key" UNIQUE ("question_id", "user_id");



ALTER TABLE ONLY "public"."turing_events"
    ADD CONSTRAINT "turing_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."turing_messages"
    ADD CONSTRAINT "turing_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."turing_participant_state"
    ADD CONSTRAINT "turing_participant_state_pkey" PRIMARY KEY ("participant_id");



ALTER TABLE ONLY "public"."turing_participants"
    ADD CONSTRAINT "turing_participants_event_id_client_user_id_key" UNIQUE ("event_id", "client_user_id");



ALTER TABLE ONLY "public"."turing_participants"
    ADD CONSTRAINT "turing_participants_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."turing_personas"
    ADD CONSTRAINT "turing_personas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."turing_tts_quota"
    ADD CONSTRAINT "turing_tts_quota_pkey" PRIMARY KEY ("window_start");



ALTER TABLE ONLY "public"."nps_surveys"
    ADD CONSTRAINT "uq_nps_consulting_session_user" UNIQUE ("consulting_session_id", "user_id");



ALTER TABLE ONLY "public"."nps_surveys"
    ADD CONSTRAINT "uq_nps_monitoria_user" UNIQUE ("monitoria_id", "user_id");



ALTER TABLE ONLY "public"."nps_questions"
    ADD CONSTRAINT "uq_nps_questions_key_type" UNIQUE ("survey_type", "question_key");



ALTER TABLE ONLY "public"."user_onboarding"
    ADD CONSTRAINT "user_onboarding_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_onboarding"
    ADD CONSTRAINT "user_onboarding_user_id_key" UNIQUE ("user_id");



ALTER TABLE ONLY "public"."whatsapp_instances"
    ADD CONSTRAINT "whatsapp_instances_name_key" UNIQUE ("name");



ALTER TABLE ONLY "public"."whatsapp_instances"
    ADD CONSTRAINT "whatsapp_instances_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "shared"."companies"
    ADD CONSTRAINT "companies_cnpj_key" UNIQUE ("cnpj");



ALTER TABLE ONLY "shared"."companies"
    ADD CONSTRAINT "companies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "shared"."company_entitlements"
    ADD CONSTRAINT "company_entitlements_company_id_product_key" UNIQUE ("company_id", "product");



ALTER TABLE ONLY "shared"."company_entitlements"
    ADD CONSTRAINT "company_entitlements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "shared"."company_members"
    ADD CONSTRAINT "company_members_pkey" PRIMARY KEY ("company_id", "user_id", "product");



ALTER TABLE ONLY "shared"."product_access"
    ADD CONSTRAINT "product_access_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "shared"."product_access"
    ADD CONSTRAINT "product_access_user_id_product_key" UNIQUE ("user_id", "product");



ALTER TABLE ONLY "shared"."product_plans"
    ADD CONSTRAINT "product_plans_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "shared"."product_visibility"
    ADD CONSTRAINT "product_visibility_pkey" PRIMARY KEY ("product_name");



ALTER TABLE ONLY "shared"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "shared"."user_entitlements"
    ADD CONSTRAINT "user_entitlements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "shared"."user_entitlements"
    ADD CONSTRAINT "user_entitlements_user_id_product_key" UNIQUE ("user_id", "product");



ALTER TABLE ONLY "shared"."user_roles"
    ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "shared"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_role_key" UNIQUE ("user_id", "role");



ALTER TABLE ONLY "shared"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_unique" UNIQUE ("user_id");



ALTER TABLE ONLY "shared"."user_roles_v2"
    ADD CONSTRAINT "user_roles_v2_pkey" PRIMARY KEY ("user_id", "product", "role");



CREATE INDEX "activity_submissions_user_day_bloco_key_idx" ON "atlas"."activity_submissions" USING "btree" ("user_id", "day", "bloco_id", "activity_key", "created_at" DESC);



CREATE INDEX "idx_atlas_activity_submissions_user_key_created" ON "atlas"."activity_submissions" USING "btree" ("user_id", "activity_key", "created_at" DESC);



CREATE INDEX "idx_atlas_business_profiles_email" ON "atlas"."business_profiles" USING "btree" ("lower"("email"));



CREATE INDEX "idx_atlas_event_enrollments_event" ON "atlas"."event_enrollments" USING "btree" ("event_id");



CREATE UNIQUE INDEX "uq_atlas_activity_definitions_position" ON "atlas"."activity_definitions" USING "btree" ("day", "bloco_id", "order_in_block");



CREATE UNIQUE INDEX "artifacts_ata_source_meeting_uidx" ON "core"."artifacts" USING "btree" ("source_meeting_id") WHERE (("artifact_type" = 'ata_quinzenal'::"text") AND ("source_meeting_id" IS NOT NULL));



CREATE INDEX "idx_core_artifacts_cycle" ON "core"."artifacts" USING "btree" ("cycle_id");



CREATE INDEX "idx_core_artifacts_fase" ON "core"."artifacts" USING "btree" ("fase");



CREATE INDEX "idx_core_artifacts_pilar" ON "core"."artifacts" USING "btree" ("pilar");



CREATE INDEX "idx_core_artifacts_status" ON "core"."artifacts" USING "btree" ("status");



CREATE INDEX "idx_core_artifacts_type" ON "core"."artifacts" USING "btree" ("artifact_type");



CREATE INDEX "idx_core_booking_tokens_contact" ON "core"."booking_tokens" USING "btree" ("leader_contact_id");



CREATE INDEX "idx_core_booking_tokens_pending" ON "core"."booking_tokens" USING "btree" ("token") WHERE ("consumed_at" IS NULL);



CREATE INDEX "idx_core_consultant_blocked_times_consultant_date" ON "core"."consultant_blocked_times" USING "btree" ("consultant_id", "block_date");



CREATE INDEX "idx_core_cycles_consultant" ON "core"."cycles" USING "btree" ("consultant_user_id");



CREATE INDEX "idx_core_cycles_cs" ON "core"."cycles" USING "btree" ("cs_user_id");



CREATE INDEX "idx_core_cycles_engagement" ON "core"."cycles" USING "btree" ("engagement_id");



CREATE INDEX "idx_core_cycles_status" ON "core"."cycles" USING "btree" ("status");



CREATE INDEX "idx_core_engagements_company" ON "core"."engagements" USING "btree" ("company_id");



CREATE INDEX "idx_core_engagements_cs_user" ON "core"."engagements" USING "btree" ("cs_user_id");



CREATE INDEX "idx_core_engagements_owner" ON "core"."engagements" USING "btree" ("owner_user_id");



CREATE INDEX "idx_core_engagements_status" ON "core"."engagements" USING "btree" ("status");



CREATE INDEX "idx_core_kpi_measurements_cycle" ON "core"."kpi_measurements" USING "btree" ("cycle_id");



CREATE INDEX "idx_core_kpi_measurements_kpi" ON "core"."kpi_measurements" USING "btree" ("cycle_id", "pilar", "kpi_name");



CREATE INDEX "idx_core_kpi_measurements_measured_at" ON "core"."kpi_measurements" USING "btree" ("measured_at" DESC);



CREATE INDEX "idx_core_kpi_measurements_pilar" ON "core"."kpi_measurements" USING "btree" ("pilar");



CREATE INDEX "idx_core_leader_contacts_engagement" ON "core"."leader_contacts" USING "btree" ("engagement_id");



CREATE INDEX "idx_core_leader_contacts_status" ON "core"."leader_contacts" USING "btree" ("status") WHERE ("removed_at" IS NULL);



CREATE INDEX "idx_core_meetings_consultant_date" ON "core"."meetings" USING "btree" ("consultant_user_id", "session_date");



CREATE INDEX "idx_core_meetings_cycle" ON "core"."meetings" USING "btree" ("cycle_id");



CREATE INDEX "idx_core_meetings_engagement" ON "core"."meetings" USING "btree" ("engagement_id");



CREATE INDEX "idx_core_meetings_leader_contact" ON "core"."meetings" USING "btree" ("leader_contact_id") WHERE ("leader_contact_id" IS NOT NULL);



CREATE INDEX "idx_core_meetings_participant" ON "core"."meetings" USING "btree" ("participant_user_id") WHERE ("participant_user_id" IS NOT NULL);



CREATE INDEX "idx_core_nps_cycle" ON "core"."nps_responses" USING "btree" ("cycle_id");



CREATE INDEX "idx_core_onboarding_docs_engagement" ON "core"."onboarding_documents" USING "btree" ("engagement_id");



CREATE INDEX "idx_core_onboarding_docs_engagement_slot" ON "core"."onboarding_documents" USING "btree" ("engagement_id", "slot");



CREATE INDEX "idx_core_onboarding_docs_uploaded_by" ON "core"."onboarding_documents" USING "btree" ("uploaded_by");



CREATE INDEX "idx_core_participants_engagement" ON "core"."engagement_participants" USING "btree" ("engagement_id");



CREATE INDEX "idx_core_participants_pilar_gin" ON "core"."engagement_participants" USING "gin" ("pilar_responsavel");



CREATE INDEX "idx_core_participants_user" ON "core"."engagement_participants" USING "btree" ("user_id");



CREATE INDEX "idx_core_perfil_views_cycle" ON "core"."perfil_ideal_area_views" USING "btree" ("cycle_id");



CREATE INDEX "idx_core_plan_progress_cycle_pilar" ON "core"."plan_action_progress" USING "btree" ("cycle_id", "pilar");



CREATE INDEX "idx_core_plan_progress_status" ON "core"."plan_action_progress" USING "btree" ("status");



CREATE INDEX "idx_core_plan_progress_week" ON "core"."plan_action_progress" USING "btree" ("cycle_id", "pilar", "week_number");



CREATE INDEX "idx_leader_contacts_cargo_gin" ON "core"."leader_contacts" USING "gin" ("cargo");



CREATE INDEX "meetings_transcript_pending_idx" ON "core"."meetings" USING "btree" ("session_date") WHERE (("transcript" IS NULL) AND ("meeting_code" IS NOT NULL) AND ("status" <> 'cancelled'::"text"));



CREATE INDEX "onboarding_documents_analysis_status_idx" ON "core"."onboarding_documents" USING "btree" ("analysis_status") WHERE ("analysis_status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'analyzing'::"text", 'failed'::"text"]));



CREATE INDEX "subcriterio_scores_cycle_pilar_idx" ON "core"."subcriterio_scores" USING "btree" ("cycle_id", "pilar");



CREATE UNIQUE INDEX "uq_core_leader_contacts_engagement_email_active" ON "core"."leader_contacts" USING "btree" ("engagement_id", "lower"("email")) WHERE ("removed_at" IS NULL);



CREATE INDEX "idx_maestro_activity_submissions_business_id" ON "maestro"."activity_submissions" USING "btree" ("business_id") WHERE ("business_id" IS NOT NULL);



CREATE INDEX "idx_maestro_activity_submissions_product_id" ON "maestro"."activity_submissions" USING "btree" ("product_id") WHERE ("product_id" IS NOT NULL);



CREATE INDEX "idx_maestro_activity_submissions_user_key_business" ON "maestro"."activity_submissions" USING "btree" ("user_id", "activity_key", "business_id") WHERE ("business_id" IS NOT NULL);



CREATE INDEX "idx_maestro_activity_submissions_user_key_created" ON "maestro"."activity_submissions" USING "btree" ("user_id", "activity_key", "created_at" DESC);



CREATE INDEX "idx_maestro_activity_submissions_user_key_product" ON "maestro"."activity_submissions" USING "btree" ("user_id", "activity_key", "product_id") WHERE ("product_id" IS NOT NULL);



CREATE INDEX "idx_maestro_business_profiles_email" ON "maestro"."business_profiles" USING "btree" ("lower"("email"));



CREATE UNIQUE INDEX "idx_maestro_businesses_one_primary_per_user" ON "maestro"."businesses" USING "btree" ("user_id") WHERE "is_primary";



CREATE INDEX "idx_maestro_businesses_user_id" ON "maestro"."businesses" USING "btree" ("user_id");



CREATE INDEX "idx_maestro_checkins_user" ON "maestro"."checkins" USING "btree" ("user_id");



CREATE INDEX "idx_maestro_event_enrollments_event" ON "maestro"."event_enrollments" USING "btree" ("event_id");



CREATE INDEX "idx_maestro_gr_analyses_user" ON "maestro"."google_reviews_analyses" USING "btree" ("user_id");



CREATE INDEX "idx_maestro_ig_analyses_user" ON "maestro"."instagram_analyses" USING "btree" ("user_id");



CREATE INDEX "idx_maestro_li_analyses_user" ON "maestro"."linkedin_analyses" USING "btree" ("user_id");



CREATE INDEX "idx_maestro_products_business_id" ON "maestro"."products" USING "btree" ("business_id");



CREATE UNIQUE INDEX "idx_maestro_products_one_primary_per_business" ON "maestro"."products" USING "btree" ("business_id") WHERE "is_primary";



CREATE INDEX "idx_maestro_products_user_id" ON "maestro"."products" USING "btree" ("user_id");



CREATE UNIQUE INDEX "idx_maestro_subscriptions_one_live_per_user" ON "maestro"."subscriptions" USING "btree" ("user_id") WHERE ("status" = ANY (ARRAY['active'::"maestro"."subscription_status", 'past_due'::"maestro"."subscription_status"]));



CREATE INDEX "idx_maestro_subscriptions_plan_id" ON "maestro"."subscriptions" USING "btree" ("plan_id");



CREATE INDEX "idx_maestro_subscriptions_user_id" ON "maestro"."subscriptions" USING "btree" ("user_id");



CREATE INDEX "idx_maestro_tt_analyses_user" ON "maestro"."tiktok_analyses" USING "btree" ("user_id");



CREATE INDEX "idx_maestro_web_analyses_user" ON "maestro"."website_analyses" USING "btree" ("user_id");



CREATE INDEX "idx_match_banners_window" ON "match"."banners" USING "btree" ("starts_at", "ends_at") WHERE "active";



CREATE INDEX "idx_match_deals_closed_at" ON "match"."deals" USING "btree" ("closed_at" DESC);



CREATE INDEX "idx_match_deals_from_closed" ON "match"."deals" USING "btree" ("from_company_id", "closed_at" DESC);



CREATE INDEX "idx_match_deals_to_closed" ON "match"."deals" USING "btree" ("to_company_id", "closed_at" DESC);



CREATE INDEX "idx_match_discounts_active" ON "match"."discounts" USING "btree" ("owner_company_id") WHERE ("is_active" = true);



CREATE INDEX "idx_match_discounts_owner" ON "match"."discounts" USING "btree" ("owner_company_id");



CREATE INDEX "idx_match_dm_messages_thread_created" ON "match"."dm_messages" USING "btree" ("thread_id", "created_at");



CREATE INDEX "idx_match_dm_messages_unread" ON "match"."dm_messages" USING "btree" ("thread_id") WHERE ("read_at" IS NULL);



CREATE INDEX "idx_match_dm_threads_company_a" ON "match"."dm_threads" USING "btree" ("company_a_id");



CREATE INDEX "idx_match_dm_threads_company_b" ON "match"."dm_threads" USING "btree" ("company_b_id");



CREATE INDEX "idx_match_dm_threads_last_message" ON "match"."dm_threads" USING "btree" ("last_message_at" DESC NULLS LAST);



CREATE INDEX "idx_match_featured_company" ON "match"."featured_companies" USING "btree" ("company_id");



CREATE INDEX "idx_match_featured_window" ON "match"."featured_companies" USING "btree" ("starts_at", "ends_at") WHERE "active";



CREATE INDEX "idx_match_interests_deal_status" ON "match"."interests" USING "btree" ("deal_status");



CREATE INDEX "idx_match_interests_listing" ON "match"."interests" USING "btree" ("listing_id") WHERE ("listing_id" IS NOT NULL);



CREATE INDEX "idx_match_notification_templates_lookup" ON "match"."notification_templates" USING "btree" ("key", "channel") WHERE ("enabled" = true);



CREATE INDEX "idx_match_profile_products_category" ON "match"."profile_products" USING "btree" ("category") WHERE ("category" IS NOT NULL);



CREATE INDEX "idx_match_profile_products_status_active" ON "match"."profile_products" USING "btree" ("profile_id") WHERE ("status" = 'active'::"text");



CREATE INDEX "idx_match_profile_views_profile" ON "match"."profile_views" USING "btree" ("profile_id", "viewed_at" DESC);



CREATE INDEX "idx_match_profile_views_viewer" ON "match"."profile_views" USING "btree" ("viewer_user_id", "viewed_at" DESC);



CREATE INDEX "idx_match_profiles_program" ON "match"."profiles" USING "btree" ("program") WHERE ("program" IS NOT NULL);



CREATE INDEX "idx_match_profiles_referred_by" ON "match"."profiles" USING "btree" ("referred_by_user_id") WHERE ("referred_by_user_id" IS NOT NULL);



CREATE INDEX "idx_match_recs_from" ON "match"."company_recommendations" USING "btree" ("from_company_id", "created_at" DESC);



CREATE INDEX "idx_match_recs_to_status" ON "match"."company_recommendations" USING "btree" ("to_company_id", "status", "created_at" DESC);



CREATE INDEX "idx_match_referrals_code" ON "match"."referrals" USING "btree" ("referral_code");



CREATE INDEX "idx_match_referrals_invited_email" ON "match"."referrals" USING "btree" ("invited_email") WHERE ("invited_email" IS NOT NULL);



CREATE INDEX "idx_match_referrals_referrer" ON "match"."referrals" USING "btree" ("referrer_user_id");



CREATE INDEX "idx_match_team_level" ON "match"."team" USING "btree" ("level");



CREATE INDEX "idx_match_vanguard_industries_name_normalized" ON "match"."industries" USING "btree" ("name_normalized");



CREATE INDEX "idx_match_vanguard_interests_from" ON "match"."interests" USING "btree" ("from_company_id");



CREATE INDEX "idx_match_vanguard_interests_recent" ON "match"."interests" USING "btree" ("from_company_id", "created_at" DESC);



CREATE INDEX "idx_match_vanguard_interests_status" ON "match"."interests" USING "btree" ("status");



CREATE INDEX "idx_match_vanguard_interests_to" ON "match"."interests" USING "btree" ("to_company_id");



CREATE INDEX "idx_match_vanguard_interests_unread" ON "match"."interests" USING "btree" ("to_company_id") WHERE ("read_at" IS NULL);



CREATE INDEX "idx_match_vanguard_product_images_product_sort" ON "match"."product_images" USING "btree" ("product_id", "sort_order");



CREATE INDEX "idx_match_vanguard_profile_products_profile_sort" ON "match"."profile_products" USING "btree" ("profile_id", "sort_order");



CREATE INDEX "idx_match_vanguard_profile_tags_tag" ON "match"."profile_tags" USING "btree" ("tag_id");



CREATE INDEX "idx_match_vanguard_profiles_categories" ON "match"."profiles" USING "gin" ("categories");



CREATE INDEX "idx_match_vanguard_profiles_industry" ON "match"."profiles" USING "btree" ("industry_id");



CREATE INDEX "idx_match_vanguard_profiles_published" ON "match"."profiles" USING "btree" ("is_published") WHERE ("is_published" = true);



CREATE INDEX "idx_match_vanguard_tags_name_normalized" ON "match"."tags" USING "btree" ("name_normalized");



CREATE UNIQUE INDEX "uq_match_profiles_referral_code" ON "match"."profiles" USING "btree" ("referral_code") WHERE ("referral_code" IS NOT NULL);



CREATE INDEX "clint_forwarded_deals_retry_idx" ON "public"."clint_forwarded_deals" USING "btree" ("last_attempt_at") WHERE ("outcome" = ANY (ARRAY['pending'::"text", 'failed'::"text"]));



CREATE INDEX "consulting_sessions_transcript_pending_idx" ON "public"."consulting_sessions" USING "btree" ("session_date") WHERE (("transcript_text" IS NULL) AND ("status" <> 'cancelled'::"text") AND ("meeting_code" IS NOT NULL));



CREATE INDEX "email_events_email_id_idx" ON "public"."email_events" USING "btree" ("email_id");



CREATE INDEX "email_events_event_type_idx" ON "public"."email_events" USING "btree" ("event_type");



CREATE INDEX "email_events_received_at_idx" ON "public"."email_events" USING "btree" ("received_at" DESC);



CREATE INDEX "email_events_recipient_idx" ON "public"."email_events" USING "gin" ("recipient");



CREATE UNIQUE INDEX "health_score_events_decay_daily_unique" ON "public"."health_score_events" USING "btree" ("company_id", "source_event") WHERE ("source_table" = 'decay'::"text");



CREATE UNIQUE INDEX "health_score_events_source_unique" ON "public"."health_score_events" USING "btree" ("source_table", "source_id", "source_event") WHERE ("source_id" IS NOT NULL);



CREATE INDEX "idx_bookings_email" ON "public"."event_consultation_bookings" USING "btree" ("client_email");



CREATE INDEX "idx_brand_audit_sessions_company" ON "public"."brand_audit_sessions" USING "btree" ("company_id", "created_at" DESC);



CREATE INDEX "idx_brand_audit_sessions_user" ON "public"."brand_audit_sessions" USING "btree" ("user_id");



CREATE INDEX "idx_chat_ai_suggestions_company" ON "public"."chat_ai_suggestions" USING "btree" ("company_id");



CREATE INDEX "idx_chat_ai_suggestions_trigger" ON "public"."chat_ai_suggestions" USING "btree" ("trigger_message_id");



CREATE INDEX "idx_chat_messages_company_id" ON "public"."chat_messages" USING "btree" ("company_id");



CREATE INDEX "idx_chat_messages_company_product" ON "public"."chat_messages" USING "btree" ("company_id", "product");



CREATE INDEX "idx_chat_messages_created_at" ON "public"."chat_messages" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_chat_messages_product_unread" ON "public"."chat_messages" USING "btree" ("product", "sender_type", "is_read") WHERE ("is_read" = false);



CREATE INDEX "idx_chat_messages_recipient" ON "public"."chat_messages" USING "btree" ("company_id", "sender_type", "is_read");



CREATE UNIQUE INDEX "idx_chat_participants_active" ON "public"."chat_participants" USING "btree" ("company_id", "user_id", "product") WHERE ("left_at" IS NULL);



CREATE INDEX "idx_chat_participants_user_active" ON "public"."chat_participants" USING "btree" ("user_id") WHERE ("left_at" IS NULL);



CREATE INDEX "idx_clint_forwarded_phone_recent" ON "public"."clint_forwarded_deals" USING "btree" ("contact_phone", "sent_at" DESC) WHERE ("contact_phone" IS NOT NULL);



CREATE INDEX "idx_company_notes_company" ON "public"."company_notes" USING "btree" ("company_id");



CREATE INDEX "idx_company_products_company_id" ON "public"."company_products" USING "btree" ("company_id");



CREATE INDEX "idx_company_products_product_id" ON "public"."company_products" USING "btree" ("product_id");



CREATE INDEX "idx_company_tasks_assigned" ON "public"."company_tasks" USING "btree" ("assigned_to");



CREATE INDEX "idx_company_tasks_company" ON "public"."company_tasks" USING "btree" ("company_id");



CREATE INDEX "idx_company_tasks_status" ON "public"."company_tasks" USING "btree" ("status");



CREATE INDEX "idx_company_team_members_company" ON "public"."company_team_members" USING "btree" ("company_id");



CREATE INDEX "idx_company_team_members_user" ON "public"."company_team_members" USING "btree" ("user_id");



CREATE INDEX "idx_company_timeline_company" ON "public"."company_timeline_events" USING "btree" ("company_id");



CREATE INDEX "idx_company_timeline_created" ON "public"."company_timeline_events" USING "btree" ("created_at" DESC);



CREATE INDEX "idx_company_timeline_type" ON "public"."company_timeline_events" USING "btree" ("event_type");



CREATE INDEX "idx_consultant_availability_consultant" ON "public"."consultant_availability" USING "btree" ("consultant_id");



CREATE INDEX "idx_consultant_blocked_times_consultant_date" ON "public"."consultant_blocked_times" USING "btree" ("consultant_id", "block_date");



CREATE INDEX "idx_consultant_blocked_times_date" ON "public"."consultant_blocked_times" USING "btree" ("block_date");



CREATE INDEX "idx_consultant_blocks_consultant" ON "public"."consultant_blocks" USING "btree" ("consultant_id");



CREATE INDEX "idx_consultant_holiday_overrides_consultant_date" ON "public"."consultant_holiday_overrides" USING "btree" ("consultant_id", "override_date");



CREATE INDEX "idx_consultant_holiday_overrides_date" ON "public"."consultant_holiday_overrides" USING "btree" ("override_date");



CREATE INDEX "idx_consultant_slots_consultant_date" ON "public"."consultant_slots" USING "btree" ("consultant_id", "slot_date");



CREATE INDEX "idx_consulting_sessions_company" ON "public"."consulting_sessions" USING "btree" ("company_id");



CREATE INDEX "idx_consulting_sessions_consultant_id" ON "public"."consulting_sessions" USING "btree" ("consultant_id");



CREATE INDEX "idx_consulting_sessions_date" ON "public"."consulting_sessions" USING "btree" ("session_date");



CREATE INDEX "idx_cs_cronograma_attendees_consultant" ON "public"."cs_cronograma_event_attendees" USING "btree" ("consultant_id");



CREATE INDEX "idx_cs_cronograma_attendees_event" ON "public"."cs_cronograma_event_attendees" USING "btree" ("event_id");



CREATE INDEX "idx_cs_cronograma_events_date" ON "public"."cs_cronograma_events" USING "btree" ("event_date");



CREATE INDEX "idx_cs_cronograma_events_owner_date" ON "public"."cs_cronograma_events" USING "btree" ("owner_id", "event_date");



CREATE INDEX "idx_cs_cronograma_events_team_date" ON "public"."cs_cronograma_events" USING "btree" ("team", "event_date");



CREATE INDEX "idx_health_score_events_active" ON "public"."health_score_events" USING "btree" ("company_id") WHERE ("reversed_at" IS NULL);



CREATE INDEX "idx_health_score_events_company_created" ON "public"."health_score_events" USING "btree" ("company_id", "created_at" DESC);



CREATE INDEX "idx_monitoria_presencas_monitoria" ON "public"."monitoria_presencas" USING "btree" ("monitoria_id");



CREATE INDEX "idx_monitoria_presencas_user" ON "public"."monitoria_presencas" USING "btree" ("user_id");



CREATE INDEX "idx_monitorias_active" ON "public"."monitorias" USING "btree" ("is_active");



CREATE INDEX "idx_monitorias_data" ON "public"."monitorias" USING "btree" ("data");



CREATE INDEX "idx_monitorias_material_released" ON "public"."monitorias" USING "btree" ("material_released") WHERE ("material_released" = true);



CREATE INDEX "idx_nps_surveys_consulting_session" ON "public"."nps_surveys" USING "btree" ("consulting_session_id") WHERE ("consulting_session_id" IS NOT NULL);



CREATE INDEX "idx_nps_surveys_monitoria" ON "public"."nps_surveys" USING "btree" ("monitoria_id") WHERE ("monitoria_id" IS NOT NULL);



CREATE INDEX "idx_report_diffs_company" ON "public"."report_diffs" USING "btree" ("company_id");



CREATE INDEX "idx_report_diffs_session" ON "public"."report_diffs" USING "btree" ("session_id");



CREATE INDEX "idx_report_diffs_type" ON "public"."report_diffs" USING "btree" ("report_type");



CREATE INDEX "idx_sessions_consultant_date" ON "public"."consulting_sessions" USING "btree" ("consultant_id", "session_date");



CREATE INDEX "idx_sessions_pending_artifacts" ON "public"."consulting_sessions" USING "btree" ("recording_status") WHERE ("recording_status" = ANY (ARRAY['pending'::"text", 'processing'::"text"]));



CREATE INDEX "idx_trilha_aula_comments_aula" ON "public"."trilha_aula_comments" USING "btree" ("aula_id");



CREATE INDEX "idx_trilha_aula_likes_aula" ON "public"."trilha_aula_likes" USING "btree" ("aula_id");



CREATE INDEX "idx_trilha_aula_video_progress_user" ON "public"."trilha_aula_video_progress" USING "btree" ("user_id");



CREATE INDEX "idx_trilha_aulas_module" ON "public"."trilha_aulas" USING "btree" ("module_id");



CREATE INDEX "idx_trilha_aulas_panda_video_id" ON "public"."trilha_aulas" USING "btree" ("panda_video_id") WHERE ("panda_video_id" IS NOT NULL);



CREATE INDEX "idx_trilha_modulos_alpaclass_content" ON "public"."trilha_modulos" USING "btree" ("alpaclass_content_id") WHERE ("alpaclass_content_id" IS NOT NULL);



CREATE INDEX "idx_trilha_modulos_panda_folder" ON "public"."trilha_modulos" USING "btree" ("panda_folder_id") WHERE ("panda_folder_id" IS NOT NULL);



CREATE INDEX "idx_trilhas_questions_aula" ON "public"."trilhas_questions" USING "btree" ("aula_id");



CREATE INDEX "idx_trilhas_responses_question" ON "public"."trilhas_responses" USING "btree" ("question_id");



CREATE INDEX "idx_trilhas_responses_user" ON "public"."trilhas_responses" USING "btree" ("user_id");



CREATE INDEX "idx_turing_events_status" ON "public"."turing_events" USING "btree" ("status");



CREATE INDEX "idx_turing_messages_participant_created" ON "public"."turing_messages" USING "btree" ("participant_id", "created_at" DESC);



CREATE INDEX "idx_turing_participants_client" ON "public"."turing_participants" USING "btree" ("client_user_id");



CREATE INDEX "idx_turing_participants_event" ON "public"."turing_participants" USING "btree" ("event_id");



CREATE INDEX "idx_turing_participants_lucky" ON "public"."turing_participants" USING "btree" ("event_id") WHERE ("is_lucky" = true);



CREATE INDEX "idx_turing_participants_routed_human" ON "public"."turing_participants" USING "btree" ("routed_human_user_id") WHERE ("routed_human_user_id" IS NOT NULL);



CREATE INDEX "idx_turing_personas_event" ON "public"."turing_personas" USING "btree" ("event_id");



CREATE INDEX "idx_turing_personas_human_user" ON "public"."turing_personas" USING "btree" ("human_user_id") WHERE ("human_user_id" IS NOT NULL);



CREATE INDEX "nps_surveys_consultant_idx" ON "public"."nps_surveys" USING "btree" ("consultant_id");



CREATE UNIQUE INDEX "uq_trilha_aulas_alpaclass_lesson" ON "public"."trilha_aulas" USING "btree" ("alpaclass_lesson_id") WHERE ("alpaclass_lesson_id" IS NOT NULL);



CREATE UNIQUE INDEX "uq_trilha_aulas_module_panda_video" ON "public"."trilha_aulas" USING "btree" ("module_id", "panda_video_id") WHERE ("panda_video_id" IS NOT NULL);



CREATE UNIQUE INDEX "uq_trilha_modulos_alpaclass_module" ON "public"."trilha_modulos" USING "btree" ("alpaclass_module_id") WHERE ("alpaclass_module_id" IS NOT NULL);



CREATE INDEX "company_entitlements_active_idx" ON "shared"."company_entitlements" USING "btree" ("company_id", "product") WHERE ("status" = 'active'::"text");



CREATE INDEX "company_members_user_product_idx" ON "shared"."company_members" USING "btree" ("user_id", "product");



CREATE INDEX "user_entitlements_active_idx" ON "shared"."user_entitlements" USING "btree" ("user_id", "product", "status") WHERE ("status" = 'active'::"text");



CREATE INDEX "user_roles_v2_user_product_idx" ON "shared"."user_roles_v2" USING "btree" ("user_id", "product");



CREATE OR REPLACE TRIGGER "trg_atlas_business_profiles_touch_updated_at" BEFORE UPDATE ON "atlas"."business_profiles" FOR EACH ROW EXECUTE FUNCTION "atlas"."business_profiles_touch_updated_at"();



CREATE OR REPLACE TRIGGER "trg_revoke_users_on_event_delete" BEFORE DELETE ON "atlas"."enrollment_events" FOR EACH ROW EXECUTE FUNCTION "atlas"."revoke_users_on_event_delete"();



CREATE OR REPLACE TRIGGER "advance_from_artifact" AFTER INSERT OR UPDATE OF "status" ON "core"."artifacts" FOR EACH ROW EXECUTE FUNCTION "core"."trg_advance_from_artifact"();



CREATE OR REPLACE TRIGGER "advance_from_cycle_flag" AFTER UPDATE OF "lideres_skipped" ON "core"."cycles" FOR EACH ROW EXECUTE FUNCTION "core"."trg_advance_from_cycle_flag"();



CREATE OR REPLACE TRIGGER "advance_from_doc" AFTER INSERT ON "core"."onboarding_documents" FOR EACH ROW EXECUTE FUNCTION "core"."trg_advance_from_doc"();



CREATE OR REPLACE TRIGGER "advance_from_leader" AFTER INSERT ON "core"."leader_contacts" FOR EACH ROW EXECUTE FUNCTION "core"."trg_advance_from_leader"();



CREATE OR REPLACE TRIGGER "advance_from_meeting" AFTER INSERT OR UPDATE OF "status" ON "core"."meetings" FOR EACH ROW EXECUTE FUNCTION "core"."trg_advance_from_meeting"();



CREATE OR REPLACE TRIGGER "dw_core_engagements_to_entitlements" AFTER INSERT OR DELETE ON "core"."engagements" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_core_engagements_to_entitlements"();



CREATE OR REPLACE TRIGGER "dw_engagement_participants_to_members" AFTER INSERT OR DELETE OR UPDATE ON "core"."engagement_participants" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_engagement_participants_to_members"();



CREATE OR REPLACE TRIGGER "set_updated_at_core_artifacts" BEFORE UPDATE ON "core"."artifacts" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_core_cycles" BEFORE UPDATE ON "core"."cycles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_core_engagements" BEFORE UPDATE ON "core"."engagements" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_core_kpi_measurements" BEFORE UPDATE ON "core"."kpi_measurements" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_core_leader_contacts" BEFORE UPDATE ON "core"."leader_contacts" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_core_onboarding_docs" BEFORE UPDATE ON "core"."onboarding_documents" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_core_participants" BEFORE UPDATE ON "core"."engagement_participants" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_core_plan_progress" BEFORE UPDATE ON "core"."plan_action_progress" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_engagement_cs_chat_participants" AFTER INSERT OR UPDATE OF "cs_user_id" ON "core"."engagements" FOR EACH ROW EXECUTE FUNCTION "public"."ensure_cs_in_chat_participants"();



CREATE OR REPLACE TRIGGER "dw_event_enrollments_to_entitlements" AFTER INSERT OR DELETE ON "maestro"."event_enrollments" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_event_enrollments_to_entitlements"();



CREATE OR REPLACE TRIGGER "dw_maestro_subscriptions_to_entitlements" AFTER INSERT OR DELETE OR UPDATE ON "maestro"."subscriptions" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_maestro_subscriptions_to_entitlements"();



CREATE OR REPLACE TRIGGER "dw_maestro_user_roles_to_v2" AFTER INSERT OR DELETE OR UPDATE ON "maestro"."user_roles" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_maestro_user_roles_to_v2"();



CREATE OR REPLACE TRIGGER "dw_paid_subscriptions_to_entitlements" AFTER INSERT OR DELETE ON "maestro"."paid_subscriptions" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_paid_subscriptions_to_entitlements"();



CREATE OR REPLACE TRIGGER "trg_activity_definitions_touch_updated_at" BEFORE UPDATE ON "maestro"."activity_definitions" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_touch_updated_at"();



CREATE OR REPLACE TRIGGER "trg_business_profiles_touch_updated_at" BEFORE UPDATE ON "maestro"."business_profiles" FOR EACH ROW EXECUTE FUNCTION "maestro"."business_profiles_touch_updated_at"();



CREATE OR REPLACE TRIGGER "trg_businesses_touch_updated_at" BEFORE UPDATE ON "maestro"."businesses" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_touch_updated_at"();



CREATE OR REPLACE TRIGGER "trg_enforce_business_limit" BEFORE INSERT ON "maestro"."businesses" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_enforce_business_limit"();



CREATE OR REPLACE TRIGGER "trg_enforce_product_limit" BEFORE INSERT ON "maestro"."products" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_enforce_product_limit"();



CREATE CONSTRAINT TRIGGER "trg_event_xor_paid" AFTER INSERT OR UPDATE OF "user_id" ON "maestro"."event_enrollments" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "maestro"."check_user_single_cohort"();



CREATE CONSTRAINT TRIGGER "trg_paid_xor_event" AFTER INSERT OR UPDATE OF "user_id" ON "maestro"."paid_subscriptions" DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION "maestro"."check_user_single_cohort"();



CREATE OR REPLACE TRIGGER "trg_plans_touch_updated_at" BEFORE UPDATE ON "maestro"."plans" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_touch_updated_at"();



CREATE OR REPLACE TRIGGER "trg_products_sync_user_id" BEFORE INSERT OR UPDATE OF "business_id" ON "maestro"."products" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_products_sync_user_id"();



CREATE OR REPLACE TRIGGER "trg_products_touch_updated_at" BEFORE UPDATE ON "maestro"."products" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_touch_updated_at"();



CREATE OR REPLACE TRIGGER "trg_revoke_users_on_event_delete" BEFORE DELETE ON "maestro"."enrollment_events" FOR EACH ROW EXECUTE FUNCTION "maestro"."revoke_users_on_event_delete"();



COMMENT ON TRIGGER "trg_revoke_users_on_event_delete" ON "maestro"."enrollment_events" IS 'Revokes Maestro access for every user enrolled via the event before the FK CASCADE clears event_enrollments. Without this, deleting an event silently strips the cohort link but leaves the user logged in with full access.';



CREATE OR REPLACE TRIGGER "trg_set_first_business_primary" BEFORE INSERT ON "maestro"."businesses" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_set_first_business_primary"();



CREATE OR REPLACE TRIGGER "trg_set_first_product_primary" BEFORE INSERT ON "maestro"."products" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_set_first_product_primary"();



CREATE OR REPLACE TRIGGER "trg_subscriptions_touch_updated_at" BEFORE UPDATE ON "maestro"."subscriptions" FOR EACH ROW EXECUTE FUNCTION "maestro"."tg_touch_updated_at"();



CREATE OR REPLACE TRIGGER "detect_mutual_match_after_insert" AFTER INSERT ON "match"."interests" FOR EACH ROW EXECUTE FUNCTION "match"."detect_mutual_match"();



CREATE OR REPLACE TRIGGER "revert_mutual_on_cancel_trg" AFTER DELETE ON "match"."interests" FOR EACH ROW EXECUTE FUNCTION "match"."revert_mutual_on_cancel"();



CREATE OR REPLACE TRIGGER "set_match_vanguard_profile_products_updated_at" BEFORE UPDATE ON "match"."profile_products" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_match_discounts" BEFORE UPDATE ON "match"."discounts" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_match_vanguard_profiles" BEFORE UPDATE ON "match"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_bump_dm_thread_last_message" AFTER INSERT ON "match"."dm_messages" FOR EACH ROW EXECUTE FUNCTION "match"."bump_dm_thread_last_message"();



CREATE OR REPLACE TRIGGER "trg_enforce_tags_limit" BEFORE INSERT ON "match"."profile_tags" FOR EACH ROW EXECUTE FUNCTION "match"."enforce_tags_limit"();



CREATE OR REPLACE TRIGGER "trg_match_banners_updated" BEFORE UPDATE ON "match"."banners" FOR EACH ROW EXECUTE FUNCTION "match"."touch_banners_updated"();



CREATE OR REPLACE TRIGGER "trg_match_branding_touch" BEFORE UPDATE ON "match"."branding" FOR EACH ROW EXECUTE FUNCTION "match"."touch_branding_updated"();



CREATE OR REPLACE TRIGGER "trg_match_featured_updated" BEFORE UPDATE ON "match"."featured_companies" FOR EACH ROW EXECUTE FUNCTION "match"."touch_featured_updated"();



CREATE OR REPLACE TRIGGER "trg_set_referral_code" BEFORE INSERT ON "match"."profiles" FOR EACH ROW EXECUTE FUNCTION "match"."set_referral_code"();



CREATE OR REPLACE TRIGGER "trg_touch_notification_template" BEFORE UPDATE ON "match"."notification_templates" FOR EACH ROW EXECUTE FUNCTION "match"."touch_notification_template_updated_at"();



CREATE OR REPLACE TRIGGER "dw_company_team_members_to_members" AFTER INSERT OR DELETE OR UPDATE ON "public"."company_team_members" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_company_team_members_to_members"();



CREATE OR REPLACE TRIGGER "link_orphan_profile_on_contact" AFTER INSERT OR UPDATE OF "email", "company_id" ON "public"."company_contacts" FOR EACH ROW EXECUTE FUNCTION "public"."link_orphan_profile_to_company"();



CREATE OR REPLACE TRIGGER "set_updated_at_clint_sync_state" BEFORE UPDATE ON "public"."clint_sync_state" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "set_updated_at_whatsapp_instances" BEFORE UPDATE ON "public"."whatsapp_instances" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_aula_completed_to_health_event" AFTER INSERT ON "public"."trilha_aula_completions" FOR EACH ROW EXECUTE FUNCTION "public"."aula_completed_to_health_event"();



CREATE OR REPLACE TRIGGER "trg_auto_task_devolutiva_published" AFTER UPDATE ON "public"."consulting_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."fn_auto_task_devolutiva_published"();



CREATE OR REPLACE TRIGGER "trg_chat_message_record_first_staff_response" AFTER INSERT ON "public"."chat_messages" FOR EACH ROW EXECUTE FUNCTION "public"."chat_message_record_first_staff_response"();



CREATE OR REPLACE TRIGGER "trg_chat_message_set_read_at" BEFORE UPDATE OF "is_read" ON "public"."chat_messages" FOR EACH ROW EXECUTE FUNCTION "public"."chat_message_set_read_at"();



CREATE OR REPLACE TRIGGER "trg_check_monitoria_spacing" BEFORE INSERT OR UPDATE OF "data" ON "public"."monitorias" FOR EACH ROW EXECUTE FUNCTION "public"."check_monitoria_spacing"();



CREATE OR REPLACE TRIGGER "trg_health_score_events_after_change" AFTER INSERT OR DELETE OR UPDATE ON "public"."health_score_events" FOR EACH ROW EXECUTE FUNCTION "public"."health_score_events_after_change"();



CREATE OR REPLACE TRIGGER "trg_planning_progress_to_health_event" AFTER INSERT OR UPDATE OF "planning_progress" ON "public"."consulting_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."planning_progress_to_health_event"();



CREATE OR REPLACE TRIGGER "trg_set_monitoria_active" BEFORE INSERT OR UPDATE OF "data" ON "public"."monitorias" FOR EACH ROW EXECUTE FUNCTION "public"."set_monitoria_active"();



CREATE OR REPLACE TRIGGER "trg_set_recording_pending" BEFORE UPDATE ON "public"."consulting_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."set_recording_pending_on_complete"();



CREATE OR REPLACE TRIGGER "trg_team_member_chat_participants" AFTER INSERT OR DELETE OR UPDATE ON "public"."company_team_members" FOR EACH ROW EXECUTE FUNCTION "public"."sync_team_member_to_chat_participant"();



CREATE OR REPLACE TRIGGER "trg_trilha_response_to_health_event" AFTER INSERT OR UPDATE ON "public"."trilhas_responses" FOR EACH ROW EXECUTE FUNCTION "public"."trilha_response_to_health_event"();



CREATE OR REPLACE TRIGGER "trg_turing_events_updated_at" BEFORE UPDATE ON "public"."turing_events" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_turing_personas_updated_at" BEFORE UPDATE ON "public"."turing_personas" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "trg_turing_pulse_persona_audio" AFTER INSERT ON "public"."turing_messages" FOR EACH ROW EXECUTE FUNCTION "public"."turing_pulse_persona_audio"();



CREATE OR REPLACE TRIGGER "trg_video_progress_to_health_event" AFTER INSERT OR UPDATE ON "public"."trilha_aula_video_progress" FOR EACH ROW EXECUTE FUNCTION "public"."video_progress_to_health_event"();



CREATE OR REPLACE TRIGGER "update_blocks_updated_at" BEFORE UPDATE ON "public"."diagnostic_blocks" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_brand_audit_sessions_updated_at" BEFORE UPDATE ON "public"."brand_audit_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_company_contacts_updated_at" BEFORE UPDATE ON "public"."company_contacts" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_company_notes_updated_at" BEFORE UPDATE ON "public"."company_notes" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_company_tasks_updated_at" BEFORE UPDATE ON "public"."company_tasks" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_company_team_members_updated_at" BEFORE UPDATE ON "public"."company_team_members" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_consultant_blocked_times_updated_at" BEFORE UPDATE ON "public"."consultant_blocked_times" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_consulting_sessions_updated_at" BEFORE UPDATE ON "public"."consulting_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_cs_cronograma_events_updated_at" BEFORE UPDATE ON "public"."cs_cronograma_events" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_diagnostic_sessions_updated_at" BEFORE UPDATE ON "public"."diagnostic_sessions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_diagnostics_updated_at" BEFORE UPDATE ON "public"."diagnostic_templates" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_monitorias_updated_at" BEFORE UPDATE ON "public"."monitorias" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_questions_updated_at" BEFORE UPDATE ON "public"."diagnostic_questions" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_staff_profiles_updated_at" BEFORE UPDATE ON "public"."staff_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_user_onboarding_updated_at" BEFORE UPDATE ON "public"."user_onboarding" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "dw_companies_to_entitlements" AFTER INSERT OR DELETE OR UPDATE OF "is_active" ON "shared"."companies" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_companies_to_entitlements"();



CREATE OR REPLACE TRIGGER "dw_product_access_to_entitlements" AFTER INSERT OR DELETE OR UPDATE ON "shared"."product_access" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_product_access_to_entitlements"();



CREATE OR REPLACE TRIGGER "dw_profile_company_id_to_members" AFTER INSERT OR DELETE OR UPDATE OF "company_id" ON "shared"."profiles" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_profile_company_id_to_members"();



CREATE OR REPLACE TRIGGER "dw_user_roles_to_v2" AFTER INSERT OR DELETE OR UPDATE ON "shared"."user_roles" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_shared_user_roles_to_v2"();



CREATE OR REPLACE TRIGGER "dw_v2_to_maestro_user_roles" AFTER INSERT ON "shared"."user_roles_v2" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_v2_to_maestro_user_roles"();



CREATE OR REPLACE TRIGGER "dw_v2_to_shared_user_roles" AFTER INSERT ON "shared"."user_roles_v2" FOR EACH ROW EXECUTE FUNCTION "shared"."dw_v2_to_shared_user_roles"();



CREATE OR REPLACE TRIGGER "on_staff_role_assigned" AFTER INSERT ON "shared"."user_roles" FOR EACH ROW EXECUTE FUNCTION "public"."handle_staff_role_assigned"();



CREATE OR REPLACE TRIGGER "on_v2_staff_role_assigned" AFTER INSERT ON "shared"."user_roles_v2" FOR EACH ROW EXECUTE FUNCTION "public"."handle_v2_staff_role_assigned"();



CREATE OR REPLACE TRIGGER "trg_auto_task_client_registered" AFTER INSERT ON "shared"."companies" FOR EACH ROW EXECUTE FUNCTION "public"."fn_auto_task_client_registered"();



CREATE OR REPLACE TRIGGER "trg_log_journey_status_change" AFTER UPDATE ON "shared"."companies" FOR EACH ROW EXECUTE FUNCTION "public"."log_journey_status_change"();



CREATE OR REPLACE TRIGGER "trg_match_access_admin_only_ce" BEFORE INSERT OR DELETE OR UPDATE ON "shared"."company_entitlements" FOR EACH ROW EXECUTE FUNCTION "shared"."enforce_match_access_admin_only_ce"();



CREATE OR REPLACE TRIGGER "trg_match_access_admin_only_pa" BEFORE INSERT OR DELETE OR UPDATE ON "shared"."product_access" FOR EACH ROW EXECUTE FUNCTION "shared"."enforce_match_access_admin_only_pa"();



CREATE OR REPLACE TRIGGER "trg_match_access_admin_only_ue" BEFORE INSERT OR DELETE OR UPDATE ON "shared"."user_entitlements" FOR EACH ROW EXECUTE FUNCTION "shared"."enforce_match_access_admin_only_ue"();



CREATE OR REPLACE TRIGGER "trg_product_visibility_updated" BEFORE UPDATE ON "shared"."product_visibility" FOR EACH ROW EXECUTE FUNCTION "shared"."touch_product_visibility_updated"();



CREATE OR REPLACE TRIGGER "trg_sync_vanguard_access_with_company" AFTER UPDATE OF "is_active" ON "shared"."companies" FOR EACH ROW EXECUTE FUNCTION "public"."tg_sync_vanguard_access_with_company"();



CREATE OR REPLACE TRIGGER "update_companies_updated_at" BEFORE UPDATE ON "shared"."companies" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



CREATE OR REPLACE TRIGGER "update_profiles_updated_at" BEFORE UPDATE ON "shared"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."update_updated_at_column"();



ALTER TABLE ONLY "atlas"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_activity_key_fkey" FOREIGN KEY ("activity_key") REFERENCES "atlas"."activity_definitions"("activity_key") ON UPDATE CASCADE;



ALTER TABLE ONLY "atlas"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "atlas"."business_profiles"
    ADD CONSTRAINT "business_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "atlas"."enrollment_events"
    ADD CONSTRAINT "enrollment_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "atlas"."event_enrollments"
    ADD CONSTRAINT "event_enrollments_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "atlas"."enrollment_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "atlas"."event_enrollments"
    ADD CONSTRAINT "event_enrollments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "atlas"."program_state"
    ADD CONSTRAINT "program_state_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "atlas"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."artifacts"
    ADD CONSTRAINT "artifacts_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."artifacts"
    ADD CONSTRAINT "artifacts_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."artifacts"
    ADD CONSTRAINT "artifacts_signed_by_fkey" FOREIGN KEY ("signed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."artifacts"
    ADD CONSTRAINT "artifacts_source_meeting_id_fkey" FOREIGN KEY ("source_meeting_id") REFERENCES "core"."meetings"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "core"."booking_tokens"
    ADD CONSTRAINT "booking_tokens_consumed_meeting_id_fkey" FOREIGN KEY ("consumed_meeting_id") REFERENCES "core"."meetings"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "core"."booking_tokens"
    ADD CONSTRAINT "booking_tokens_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."booking_tokens"
    ADD CONSTRAINT "booking_tokens_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "core"."engagements"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."booking_tokens"
    ADD CONSTRAINT "booking_tokens_host_user_id_fkey" FOREIGN KEY ("host_user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "core"."booking_tokens"
    ADD CONSTRAINT "booking_tokens_leader_contact_id_fkey" FOREIGN KEY ("leader_contact_id") REFERENCES "core"."leader_contacts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."cs_pool"
    ADD CONSTRAINT "cs_pool_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."cycles"
    ADD CONSTRAINT "cycles_consultant_user_id_fkey" FOREIGN KEY ("consultant_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."cycles"
    ADD CONSTRAINT "cycles_cs_user_id_fkey" FOREIGN KEY ("cs_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."cycles"
    ADD CONSTRAINT "cycles_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "core"."engagements"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."engagement_participants"
    ADD CONSTRAINT "engagement_participants_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "core"."engagements"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."engagement_participants"
    ADD CONSTRAINT "engagement_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."engagements"
    ADD CONSTRAINT "engagements_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."engagements"
    ADD CONSTRAINT "engagements_cs_user_id_fkey" FOREIGN KEY ("cs_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."engagements"
    ADD CONSTRAINT "engagements_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."kpi_measurements"
    ADD CONSTRAINT "kpi_measurements_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."kpi_measurements"
    ADD CONSTRAINT "kpi_measurements_measured_by_fkey" FOREIGN KEY ("measured_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."leader_contacts"
    ADD CONSTRAINT "leader_contacts_added_by_fkey" FOREIGN KEY ("added_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."leader_contacts"
    ADD CONSTRAINT "leader_contacts_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "core"."engagements"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."leader_contacts"
    ADD CONSTRAINT "leader_contacts_promoted_participant_id_fkey" FOREIGN KEY ("promoted_participant_id") REFERENCES "core"."engagement_participants"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "core"."matriz_decisao"
    ADD CONSTRAINT "matriz_decisao_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."meetings"
    ADD CONSTRAINT "meetings_consultant_user_id_fkey" FOREIGN KEY ("consultant_user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "core"."meetings"
    ADD CONSTRAINT "meetings_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."meetings"
    ADD CONSTRAINT "meetings_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "core"."engagements"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."meetings"
    ADD CONSTRAINT "meetings_leader_contact_id_fkey" FOREIGN KEY ("leader_contact_id") REFERENCES "core"."leader_contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "core"."meetings"
    ADD CONSTRAINT "meetings_participant_user_id_fkey" FOREIGN KEY ("participant_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "core"."meetings"
    ADD CONSTRAINT "meetings_scheduled_by_fkey" FOREIGN KEY ("scheduled_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."nps_responses"
    ADD CONSTRAINT "nps_responses_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."nps_responses"
    ADD CONSTRAINT "nps_responses_respondent_user_id_fkey" FOREIGN KEY ("respondent_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."onboarding_documents"
    ADD CONSTRAINT "onboarding_documents_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."onboarding_documents"
    ADD CONSTRAINT "onboarding_documents_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "core"."onboarding_documents"
    ADD CONSTRAINT "onboarding_documents_engagement_id_fkey" FOREIGN KEY ("engagement_id") REFERENCES "core"."engagements"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."onboarding_documents"
    ADD CONSTRAINT "onboarding_documents_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "core"."perfil_ideal_area_views"
    ADD CONSTRAINT "perfil_ideal_area_views_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."perfil_ideal_area_views"
    ADD CONSTRAINT "perfil_ideal_area_views_viewer_user_id_fkey" FOREIGN KEY ("viewer_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."plan_action_progress"
    ADD CONSTRAINT "plan_action_progress_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."subcriterio_scores"
    ADD CONSTRAINT "subcriterio_scores_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "core"."subcriterio_scores"
    ADD CONSTRAINT "subcriterio_scores_respondent_id_fkey" FOREIGN KEY ("respondent_id") REFERENCES "core"."leader_contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "leads"."mini_quiz_profile"
    ADD CONSTRAINT "lead_profile_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"."leads"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "leads"."mini_quiz_progress"
    ADD CONSTRAINT "progress_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"."leads"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "leads"."mini_quiz_submissions"
    ADD CONSTRAINT "submissions_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"."leads"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "maestro"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "maestro"."businesses"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "maestro"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "maestro"."products"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "maestro"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."business_profiles"
    ADD CONSTRAINT "attendee_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."businesses"
    ADD CONSTRAINT "businesses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "maestro"."paid_subscriptions"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."checkins"
    ADD CONSTRAINT "checkins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."enrollment_events"
    ADD CONSTRAINT "enrollment_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "maestro"."event_enrollments"
    ADD CONSTRAINT "event_enrollments_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "maestro"."enrollment_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."event_enrollments"
    ADD CONSTRAINT "event_enrollments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."google_reviews_analyses"
    ADD CONSTRAINT "google_reviews_analyses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."instagram_analyses"
    ADD CONSTRAINT "instagram_analyses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."linkedin_analyses"
    ADD CONSTRAINT "linkedin_analyses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."paid_subscriptions"
    ADD CONSTRAINT "paid_subscriptions_granted_by_fkey" FOREIGN KEY ("granted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "maestro"."paid_subscriptions"
    ADD CONSTRAINT "paid_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."products"
    ADD CONSTRAINT "products_business_id_fkey" FOREIGN KEY ("business_id") REFERENCES "maestro"."businesses"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."products"
    ADD CONSTRAINT "products_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "maestro"."paid_subscriptions"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."profiles"
    ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."program_state"
    ADD CONSTRAINT "program_state_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "maestro"."subscriptions"
    ADD CONSTRAINT "subscriptions_granted_by_fkey" FOREIGN KEY ("granted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "maestro"."subscriptions"
    ADD CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "maestro"."plans"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "maestro"."subscriptions"
    ADD CONSTRAINT "subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "maestro"."paid_subscriptions"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."tiktok_analyses"
    ADD CONSTRAINT "tiktok_analyses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "maestro"."website_analyses"
    ADD CONSTRAINT "website_analyses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."banners"
    ADD CONSTRAINT "banners_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."branding"
    ADD CONSTRAINT "branding_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."company_recommendations"
    ADD CONSTRAINT "company_recommendations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."company_recommendations"
    ADD CONSTRAINT "company_recommendations_from_company_id_fkey" FOREIGN KEY ("from_company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."company_recommendations"
    ADD CONSTRAINT "company_recommendations_to_company_id_fkey" FOREIGN KEY ("to_company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."deals"
    ADD CONSTRAINT "deals_confirmed_by_fkey" FOREIGN KEY ("confirmed_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."deals"
    ADD CONSTRAINT "deals_from_company_id_fkey" FOREIGN KEY ("from_company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."deals"
    ADD CONSTRAINT "deals_interest_id_fkey" FOREIGN KEY ("interest_id") REFERENCES "match"."interests"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."deals"
    ADD CONSTRAINT "deals_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "match"."profile_products"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."deals"
    ADD CONSTRAINT "deals_to_company_id_fkey" FOREIGN KEY ("to_company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."discounts"
    ADD CONSTRAINT "discounts_owner_company_id_fkey" FOREIGN KEY ("owner_company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."dm_messages"
    ADD CONSTRAINT "dm_messages_sender_company_id_fkey" FOREIGN KEY ("sender_company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."dm_messages"
    ADD CONSTRAINT "dm_messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."dm_messages"
    ADD CONSTRAINT "dm_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "match"."dm_threads"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."dm_threads"
    ADD CONSTRAINT "dm_threads_company_a_id_fkey" FOREIGN KEY ("company_a_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."dm_threads"
    ADD CONSTRAINT "dm_threads_company_b_id_fkey" FOREIGN KEY ("company_b_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."featured_companies"
    ADD CONSTRAINT "featured_companies_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."featured_companies"
    ADD CONSTRAINT "featured_companies_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."interests"
    ADD CONSTRAINT "interests_deal_updated_by_fkey" FOREIGN KEY ("deal_updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."interests"
    ADD CONSTRAINT "interests_listing_id_fkey" FOREIGN KEY ("listing_id") REFERENCES "match"."profile_products"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."industries"
    ADD CONSTRAINT "match_vanguard_industries_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."interests"
    ADD CONSTRAINT "match_vanguard_interests_from_company_id_fkey" FOREIGN KEY ("from_company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."interests"
    ADD CONSTRAINT "match_vanguard_interests_from_user_id_fkey" FOREIGN KEY ("from_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."interests"
    ADD CONSTRAINT "match_vanguard_interests_to_company_id_fkey" FOREIGN KEY ("to_company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."product_images"
    ADD CONSTRAINT "match_vanguard_product_images_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "match"."profile_products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."profile_products"
    ADD CONSTRAINT "match_vanguard_profile_products_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "match"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."profile_tags"
    ADD CONSTRAINT "match_vanguard_profile_tags_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "match"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."profile_tags"
    ADD CONSTRAINT "match_vanguard_profile_tags_tag_id_fkey" FOREIGN KEY ("tag_id") REFERENCES "match"."tags"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."profiles"
    ADD CONSTRAINT "match_vanguard_profiles_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."profiles"
    ADD CONSTRAINT "match_vanguard_profiles_industry_id_fkey" FOREIGN KEY ("industry_id") REFERENCES "match"."industries"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."profiles"
    ADD CONSTRAINT "match_vanguard_profiles_last_edited_by_fkey" FOREIGN KEY ("last_edited_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."tags"
    ADD CONSTRAINT "match_vanguard_tags_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."notification_templates"
    ADD CONSTRAINT "notification_templates_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."profile_views"
    ADD CONSTRAINT "profile_views_profile_id_fkey" FOREIGN KEY ("profile_id") REFERENCES "match"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."profile_views"
    ADD CONSTRAINT "profile_views_viewer_company_id_fkey" FOREIGN KEY ("viewer_company_id") REFERENCES "shared"."companies"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."profile_views"
    ADD CONSTRAINT "profile_views_viewer_user_id_fkey" FOREIGN KEY ("viewer_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."profiles"
    ADD CONSTRAINT "profiles_referred_by_user_id_fkey" FOREIGN KEY ("referred_by_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."referrals"
    ADD CONSTRAINT "referrals_invited_user_id_fkey" FOREIGN KEY ("invited_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."referrals"
    ADD CONSTRAINT "referrals_referrer_user_id_fkey" FOREIGN KEY ("referrer_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "match"."team"
    ADD CONSTRAINT "team_granted_by_fkey" FOREIGN KEY ("granted_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "match"."team"
    ADD CONSTRAINT "team_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."diagnostic_block_scores"
    ADD CONSTRAINT "block_scores_block_id_fkey" FOREIGN KEY ("block_id") REFERENCES "public"."diagnostic_blocks"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."diagnostic_block_scores"
    ADD CONSTRAINT "block_scores_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."diagnostic_sessions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."diagnostic_blocks"
    ADD CONSTRAINT "blocks_diagnostic_id_fkey" FOREIGN KEY ("diagnostic_id") REFERENCES "public"."diagnostic_templates"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."brand_audit_sessions"
    ADD CONSTRAINT "brand_audit_sessions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."brand_audit_sessions"
    ADD CONSTRAINT "brand_audit_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."chat_ai_suggestions"
    ADD CONSTRAINT "chat_ai_suggestions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id");



ALTER TABLE ONLY "public"."chat_ai_suggestions"
    ADD CONSTRAINT "chat_ai_suggestions_dismissed_by_fkey" FOREIGN KEY ("dismissed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."chat_ai_suggestions"
    ADD CONSTRAINT "chat_ai_suggestions_recommended_consultant_id_fkey" FOREIGN KEY ("recommended_consultant_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."chat_ai_suggestions"
    ADD CONSTRAINT "chat_ai_suggestions_trigger_message_id_fkey" FOREIGN KEY ("trigger_message_id") REFERENCES "public"."chat_messages"("id");



ALTER TABLE ONLY "public"."chat_messages"
    ADD CONSTRAINT "chat_messages_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."chat_participants"
    ADD CONSTRAINT "chat_participants_added_by_fkey" FOREIGN KEY ("added_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."chat_participants"
    ADD CONSTRAINT "chat_participants_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."chat_participants"
    ADD CONSTRAINT "chat_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."company_assignments"
    ADD CONSTRAINT "company_assignments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."company_assignments"
    ADD CONSTRAINT "company_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."company_contacts"
    ADD CONSTRAINT "company_contacts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."company_notes"
    ADD CONSTRAINT "company_notes_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."company_products"
    ADD CONSTRAINT "company_products_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."company_products"
    ADD CONSTRAINT "company_products_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."company_tasks"
    ADD CONSTRAINT "company_tasks_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."company_team_members"
    ADD CONSTRAINT "company_team_members_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."company_timeline_events"
    ADD CONSTRAINT "company_timeline_events_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."consultant_blocked_times"
    ADD CONSTRAINT "consultant_blocked_times_consultant_id_fkey" FOREIGN KEY ("consultant_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."consultant_blocked_times"
    ADD CONSTRAINT "consultant_blocked_times_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."consultant_holiday_overrides"
    ADD CONSTRAINT "consultant_holiday_overrides_consultant_id_fkey" FOREIGN KEY ("consultant_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."consultant_holiday_overrides"
    ADD CONSTRAINT "consultant_holiday_overrides_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."consulting_sessions"
    ADD CONSTRAINT "consulting_sessions_ata_approved_by_fkey" FOREIGN KEY ("ata_approved_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."consulting_sessions"
    ADD CONSTRAINT "consulting_sessions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."consulting_sessions"
    ADD CONSTRAINT "consulting_sessions_consultant_id_fkey" FOREIGN KEY ("consultant_id") REFERENCES "shared"."profiles"("id");



ALTER TABLE ONLY "public"."consulting_sessions"
    ADD CONSTRAINT "consulting_sessions_nps_unlocked_by_fkey" FOREIGN KEY ("nps_unlocked_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."consulting_sessions"
    ADD CONSTRAINT "consulting_sessions_scheduled_by_fkey" FOREIGN KEY ("scheduled_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."contacts_intake_pending"
    ADD CONSTRAINT "contacts_intake_pending_conversion_company_id_fkey" FOREIGN KEY ("conversion_company_id") REFERENCES "shared"."companies"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."contacts_intake_pending"
    ADD CONSTRAINT "contacts_intake_pending_conversion_contact_id_fkey" FOREIGN KEY ("conversion_contact_id") REFERENCES "public"."company_contacts"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."contacts_intake_pending"
    ADD CONSTRAINT "contacts_intake_pending_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cs_cronograma_event_attendees"
    ADD CONSTRAINT "cs_cronograma_event_attendees_added_by_fkey" FOREIGN KEY ("added_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cs_cronograma_event_attendees"
    ADD CONSTRAINT "cs_cronograma_event_attendees_consultant_id_fkey" FOREIGN KEY ("consultant_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cs_cronograma_event_attendees"
    ADD CONSTRAINT "cs_cronograma_event_attendees_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."cs_cronograma_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cs_cronograma_events"
    ADD CONSTRAINT "cs_cronograma_events_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."diagnostic_answers"
    ADD CONSTRAINT "diagnostic_answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "public"."diagnostic_questions"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."diagnostic_answers"
    ADD CONSTRAINT "diagnostic_answers_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."diagnostic_sessions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."diagnostic_sessions"
    ADD CONSTRAINT "diagnostic_sessions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."diagnostic_sessions"
    ADD CONSTRAINT "diagnostic_sessions_current_block_id_fkey" FOREIGN KEY ("current_block_id") REFERENCES "public"."diagnostic_blocks"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."diagnostic_sessions"
    ADD CONSTRAINT "diagnostic_sessions_diagnostic_id_fkey" FOREIGN KEY ("diagnostic_id") REFERENCES "public"."diagnostic_templates"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."diagnostic_sessions"
    ADD CONSTRAINT "diagnostic_sessions_respondent_id_fkey" FOREIGN KEY ("respondent_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."diagnostic_sessions"
    ADD CONSTRAINT "diagnostic_sessions_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."event_consultation_bookings"
    ADD CONSTRAINT "event_consultation_bookings_event_date_fkey" FOREIGN KEY ("event_date") REFERENCES "public"."event_consultation_days"("event_date");



ALTER TABLE ONLY "public"."health_score_events"
    ADD CONSTRAINT "health_score_events_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."monitoria_presencas"
    ADD CONSTRAINT "monitoria_presencas_monitoria_id_fkey" FOREIGN KEY ("monitoria_id") REFERENCES "public"."monitorias"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."monitoria_presencas"
    ADD CONSTRAINT "monitoria_presencas_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."monitorias"
    ADD CONSTRAINT "monitorias_apresentador_id_fkey" FOREIGN KEY ("apresentador_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nps_surveys"
    ADD CONSTRAINT "nps_surveys_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."nps_surveys"
    ADD CONSTRAINT "nps_surveys_consultant_id_fkey" FOREIGN KEY ("consultant_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nps_surveys"
    ADD CONSTRAINT "nps_surveys_consulting_session_id_fkey" FOREIGN KEY ("consulting_session_id") REFERENCES "public"."consulting_sessions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nps_surveys"
    ADD CONSTRAINT "nps_surveys_diagnostic_session_id_fkey" FOREIGN KEY ("diagnostic_session_id") REFERENCES "public"."diagnostic_sessions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nps_surveys"
    ADD CONSTRAINT "nps_surveys_monitoria_id_fkey" FOREIGN KEY ("monitoria_id") REFERENCES "public"."monitorias"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."nps_surveys"
    ADD CONSTRAINT "nps_surveys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."diagnostic_questions"
    ADD CONSTRAINT "questions_block_id_fkey" FOREIGN KEY ("block_id") REFERENCES "public"."diagnostic_blocks"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."report_diffs"
    ADD CONSTRAINT "report_diffs_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "public"."consulting_sessions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."staff_profiles"
    ADD CONSTRAINT "staff_profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "shared"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_comments"
    ADD CONSTRAINT "trilha_aula_comments_aula_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "public"."trilha_aulas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_comments"
    ADD CONSTRAINT "trilha_aula_comments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_completions"
    ADD CONSTRAINT "trilha_aula_completions_aula_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "public"."trilha_aulas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_completions"
    ADD CONSTRAINT "trilha_aula_completions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_likes"
    ADD CONSTRAINT "trilha_aula_likes_aula_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "public"."trilha_aulas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_likes"
    ADD CONSTRAINT "trilha_aula_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_ratings"
    ADD CONSTRAINT "trilha_aula_ratings_aula_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "public"."trilha_aulas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_ratings"
    ADD CONSTRAINT "trilha_aula_ratings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_video_progress"
    ADD CONSTRAINT "trilha_aula_video_progress_aula_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "public"."trilha_aulas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aula_video_progress"
    ADD CONSTRAINT "trilha_aula_video_progress_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilha_aulas"
    ADD CONSTRAINT "trilha_aulas_module_id_fkey" FOREIGN KEY ("module_id") REFERENCES "public"."trilha_modulos"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilhas_questions"
    ADD CONSTRAINT "trilhas_questions_aula_id_fkey" FOREIGN KEY ("aula_id") REFERENCES "public"."trilha_aulas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilhas_responses"
    ADD CONSTRAINT "trilhas_responses_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "public"."trilhas_questions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."trilhas_responses"
    ADD CONSTRAINT "trilhas_responses_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."turing_events"
    ADD CONSTRAINT "turing_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."turing_messages"
    ADD CONSTRAINT "turing_messages_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "public"."turing_participants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."turing_participant_state"
    ADD CONSTRAINT "turing_participant_state_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "public"."turing_participants"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."turing_participants"
    ADD CONSTRAINT "turing_participants_client_user_id_fkey" FOREIGN KEY ("client_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."turing_participants"
    ADD CONSTRAINT "turing_participants_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."turing_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."turing_participants"
    ADD CONSTRAINT "turing_participants_persona_id_fkey" FOREIGN KEY ("persona_id") REFERENCES "public"."turing_personas"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."turing_participants"
    ADD CONSTRAINT "turing_participants_routed_human_user_id_fkey" FOREIGN KEY ("routed_human_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."turing_personas"
    ADD CONSTRAINT "turing_personas_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."turing_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."turing_personas"
    ADD CONSTRAINT "turing_personas_human_user_id_fkey" FOREIGN KEY ("human_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "shared"."company_entitlements"
    ADD CONSTRAINT "company_entitlements_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "shared"."company_entitlements"
    ADD CONSTRAINT "company_entitlements_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "shared"."product_plans"("id");



ALTER TABLE ONLY "shared"."company_members"
    ADD CONSTRAINT "company_members_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "shared"."company_members"
    ADD CONSTRAINT "company_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "shared"."profiles"
    ADD CONSTRAINT "fk_profiles_company" FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "shared"."product_access"
    ADD CONSTRAINT "product_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "shared"."product_visibility"
    ADD CONSTRAINT "product_visibility_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "shared"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "shared"."user_entitlements"
    ADD CONSTRAINT "user_entitlements_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "shared"."product_plans"("id");



ALTER TABLE ONLY "shared"."user_entitlements"
    ADD CONSTRAINT "user_entitlements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "shared"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "shared"."user_roles_v2"
    ADD CONSTRAINT "user_roles_v2_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Admins manage activity definitions" ON "atlas"."activity_definitions" USING ("atlas"."is_admin"()) WITH CHECK ("atlas"."is_admin"());



CREATE POLICY "Admins manage atlas roles" ON "atlas"."user_roles" USING ("atlas"."is_admin"()) WITH CHECK ("atlas"."is_admin"());



CREATE POLICY "Admins manage business profiles" ON "atlas"."business_profiles" USING ("atlas"."is_admin"()) WITH CHECK ("atlas"."is_admin"());



CREATE POLICY "Admins manage enrollment events" ON "atlas"."enrollment_events" USING ("atlas"."is_admin"()) WITH CHECK ("atlas"."is_admin"());



CREATE POLICY "Admins manage enrollments" ON "atlas"."event_enrollments" USING ("atlas"."is_admin"()) WITH CHECK ("atlas"."is_admin"());



CREATE POLICY "Admins read all atlas roles" ON "atlas"."user_roles" FOR SELECT USING ("atlas"."is_admin"());



CREATE POLICY "Admins read all business profiles" ON "atlas"."business_profiles" FOR SELECT USING ("atlas"."is_admin"());



CREATE POLICY "Admins read all enrollments" ON "atlas"."event_enrollments" FOR SELECT USING ("atlas"."is_admin"());



CREATE POLICY "Admins read enrollment events" ON "atlas"."enrollment_events" FOR SELECT USING ("atlas"."is_admin"());



CREATE POLICY "Admins update program state" ON "atlas"."program_state" FOR UPDATE USING ("atlas"."is_admin"()) WITH CHECK ("atlas"."is_admin"());



CREATE POLICY "Admins view all submissions" ON "atlas"."activity_submissions" FOR SELECT USING ("atlas"."is_admin"());



CREATE POLICY "Atlas users read activity definitions" ON "atlas"."activity_definitions" FOR SELECT USING ("atlas"."has_access"());



CREATE POLICY "Atlas users read program state" ON "atlas"."program_state" FOR SELECT USING ("atlas"."has_access"());



CREATE POLICY "Users insert own business profile" ON "atlas"."business_profiles" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users insert own submissions" ON "atlas"."activity_submissions" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own atlas role" ON "atlas"."user_roles" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own business profile" ON "atlas"."business_profiles" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own enrollment" ON "atlas"."event_enrollments" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users update own business profile" ON "atlas"."business_profiles" FOR UPDATE USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users view own submissions" ON "atlas"."activity_submissions" FOR SELECT USING (("auth"."uid"() = "user_id"));



ALTER TABLE "atlas"."activity_definitions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "atlas"."activity_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "atlas"."business_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "atlas"."enrollment_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "atlas"."event_enrollments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "atlas"."program_state" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "atlas"."user_roles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."artifacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."booking_tokens" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."consultant_blocked_times" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "core.artifacts: leader read" ON "core"."artifacts" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "artifacts"."cycle_id") AND "core"."is_engagement_leader"("auth"."uid"(), "c"."engagement_id")))));



CREATE POLICY "core.artifacts: leader update own pilar" ON "core"."artifacts" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagement_participants" "p" ON ((("p"."engagement_id" = "c"."engagement_id") AND ("p"."user_id" = "auth"."uid"()))))
  WHERE (("c"."id" = "artifacts"."cycle_id") AND ("p"."active" = true) AND ("artifacts"."pilar" = ANY ("p"."pilar_responsavel")))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagement_participants" "p" ON ((("p"."engagement_id" = "c"."engagement_id") AND ("p"."user_id" = "auth"."uid"()))))
  WHERE (("c"."id" = "artifacts"."cycle_id") AND ("p"."active" = true) AND ("artifacts"."pilar" = ANY ("p"."pilar_responsavel"))))));



CREATE POLICY "core.artifacts: leader write own pilar" ON "core"."artifacts" FOR INSERT WITH CHECK ((("created_by" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagement_participants" "p" ON ((("p"."engagement_id" = "c"."engagement_id") AND ("p"."user_id" = "auth"."uid"()))))
  WHERE (("c"."id" = "artifacts"."cycle_id") AND ("p"."active" = true) AND ("artifacts"."pilar" = ANY ("p"."pilar_responsavel")))))));



CREATE POLICY "core.artifacts: owner full access" ON "core"."artifacts" USING ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "artifacts"."cycle_id") AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "artifacts"."cycle_id") AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id")))));



CREATE POLICY "core.artifacts: staff full access" ON "core"."artifacts" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.booking_tokens: staff full access" ON "core"."booking_tokens" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.consultant_blocked_times: own delete" ON "core"."consultant_blocked_times" FOR DELETE TO "authenticated" USING ((("consultant_id" = "auth"."uid"()) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "core.consultant_blocked_times: own update" ON "core"."consultant_blocked_times" FOR UPDATE TO "authenticated" USING ((("consultant_id" = "auth"."uid"()) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")));



CREATE POLICY "core.consultant_blocked_times: staff insert" ON "core"."consultant_blocked_times" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.consultant_blocked_times: staff read" ON "core"."consultant_blocked_times" FOR SELECT TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.cs_pool: staff full access" ON "core"."cs_pool" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.cycles: leader read" ON "core"."cycles" FOR SELECT USING ("core"."is_engagement_leader"("auth"."uid"(), "engagement_id"));



CREATE POLICY "core.cycles: owner read" ON "core"."cycles" FOR SELECT USING ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id"));



CREATE POLICY "core.cycles: owner update" ON "core"."cycles" FOR UPDATE USING ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id")) WITH CHECK ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id"));



CREATE POLICY "core.cycles: staff full access" ON "core"."cycles" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.engagements: leader read" ON "core"."engagements" FOR SELECT USING ("core"."is_engagement_leader"("auth"."uid"(), "id"));



CREATE POLICY "core.engagements: owner read" ON "core"."engagements" FOR SELECT USING (("owner_user_id" = "auth"."uid"()));



CREATE POLICY "core.engagements: owner update" ON "core"."engagements" FOR UPDATE USING (("owner_user_id" = "auth"."uid"())) WITH CHECK (("owner_user_id" = "auth"."uid"()));



CREATE POLICY "core.engagements: staff full access" ON "core"."engagements" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.kpi_measurements: leader read" ON "core"."kpi_measurements" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "kpi_measurements"."cycle_id") AND "core"."is_engagement_leader"("auth"."uid"(), "c"."engagement_id")))));



CREATE POLICY "core.kpi_measurements: leader update own pilar" ON "core"."kpi_measurements" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagement_participants" "p" ON ((("p"."engagement_id" = "c"."engagement_id") AND ("p"."user_id" = "auth"."uid"()))))
  WHERE (("c"."id" = "kpi_measurements"."cycle_id") AND ("p"."active" = true) AND ("kpi_measurements"."pilar" = ANY ("p"."pilar_responsavel")))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagement_participants" "p" ON ((("p"."engagement_id" = "c"."engagement_id") AND ("p"."user_id" = "auth"."uid"()))))
  WHERE (("c"."id" = "kpi_measurements"."cycle_id") AND ("p"."active" = true) AND ("kpi_measurements"."pilar" = ANY ("p"."pilar_responsavel"))))));



CREATE POLICY "core.kpi_measurements: leader write own pilar" ON "core"."kpi_measurements" FOR INSERT WITH CHECK ((("measured_by" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagement_participants" "p" ON ((("p"."engagement_id" = "c"."engagement_id") AND ("p"."user_id" = "auth"."uid"()))))
  WHERE (("c"."id" = "kpi_measurements"."cycle_id") AND ("p"."active" = true) AND ("kpi_measurements"."pilar" = ANY ("p"."pilar_responsavel")))))));



CREATE POLICY "core.kpi_measurements: owner read" ON "core"."kpi_measurements" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "kpi_measurements"."cycle_id") AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id")))));



CREATE POLICY "core.kpi_measurements: owner write" ON "core"."kpi_measurements" USING ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "kpi_measurements"."cycle_id") AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "kpi_measurements"."cycle_id") AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id")))));



CREATE POLICY "core.kpi_measurements: staff full access" ON "core"."kpi_measurements" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.leader_contacts: leader read" ON "core"."leader_contacts" FOR SELECT USING ("core"."is_engagement_leader"("auth"."uid"(), "engagement_id"));



CREATE POLICY "core.leader_contacts: owner full access" ON "core"."leader_contacts" USING ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id")) WITH CHECK ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id"));



CREATE POLICY "core.leader_contacts: staff full access" ON "core"."leader_contacts" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.matriz_decisao: owner read" ON "core"."matriz_decisao" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagements" "e" ON (("e"."id" = "c"."engagement_id")))
  WHERE (("c"."id" = "matriz_decisao"."cycle_id") AND ("e"."owner_user_id" = "auth"."uid"())))));



CREATE POLICY "core.matriz_decisao: staff full access" ON "core"."matriz_decisao" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.meetings: leader own" ON "core"."meetings" FOR UPDATE USING (("participant_user_id" = "auth"."uid"())) WITH CHECK (("participant_user_id" = "auth"."uid"()));



CREATE POLICY "core.meetings: leader read" ON "core"."meetings" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "core"."engagement_participants" "p"
  WHERE (("p"."engagement_id" = "meetings"."engagement_id") AND ("p"."user_id" = "auth"."uid"()) AND "p"."active"))));



CREATE POLICY "core.meetings: owner full access" ON "core"."meetings" USING ((EXISTS ( SELECT 1
   FROM "core"."engagements" "e"
  WHERE (("e"."id" = "meetings"."engagement_id") AND ("e"."owner_user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "core"."engagements" "e"
  WHERE (("e"."id" = "meetings"."engagement_id") AND ("e"."owner_user_id" = "auth"."uid"())))));



CREATE POLICY "core.meetings: staff full access" ON "core"."meetings" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.nps: engagement read" ON "core"."nps_responses" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "nps_responses"."cycle_id") AND ("core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id") OR "core"."is_engagement_leader"("auth"."uid"(), "c"."engagement_id"))))));



CREATE POLICY "core.nps: self insert" ON "core"."nps_responses" FOR INSERT WITH CHECK (("respondent_user_id" = "auth"."uid"()));



CREATE POLICY "core.nps: staff full access" ON "core"."nps_responses" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.onboarding_documents: leader delete own" ON "core"."onboarding_documents" FOR DELETE USING ((("uploaded_by" = "auth"."uid"()) AND "core"."is_engagement_leader"("auth"."uid"(), "engagement_id")));



CREATE POLICY "core.onboarding_documents: leader insert own" ON "core"."onboarding_documents" FOR INSERT WITH CHECK ((("uploaded_by" = "auth"."uid"()) AND "core"."is_engagement_leader"("auth"."uid"(), "engagement_id")));



CREATE POLICY "core.onboarding_documents: leader read" ON "core"."onboarding_documents" FOR SELECT USING ("core"."is_engagement_leader"("auth"."uid"(), "engagement_id"));



CREATE POLICY "core.onboarding_documents: leader update own" ON "core"."onboarding_documents" FOR UPDATE USING ((("uploaded_by" = "auth"."uid"()) AND "core"."is_engagement_leader"("auth"."uid"(), "engagement_id"))) WITH CHECK ((("uploaded_by" = "auth"."uid"()) AND "core"."is_engagement_leader"("auth"."uid"(), "engagement_id")));



CREATE POLICY "core.onboarding_documents: owner full access" ON "core"."onboarding_documents" USING ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id")) WITH CHECK ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id"));



CREATE POLICY "core.onboarding_documents: staff full access" ON "core"."onboarding_documents" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.participants: leader read" ON "core"."engagement_participants" FOR SELECT USING ("core"."is_engagement_leader"("auth"."uid"(), "engagement_id"));



CREATE POLICY "core.participants: leader update own" ON "core"."engagement_participants" FOR UPDATE USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "core.participants: owner full access" ON "core"."engagement_participants" USING ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id")) WITH CHECK ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id"));



CREATE POLICY "core.participants: staff full access" ON "core"."engagement_participants" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.perfil_ideal_area_views: owner insert own" ON "core"."perfil_ideal_area_views" FOR INSERT WITH CHECK ((("viewer_user_id" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "perfil_ideal_area_views"."cycle_id") AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id"))))));



CREATE POLICY "core.perfil_ideal_area_views: owner read" ON "core"."perfil_ideal_area_views" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "perfil_ideal_area_views"."cycle_id") AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id")))));



CREATE POLICY "core.perfil_ideal_area_views: staff full access" ON "core"."perfil_ideal_area_views" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.plan_progress: leader read" ON "core"."plan_action_progress" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "plan_action_progress"."cycle_id") AND "core"."is_engagement_leader"("auth"."uid"(), "c"."engagement_id")))));



CREATE POLICY "core.plan_progress: leader update own pilar" ON "core"."plan_action_progress" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagement_participants" "p" ON ((("p"."engagement_id" = "c"."engagement_id") AND ("p"."user_id" = "auth"."uid"()))))
  WHERE (("c"."id" = "plan_action_progress"."cycle_id") AND ("p"."active" = true) AND ("plan_action_progress"."pilar" = ANY ("p"."pilar_responsavel")))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagement_participants" "p" ON ((("p"."engagement_id" = "c"."engagement_id") AND ("p"."user_id" = "auth"."uid"()))))
  WHERE (("c"."id" = "plan_action_progress"."cycle_id") AND ("p"."active" = true) AND ("plan_action_progress"."pilar" = ANY ("p"."pilar_responsavel"))))));



CREATE POLICY "core.plan_progress: owner full access" ON "core"."plan_action_progress" USING ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "plan_action_progress"."cycle_id") AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "core"."cycles" "c"
  WHERE (("c"."id" = "plan_action_progress"."cycle_id") AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id")))));



CREATE POLICY "core.plan_progress: staff full access" ON "core"."plan_action_progress" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "core.subcriterio_scores: owner read" ON "core"."subcriterio_scores" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM ("core"."cycles" "c"
     JOIN "core"."engagements" "e" ON (("e"."id" = "c"."engagement_id")))
  WHERE (("c"."id" = "subcriterio_scores"."cycle_id") AND ("e"."owner_user_id" = "auth"."uid"())))));



CREATE POLICY "core.subcriterio_scores: staff full access" ON "core"."subcriterio_scores" USING ("public"."is_internal_staff"("auth"."uid"()));



ALTER TABLE "core"."cs_pool" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."cycles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."engagement_participants" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."engagements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."kpi_measurements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."leader_contacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."matriz_decisao" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."meetings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."nps_responses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."onboarding_documents" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."perfil_ideal_area_views" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."plan_action_progress" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "core"."subcriterio_scores" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Staff can read leads" ON "leads"."leads" FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can read mini_quiz lead profiles" ON "leads"."mini_quiz_profile" FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can read mini_quiz progress" ON "leads"."mini_quiz_progress" FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can read mini_quiz submissions" ON "leads"."mini_quiz_submissions" FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));



ALTER TABLE "leads"."leads" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "leads"."mini_quiz_profile" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "leads"."mini_quiz_progress" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "leads"."mini_quiz_submissions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Admins can manage all checkins" ON "maestro"."checkins" USING ("maestro"."is_admin"());



CREATE POLICY "Admins can manage enrollment events" ON "maestro"."enrollment_events" USING ("maestro"."is_admin"()) WITH CHECK ("maestro"."is_admin"());



CREATE POLICY "Admins can manage event config" ON "maestro"."event_config" USING ("maestro"."is_admin"());



CREATE POLICY "Admins can manage roles" ON "maestro"."user_roles" USING ("maestro"."is_admin"());



CREATE POLICY "Admins can manage saved venues" ON "maestro"."saved_venues" USING ("maestro"."is_admin"());



CREATE POLICY "Admins can read enrollment events" ON "maestro"."enrollment_events" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins can update program state" ON "maestro"."program_state" FOR UPDATE USING ("maestro"."is_admin"());



CREATE POLICY "Admins can view all activity submissions" ON "maestro"."activity_submissions" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins can view all analyses" ON "maestro"."instagram_analyses" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins can view all google reviews analyses" ON "maestro"."google_reviews_analyses" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins can view all linkedin analyses" ON "maestro"."linkedin_analyses" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins can view all tiktok analyses" ON "maestro"."tiktok_analyses" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins can view all website analyses" ON "maestro"."website_analyses" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins manage activity definitions" ON "maestro"."activity_definitions" USING ("maestro"."is_admin"()) WITH CHECK ("maestro"."is_admin"());



CREATE POLICY "Admins manage all businesses" ON "maestro"."businesses" USING ("maestro"."is_admin"()) WITH CHECK ("maestro"."is_admin"());



CREATE POLICY "Admins manage all products" ON "maestro"."products" USING ("maestro"."is_admin"()) WITH CHECK ("maestro"."is_admin"());



CREATE POLICY "Admins manage enrollments" ON "maestro"."event_enrollments" USING ("maestro"."is_admin"()) WITH CHECK ("maestro"."is_admin"());



CREATE POLICY "Admins manage paid subscriptions" ON "maestro"."paid_subscriptions" USING ("maestro"."is_admin"()) WITH CHECK ("maestro"."is_admin"());



CREATE POLICY "Admins manage plans" ON "maestro"."plans" USING ("maestro"."is_admin"()) WITH CHECK ("maestro"."is_admin"());



CREATE POLICY "Admins manage subscriptions" ON "maestro"."subscriptions" USING ("maestro"."is_admin"()) WITH CHECK ("maestro"."is_admin"());



CREATE POLICY "Admins read all business profiles" ON "maestro"."business_profiles" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins read all enrollments" ON "maestro"."event_enrollments" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins read all paid subscriptions" ON "maestro"."paid_subscriptions" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Admins read all subscriptions" ON "maestro"."subscriptions" FOR SELECT USING ("maestro"."is_admin"());



CREATE POLICY "Anyone authenticated can read activity definitions" ON "maestro"."activity_definitions" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Anyone can read active plans" ON "maestro"."plans" FOR SELECT USING (("is_active" OR "maestro"."is_admin"()));



CREATE POLICY "Maestro users can read program state" ON "maestro"."program_state" FOR SELECT USING ("maestro"."has_access"());



CREATE POLICY "Students can create own analyses" ON "maestro"."instagram_analyses" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can create own checkins" ON "maestro"."checkins" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can create own google reviews analyses" ON "maestro"."google_reviews_analyses" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can create own linkedin analyses" ON "maestro"."linkedin_analyses" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can create own tiktok analyses" ON "maestro"."tiktok_analyses" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can create own website analyses" ON "maestro"."website_analyses" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can update own analyses" ON "maestro"."instagram_analyses" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can update own google reviews analyses" ON "maestro"."google_reviews_analyses" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can update own linkedin analyses" ON "maestro"."linkedin_analyses" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can update own tiktok analyses" ON "maestro"."tiktok_analyses" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can update own website analyses" ON "maestro"."website_analyses" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can view own analyses" ON "maestro"."instagram_analyses" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can view own checkins" ON "maestro"."checkins" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can view own google reviews analyses" ON "maestro"."google_reviews_analyses" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can view own linkedin analyses" ON "maestro"."linkedin_analyses" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can view own tiktok analyses" ON "maestro"."tiktok_analyses" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Students can view own website analyses" ON "maestro"."website_analyses" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users CRUD own businesses" ON "maestro"."businesses" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users CRUD own products" ON "maestro"."products" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can insert own activity submissions" ON "maestro"."activity_submissions" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update own profile" ON "maestro"."profiles" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own activity submissions" ON "maestro"."activity_submissions" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own profile" ON "maestro"."profiles" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own role" ON "maestro"."user_roles" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own business profile" ON "maestro"."business_profiles" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own enrollment" ON "maestro"."event_enrollments" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own paid subscription" ON "maestro"."paid_subscriptions" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users read own subscription" ON "maestro"."subscriptions" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users update own business profile" ON "maestro"."business_profiles" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "VM admins can manage all profiles" ON "maestro"."profiles" USING ("maestro"."is_admin"()) WITH CHECK ("maestro"."is_admin"());



CREATE POLICY "VM admins can view all profiles" ON "maestro"."profiles" FOR SELECT USING ("maestro"."is_admin"());



ALTER TABLE "maestro"."activity_definitions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."activity_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."business_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."businesses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."checkins" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."enrollment_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."event_config" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."event_enrollments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."google_reviews_analyses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."instagram_analyses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."linkedin_analyses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."paid_subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."plans" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."program_state" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."saved_venues" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."tiktok_analyses" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."user_roles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "maestro"."website_analyses" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Active members insert own match profile" ON "match"."profiles" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND ("company_id" IN ( SELECT "profiles_1"."company_id"
   FROM "public"."profiles" "profiles_1"
  WHERE ("profiles_1"."id" = "auth"."uid"()))))));



CREATE POLICY "Active members read industries catalog" ON "match"."industries" FOR SELECT TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR "public"."is_active_member"("auth"."uid"())));



CREATE POLICY "Active members read profile tags" ON "match"."profile_tags" FOR SELECT TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR "public"."is_active_member"("auth"."uid"())));



CREATE POLICY "Active members read tags catalog" ON "match"."tags" FOR SELECT TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR "public"."is_active_member"("auth"."uid"())));



CREATE POLICY "Active members see active products of visible profiles" ON "match"."profile_products" FOR SELECT USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "match"."profiles" "p"
  WHERE (("p"."id" = "profile_products"."profile_id") AND (("p"."company_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"()))) OR (("p"."is_published" = true) AND ("profile_products"."status" = 'active'::"text")))))))));



CREATE POLICY "Active members see images of visible active products" ON "match"."product_images" FOR SELECT USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM ("match"."profile_products" "pr"
     JOIN "match"."profiles" "p" ON (("p"."id" = "pr"."profile_id")))
  WHERE (("pr"."id" = "product_images"."product_id") AND (("p"."company_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"()))) OR (("p"."is_published" = true) AND ("pr"."status" = 'active'::"text")))))))));



CREATE POLICY "Active members see own interests" ON "match"."interests" FOR SELECT TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (("from_company_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) OR ("to_company_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())))))));



CREATE POLICY "Active members see own thread messages" ON "match"."dm_messages" FOR SELECT TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "match"."dm_threads" "t"
  WHERE (("t"."id" = "dm_messages"."thread_id") AND (("t"."company_a_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"()))) OR ("t"."company_b_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"()))))))))));



CREATE POLICY "Active members see own threads" ON "match"."dm_threads" FOR SELECT TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (("company_a_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) OR ("company_b_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())))))));



CREATE POLICY "Active members send messages" ON "match"."dm_messages" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_active_member"("auth"."uid"()) AND ("sender_user_id" = "auth"."uid"()) AND ("sender_company_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) AND (EXISTS ( SELECT 1
   FROM "match"."dm_threads" "t"
  WHERE (("t"."id" = "dm_messages"."thread_id") AND (("t"."company_a_id" = "dm_messages"."sender_company_id") OR ("t"."company_b_id" = "dm_messages"."sender_company_id")))))));



CREATE POLICY "Active members update own match profile, staff any" ON "match"."profiles" FOR UPDATE TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND ("company_id" IN ( SELECT "profiles_1"."company_id"
   FROM "public"."profiles" "profiles_1"
  WHERE ("profiles_1"."id" = "auth"."uid"())))))) WITH CHECK (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND ("company_id" IN ( SELECT "profiles_1"."company_id"
   FROM "public"."profiles" "profiles_1"
  WHERE ("profiles_1"."id" = "auth"."uid"()))))));



CREATE POLICY "Active members view published profiles" ON "match"."profiles" FOR SELECT TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND ("is_published" = true)) OR ("public"."is_active_member"("auth"."uid"()) AND ("company_id" IN ( SELECT "profiles_1"."company_id"
   FROM "public"."profiles" "profiles_1"
  WHERE ("profiles_1"."id" = "auth"."uid"()))))));



CREATE POLICY "Active mutual matches can open a thread" ON "match"."dm_threads" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (("company_a_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) OR ("company_b_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())))) AND "match"."companies_are_mutually_matched"("company_a_id", "company_b_id"))));



CREATE POLICY "Active recipient marks messages as read" ON "match"."dm_messages" FOR UPDATE TO "authenticated" USING (("public"."is_active_member"("auth"."uid"()) AND ("sender_user_id" <> "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "match"."dm_threads" "t"
  WHERE (("t"."id" = "dm_messages"."thread_id") AND (("t"."company_a_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"()))) OR ("t"."company_b_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"()))))))))) WITH CHECK (("public"."is_active_member"("auth"."uid"()) AND ("sender_user_id" <> "auth"."uid"())));



CREATE POLICY "Active referrer inserts own referrals" ON "match"."referrals" FOR INSERT TO "authenticated" WITH CHECK (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND ("referrer_user_id" = "auth"."uid"()))));



CREATE POLICY "Active referrer views own referrals" ON "match"."referrals" FOR SELECT TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND ("referrer_user_id" = "auth"."uid"()))));



CREATE POLICY "Active sender cancels own interest" ON "match"."interests" FOR DELETE TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND ("from_company_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))))));



CREATE POLICY "Admin manages branding" ON "match"."branding" FOR UPDATE TO "authenticated" USING ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level")) WITH CHECK ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level"));



CREATE POLICY "Admin manages deals" ON "match"."deals" TO "authenticated" USING ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level")) WITH CHECK ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level"));



CREATE POLICY "Admin manages notification templates" ON "match"."notification_templates" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "All authenticated read branding" ON "match"."branding" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Anon read branding" ON "match"."branding" FOR SELECT TO "anon" USING (true);



CREATE POLICY "Any match user reads active banners" ON "match"."banners" FOR SELECT TO "authenticated" USING (("active" AND ("starts_at" <= "now"()) AND (("ends_at" IS NULL) OR ("ends_at" >= "now"()))));



CREATE POLICY "Any match user reads active featured" ON "match"."featured_companies" FOR SELECT TO "authenticated" USING (("active" AND ("starts_at" <= "now"()) AND (("ends_at" IS NULL) OR ("ends_at" >= "now"()))));



CREATE POLICY "Authenticated inserts views" ON "match"."profile_views" FOR INSERT TO "authenticated" WITH CHECK ((("viewer_user_id" IS NULL) OR ("viewer_user_id" = "auth"."uid"())));



CREATE POLICY "Involved companies read own deals" ON "match"."deals" FOR SELECT TO "authenticated" USING ((("from_company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) OR ("to_company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())))));



CREATE POLICY "Match admin deletes recommendations" ON "match"."company_recommendations" FOR DELETE TO "authenticated" USING ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level"));



CREATE POLICY "Match admin manages banners" ON "match"."banners" TO "authenticated" USING ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level")) WITH CHECK ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level"));



CREATE POLICY "Match admin manages featured" ON "match"."featured_companies" TO "authenticated" USING ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level")) WITH CHECK ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level"));



CREATE POLICY "Match admin manages views" ON "match"."profile_views" TO "authenticated" USING ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level")) WITH CHECK ("match"."has_level"("auth"."uid"(), 'admin'::"match"."team_level"));



CREATE POLICY "Match partner can view profile" ON "match"."profiles" FOR SELECT TO "authenticated" USING (("public"."is_active_member"("auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "match"."interests" "i"
  WHERE ((("i"."from_company_id" = "profiles"."company_id") AND ("i"."to_company_id" IN ( SELECT "profiles_1"."company_id"
           FROM "public"."profiles" "profiles_1"
          WHERE ("profiles_1"."id" = "auth"."uid"())))) OR (("i"."to_company_id" = "profiles"."company_id") AND ("i"."from_company_id" IN ( SELECT "profiles_1"."company_id"
           FROM "public"."profiles" "profiles_1"
          WHERE ("profiles_1"."id" = "auth"."uid"())))))))));



CREATE POLICY "Match team reads deals" ON "match"."deals" FOR SELECT TO "authenticated" USING ("match"."has_level"("auth"."uid"(), 'moderator'::"match"."team_level"));



CREATE POLICY "Only admin/cs/consultant manage industries catalog" ON "match"."industries" TO "authenticated" USING ("public"."can_manage_match_tags"("auth"."uid"())) WITH CHECK ("public"."can_manage_match_tags"("auth"."uid"()));



CREATE POLICY "Only admin/cs/consultant manage profile tags" ON "match"."profile_tags" TO "authenticated" USING ("public"."can_manage_match_tags"("auth"."uid"())) WITH CHECK ("public"."can_manage_match_tags"("auth"."uid"()));



CREATE POLICY "Only admin/cs/consultant manage tags catalog" ON "match"."tags" TO "authenticated" USING ("public"."can_manage_match_tags"("auth"."uid"())) WITH CHECK ("public"."can_manage_match_tags"("auth"."uid"()));



CREATE POLICY "Owner and staff manage product images" ON "match"."product_images" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM ("match"."profile_products" "pr"
     JOIN "match"."profiles" "p" ON (("p"."id" = "pr"."profile_id")))
  WHERE (("pr"."id" = "product_images"."product_id") AND ("p"."company_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"()))))))))) WITH CHECK (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM ("match"."profile_products" "pr"
     JOIN "match"."profiles" "p" ON (("p"."id" = "pr"."profile_id")))
  WHERE (("pr"."id" = "product_images"."product_id") AND ("p"."company_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"())))))))));



CREATE POLICY "Owner and staff manage products" ON "match"."profile_products" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "match"."profiles" "p"
  WHERE (("p"."id" = "profile_products"."profile_id") AND ("p"."company_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"()))))))))) WITH CHECK (("public"."is_internal_staff"("auth"."uid"()) OR ("public"."is_active_member"("auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "match"."profiles" "p"
  WHERE (("p"."id" = "profile_products"."profile_id") AND ("p"."company_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"())))))))));



CREATE POLICY "Profile owner reads own views" ON "match"."profile_views" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "match"."profiles" "p"
  WHERE (("p"."id" = "profile_views"."profile_id") AND ("public"."is_internal_staff"("auth"."uid"()) OR ("p"."company_id" IN ( SELECT "profiles"."company_id"
           FROM "public"."profiles"
          WHERE ("profiles"."id" = "auth"."uid"()))))))));



CREATE POLICY "Receiver updates status" ON "match"."company_recommendations" FOR UPDATE TO "authenticated" USING ((("to_company_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) OR "public"."is_internal_staff"("auth"."uid"()))) WITH CHECK ((("to_company_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) OR "public"."is_internal_staff"("auth"."uid"())));



CREATE POLICY "Sender and receiver read recommendations" ON "match"."company_recommendations" FOR SELECT TO "authenticated" USING (("public"."is_internal_staff"("auth"."uid"()) OR ("from_company_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) OR ("to_company_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())))));



CREATE POLICY "Sender creates recommendation" ON "match"."company_recommendations" FOR INSERT TO "authenticated" WITH CHECK ((("from_company_id" IN ( SELECT "profiles"."company_id"
   FROM "public"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) AND ("created_by" = "auth"."uid"())));



CREATE POLICY "Staff can delete match profiles" ON "match"."profiles" FOR DELETE TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage messages" ON "match"."dm_messages" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage referrals" ON "match"."referrals" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can update interests" ON "match"."interests" FOR UPDATE TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can update threads" ON "match"."dm_threads" FOR UPDATE TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff only (fase 2 stub)" ON "match"."discounts" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Super admin manages team" ON "match"."team" TO "authenticated" USING ("match"."has_level"("auth"."uid"(), 'super_admin'::"match"."team_level")) WITH CHECK ("match"."has_level"("auth"."uid"(), 'super_admin'::"match"."team_level"));



CREATE POLICY "Team members read team" ON "match"."team" FOR SELECT TO "authenticated" USING ("match"."has_level"("auth"."uid"(), 'moderator'::"match"."team_level"));



ALTER TABLE "match"."banners" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."branding" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."company_recommendations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."deals" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."discounts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."dm_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."dm_threads" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."featured_companies" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."industries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."interests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."notification_templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."product_images" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."profile_products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."profile_tags" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."profile_views" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."referrals" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."tags" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "match"."team" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Admins can manage staff profiles" ON "public"."staff_profiles" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can view all messages" ON "public"."chat_messages" FOR SELECT TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Anyone can insert bookings" ON "public"."event_consultation_bookings" FOR INSERT TO "authenticated", "anon" WITH CHECK (true);



CREATE POLICY "Anyone can read bookings" ON "public"."event_consultation_bookings" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Anyone can read event days" ON "public"."event_consultation_days" FOR SELECT TO "authenticated", "anon" USING (true);



CREATE POLICY "Anyone can update bookings" ON "public"."event_consultation_bookings" FOR UPDATE TO "authenticated", "anon" USING (true) WITH CHECK (true);



CREATE POLICY "Anyone can view active availability" ON "public"."consultant_availability" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Anyone can view active blocks" ON "public"."diagnostic_blocks" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Anyone can view active diagnostics" ON "public"."diagnostic_templates" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Anyone can view active questions" ON "public"."diagnostic_questions" FOR SELECT USING (("is_active" = true));



CREATE POLICY "Anyone can view available slots" ON "public"."consultant_slots" FOR SELECT USING (("is_available" = true));



CREATE POLICY "Anyone can view date overrides" ON "public"."consultant_date_overrides" FOR SELECT USING (true);



CREATE POLICY "Authenticated can read nps_questions" ON "public"."nps_questions" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Authenticated users can view blocks" ON "public"."consultant_blocks" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Authenticated users can view booked session slots" ON "public"."consulting_sessions" FOR SELECT USING ((("auth"."uid"() IS NOT NULL) AND ("status" = ANY (ARRAY['scheduled'::"text", 'confirmed'::"text"]))));



CREATE POLICY "Authenticated users can view consultant blocks" ON "public"."consultant_blocked_times" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Authenticated users can view holiday overrides" ON "public"."consultant_holiday_overrides" FOR SELECT USING (("auth"."uid"() IS NOT NULL));



CREATE POLICY "Authenticated users can view products" ON "public"."products" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Authenticated users can view relevant monitorias" ON "public"."monitorias" FOR SELECT TO "authenticated" USING (("data" >= (CURRENT_DATE - '9 days'::interval)));



CREATE POLICY "CS staff can view all cs assignments" ON "public"."company_team_members" FOR SELECT USING ((("role" = 'cs'::"text") AND "public"."has_role"("auth"."uid"(), 'cs'::"public"."app_role")));



CREATE POLICY "Chat participants can mark messages as read" ON "public"."chat_messages" FOR UPDATE TO "authenticated" USING (("company_id" IN ( SELECT "cp"."company_id"
   FROM "public"."chat_participants" "cp"
  WHERE (("cp"."user_id" = "auth"."uid"()) AND ("cp"."product" = "chat_messages"."product") AND ("cp"."left_at" IS NULL))))) WITH CHECK (("company_id" IN ( SELECT "cp"."company_id"
   FROM "public"."chat_participants" "cp"
  WHERE (("cp"."user_id" = "auth"."uid"()) AND ("cp"."product" = "chat_messages"."product") AND ("cp"."left_at" IS NULL)))));



CREATE POLICY "Chat participants can send messages" ON "public"."chat_messages" FOR INSERT TO "authenticated" WITH CHECK ((("sender_id" = "auth"."uid"()) AND ("sender_type" = 'staff'::"text") AND ("company_id" IN ( SELECT "cp"."company_id"
   FROM "public"."chat_participants" "cp"
  WHERE (("cp"."user_id" = "auth"."uid"()) AND ("cp"."left_at" IS NULL))))));



CREATE POLICY "Chat participants can view company messages" ON "public"."chat_messages" FOR SELECT TO "authenticated" USING (("company_id" IN ( SELECT "cp"."company_id"
   FROM "public"."chat_participants" "cp"
  WHERE (("cp"."user_id" = "auth"."uid"()) AND ("cp"."left_at" IS NULL)))));



CREATE POLICY "Clients can insert own NPS survey" ON "public"."nps_surveys" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Clients can insert sessions for own company" ON "public"."consulting_sessions" FOR INSERT WITH CHECK (("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can insert sessions for own company" ON "public"."diagnostic_sessions" FOR INSERT WITH CHECK (("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can read own NPS survey" ON "public"."nps_surveys" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Clients can send messages for own company" ON "public"."chat_messages" FOR INSERT WITH CHECK ((("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))) AND ("sender_type" = 'client'::"text") AND ("sender_id" = "auth"."uid"())));



CREATE POLICY "Clients can update planning progress" ON "public"."consulting_sessions" FOR UPDATE USING (("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())))) WITH CHECK (("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can view active consultant staff profiles" ON "public"."staff_profiles" FOR SELECT USING (("public"."has_role"("id", 'consultant'::"public"."app_role") AND (( SELECT "profiles"."is_active"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "staff_profiles"."id")) = true)));



CREATE POLICY "Clients can view own cancelled sessions" ON "public"."consulting_sessions" FOR SELECT USING ((("status" = 'cancelled'::"text") AND ("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())))));



CREATE POLICY "Clients can view own company answers" ON "public"."diagnostic_answers" FOR SELECT USING (("session_id" IN ( SELECT "ds"."id"
   FROM ("public"."diagnostic_sessions" "ds"
     JOIN "shared"."profiles" "p" ON (("ds"."company_id" = "p"."company_id")))
  WHERE ("p"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can view own company contacts" ON "public"."company_contacts" FOR SELECT USING (("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can view own company messages" ON "public"."chat_messages" FOR SELECT USING (("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can view own company products" ON "public"."company_products" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "shared"."profiles"
  WHERE (("profiles"."id" = "auth"."uid"()) AND ("profiles"."company_id" = "company_products"."company_id")))));



CREATE POLICY "Clients can view own company scores" ON "public"."diagnostic_block_scores" FOR SELECT USING (("session_id" IN ( SELECT "ds"."id"
   FROM ("public"."diagnostic_sessions" "ds"
     JOIN "shared"."profiles" "p" ON (("ds"."company_id" = "p"."company_id")))
  WHERE ("p"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can view own company sessions" ON "public"."consulting_sessions" FOR SELECT USING (("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can view own company sessions" ON "public"."diagnostic_sessions" FOR SELECT USING (("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can view own company timeline" ON "public"."company_timeline_events" FOR SELECT USING (("company_id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Clients read events they participate in" ON "public"."turing_events" FOR SELECT TO "authenticated" USING (("id" IN ( SELECT "turing_participants"."event_id"
   FROM "public"."turing_participants"
  WHERE ("turing_participants"."client_user_id" = "auth"."uid"()))));



CREATE POLICY "Clients read own participant state" ON "public"."turing_participant_state" FOR SELECT TO "authenticated" USING (("participant_id" IN ( SELECT "turing_participants"."id"
   FROM "public"."turing_participants"
  WHERE ("turing_participants"."client_user_id" = "auth"."uid"()))));



CREATE POLICY "Clients read own participation" ON "public"."turing_participants" FOR SELECT TO "authenticated" USING (("client_user_id" = "auth"."uid"()));



CREATE POLICY "Clients read own thread" ON "public"."turing_messages" FOR SELECT TO "authenticated" USING (("participant_id" IN ( SELECT "turing_participants"."id"
   FROM "public"."turing_participants"
  WHERE ("turing_participants"."client_user_id" = "auth"."uid"()))));



CREATE POLICY "Clients read personas in their event" ON "public"."turing_personas" FOR SELECT TO "authenticated" USING (("event_id" IN ( SELECT "turing_participants"."event_id"
   FROM "public"."turing_participants"
  WHERE ("turing_participants"."client_user_id" = "auth"."uid"()))));



CREATE POLICY "Clients send in own thread" ON "public"."turing_messages" FOR INSERT TO "authenticated" WITH CHECK ((("sender_type" = 'client'::"text") AND ("participant_id" IN ( SELECT "turing_participants"."id"
   FROM "public"."turing_participants"
  WHERE ("turing_participants"."client_user_id" = "auth"."uid"())))));



CREATE POLICY "Consultants and admins can create blocks" ON "public"."consultant_blocked_times" FOR INSERT WITH CHECK (((("consultant_id" = "auth"."uid"()) AND "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'director'::"public"."app_role")));



CREATE POLICY "Consultants and admins can delete blocks" ON "public"."consultant_blocked_times" FOR DELETE USING (((("consultant_id" = "auth"."uid"()) AND "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'director'::"public"."app_role")));



CREATE POLICY "Consultants and admins can delete holiday overrides" ON "public"."consultant_holiday_overrides" FOR DELETE USING ((("consultant_id" = "auth"."uid"()) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'director'::"public"."app_role")));



CREATE POLICY "Consultants and admins can update blocks" ON "public"."consultant_blocked_times" FOR UPDATE USING (((("consultant_id" = "auth"."uid"()) AND "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'director'::"public"."app_role"))) WITH CHECK (((("consultant_id" = "auth"."uid"()) AND "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'director'::"public"."app_role")));



CREATE POLICY "Consultants can view own participations" ON "public"."chat_participants" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "Consultants insert their own holiday overrides" ON "public"."consultant_holiday_overrides" FOR INSERT WITH CHECK ((("consultant_id" = "auth"."uid"()) AND "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")));



CREATE POLICY "Consultors read own queue" ON "public"."turing_messages" FOR SELECT TO "authenticated" USING (("participant_id" IN ( SELECT "turing_participants"."id"
   FROM "public"."turing_participants"
  WHERE ("turing_participants"."routed_human_user_id" = "auth"."uid"()))));



CREATE POLICY "Consultors read participants routed to them" ON "public"."turing_participants" FOR SELECT TO "authenticated" USING (("routed_human_user_id" = "auth"."uid"()));



CREATE POLICY "Consultors read state of own queue" ON "public"."turing_participant_state" FOR SELECT TO "authenticated" USING (("participant_id" IN ( SELECT "turing_participants"."id"
   FROM "public"."turing_participants"
  WHERE ("turing_participants"."routed_human_user_id" = "auth"."uid"()))));



CREATE POLICY "Consultors reply in own queue" ON "public"."turing_messages" FOR INSERT TO "authenticated" WITH CHECK ((("sender_type" = 'responder'::"text") AND ("participant_id" IN ( SELECT "turing_participants"."id"
   FROM "public"."turing_participants"
  WHERE (("turing_participants"."routed_human_user_id" = "auth"."uid"()) AND ("turing_participants"."mode" = 'human'::"text"))))));



CREATE POLICY "Event owner inserts attendees" ON "public"."cs_cronograma_event_attendees" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."cs_cronograma_events" "e"
  WHERE (("e"."id" = "cs_cronograma_event_attendees"."event_id") AND ("e"."owner_id" = "auth"."uid"())))));



CREATE POLICY "Internal staff can mark messages as read" ON "public"."chat_messages" FOR UPDATE TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Internal staff can read email events" ON "public"."email_events" FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Internal staff can send messages" ON "public"."chat_messages" FOR INSERT TO "authenticated" WITH CHECK ((("sender_id" = "auth"."uid"()) AND ("sender_type" = 'staff'::"text") AND "public"."is_internal_staff"("auth"."uid"())));



CREATE POLICY "Internal staff can view all messages" ON "public"."chat_messages" FOR SELECT TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Members view their team's cronograma" ON "public"."cs_cronograma_events" FOR SELECT USING (((("team" = 'cs'::"text") AND "public"."has_role"("auth"."uid"(), 'cs'::"public"."app_role")) OR (("team" = 'consultant'::"text") AND "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")) OR "public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'director'::"public"."app_role")));



CREATE POLICY "Owner or self can delete attendee" ON "public"."cs_cronograma_event_attendees" FOR DELETE USING ((("consultant_id" = "auth"."uid"()) OR (EXISTS ( SELECT 1
   FROM "public"."cs_cronograma_events" "e"
  WHERE (("e"."id" = "cs_cronograma_event_attendees"."event_id") AND ("e"."owner_id" = "auth"."uid"()))))));



CREATE POLICY "Owners delete own cronograma events" ON "public"."cs_cronograma_events" FOR DELETE USING (("owner_id" = "auth"."uid"()));



CREATE POLICY "Owners insert events for their own team" ON "public"."cs_cronograma_events" FOR INSERT WITH CHECK ((("owner_id" = "auth"."uid"()) AND ((("team" = 'cs'::"text") AND "public"."has_role"("auth"."uid"(), 'cs'::"public"."app_role")) OR (("team" = 'consultant'::"text") AND "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")))));



CREATE POLICY "Owners update own cronograma events" ON "public"."cs_cronograma_events" FOR UPDATE USING (("owner_id" = "auth"."uid"())) WITH CHECK (("owner_id" = "auth"."uid"()));



CREATE POLICY "Past chat participants can view history" ON "public"."chat_messages" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."chat_participants" "cp"
  WHERE (("cp"."user_id" = "auth"."uid"()) AND ("cp"."company_id" = "chat_messages"."company_id") AND ("cp"."product" = "chat_messages"."product") AND ("cp"."left_at" IS NOT NULL) AND ("chat_messages"."created_at" <= "cp"."left_at")))));



CREATE POLICY "Read attendees when event is visible" ON "public"."cs_cronograma_event_attendees" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."cs_cronograma_events" "e"
  WHERE (("e"."id" = "cs_cronograma_event_attendees"."event_id") AND ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'director'::"public"."app_role") OR (("e"."team" = 'consultant'::"text") AND "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")) OR (("e"."team" = 'cs'::"text") AND "public"."has_role"("auth"."uid"(), 'cs'::"public"."app_role")))))));



CREATE POLICY "Respondents can manage own answers" ON "public"."diagnostic_answers" USING (("session_id" IN ( SELECT "diagnostic_sessions"."id"
   FROM "public"."diagnostic_sessions"
  WHERE ("diagnostic_sessions"."respondent_id" = "auth"."uid"()))));



CREATE POLICY "Respondents can update own sessions" ON "public"."diagnostic_sessions" FOR UPDATE USING (("respondent_id" = "auth"."uid"()));



CREATE POLICY "Staff can dismiss suggestions" ON "public"."chat_ai_suggestions" FOR UPDATE TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage all presences" ON "public"."monitoria_presencas" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage all sessions" ON "public"."consulting_sessions" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage answers" ON "public"."diagnostic_answers" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage assignments" ON "public"."company_assignments" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage availability" ON "public"."consultant_availability" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage block scores" ON "public"."diagnostic_block_scores" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage blocks" ON "public"."consultant_blocks" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage blocks" ON "public"."diagnostic_blocks" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage chat participants" ON "public"."chat_participants" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage company_products" ON "public"."company_products" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "shared"."user_roles"
  WHERE (("user_roles"."user_id" = "auth"."uid"()) AND ("user_roles"."role" = ANY (ARRAY['admin'::"public"."app_role", 'consultant'::"public"."app_role", 'cs'::"public"."app_role", 'director'::"public"."app_role"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "shared"."user_roles"
  WHERE (("user_roles"."user_id" = "auth"."uid"()) AND ("user_roles"."role" = ANY (ARRAY['admin'::"public"."app_role", 'consultant'::"public"."app_role", 'cs'::"public"."app_role", 'director'::"public"."app_role"]))))));



CREATE POLICY "Staff can manage contacts" ON "public"."company_contacts" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage date overrides" ON "public"."consultant_date_overrides" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage diagnostics" ON "public"."diagnostic_templates" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage health score events" ON "public"."health_score_events" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage monitorias" ON "public"."monitorias" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage notes" ON "public"."company_notes" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage onboarding" ON "public"."user_onboarding" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage products" ON "public"."products" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "shared"."user_roles"
  WHERE (("user_roles"."user_id" = "auth"."uid"()) AND ("user_roles"."role" = ANY (ARRAY['admin'::"public"."app_role", 'consultant'::"public"."app_role", 'cs'::"public"."app_role", 'director'::"public"."app_role"])))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "shared"."user_roles"
  WHERE (("user_roles"."user_id" = "auth"."uid"()) AND ("user_roles"."role" = ANY (ARRAY['admin'::"public"."app_role", 'consultant'::"public"."app_role", 'cs'::"public"."app_role", 'director'::"public"."app_role"]))))));



CREATE POLICY "Staff can manage questions" ON "public"."diagnostic_questions" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage sessions" ON "public"."diagnostic_sessions" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage slots" ON "public"."consultant_slots" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage tasks" ON "public"."company_tasks" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage team members" ON "public"."company_team_members" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can manage timeline" ON "public"."company_timeline_events" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can read all NPS surveys" ON "public"."nps_surveys" FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can read all brand audits" ON "public"."brand_audit_sessions" FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can read suggestions" ON "public"."chat_ai_suggestions" FOR SELECT TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can update all brand audits" ON "public"."brand_audit_sessions" FOR UPDATE USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can view all staff profiles" ON "public"."staff_profiles" FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff manage all messages" ON "public"."turing_messages" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff manage all participants" ON "public"."turing_participants" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff manage participant state" ON "public"."turing_participant_state" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff manage personas" ON "public"."turing_personas" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff manage turing events" ON "public"."turing_events" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff manages contact intake" ON "public"."contacts_intake_pending" TO "authenticated" USING (("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'cs'::"public"."app_role"))) WITH CHECK (("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'cs'::"public"."app_role")));



CREATE POLICY "Staff read quota" ON "public"."turing_tts_quota" FOR SELECT TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Team members can view own assignments" ON "public"."company_team_members" FOR SELECT USING (("user_id" = "auth"."uid"()));



CREATE POLICY "Users can confirm own presence" ON "public"."monitoria_presencas" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "Users can create brand audits for own company" ON "public"."brand_audit_sessions" FOR INSERT WITH CHECK ((("user_id" = "auth"."uid"()) AND ("company_id" IN ( SELECT "p"."company_id"
   FROM "shared"."profiles" "p"
  WHERE ("p"."id" = "auth"."uid"())))));



CREATE POLICY "Users can delete own completions" ON "public"."trilha_aula_completions" FOR DELETE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can insert own completions" ON "public"."trilha_aula_completions" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can insert own onboarding" ON "public"."user_onboarding" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can read own company brand audits" ON "public"."brand_audit_sessions" FOR SELECT USING (("company_id" IN ( SELECT "p"."company_id"
   FROM "shared"."profiles" "p"
  WHERE ("p"."id" = "auth"."uid"()))));



CREATE POLICY "Users can update own brand audits" ON "public"."brand_audit_sessions" FOR UPDATE USING ((("user_id" = "auth"."uid"()) AND ("company_id" IN ( SELECT "p"."company_id"
   FROM "shared"."profiles" "p"
  WHERE ("p"."id" = "auth"."uid"())))));



CREATE POLICY "Users can update own onboarding" ON "public"."user_onboarding" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update own ratings" ON "public"."trilha_aula_ratings" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update own staff profile" ON "public"."staff_profiles" FOR UPDATE USING (("id" = "auth"."uid"()));



CREATE POLICY "Users can upsert own ratings" ON "public"."trilha_aula_ratings" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own assignments" ON "public"."company_assignments" FOR SELECT USING (("user_id" = "auth"."uid"()));



CREATE POLICY "Users can view own completions" ON "public"."trilha_aula_completions" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own onboarding" ON "public"."user_onboarding" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own presence" ON "public"."monitoria_presencas" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "Users can view own ratings" ON "public"."trilha_aula_ratings" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own staff profile" ON "public"."staff_profiles" FOR SELECT USING (("id" = "auth"."uid"()));



ALTER TABLE "public"."brand_audit_sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."chat_ai_suggestions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."chat_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."chat_participants" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."clint_forwarded_deals" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."clint_sync_state" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."company_assignments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."company_contacts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."company_notes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."company_products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."company_tasks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."company_team_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."company_timeline_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."consultant_availability" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."consultant_blocked_times" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."consultant_blocks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."consultant_date_overrides" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."consultant_holiday_overrides" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."consultant_slots" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."consulting_sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."contacts_intake_pending" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cs_cronograma_event_attendees" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cs_cronograma_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."diagnostic_answers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."diagnostic_block_scores" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."diagnostic_blocks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."diagnostic_questions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."diagnostic_sessions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."diagnostic_templates" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."email_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_consultation_bookings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."event_consultation_days" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."health_score_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."monitoria_presencas" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."monitorias" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nps_questions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."nps_surveys" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."report_diffs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "report_diffs_staff_access" ON "public"."report_diffs" TO "authenticated" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "service role manages clint_forwarded_deals" ON "public"."clint_forwarded_deals" TO "service_role" USING (true) WITH CHECK (true);



ALTER TABLE "public"."staff_profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trilha_aula_comments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trilha_aula_comments_delete" ON "public"."trilha_aula_comments" FOR DELETE TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "trilha_aula_comments_insert" ON "public"."trilha_aula_comments" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "trilha_aula_comments_select" ON "public"."trilha_aula_comments" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."trilha_aula_completions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trilha_aula_likes" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trilha_aula_likes_delete" ON "public"."trilha_aula_likes" FOR DELETE TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "trilha_aula_likes_insert" ON "public"."trilha_aula_likes" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "trilha_aula_likes_select" ON "public"."trilha_aula_likes" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."trilha_aula_ratings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trilha_aula_video_progress" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."trilha_aulas" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trilha_aulas_admin_delete" ON "public"."trilha_aulas" FOR DELETE TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "trilha_aulas_admin_insert" ON "public"."trilha_aulas" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "trilha_aulas_admin_update" ON "public"."trilha_aulas" FOR UPDATE TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "trilha_aulas_select" ON "public"."trilha_aulas" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."trilha_modulos" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trilha_modulos_admin_delete" ON "public"."trilha_modulos" FOR DELETE TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "trilha_modulos_admin_insert" ON "public"."trilha_modulos" FOR INSERT TO "authenticated" WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "trilha_modulos_admin_update" ON "public"."trilha_modulos" FOR UPDATE TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "trilha_modulos_select" ON "public"."trilha_modulos" FOR SELECT TO "authenticated" USING (true);



ALTER TABLE "public"."trilhas_questions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trilhas_questions_select" ON "public"."trilhas_questions" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "trilhas_questions_staff_all" ON "public"."trilhas_questions" USING ("public"."is_internal_staff"("auth"."uid"()));



ALTER TABLE "public"."trilhas_responses" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "trilhas_responses_insert_own" ON "public"."trilhas_responses" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "trilhas_responses_select_gabarito" ON "public"."trilhas_responses" FOR SELECT TO "authenticated" USING ("public"."is_internal_staff"("user_id"));



CREATE POLICY "trilhas_responses_select_own" ON "public"."trilhas_responses" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "trilhas_responses_staff_all" ON "public"."trilhas_responses" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "trilhas_responses_update_own" ON "public"."trilhas_responses" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."turing_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."turing_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."turing_participant_state" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."turing_participants" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."turing_personas" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."turing_tts_quota" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_onboarding" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "video_progress_insert_own" ON "public"."trilha_aula_video_progress" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "video_progress_select_own" ON "public"."trilha_aula_video_progress" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "video_progress_staff_all" ON "public"."trilha_aula_video_progress" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "video_progress_update_own" ON "public"."trilha_aula_video_progress" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."whatsapp_instances" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Admin manages product visibility" ON "shared"."product_visibility" TO "authenticated" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can delete profiles" ON "shared"."profiles" FOR DELETE USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can manage product access" ON "shared"."product_access" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role")) WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Admins can manage roles" ON "shared"."user_roles" USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));



CREATE POLICY "Anyone authenticated reads product visibility" ON "shared"."product_visibility" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Authenticated users can view consultant roles" ON "shared"."user_roles" FOR SELECT USING ((("auth"."uid"() IS NOT NULL) AND ("role" = 'consultant'::"public"."app_role")));



CREATE POLICY "Authenticated users can view cs roles" ON "shared"."user_roles" FOR SELECT USING ((("auth"."uid"() IS NOT NULL) AND ("role" = 'cs'::"public"."app_role")));



CREATE POLICY "CS and consultants can view all product access" ON "shared"."product_access" FOR SELECT USING (("public"."has_role"("auth"."uid"(), 'cs'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")));



CREATE POLICY "Clients can update own company profile" ON "shared"."companies" FOR UPDATE USING (("id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"())))) WITH CHECK (("id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Clients can view own company" ON "shared"."companies" FOR SELECT USING (("id" IN ( SELECT "profiles"."company_id"
   FROM "shared"."profiles"
  WHERE ("profiles"."id" = "auth"."uid"()))));



CREATE POLICY "Maestro admins can update maestro product access" ON "shared"."product_access" FOR UPDATE USING ((("product" = 'maestro'::"public"."product_name") AND "maestro"."is_admin"())) WITH CHECK ((("product" = 'maestro'::"public"."product_name") AND "maestro"."is_admin"()));



CREATE POLICY "Maestro admins can view maestro product access" ON "shared"."product_access" FOR SELECT USING ((("product" = 'maestro'::"public"."product_name") AND "maestro"."is_admin"()));



CREATE POLICY "Staff can insert profiles" ON "shared"."profiles" FOR INSERT WITH CHECK (("public"."is_internal_staff"("auth"."uid"()) OR ("auth"."uid"() = "id")));



CREATE POLICY "Staff can manage companies" ON "shared"."companies" USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can update any profile" ON "shared"."profiles" FOR UPDATE USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Staff can view all companies" ON "shared"."companies" FOR SELECT USING ("public"."is_internal_staff"("auth"."uid"()));



CREATE POLICY "Users can update own profile" ON "shared"."profiles" FOR UPDATE USING (("auth"."uid"() = "id"));



CREATE POLICY "Users can view allowed profiles" ON "shared"."profiles" FOR SELECT USING ("public"."can_view_profile"("auth"."uid"(), "id"));



CREATE POLICY "Users can view own product access" ON "shared"."product_access" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view own roles" ON "shared"."user_roles" FOR SELECT USING (("auth"."uid"() = "user_id"));



ALTER TABLE "shared"."companies" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "shared"."company_entitlements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "company_entitlements: cs and consultants read all" ON "shared"."company_entitlements" FOR SELECT USING (("public"."has_role"("auth"."uid"(), 'cs'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")));



CREATE POLICY "company_entitlements: members can read own company" ON "shared"."company_entitlements" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "shared"."company_members" "cm"
  WHERE (("cm"."company_id" = "company_entitlements"."company_id") AND ("cm"."product" = "company_entitlements"."product") AND ("cm"."user_id" = "auth"."uid"())))));



CREATE POLICY "company_entitlements: staff manage" ON "shared"."company_entitlements" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



ALTER TABLE "shared"."company_members" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "company_members: read own" ON "shared"."company_members" FOR SELECT USING (("user_id" = "auth"."uid"()));



CREATE POLICY "company_members: staff manage" ON "shared"."company_members" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



ALTER TABLE "shared"."product_access" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "shared"."product_plans" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "product_plans: read for all authenticated" ON "shared"."product_plans" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "product_plans: staff manage" ON "shared"."product_plans" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



ALTER TABLE "shared"."product_visibility" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "shared"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "shared"."user_entitlements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_entitlements: cs and consultants read all" ON "shared"."user_entitlements" FOR SELECT USING (("public"."has_role"("auth"."uid"(), 'cs'::"public"."app_role") OR "public"."has_role"("auth"."uid"(), 'consultant'::"public"."app_role")));



CREATE POLICY "user_entitlements: maestro admins manage maestro" ON "shared"."user_entitlements" USING ((("product" = 'maestro'::"public"."product_name") AND "maestro"."is_admin"())) WITH CHECK ((("product" = 'maestro'::"public"."product_name") AND "maestro"."is_admin"()));



CREATE POLICY "user_entitlements: read own" ON "shared"."user_entitlements" FOR SELECT USING (("user_id" = "auth"."uid"()));



CREATE POLICY "user_entitlements: staff manage" ON "shared"."user_entitlements" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));



ALTER TABLE "shared"."user_roles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "shared"."user_roles_v2" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_roles_v2: authenticated read consultant rows" ON "shared"."user_roles_v2" FOR SELECT USING ((("auth"."uid"() IS NOT NULL) AND ("role" = 'consultant'::"shared"."app_role_v2")));



CREATE POLICY "user_roles_v2: authenticated read cs rows" ON "shared"."user_roles_v2" FOR SELECT USING ((("auth"."uid"() IS NOT NULL) AND ("role" = 'cs'::"shared"."app_role_v2")));



CREATE POLICY "user_roles_v2: read own" ON "shared"."user_roles_v2" FOR SELECT USING (("user_id" = "auth"."uid"()));



CREATE POLICY "user_roles_v2: staff manage" ON "shared"."user_roles_v2" USING ("public"."is_internal_staff"("auth"."uid"())) WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "atlas"."program_state";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "maestro"."program_state";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "match"."dm_messages";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."company_contacts";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."turing_events";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."turing_messages";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."turing_participant_state";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "public"."turing_personas";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "shared"."companies";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "shared"."product_access";



ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "shared"."profiles";



GRANT USAGE ON SCHEMA "atlas" TO "authenticated";
GRANT USAGE ON SCHEMA "atlas" TO "service_role";
GRANT USAGE ON SCHEMA "atlas" TO "anon";



GRANT USAGE ON SCHEMA "core" TO "authenticated";
GRANT USAGE ON SCHEMA "core" TO "anon";
GRANT USAGE ON SCHEMA "core" TO "service_role";






GRANT USAGE ON SCHEMA "leads" TO "authenticated";
GRANT USAGE ON SCHEMA "leads" TO "anon";
GRANT USAGE ON SCHEMA "leads" TO "service_role";



GRANT USAGE ON SCHEMA "maestro" TO "anon";
GRANT USAGE ON SCHEMA "maestro" TO "authenticated";
GRANT USAGE ON SCHEMA "maestro" TO "service_role";



GRANT USAGE ON SCHEMA "match" TO "authenticated";
GRANT USAGE ON SCHEMA "match" TO "anon";
GRANT USAGE ON SCHEMA "match" TO "service_role";






GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT USAGE ON SCHEMA "shared" TO "authenticated";
GRANT USAGE ON SCHEMA "shared" TO "anon";
GRANT USAGE ON SCHEMA "shared" TO "service_role";



REVOKE ALL ON FUNCTION "atlas"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "atlas"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "atlas"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) TO "service_role";



GRANT ALL ON FUNCTION "atlas"."business_profiles_touch_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "atlas"."business_profiles_touch_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."business_profiles_touch_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "atlas"."ensure_user_role"() FROM PUBLIC;
GRANT ALL ON FUNCTION "atlas"."ensure_user_role"() TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."ensure_user_role"() TO "anon";
GRANT ALL ON FUNCTION "atlas"."ensure_user_role"() TO "service_role";



GRANT ALL ON FUNCTION "atlas"."has_access"() TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."has_access"() TO "anon";
GRANT ALL ON FUNCTION "atlas"."has_access"() TO "service_role";



REVOKE ALL ON FUNCTION "atlas"."has_active_event"() FROM PUBLIC;
GRANT ALL ON FUNCTION "atlas"."has_active_event"() TO "anon";
GRANT ALL ON FUNCTION "atlas"."has_active_event"() TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."has_active_event"() TO "service_role";



GRANT ALL ON FUNCTION "atlas"."is_admin"() TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."is_admin"() TO "anon";
GRANT ALL ON FUNCTION "atlas"."is_admin"() TO "service_role";



REVOKE ALL ON FUNCTION "atlas"."restore_event_users_access"("p_event_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "atlas"."restore_event_users_access"("p_event_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."restore_event_users_access"("p_event_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "atlas"."restore_event_users_access"("p_event_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "atlas"."revoke_event_users_access"("p_event_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "atlas"."revoke_event_users_access"("p_event_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."revoke_event_users_access"("p_event_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "atlas"."revoke_event_users_access"("p_event_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "atlas"."revoke_user_access"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "atlas"."revoke_user_access"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."revoke_user_access"("p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "atlas"."revoke_user_access"("p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "atlas"."revoke_users_on_event_delete"() TO "anon";
GRANT ALL ON FUNCTION "atlas"."revoke_users_on_event_delete"() TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."revoke_users_on_event_delete"() TO "service_role";



GRANT ALL ON FUNCTION "atlas"."toggle_essenciais"("target" integer) TO "anon";
GRANT ALL ON FUNCTION "atlas"."toggle_essenciais"("target" integer) TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."toggle_essenciais"("target" integer) TO "service_role";



REVOKE ALL ON FUNCTION "atlas"."toggle_module"("target" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "atlas"."toggle_module"("target" integer) TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."toggle_module"("target" integer) TO "anon";
GRANT ALL ON FUNCTION "atlas"."toggle_module"("target" integer) TO "service_role";



REVOKE ALL ON FUNCTION "atlas"."toggle_tool"("target" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "atlas"."toggle_tool"("target" integer) TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."toggle_tool"("target" integer) TO "anon";
GRANT ALL ON FUNCTION "atlas"."toggle_tool"("target" integer) TO "service_role";



REVOKE ALL ON FUNCTION "atlas"."validate_active_event_code"("p_code" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "atlas"."validate_active_event_code"("p_code" "text") TO "anon";
GRANT ALL ON FUNCTION "atlas"."validate_active_event_code"("p_code" "text") TO "authenticated";
GRANT ALL ON FUNCTION "atlas"."validate_active_event_code"("p_code" "text") TO "service_role";



GRANT ALL ON FUNCTION "core"."advance_fase_if_complete"("p_cycle_id" "uuid") TO "authenticated";



GRANT ALL ON FUNCTION "core"."compute_cs_pool_availability"("from_date" "date", "until_date" "date") TO "service_role";



GRANT ALL ON FUNCTION "core"."compute_host_availability"("host_uuid" "uuid", "from_date" "date", "until_date" "date") TO "service_role";



GRANT ALL ON FUNCTION "core"."fase_complete"("p_cycle_id" "uuid", "p_fase" "text") TO "authenticated";



GRANT ALL ON FUNCTION "core"."has_access"() TO "authenticated";
GRANT ALL ON FUNCTION "core"."has_access"() TO "anon";
GRANT ALL ON FUNCTION "core"."has_access"() TO "service_role";



GRANT ALL ON FUNCTION "core"."has_access"("_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "core"."has_access"("_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "core"."has_access"("_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "core"."is_engagement_leader"("_user_id" "uuid", "_engagement_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "core"."is_engagement_leader"("_user_id" "uuid", "_engagement_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "core"."is_engagement_leader"("_user_id" "uuid", "_engagement_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "core"."is_engagement_owner"("_user_id" "uuid", "_engagement_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "core"."is_engagement_owner"("_user_id" "uuid", "_engagement_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "core"."is_engagement_owner"("_user_id" "uuid", "_engagement_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "core"."pick_next_cs"() TO "authenticated";











































































































































































REVOKE ALL ON FUNCTION "maestro"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) FROM PUBLIC;



REVOKE ALL ON FUNCTION "maestro"."ensure_user_role"() FROM PUBLIC;
GRANT ALL ON FUNCTION "maestro"."ensure_user_role"() TO "authenticated";



REVOKE ALL ON FUNCTION "maestro"."find_user_id_by_email"("p_email" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "maestro"."find_user_id_by_email"("p_email" "text") TO "service_role";



REVOKE ALL ON FUNCTION "maestro"."has_active_event"() FROM PUBLIC;
GRANT ALL ON FUNCTION "maestro"."has_active_event"() TO "anon";
GRANT ALL ON FUNCTION "maestro"."has_active_event"() TO "authenticated";



REVOKE ALL ON FUNCTION "maestro"."restore_event_users_access"("p_event_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "maestro"."restore_event_users_access"("p_event_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "maestro"."revoke_event_users_access"("p_event_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "maestro"."revoke_event_users_access"("p_event_id" "uuid") TO "authenticated";



GRANT ALL ON FUNCTION "maestro"."toggle_event_retry_bonus"("target_event_id" "uuid", "granted" boolean) TO "authenticated";



REVOKE ALL ON FUNCTION "maestro"."validate_active_event_code"("p_code" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "maestro"."validate_active_event_code"("p_code" "text") TO "anon";
GRANT ALL ON FUNCTION "maestro"."validate_active_event_code"("p_code" "text") TO "authenticated";



GRANT ALL ON FUNCTION "match"."companies_are_mutually_matched"("_company_a" "uuid", "_company_b" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "match"."companies_are_mutually_matched"("_company_a" "uuid", "_company_b" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "match"."detect_mutual_match"() TO "authenticated";
GRANT ALL ON FUNCTION "match"."detect_mutual_match"() TO "service_role";



GRANT ALL ON FUNCTION "match"."enforce_tags_limit"() TO "authenticated";
GRANT ALL ON FUNCTION "match"."enforce_tags_limit"() TO "service_role";



GRANT ALL ON FUNCTION "match"."gen_referral_code"() TO "authenticated";
GRANT ALL ON FUNCTION "match"."gen_referral_code"() TO "service_role";



GRANT ALL ON FUNCTION "match"."has_level"("p_user_id" "uuid", "p_min_level" "match"."team_level") TO "authenticated";
GRANT ALL ON FUNCTION "match"."has_level"("p_user_id" "uuid", "p_min_level" "match"."team_level") TO "service_role";



GRANT ALL ON FUNCTION "match"."revert_mutual_on_cancel"() TO "authenticated";
GRANT ALL ON FUNCTION "match"."revert_mutual_on_cancel"() TO "service_role";



GRANT ALL ON TABLE "match"."interests" TO "anon";
GRANT ALL ON TABLE "match"."interests" TO "authenticated";
GRANT ALL ON TABLE "match"."interests" TO "service_role";



GRANT ALL ON FUNCTION "match"."update_interest_deal"("p_interest_id" "uuid", "p_status" "text", "p_amount" numeric) TO "authenticated";
GRANT ALL ON FUNCTION "match"."update_interest_deal"("p_interest_id" "uuid", "p_status" "text", "p_amount" numeric) TO "service_role";



GRANT ALL ON FUNCTION "public"."_brl_mail_merge_batch"("p_batch_id" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."_brl_mail_merge_batch"("p_batch_id" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."_brl_mail_merge_batch"("p_batch_id" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."_brl_mail_merge_jsonb"("p_payload" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."_brl_mail_merge_jsonb"("p_payload" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."_brl_mail_merge_jsonb"("p_payload" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."apply_daily_health_decay"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."apply_daily_health_decay"() TO "anon";
GRANT ALL ON FUNCTION "public"."apply_daily_health_decay"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."apply_daily_health_decay"() TO "service_role";



GRANT ALL ON FUNCTION "public"."aula_completed_to_health_event"() TO "anon";
GRANT ALL ON FUNCTION "public"."aula_completed_to_health_event"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."aula_completed_to_health_event"() TO "service_role";



GRANT ALL ON FUNCTION "public"."auto_schedule_kr_meetings"() TO "anon";
GRANT ALL ON FUNCTION "public"."auto_schedule_kr_meetings"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."auto_schedule_kr_meetings"() TO "service_role";



GRANT ALL ON FUNCTION "public"."can_manage_match_tags"("_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."can_manage_match_tags"("_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_manage_match_tags"("_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."can_view_profile"("_viewer_id" "uuid", "_profile_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."can_view_profile"("_viewer_id" "uuid", "_profile_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_view_profile"("_viewer_id" "uuid", "_profile_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."chat_message_record_first_staff_response"() TO "anon";
GRANT ALL ON FUNCTION "public"."chat_message_record_first_staff_response"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."chat_message_record_first_staff_response"() TO "service_role";



GRANT ALL ON FUNCTION "public"."chat_message_set_read_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."chat_message_set_read_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."chat_message_set_read_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."check_email_registered"("input_email" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."check_email_registered"("input_email" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_email_registered"("input_email" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."check_maestro_attendee"("input_email" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."check_maestro_attendee"("input_email" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_maestro_attendee"("input_email" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."check_monitoria_spacing"() TO "anon";
GRANT ALL ON FUNCTION "public"."check_monitoria_spacing"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."check_monitoria_spacing"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."clint_poll_acquire"("p_stale_minutes" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."clint_poll_acquire"("p_stale_minutes" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."clint_poll_acquire"("p_stale_minutes" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."clint_poll_acquire"("p_stale_minutes" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."clint_poll_try_lock"("p_key" bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."clint_poll_try_lock"("p_key" bigint) TO "anon";
GRANT ALL ON FUNCTION "public"."clint_poll_try_lock"("p_key" bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."clint_poll_try_lock"("p_key" bigint) TO "service_role";



REVOKE ALL ON FUNCTION "public"."clint_poll_unlock"("p_key" bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."clint_poll_unlock"("p_key" bigint) TO "anon";
GRANT ALL ON FUNCTION "public"."clint_poll_unlock"("p_key" bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."clint_poll_unlock"("p_key" bigint) TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_devolutiva_response_reminders"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_devolutiva_response_reminders"() TO "anon";
GRANT ALL ON FUNCTION "public"."create_devolutiva_response_reminders"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_devolutiva_response_reminders"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cs_adjust_health_score"("p_company_id" "uuid", "p_delta" integer, "p_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cs_adjust_health_score"("p_company_id" "uuid", "p_delta" integer, "p_reason" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cs_adjust_health_score"("p_company_id" "uuid", "p_delta" integer, "p_reason" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cs_adjust_health_score"("p_company_id" "uuid", "p_delta" integer, "p_reason" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cs_reverse_health_event"("p_event_id" "uuid", "p_reason" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cs_reverse_health_event"("p_event_id" "uuid", "p_reason" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cs_reverse_health_event"("p_event_id" "uuid", "p_reason" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cs_reverse_health_event"("p_event_id" "uuid", "p_reason" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."devolutiva_prompt_context"("p_company_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."devolutiva_prompt_context"("p_company_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."devolutiva_prompt_context"("p_company_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."ensure_consulting_session"("p_company_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."ensure_consulting_session"("p_company_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."ensure_consulting_session"("p_company_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."ensure_cs_in_chat_participants"() TO "anon";
GRANT ALL ON FUNCTION "public"."ensure_cs_in_chat_participants"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."ensure_cs_in_chat_participants"() TO "service_role";



GRANT ALL ON FUNCTION "public"."fn_auto_task_client_registered"() TO "anon";
GRANT ALL ON FUNCTION "public"."fn_auto_task_client_registered"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."fn_auto_task_client_registered"() TO "service_role";



GRANT ALL ON FUNCTION "public"."fn_auto_task_devolutiva_published"() TO "anon";
GRANT ALL ON FUNCTION "public"."fn_auto_task_devolutiva_published"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."fn_auto_task_devolutiva_published"() TO "service_role";



GRANT ALL ON FUNCTION "public"."gather_brand_audit_data"("p_session_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."gather_brand_audit_data"("p_session_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gather_brand_audit_data"("p_session_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."gather_devolutiva_data"("p_company_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."gather_devolutiva_data"("p_company_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gather_devolutiva_data"("p_company_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_brand_audit_report"("p_session_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_brand_audit_report"("p_session_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_brand_audit_report"("p_session_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_consultant_internal_busy_times"("p_consultant_ids" "uuid"[], "p_date_from" "date", "p_date_to" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_consultant_internal_busy_times"("p_consultant_ids" "uuid"[], "p_date_from" "date", "p_date_to" "date") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_consultant_internal_busy_times"("p_consultant_ids" "uuid"[], "p_date_from" "date", "p_date_to" "date") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_devolutiva_report"("p_session_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."get_devolutiva_report"("p_session_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_devolutiva_report"("p_session_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_maestro_attendee"("input_email" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."get_maestro_attendee"("input_email" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_maestro_attendee"("input_email" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."get_maturity_by_pillar"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_maturity_by_pillar"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_maturity_by_pillar"() TO "service_role";



GRANT ALL ON FUNCTION "public"."get_my_products"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_my_products"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_products"() TO "service_role";



GRANT ALL ON FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text", "p_cs_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text", "p_cs_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."grant_product_access"("p_user_id" "uuid", "p_product" "public"."product_name", "p_plan_code" "text", "p_cs_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_staff_role_assigned"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_staff_role_assigned"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_staff_role_assigned"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_v2_staff_role_assigned"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_v2_staff_role_assigned"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_v2_staff_role_assigned"() TO "service_role";



GRANT ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "anon";
GRANT ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "authenticated";
GRANT ALL ON FUNCTION "public"."has_role"("_user_id" "uuid", "_role" "public"."app_role") TO "service_role";



GRANT ALL ON FUNCTION "public"."health_planning_entry_completed"("p_entry" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."health_planning_entry_completed"("p_entry" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."health_planning_entry_completed"("p_entry" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."health_score_events_after_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."health_score_events_after_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."health_score_events_after_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_active_member"("_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_active_member"("_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_active_member"("_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_internal_staff"("_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_internal_staff"("_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_internal_staff"("_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_my_company_onboarding_complete"() TO "anon";
GRANT ALL ON FUNCTION "public"."is_my_company_onboarding_complete"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_my_company_onboarding_complete"() TO "service_role";



GRANT ALL ON FUNCTION "public"."link_orphan_profile_to_company"() TO "anon";
GRANT ALL ON FUNCTION "public"."link_orphan_profile_to_company"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."link_orphan_profile_to_company"() TO "service_role";



GRANT ALL ON FUNCTION "public"."log_journey_status_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."log_journey_status_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."log_journey_status_change"() TO "service_role";



GRANT ALL ON FUNCTION "public"."mark_chat_messages_read_for_client"("p_company_id" "uuid", "p_product" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."mark_chat_messages_read_for_client"("p_company_id" "uuid", "p_product" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."mark_chat_messages_read_for_client"("p_company_id" "uuid", "p_product" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."merge_brand_audit_phase"("p_session_id" "uuid", "p_phase_report" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."merge_brand_audit_phase"("p_session_id" "uuid", "p_phase_report" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."merge_brand_audit_phase"("p_session_id" "uuid", "p_phase_report" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."pipeline_company_last_logins"("p_company_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."pipeline_company_last_logins"("p_company_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."pipeline_company_last_logins"("p_company_ids" "uuid"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."planning_progress_to_health_event"() TO "anon";
GRANT ALL ON FUNCTION "public"."planning_progress_to_health_event"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."planning_progress_to_health_event"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."recompute_company_health_score"("p_company_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."recompute_company_health_score"("p_company_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."recompute_company_health_score"("p_company_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."recompute_company_health_score"("p_company_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."revoke_product_access"("p_user_id" "uuid", "p_product" "public"."product_name") TO "anon";
GRANT ALL ON FUNCTION "public"."revoke_product_access"("p_user_id" "uuid", "p_product" "public"."product_name") TO "authenticated";
GRANT ALL ON FUNCTION "public"."revoke_product_access"("p_user_id" "uuid", "p_product" "public"."product_name") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_monitoria_active"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_monitoria_active"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_monitoria_active"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_recording_pending_on_complete"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_recording_pending_on_complete"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_recording_pending_on_complete"() TO "service_role";



GRANT ALL ON FUNCTION "public"."sync_team_member_to_chat_participant"() TO "anon";
GRANT ALL ON FUNCTION "public"."sync_team_member_to_chat_participant"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."sync_team_member_to_chat_participant"() TO "service_role";



GRANT ALL ON FUNCTION "public"."tg_sync_vanguard_access_with_company"() TO "anon";
GRANT ALL ON FUNCTION "public"."tg_sync_vanguard_access_with_company"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."tg_sync_vanguard_access_with_company"() TO "service_role";



GRANT ALL ON FUNCTION "public"."trilha_response_to_health_event"() TO "anon";
GRANT ALL ON FUNCTION "public"."trilha_response_to_health_event"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."trilha_response_to_health_event"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."turing_designate_lucky"("p_event_id" "uuid", "p_client_user_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."turing_designate_lucky"("p_event_id" "uuid", "p_client_user_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."turing_designate_lucky"("p_event_id" "uuid", "p_client_user_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."turing_designate_lucky"("p_event_id" "uuid", "p_client_user_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."turing_join_with_persona"("p_event_id" "uuid", "p_persona_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."turing_join_with_persona"("p_event_id" "uuid", "p_persona_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."turing_join_with_persona"("p_event_id" "uuid", "p_persona_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."turing_join_with_persona"("p_event_id" "uuid", "p_persona_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."turing_joinable_event_for_me"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."turing_joinable_event_for_me"() TO "anon";
GRANT ALL ON FUNCTION "public"."turing_joinable_event_for_me"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."turing_joinable_event_for_me"() TO "service_role";



GRANT ALL ON FUNCTION "public"."turing_pulse_persona_audio"() TO "anon";
GRANT ALL ON FUNCTION "public"."turing_pulse_persona_audio"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."turing_pulse_persona_audio"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."turing_seed_default_personas"("p_event_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."turing_seed_default_personas"("p_event_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."turing_seed_default_personas"("p_event_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."turing_seed_default_personas"("p_event_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."turing_tts_quota_consume"("p_window" timestamp with time zone, "p_max" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."turing_tts_quota_consume"("p_window" timestamp with time zone, "p_max" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."turing_tts_quota_consume"("p_window" timestamp with time zone, "p_max" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."turing_tts_quota_consume"("p_window" timestamp with time zone, "p_max" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."update_planning_progress"("p_session_id" "uuid", "p_progress" "jsonb") TO "anon";
GRANT ALL ON FUNCTION "public"."update_planning_progress"("p_session_id" "uuid", "p_progress" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_planning_progress"("p_session_id" "uuid", "p_progress" "jsonb") TO "service_role";



GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "anon";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."update_updated_at_column"() TO "service_role";



GRANT ALL ON FUNCTION "public"."video_progress_to_health_event"() TO "anon";
GRANT ALL ON FUNCTION "public"."video_progress_to_health_event"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."video_progress_to_health_event"() TO "service_role";



GRANT ALL ON FUNCTION "shared"."has_active_entitlement"("_user_id" "uuid", "_product" "public"."product_name") TO "authenticated";
GRANT ALL ON FUNCTION "shared"."has_active_entitlement"("_user_id" "uuid", "_product" "public"."product_name") TO "anon";
GRANT ALL ON FUNCTION "shared"."has_active_entitlement"("_user_id" "uuid", "_product" "public"."product_name") TO "service_role";



GRANT ALL ON FUNCTION "shared"."has_any_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_roles" "shared"."app_role_v2"[]) TO "authenticated";
GRANT ALL ON FUNCTION "shared"."has_any_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_roles" "shared"."app_role_v2"[]) TO "anon";
GRANT ALL ON FUNCTION "shared"."has_any_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_roles" "shared"."app_role_v2"[]) TO "service_role";



GRANT ALL ON FUNCTION "shared"."has_product_access"("_product" "public"."product_name") TO "authenticated";
GRANT ALL ON FUNCTION "shared"."has_product_access"("_product" "public"."product_name") TO "anon";
GRANT ALL ON FUNCTION "shared"."has_product_access"("_product" "public"."product_name") TO "service_role";



GRANT ALL ON FUNCTION "shared"."has_product_access"("_user_id" "uuid", "_product" "public"."product_name") TO "authenticated";
GRANT ALL ON FUNCTION "shared"."has_product_access"("_user_id" "uuid", "_product" "public"."product_name") TO "anon";
GRANT ALL ON FUNCTION "shared"."has_product_access"("_user_id" "uuid", "_product" "public"."product_name") TO "service_role";



GRANT ALL ON FUNCTION "shared"."has_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_role" "shared"."app_role_v2") TO "authenticated";
GRANT ALL ON FUNCTION "shared"."has_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_role" "shared"."app_role_v2") TO "anon";
GRANT ALL ON FUNCTION "shared"."has_role_v2"("_user_id" "uuid", "_product" "public"."product_name", "_role" "shared"."app_role_v2") TO "service_role";



GRANT ALL ON FUNCTION "shared"."is_staff_v2"("_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "shared"."is_staff_v2"("_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "shared"."is_staff_v2"("_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "shared"."user_has_company_access"("_user_id" "uuid", "_company_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "shared"."user_has_company_access"("_user_id" "uuid", "_company_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "shared"."user_has_company_access"("_user_id" "uuid", "_company_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "shared"."verify_v2_sync"() TO "authenticated";
GRANT ALL ON FUNCTION "shared"."verify_v2_sync"() TO "service_role";












GRANT ALL ON TABLE "atlas"."activity_definitions" TO "authenticated";
GRANT ALL ON TABLE "atlas"."activity_definitions" TO "anon";
GRANT ALL ON TABLE "atlas"."activity_definitions" TO "service_role";



GRANT ALL ON TABLE "atlas"."activity_submissions" TO "authenticated";
GRANT ALL ON TABLE "atlas"."activity_submissions" TO "anon";
GRANT ALL ON TABLE "atlas"."activity_submissions" TO "service_role";



GRANT ALL ON TABLE "atlas"."business_profiles" TO "authenticated";
GRANT ALL ON TABLE "atlas"."business_profiles" TO "anon";
GRANT ALL ON TABLE "atlas"."business_profiles" TO "service_role";



GRANT ALL ON TABLE "atlas"."enrollment_events" TO "authenticated";
GRANT ALL ON TABLE "atlas"."enrollment_events" TO "anon";
GRANT ALL ON TABLE "atlas"."enrollment_events" TO "service_role";



GRANT ALL ON TABLE "atlas"."event_enrollments" TO "authenticated";
GRANT ALL ON TABLE "atlas"."event_enrollments" TO "anon";
GRANT ALL ON TABLE "atlas"."event_enrollments" TO "service_role";



GRANT ALL ON TABLE "atlas"."program_state" TO "authenticated";
GRANT ALL ON TABLE "atlas"."program_state" TO "anon";
GRANT ALL ON TABLE "atlas"."program_state" TO "service_role";



GRANT ALL ON TABLE "atlas"."user_roles" TO "authenticated";
GRANT ALL ON TABLE "atlas"."user_roles" TO "anon";
GRANT ALL ON TABLE "atlas"."user_roles" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."artifacts" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."artifacts" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."booking_tokens" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."booking_tokens" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."consultant_blocked_times" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."consultant_blocked_times" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."cs_pool" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."cs_pool" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."cycles" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."cycles" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."engagement_participants" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."engagement_participants" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."engagements" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."engagements" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."kpi_measurements" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."kpi_measurements" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."leader_contacts" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."leader_contacts" TO "service_role";



GRANT SELECT ON TABLE "core"."matriz_decisao" TO "authenticated";
GRANT ALL ON TABLE "core"."matriz_decisao" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."meetings" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."meetings" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."nps_responses" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."nps_responses" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."onboarding_documents" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."onboarding_documents" TO "service_role";



GRANT SELECT,INSERT ON TABLE "core"."perfil_ideal_area_views" TO "authenticated";
GRANT SELECT,INSERT ON TABLE "core"."perfil_ideal_area_views" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."plan_action_progress" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."plan_action_progress" TO "service_role";



GRANT SELECT ON TABLE "core"."subcriterio_scores" TO "authenticated";
GRANT ALL ON TABLE "core"."subcriterio_scores" TO "service_role";















GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "leads"."leads" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "leads"."leads" TO "service_role";
GRANT SELECT,INSERT,UPDATE ON TABLE "leads"."leads" TO "anon";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "leads"."mini_quiz_profile" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "leads"."mini_quiz_profile" TO "service_role";
GRANT SELECT,INSERT,UPDATE ON TABLE "leads"."mini_quiz_profile" TO "anon";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "leads"."mini_quiz_progress" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "leads"."mini_quiz_progress" TO "service_role";
GRANT SELECT,INSERT,UPDATE ON TABLE "leads"."mini_quiz_progress" TO "anon";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "leads"."mini_quiz_submissions" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "leads"."mini_quiz_submissions" TO "service_role";
GRANT SELECT,INSERT ON TABLE "leads"."mini_quiz_submissions" TO "anon";



GRANT ALL ON TABLE "maestro"."activity_definitions" TO "anon";
GRANT ALL ON TABLE "maestro"."activity_definitions" TO "authenticated";
GRANT ALL ON TABLE "maestro"."activity_definitions" TO "service_role";



GRANT ALL ON TABLE "maestro"."activity_submissions" TO "anon";
GRANT ALL ON TABLE "maestro"."activity_submissions" TO "authenticated";
GRANT ALL ON TABLE "maestro"."activity_submissions" TO "service_role";



GRANT ALL ON TABLE "maestro"."business_profiles" TO "anon";
GRANT ALL ON TABLE "maestro"."business_profiles" TO "authenticated";
GRANT ALL ON TABLE "maestro"."business_profiles" TO "service_role";



GRANT ALL ON TABLE "maestro"."businesses" TO "anon";
GRANT ALL ON TABLE "maestro"."businesses" TO "authenticated";
GRANT ALL ON TABLE "maestro"."businesses" TO "service_role";



GRANT ALL ON TABLE "maestro"."checkins" TO "anon";
GRANT ALL ON TABLE "maestro"."checkins" TO "authenticated";
GRANT ALL ON TABLE "maestro"."checkins" TO "service_role";



GRANT ALL ON TABLE "maestro"."enrollment_events" TO "anon";
GRANT ALL ON TABLE "maestro"."enrollment_events" TO "authenticated";
GRANT ALL ON TABLE "maestro"."enrollment_events" TO "service_role";



GRANT ALL ON TABLE "maestro"."event_config" TO "anon";
GRANT ALL ON TABLE "maestro"."event_config" TO "authenticated";
GRANT ALL ON TABLE "maestro"."event_config" TO "service_role";



GRANT ALL ON TABLE "maestro"."event_enrollments" TO "anon";
GRANT ALL ON TABLE "maestro"."event_enrollments" TO "authenticated";
GRANT ALL ON TABLE "maestro"."event_enrollments" TO "service_role";



GRANT ALL ON TABLE "maestro"."google_reviews_analyses" TO "anon";
GRANT ALL ON TABLE "maestro"."google_reviews_analyses" TO "authenticated";
GRANT ALL ON TABLE "maestro"."google_reviews_analyses" TO "service_role";



GRANT ALL ON TABLE "maestro"."instagram_analyses" TO "anon";
GRANT ALL ON TABLE "maestro"."instagram_analyses" TO "authenticated";
GRANT ALL ON TABLE "maestro"."instagram_analyses" TO "service_role";



GRANT ALL ON TABLE "maestro"."linkedin_analyses" TO "anon";
GRANT ALL ON TABLE "maestro"."linkedin_analyses" TO "authenticated";
GRANT ALL ON TABLE "maestro"."linkedin_analyses" TO "service_role";



GRANT ALL ON TABLE "maestro"."paid_subscriptions" TO "anon";
GRANT ALL ON TABLE "maestro"."paid_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "maestro"."paid_subscriptions" TO "service_role";



GRANT ALL ON TABLE "maestro"."plans" TO "anon";
GRANT ALL ON TABLE "maestro"."plans" TO "authenticated";
GRANT ALL ON TABLE "maestro"."plans" TO "service_role";



GRANT ALL ON TABLE "maestro"."products" TO "anon";
GRANT ALL ON TABLE "maestro"."products" TO "authenticated";
GRANT ALL ON TABLE "maestro"."products" TO "service_role";



GRANT ALL ON TABLE "maestro"."profiles" TO "anon";
GRANT ALL ON TABLE "maestro"."profiles" TO "authenticated";
GRANT ALL ON TABLE "maestro"."profiles" TO "service_role";



GRANT ALL ON TABLE "maestro"."program_state" TO "anon";
GRANT ALL ON TABLE "maestro"."program_state" TO "authenticated";
GRANT ALL ON TABLE "maestro"."program_state" TO "service_role";



GRANT ALL ON TABLE "maestro"."saved_venues" TO "anon";
GRANT ALL ON TABLE "maestro"."saved_venues" TO "authenticated";
GRANT ALL ON TABLE "maestro"."saved_venues" TO "service_role";



GRANT ALL ON TABLE "maestro"."subscriptions" TO "anon";
GRANT ALL ON TABLE "maestro"."subscriptions" TO "authenticated";
GRANT ALL ON TABLE "maestro"."subscriptions" TO "service_role";



GRANT ALL ON TABLE "maestro"."tiktok_analyses" TO "anon";
GRANT ALL ON TABLE "maestro"."tiktok_analyses" TO "authenticated";
GRANT ALL ON TABLE "maestro"."tiktok_analyses" TO "service_role";



GRANT ALL ON TABLE "maestro"."user_roles" TO "anon";
GRANT ALL ON TABLE "maestro"."user_roles" TO "authenticated";
GRANT ALL ON TABLE "maestro"."user_roles" TO "service_role";



GRANT ALL ON TABLE "maestro"."website_analyses" TO "anon";
GRANT ALL ON TABLE "maestro"."website_analyses" TO "authenticated";
GRANT ALL ON TABLE "maestro"."website_analyses" TO "service_role";



GRANT ALL ON TABLE "match"."banners" TO "authenticated";
GRANT ALL ON TABLE "match"."banners" TO "service_role";



GRANT ALL ON TABLE "match"."branding" TO "authenticated";
GRANT ALL ON TABLE "match"."branding" TO "service_role";
GRANT SELECT ON TABLE "match"."branding" TO "anon";



GRANT ALL ON TABLE "match"."company_recommendations" TO "authenticated";
GRANT ALL ON TABLE "match"."company_recommendations" TO "service_role";



GRANT ALL ON TABLE "match"."deals" TO "authenticated";
GRANT ALL ON TABLE "match"."deals" TO "service_role";



GRANT ALL ON TABLE "match"."discounts" TO "authenticated";
GRANT ALL ON TABLE "match"."discounts" TO "service_role";



GRANT ALL ON TABLE "match"."dm_messages" TO "authenticated";
GRANT ALL ON TABLE "match"."dm_messages" TO "service_role";



GRANT ALL ON TABLE "match"."dm_threads" TO "authenticated";
GRANT ALL ON TABLE "match"."dm_threads" TO "service_role";



GRANT ALL ON TABLE "match"."featured_companies" TO "authenticated";
GRANT ALL ON TABLE "match"."featured_companies" TO "service_role";



GRANT ALL ON TABLE "match"."industries" TO "anon";
GRANT ALL ON TABLE "match"."industries" TO "authenticated";
GRANT ALL ON TABLE "match"."industries" TO "service_role";



GRANT ALL ON TABLE "match"."notification_templates" TO "authenticated";
GRANT ALL ON TABLE "match"."notification_templates" TO "service_role";



GRANT ALL ON TABLE "match"."product_images" TO "anon";
GRANT ALL ON TABLE "match"."product_images" TO "authenticated";
GRANT ALL ON TABLE "match"."product_images" TO "service_role";



GRANT ALL ON TABLE "match"."profile_products" TO "anon";
GRANT ALL ON TABLE "match"."profile_products" TO "authenticated";
GRANT ALL ON TABLE "match"."profile_products" TO "service_role";



GRANT ALL ON TABLE "match"."profile_tags" TO "anon";
GRANT ALL ON TABLE "match"."profile_tags" TO "authenticated";
GRANT ALL ON TABLE "match"."profile_tags" TO "service_role";



GRANT ALL ON TABLE "match"."profile_views" TO "authenticated";
GRANT ALL ON TABLE "match"."profile_views" TO "service_role";



GRANT ALL ON TABLE "match"."profiles" TO "anon";
GRANT ALL ON TABLE "match"."profiles" TO "authenticated";
GRANT ALL ON TABLE "match"."profiles" TO "service_role";



GRANT ALL ON TABLE "match"."referrals" TO "authenticated";
GRANT ALL ON TABLE "match"."referrals" TO "service_role";



GRANT ALL ON TABLE "match"."tags" TO "anon";
GRANT ALL ON TABLE "match"."tags" TO "authenticated";
GRANT ALL ON TABLE "match"."tags" TO "service_role";



GRANT ALL ON TABLE "match"."team" TO "authenticated";
GRANT ALL ON TABLE "match"."team" TO "service_role";



GRANT ALL ON TABLE "public"."brand_audit_sessions" TO "anon";
GRANT ALL ON TABLE "public"."brand_audit_sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."brand_audit_sessions" TO "service_role";



GRANT ALL ON TABLE "public"."chat_ai_suggestions" TO "anon";
GRANT ALL ON TABLE "public"."chat_ai_suggestions" TO "authenticated";
GRANT ALL ON TABLE "public"."chat_ai_suggestions" TO "service_role";



GRANT ALL ON TABLE "public"."chat_messages" TO "anon";
GRANT ALL ON TABLE "public"."chat_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."chat_messages" TO "service_role";



GRANT ALL ON TABLE "public"."chat_participants" TO "anon";
GRANT ALL ON TABLE "public"."chat_participants" TO "authenticated";
GRANT ALL ON TABLE "public"."chat_participants" TO "service_role";



GRANT ALL ON TABLE "public"."clint_forwarded_deals" TO "anon";
GRANT ALL ON TABLE "public"."clint_forwarded_deals" TO "authenticated";
GRANT ALL ON TABLE "public"."clint_forwarded_deals" TO "service_role";



GRANT ALL ON TABLE "public"."clint_sync_state" TO "anon";
GRANT ALL ON TABLE "public"."clint_sync_state" TO "authenticated";
GRANT ALL ON TABLE "public"."clint_sync_state" TO "service_role";



GRANT ALL ON TABLE "shared"."companies" TO "anon";
GRANT ALL ON TABLE "shared"."companies" TO "authenticated";
GRANT ALL ON TABLE "shared"."companies" TO "service_role";



GRANT ALL ON TABLE "public"."companies" TO "anon";
GRANT ALL ON TABLE "public"."companies" TO "authenticated";
GRANT ALL ON TABLE "public"."companies" TO "service_role";



GRANT ALL ON TABLE "public"."company_assignments" TO "anon";
GRANT ALL ON TABLE "public"."company_assignments" TO "authenticated";
GRANT ALL ON TABLE "public"."company_assignments" TO "service_role";



GRANT ALL ON TABLE "public"."company_contacts" TO "anon";
GRANT ALL ON TABLE "public"."company_contacts" TO "authenticated";
GRANT ALL ON TABLE "public"."company_contacts" TO "service_role";



GRANT ALL ON TABLE "public"."company_notes" TO "anon";
GRANT ALL ON TABLE "public"."company_notes" TO "authenticated";
GRANT ALL ON TABLE "public"."company_notes" TO "service_role";



GRANT ALL ON TABLE "public"."company_products" TO "anon";
GRANT ALL ON TABLE "public"."company_products" TO "authenticated";
GRANT ALL ON TABLE "public"."company_products" TO "service_role";



GRANT ALL ON TABLE "public"."company_tasks" TO "anon";
GRANT ALL ON TABLE "public"."company_tasks" TO "authenticated";
GRANT ALL ON TABLE "public"."company_tasks" TO "service_role";



GRANT ALL ON TABLE "public"."company_team_members" TO "anon";
GRANT ALL ON TABLE "public"."company_team_members" TO "authenticated";
GRANT ALL ON TABLE "public"."company_team_members" TO "service_role";



GRANT ALL ON TABLE "public"."company_timeline_events" TO "anon";
GRANT ALL ON TABLE "public"."company_timeline_events" TO "authenticated";
GRANT ALL ON TABLE "public"."company_timeline_events" TO "service_role";



GRANT ALL ON TABLE "public"."consultant_availability" TO "anon";
GRANT ALL ON TABLE "public"."consultant_availability" TO "authenticated";
GRANT ALL ON TABLE "public"."consultant_availability" TO "service_role";



GRANT ALL ON TABLE "public"."consultant_blocked_times" TO "anon";
GRANT ALL ON TABLE "public"."consultant_blocked_times" TO "authenticated";
GRANT ALL ON TABLE "public"."consultant_blocked_times" TO "service_role";



GRANT ALL ON TABLE "public"."consultant_blocks" TO "anon";
GRANT ALL ON TABLE "public"."consultant_blocks" TO "authenticated";
GRANT ALL ON TABLE "public"."consultant_blocks" TO "service_role";



GRANT ALL ON TABLE "public"."consultant_date_overrides" TO "anon";
GRANT ALL ON TABLE "public"."consultant_date_overrides" TO "authenticated";
GRANT ALL ON TABLE "public"."consultant_date_overrides" TO "service_role";



GRANT ALL ON TABLE "public"."consultant_holiday_overrides" TO "anon";
GRANT ALL ON TABLE "public"."consultant_holiday_overrides" TO "authenticated";
GRANT ALL ON TABLE "public"."consultant_holiday_overrides" TO "service_role";



GRANT ALL ON TABLE "public"."consultant_slots" TO "anon";
GRANT ALL ON TABLE "public"."consultant_slots" TO "authenticated";
GRANT ALL ON TABLE "public"."consultant_slots" TO "service_role";



GRANT ALL ON TABLE "public"."consulting_sessions" TO "anon";
GRANT ALL ON TABLE "public"."consulting_sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."consulting_sessions" TO "service_role";



GRANT ALL ON TABLE "public"."contacts_intake_pending" TO "anon";
GRANT ALL ON TABLE "public"."contacts_intake_pending" TO "authenticated";
GRANT ALL ON TABLE "public"."contacts_intake_pending" TO "service_role";



GRANT ALL ON TABLE "public"."cs_cronograma_event_attendees" TO "anon";
GRANT ALL ON TABLE "public"."cs_cronograma_event_attendees" TO "authenticated";
GRANT ALL ON TABLE "public"."cs_cronograma_event_attendees" TO "service_role";



GRANT ALL ON TABLE "public"."cs_cronograma_events" TO "anon";
GRANT ALL ON TABLE "public"."cs_cronograma_events" TO "authenticated";
GRANT ALL ON TABLE "public"."cs_cronograma_events" TO "service_role";



GRANT ALL ON TABLE "public"."diagnostic_answers" TO "anon";
GRANT ALL ON TABLE "public"."diagnostic_answers" TO "authenticated";
GRANT ALL ON TABLE "public"."diagnostic_answers" TO "service_role";



GRANT ALL ON TABLE "public"."diagnostic_block_scores" TO "anon";
GRANT ALL ON TABLE "public"."diagnostic_block_scores" TO "authenticated";
GRANT ALL ON TABLE "public"."diagnostic_block_scores" TO "service_role";



GRANT ALL ON TABLE "public"."diagnostic_blocks" TO "anon";
GRANT ALL ON TABLE "public"."diagnostic_blocks" TO "authenticated";
GRANT ALL ON TABLE "public"."diagnostic_blocks" TO "service_role";



GRANT ALL ON TABLE "public"."diagnostic_questions" TO "anon";
GRANT ALL ON TABLE "public"."diagnostic_questions" TO "authenticated";
GRANT ALL ON TABLE "public"."diagnostic_questions" TO "service_role";



GRANT ALL ON TABLE "public"."diagnostic_sessions" TO "anon";
GRANT ALL ON TABLE "public"."diagnostic_sessions" TO "authenticated";
GRANT ALL ON TABLE "public"."diagnostic_sessions" TO "service_role";



GRANT ALL ON TABLE "public"."diagnostic_templates" TO "anon";
GRANT ALL ON TABLE "public"."diagnostic_templates" TO "authenticated";
GRANT ALL ON TABLE "public"."diagnostic_templates" TO "service_role";



GRANT ALL ON TABLE "public"."email_events" TO "anon";
GRANT ALL ON TABLE "public"."email_events" TO "authenticated";
GRANT ALL ON TABLE "public"."email_events" TO "service_role";



GRANT ALL ON TABLE "public"."event_consultation_bookings" TO "anon";
GRANT ALL ON TABLE "public"."event_consultation_bookings" TO "authenticated";
GRANT ALL ON TABLE "public"."event_consultation_bookings" TO "service_role";



GRANT ALL ON TABLE "public"."event_consultation_days" TO "anon";
GRANT ALL ON TABLE "public"."event_consultation_days" TO "authenticated";
GRANT ALL ON TABLE "public"."event_consultation_days" TO "service_role";



GRANT ALL ON TABLE "public"."health_score_events" TO "anon";
GRANT ALL ON TABLE "public"."health_score_events" TO "authenticated";
GRANT ALL ON TABLE "public"."health_score_events" TO "service_role";



GRANT ALL ON TABLE "public"."match_vanguard_industries" TO "anon";
GRANT ALL ON TABLE "public"."match_vanguard_industries" TO "authenticated";
GRANT ALL ON TABLE "public"."match_vanguard_industries" TO "service_role";



GRANT ALL ON TABLE "public"."match_vanguard_interests" TO "anon";
GRANT ALL ON TABLE "public"."match_vanguard_interests" TO "authenticated";
GRANT ALL ON TABLE "public"."match_vanguard_interests" TO "service_role";



GRANT ALL ON TABLE "public"."match_vanguard_product_images" TO "anon";
GRANT ALL ON TABLE "public"."match_vanguard_product_images" TO "authenticated";
GRANT ALL ON TABLE "public"."match_vanguard_product_images" TO "service_role";



GRANT ALL ON TABLE "public"."match_vanguard_profile_products" TO "anon";
GRANT ALL ON TABLE "public"."match_vanguard_profile_products" TO "authenticated";
GRANT ALL ON TABLE "public"."match_vanguard_profile_products" TO "service_role";



GRANT ALL ON TABLE "public"."match_vanguard_profile_tags" TO "anon";
GRANT ALL ON TABLE "public"."match_vanguard_profile_tags" TO "authenticated";
GRANT ALL ON TABLE "public"."match_vanguard_profile_tags" TO "service_role";



GRANT ALL ON TABLE "public"."match_vanguard_profiles" TO "anon";
GRANT ALL ON TABLE "public"."match_vanguard_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."match_vanguard_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."match_vanguard_tags" TO "anon";
GRANT ALL ON TABLE "public"."match_vanguard_tags" TO "authenticated";
GRANT ALL ON TABLE "public"."match_vanguard_tags" TO "service_role";



GRANT ALL ON TABLE "public"."monitoria_presencas" TO "anon";
GRANT ALL ON TABLE "public"."monitoria_presencas" TO "authenticated";
GRANT ALL ON TABLE "public"."monitoria_presencas" TO "service_role";



GRANT ALL ON TABLE "public"."monitorias" TO "anon";
GRANT ALL ON TABLE "public"."monitorias" TO "authenticated";
GRANT ALL ON TABLE "public"."monitorias" TO "service_role";



GRANT ALL ON TABLE "public"."nps_questions" TO "anon";
GRANT ALL ON TABLE "public"."nps_questions" TO "authenticated";
GRANT ALL ON TABLE "public"."nps_questions" TO "service_role";



GRANT ALL ON TABLE "public"."nps_surveys" TO "anon";
GRANT ALL ON TABLE "public"."nps_surveys" TO "authenticated";
GRANT ALL ON TABLE "public"."nps_surveys" TO "service_role";



GRANT ALL ON TABLE "public"."products" TO "anon";
GRANT ALL ON TABLE "public"."products" TO "authenticated";
GRANT ALL ON TABLE "public"."products" TO "service_role";



GRANT ALL ON TABLE "shared"."profiles" TO "anon";
GRANT ALL ON TABLE "shared"."profiles" TO "authenticated";
GRANT ALL ON TABLE "shared"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."report_diffs" TO "anon";
GRANT ALL ON TABLE "public"."report_diffs" TO "authenticated";
GRANT ALL ON TABLE "public"."report_diffs" TO "service_role";



GRANT ALL ON TABLE "public"."staff_profiles" TO "anon";
GRANT ALL ON TABLE "public"."staff_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."staff_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."trilha_aula_comments" TO "anon";
GRANT ALL ON TABLE "public"."trilha_aula_comments" TO "authenticated";
GRANT ALL ON TABLE "public"."trilha_aula_comments" TO "service_role";



GRANT ALL ON TABLE "public"."trilha_aula_completions" TO "anon";
GRANT ALL ON TABLE "public"."trilha_aula_completions" TO "authenticated";
GRANT ALL ON TABLE "public"."trilha_aula_completions" TO "service_role";



GRANT ALL ON TABLE "public"."trilha_aula_likes" TO "anon";
GRANT ALL ON TABLE "public"."trilha_aula_likes" TO "authenticated";
GRANT ALL ON TABLE "public"."trilha_aula_likes" TO "service_role";



GRANT ALL ON TABLE "public"."trilha_aula_ratings" TO "anon";
GRANT ALL ON TABLE "public"."trilha_aula_ratings" TO "authenticated";
GRANT ALL ON TABLE "public"."trilha_aula_ratings" TO "service_role";



GRANT ALL ON TABLE "public"."trilha_aula_video_progress" TO "anon";
GRANT ALL ON TABLE "public"."trilha_aula_video_progress" TO "authenticated";
GRANT ALL ON TABLE "public"."trilha_aula_video_progress" TO "service_role";



GRANT ALL ON TABLE "public"."trilha_aulas" TO "anon";
GRANT ALL ON TABLE "public"."trilha_aulas" TO "authenticated";
GRANT ALL ON TABLE "public"."trilha_aulas" TO "service_role";



GRANT ALL ON TABLE "public"."trilha_modulos" TO "anon";
GRANT ALL ON TABLE "public"."trilha_modulos" TO "authenticated";
GRANT ALL ON TABLE "public"."trilha_modulos" TO "service_role";



GRANT ALL ON TABLE "public"."trilhas_questions" TO "anon";
GRANT ALL ON TABLE "public"."trilhas_questions" TO "authenticated";
GRANT ALL ON TABLE "public"."trilhas_questions" TO "service_role";



GRANT ALL ON TABLE "public"."trilhas_responses" TO "anon";
GRANT ALL ON TABLE "public"."trilhas_responses" TO "authenticated";
GRANT ALL ON TABLE "public"."trilhas_responses" TO "service_role";



GRANT ALL ON TABLE "public"."turing_events" TO "anon";
GRANT ALL ON TABLE "public"."turing_events" TO "authenticated";
GRANT ALL ON TABLE "public"."turing_events" TO "service_role";



GRANT ALL ON TABLE "public"."turing_messages" TO "anon";
GRANT ALL ON TABLE "public"."turing_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."turing_messages" TO "service_role";



GRANT ALL ON TABLE "public"."turing_participant_state" TO "anon";
GRANT ALL ON TABLE "public"."turing_participant_state" TO "authenticated";
GRANT ALL ON TABLE "public"."turing_participant_state" TO "service_role";



GRANT ALL ON TABLE "public"."turing_participants" TO "anon";
GRANT ALL ON TABLE "public"."turing_participants" TO "authenticated";
GRANT ALL ON TABLE "public"."turing_participants" TO "service_role";



GRANT ALL ON TABLE "public"."turing_personas" TO "anon";
GRANT ALL ON TABLE "public"."turing_personas" TO "authenticated";
GRANT ALL ON TABLE "public"."turing_personas" TO "service_role";



GRANT ALL ON TABLE "public"."turing_tts_quota" TO "anon";
GRANT ALL ON TABLE "public"."turing_tts_quota" TO "authenticated";
GRANT ALL ON TABLE "public"."turing_tts_quota" TO "service_role";



GRANT ALL ON TABLE "public"."user_onboarding" TO "anon";
GRANT ALL ON TABLE "public"."user_onboarding" TO "authenticated";
GRANT ALL ON TABLE "public"."user_onboarding" TO "service_role";



GRANT ALL ON TABLE "shared"."user_roles" TO "anon";
GRANT ALL ON TABLE "shared"."user_roles" TO "authenticated";
GRANT ALL ON TABLE "shared"."user_roles" TO "service_role";



GRANT ALL ON TABLE "public"."user_roles" TO "anon";
GRANT ALL ON TABLE "public"."user_roles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_roles" TO "service_role";



GRANT ALL ON TABLE "public"."whatsapp_instances" TO "anon";
GRANT ALL ON TABLE "public"."whatsapp_instances" TO "authenticated";
GRANT ALL ON TABLE "public"."whatsapp_instances" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."company_entitlements" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."company_entitlements" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."company_members" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."company_members" TO "service_role";



GRANT ALL ON TABLE "shared"."product_access" TO "anon";
GRANT ALL ON TABLE "shared"."product_access" TO "authenticated";
GRANT ALL ON TABLE "shared"."product_access" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."product_plans" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."product_plans" TO "service_role";
GRANT SELECT ON TABLE "shared"."product_plans" TO "anon";



GRANT ALL ON TABLE "shared"."product_visibility" TO "authenticated";
GRANT ALL ON TABLE "shared"."product_visibility" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."user_entitlements" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."user_entitlements" TO "service_role";



GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."user_roles_v2" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."user_roles_v2" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "atlas" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "atlas" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "atlas" GRANT ALL ON SEQUENCES TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "atlas" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "atlas" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "atlas" GRANT ALL ON FUNCTIONS TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "atlas" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "atlas" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "atlas" GRANT ALL ON TABLES TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "maestro" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "maestro" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "maestro" GRANT ALL ON SEQUENCES TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "maestro" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "maestro" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "maestro" GRANT ALL ON TABLES TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "match" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "match" GRANT ALL ON SEQUENCES TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "match" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "match" GRANT ALL ON TABLES TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































