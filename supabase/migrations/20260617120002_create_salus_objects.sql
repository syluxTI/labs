-- Salus product objects: enum, functions, tables, constraints, indexes, triggers,
-- RLS policies, grants, and realtime publication.
-- Mechanically extracted from the atlas DDL in baseline_prod_schema.sql (dependency
-- order preserved) and renamed atlas->salus / Atlas->Salus / ATLAS->SALUS, plus the
-- column atlas_expectations -> salus_expectations.
-- Depends on: the `salus` schema (companion schema migration) and the 'salus' value
-- on public.product_name (companion enum migration, runs earlier).

-- Functions are emitted before their referenced tables (pg_dump dependency order).
-- SQL-language functions validate their body at creation time, so defer that check
-- for this transaction — exactly what pg_dump does in the baseline dump.
SET check_function_bodies = false;

CREATE TYPE "salus"."app_role" AS ENUM (
    'student',
    'admin'
);

ALTER TYPE "salus"."app_role" OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "salus"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF p_user_ids IS NULL OR array_length(p_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = now()
  WHERE user_id = ANY(p_user_ids)
    AND product = 'salus'
    AND revoked_at IS NULL;

  DELETE FROM salus.user_roles
  WHERE user_id = ANY(p_user_ids)
    AND role <> 'admin';

  RETURN array_length(p_user_ids, 1);
END;
$$;

ALTER FUNCTION "salus"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "salus"."business_profiles_touch_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

ALTER FUNCTION "salus"."business_profiles_touch_updated_at"() OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "salus"."ensure_user_role"() RETURNS "salus"."app_role"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public'
    AS $$
DECLARE
  v_user_id         uuid := auth.uid();
  v_role            salus.app_role;
  v_is_global_admin boolean;
  v_email           text;
  v_full_name       text;
BEGIN
  IF v_user_id IS NULL THEN RETURN NULL; END IF;

  SELECT role INTO v_role FROM salus.user_roles WHERE user_id = v_user_id LIMIT 1;
  IF v_role IS NOT NULL THEN
    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO salus.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;
    RETURN v_role;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = v_user_id AND role = 'admin'
  ) INTO v_is_global_admin;

  IF v_is_global_admin THEN
    INSERT INTO salus.user_roles (user_id, role)
    VALUES (v_user_id, 'admin')
    ON CONFLICT (user_id) DO UPDATE SET role = 'admin'
    RETURNING role INTO v_role;

    SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
      INTO v_email, v_full_name
    FROM auth.users WHERE id = v_user_id;
    INSERT INTO salus.business_profiles (user_id, email, full_name)
    VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
    ON CONFLICT (user_id) DO NOTHING;

    RETURN v_role;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM shared.product_access
    WHERE user_id = v_user_id
      AND product = 'salus'
      AND revoked_at IS NULL
  ) THEN
    RETURN NULL;
  END IF;

  INSERT INTO salus.user_roles (user_id, role)
  VALUES (v_user_id, 'student')
  ON CONFLICT (user_id) DO NOTHING
  RETURNING role INTO v_role;

  IF v_role IS NULL THEN
    SELECT role INTO v_role FROM salus.user_roles WHERE user_id = v_user_id LIMIT 1;
  END IF;

  SELECT email, COALESCE(raw_user_meta_data->>'full_name', email)
    INTO v_email, v_full_name
  FROM auth.users WHERE id = v_user_id;
  INSERT INTO salus.business_profiles (user_id, email, full_name)
  VALUES (v_user_id, COALESCE(v_email, ''), COALESCE(v_full_name, v_email, ''))
  ON CONFLICT (user_id) DO NOTHING;

  RETURN v_role;
END;
$$;

ALTER FUNCTION "salus"."ensure_user_role"() OWNER TO "postgres";

COMMENT ON FUNCTION "salus"."ensure_user_role"() IS 'Self-heal RPC. Returns the caller''s salus.user_roles.role; if missing, provisions ''admin'' for global admins (any role=admin in v2) and ''student'' for users with an active salus entitlement. Otherwise returns NULL.';

CREATE OR REPLACE FUNCTION "salus"."has_access"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'salus', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = auth.uid()
      AND (product = 'salus' OR role = 'admin')
  )
  OR shared.has_active_entitlement(auth.uid(), 'salus'::public.product_name);
$$;

ALTER FUNCTION "salus"."has_access"() OWNER TO "postgres";

COMMENT ON FUNCTION "salus"."has_access"() IS 'Returns true if the user has an salus-scoped v2 role, is a global admin, or has an active shared.product_access entry for product=''salus''.';

CREATE OR REPLACE FUNCTION "salus"."has_active_event"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'salus', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM salus.enrollment_events
    WHERE active = true
  );
$$;

ALTER FUNCTION "salus"."has_active_event"() OWNER TO "postgres";

COMMENT ON FUNCTION "salus"."has_active_event"() IS 'True iff at least one salus.enrollment_events row has active=true. Anon-callable so /salus/login can decide whether to show the code form or the "expired" screen.';

CREATE OR REPLACE FUNCTION "salus"."is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'shared', 'salus', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = auth.uid()
      AND role = 'admin'
  );
$$;

ALTER FUNCTION "salus"."is_admin"() OWNER TO "postgres";

COMMENT ON FUNCTION "salus"."is_admin"() IS 'Returns true if the calling user has role=admin in shared.user_roles_v2 for ANY product. Global admins are implicit Salus admins.';

CREATE OR REPLACE FUNCTION "salus"."restore_event_users_access"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT salus.is_admin() THEN
    RAISE EXCEPTION 'Only Salus admins can restore event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM salus.event_enrollments
  WHERE event_id = p_event_id;

  IF v_user_ids IS NULL OR array_length(v_user_ids, 1) IS NULL THEN
    RETURN 0;
  END IF;

  UPDATE shared.product_access
  SET revoked_at = NULL
  WHERE user_id = ANY(v_user_ids)
    AND product = 'salus';

  INSERT INTO shared.product_access (user_id, product, granted_at, revoked_at)
  SELECT u, 'salus', now(), NULL
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id, product) DO UPDATE SET revoked_at = NULL;

  INSERT INTO salus.user_roles (user_id, role)
  SELECT u, 'student'::salus.app_role
  FROM unnest(v_user_ids) AS u
  ON CONFLICT (user_id) DO NOTHING;

  RETURN array_length(v_user_ids, 1);
END;
$$;

ALTER FUNCTION "salus"."restore_event_users_access"("p_event_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "salus"."restore_event_users_access"("p_event_id" "uuid") IS 'Restores Salus access (clears shared.product_access.revoked_at and re-inserts salus.user_roles as student) for every user enrolled in the given event. Inverse of revoke_event_users_access. Admin-only. Returns the count of users targeted.';

CREATE OR REPLACE FUNCTION "salus"."revoke_event_users_access"("p_event_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  IF NOT salus.is_admin() THEN
    RAISE EXCEPTION 'Only Salus admins can revoke event access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT array_agg(user_id) INTO v_user_ids
  FROM salus.event_enrollments
  WHERE event_id = p_event_id;

  RETURN salus._revoke_users_access_internal(v_user_ids);
END;
$$;

ALTER FUNCTION "salus"."revoke_event_users_access"("p_event_id" "uuid") OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "salus"."revoke_user_access"("p_user_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NOT salus.is_admin() THEN
    RAISE EXCEPTION 'Only Salus admins can revoke user access'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_user_id IS NULL THEN RETURN 0; END IF;
  RETURN salus._revoke_users_access_internal(ARRAY[p_user_id]);
END;
$$;

ALTER FUNCTION "salus"."revoke_user_access"("p_user_id" "uuid") OWNER TO "postgres";

COMMENT ON FUNCTION "salus"."revoke_user_access"("p_user_id" "uuid") IS 'Revokes Salus access for a single user (soft-deletes shared.product_access, hard-deletes salus.user_roles; admins are skipped by the internal helper). Admin-only. Returns 1 on success, 0 if no user_id was provided.';

CREATE OR REPLACE FUNCTION "salus"."revoke_users_on_event_delete"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_user_ids uuid[];
BEGIN
  SELECT array_agg(user_id) INTO v_user_ids
  FROM salus.event_enrollments
  WHERE event_id = OLD.id;

  PERFORM salus._revoke_users_access_internal(v_user_ids);
  RETURN OLD;
END;
$$;

ALTER FUNCTION "salus"."revoke_users_on_event_delete"() OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "salus"."toggle_essenciais"("target" integer) RETURNS integer[]
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'public', 'pg_temp'
    AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT salus.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE salus.program_state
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

ALTER FUNCTION "salus"."toggle_essenciais"("target" integer) OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "salus"."toggle_module"("target" integer) RETURNS integer[]
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'public', 'pg_temp'
    AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT salus.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE salus.program_state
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

ALTER FUNCTION "salus"."toggle_module"("target" integer) OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "salus"."toggle_tool"("target" integer) RETURNS integer[]
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'salus', 'public', 'pg_temp'
    AS $$
DECLARE
  result INTEGER[];
BEGIN
  IF NOT salus.is_admin() THEN
    RAISE EXCEPTION 'Only admins can change program state'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF target < 1 THEN
    RAISE EXCEPTION 'target must be >= 1';
  END IF;

  UPDATE salus.program_state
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

ALTER FUNCTION "salus"."toggle_tool"("target" integer) OWNER TO "postgres";

CREATE OR REPLACE FUNCTION "salus"."validate_active_event_code"("p_code" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'salus', 'public', 'pg_temp'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM salus.enrollment_events
    WHERE active = true
      AND access_code = trim(p_code)
  );
$$;

ALTER FUNCTION "salus"."validate_active_event_code"("p_code" "text") OWNER TO "postgres";

COMMENT ON FUNCTION "salus"."validate_active_event_code"("p_code" "text") IS 'True iff the supplied code matches the access_code of some active enrollment_event. Used by /salus/login to gate the email/password form behind the código do dia.';

CREATE TABLE IF NOT EXISTS "salus"."activity_definitions" (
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

ALTER TABLE "salus"."activity_definitions" OWNER TO "postgres";

COMMENT ON COLUMN "salus"."activity_definitions"."kind" IS 'aplique_agora = structured form; ia_na_pratica = single-paste chat tool; revisor = end-of-block IA validator.';

COMMENT ON COLUMN "salus"."activity_definitions"."system_prompt" IS 'Pre-canned system prompt for ia_na_pratica + revisor activities. NULL for aplique_agora.';

CREATE TABLE IF NOT EXISTS "salus"."activity_submissions" (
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

ALTER TABLE "salus"."activity_submissions" OWNER TO "postgres";

COMMENT ON TABLE "salus"."activity_submissions" IS 'Per-attempt history of Salus activity submissions. activity_key references the catalog in salus.activity_definitions.';

CREATE TABLE IF NOT EXISTS "salus"."business_profiles" (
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
    "salus_expectations" "text",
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

ALTER TABLE "salus"."business_profiles" OWNER TO "postgres";

COMMENT ON TABLE "salus"."business_profiles" IS 'Single source of truth for an Salus user''s business profile. Same shape as maestro.business_profiles; kept separate so Salus content can diverge.';

CREATE TABLE IF NOT EXISTS "salus"."enrollment_events" (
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

ALTER TABLE "salus"."enrollment_events" OWNER TO "postgres";

COMMENT ON TABLE "salus"."enrollment_events" IS 'Salus event catalog. One row per live cohort event. access_code retained for parity with Maestro tooling; Salus login is standard BRL Labs auth.';

CREATE TABLE IF NOT EXISTS "salus"."event_enrollments" (
    "user_id" "uuid" NOT NULL,
    "event_id" "uuid" NOT NULL,
    "enrolled_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE "salus"."event_enrollments" OWNER TO "postgres";

COMMENT ON TABLE "salus"."event_enrollments" IS 'Cohort metadata: an Salus user enrolled via a specific event.';

CREATE TABLE IF NOT EXISTS "salus"."program_state" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "unlocked_modules" integer[] DEFAULT '{}'::integer[] NOT NULL,
    "unlocked_tools" integer[] DEFAULT '{}'::integer[] NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    "blocked_essenciais" integer[] DEFAULT '{}'::integer[] NOT NULL
);

ALTER TABLE ONLY "salus"."program_state" REPLICA IDENTITY FULL;

ALTER TABLE "salus"."program_state" OWNER TO "postgres";

COMMENT ON TABLE "salus"."program_state" IS 'Singleton row. unlocked_modules / unlocked_tools are arrays of 1-based positions admins toggle on/off. Realtime-published so all student clients see unlock changes immediately.';

CREATE TABLE IF NOT EXISTS "salus"."user_roles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "salus"."app_role" DEFAULT 'student'::"salus"."app_role" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);

ALTER TABLE "salus"."user_roles" OWNER TO "postgres";

ALTER TABLE ONLY "salus"."activity_definitions"
    ADD CONSTRAINT "activity_definitions_pkey" PRIMARY KEY ("activity_key");

ALTER TABLE ONLY "salus"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "salus"."business_profiles"
    ADD CONSTRAINT "business_profiles_pkey" PRIMARY KEY ("user_id");

ALTER TABLE ONLY "salus"."enrollment_events"
    ADD CONSTRAINT "enrollment_events_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "salus"."enrollment_events"
    ADD CONSTRAINT "enrollment_events_slug_key" UNIQUE ("slug");

ALTER TABLE ONLY "salus"."event_enrollments"
    ADD CONSTRAINT "event_enrollments_pkey" PRIMARY KEY ("user_id");

ALTER TABLE ONLY "salus"."program_state"
    ADD CONSTRAINT "program_state_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "salus"."user_roles"
    ADD CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id");

ALTER TABLE ONLY "salus"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_key" UNIQUE ("user_id");

CREATE INDEX "activity_submissions_user_day_bloco_key_idx" ON "salus"."activity_submissions" USING "btree" ("user_id", "day", "bloco_id", "activity_key", "created_at" DESC);

CREATE INDEX "idx_salus_activity_submissions_user_key_created" ON "salus"."activity_submissions" USING "btree" ("user_id", "activity_key", "created_at" DESC);

CREATE INDEX "idx_salus_business_profiles_email" ON "salus"."business_profiles" USING "btree" ("lower"("email"));

CREATE INDEX "idx_salus_event_enrollments_event" ON "salus"."event_enrollments" USING "btree" ("event_id");

CREATE UNIQUE INDEX "uq_salus_activity_definitions_position" ON "salus"."activity_definitions" USING "btree" ("day", "bloco_id", "order_in_block");

CREATE OR REPLACE TRIGGER "trg_salus_business_profiles_touch_updated_at" BEFORE UPDATE ON "salus"."business_profiles" FOR EACH ROW EXECUTE FUNCTION "salus"."business_profiles_touch_updated_at"();

CREATE OR REPLACE TRIGGER "trg_revoke_users_on_event_delete" BEFORE DELETE ON "salus"."enrollment_events" FOR EACH ROW EXECUTE FUNCTION "salus"."revoke_users_on_event_delete"();

ALTER TABLE ONLY "salus"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_activity_key_fkey" FOREIGN KEY ("activity_key") REFERENCES "salus"."activity_definitions"("activity_key") ON UPDATE CASCADE;

ALTER TABLE ONLY "salus"."activity_submissions"
    ADD CONSTRAINT "activity_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "salus"."business_profiles"
    ADD CONSTRAINT "business_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "salus"."enrollment_events"
    ADD CONSTRAINT "enrollment_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;

ALTER TABLE ONLY "salus"."event_enrollments"
    ADD CONSTRAINT "event_enrollments_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "salus"."enrollment_events"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "salus"."event_enrollments"
    ADD CONSTRAINT "event_enrollments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

ALTER TABLE ONLY "salus"."program_state"
    ADD CONSTRAINT "program_state_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");

ALTER TABLE ONLY "salus"."user_roles"
    ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;

CREATE POLICY "Admins manage activity definitions" ON "salus"."activity_definitions" USING ("salus"."is_admin"()) WITH CHECK ("salus"."is_admin"());

CREATE POLICY "Admins manage salus roles" ON "salus"."user_roles" USING ("salus"."is_admin"()) WITH CHECK ("salus"."is_admin"());

CREATE POLICY "Admins manage business profiles" ON "salus"."business_profiles" USING ("salus"."is_admin"()) WITH CHECK ("salus"."is_admin"());

CREATE POLICY "Admins manage enrollment events" ON "salus"."enrollment_events" USING ("salus"."is_admin"()) WITH CHECK ("salus"."is_admin"());

CREATE POLICY "Admins manage enrollments" ON "salus"."event_enrollments" USING ("salus"."is_admin"()) WITH CHECK ("salus"."is_admin"());

CREATE POLICY "Admins read all salus roles" ON "salus"."user_roles" FOR SELECT USING ("salus"."is_admin"());

CREATE POLICY "Admins read all business profiles" ON "salus"."business_profiles" FOR SELECT USING ("salus"."is_admin"());

CREATE POLICY "Admins read all enrollments" ON "salus"."event_enrollments" FOR SELECT USING ("salus"."is_admin"());

CREATE POLICY "Admins read enrollment events" ON "salus"."enrollment_events" FOR SELECT USING ("salus"."is_admin"());

CREATE POLICY "Admins update program state" ON "salus"."program_state" FOR UPDATE USING ("salus"."is_admin"()) WITH CHECK ("salus"."is_admin"());

CREATE POLICY "Admins view all submissions" ON "salus"."activity_submissions" FOR SELECT USING ("salus"."is_admin"());

CREATE POLICY "Salus users read activity definitions" ON "salus"."activity_definitions" FOR SELECT USING ("salus"."has_access"());

CREATE POLICY "Salus users read program state" ON "salus"."program_state" FOR SELECT USING ("salus"."has_access"());

CREATE POLICY "Users insert own business profile" ON "salus"."business_profiles" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));

CREATE POLICY "Users insert own submissions" ON "salus"."activity_submissions" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));

CREATE POLICY "Users read own salus role" ON "salus"."user_roles" FOR SELECT USING (("auth"."uid"() = "user_id"));

CREATE POLICY "Users read own business profile" ON "salus"."business_profiles" FOR SELECT USING (("auth"."uid"() = "user_id"));

CREATE POLICY "Users read own enrollment" ON "salus"."event_enrollments" FOR SELECT USING (("auth"."uid"() = "user_id"));

CREATE POLICY "Users update own business profile" ON "salus"."business_profiles" FOR UPDATE USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));

CREATE POLICY "Users view own submissions" ON "salus"."activity_submissions" FOR SELECT USING (("auth"."uid"() = "user_id"));

ALTER TABLE "salus"."activity_definitions" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "salus"."activity_submissions" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "salus"."business_profiles" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "salus"."enrollment_events" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "salus"."event_enrollments" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "salus"."program_state" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "salus"."user_roles" ENABLE ROW LEVEL SECURITY;

ALTER PUBLICATION "supabase_realtime" ADD TABLE ONLY "salus"."program_state";

REVOKE ALL ON FUNCTION "salus"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) FROM PUBLIC;

GRANT ALL ON FUNCTION "salus"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) TO "anon";

GRANT ALL ON FUNCTION "salus"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) TO "authenticated";

GRANT ALL ON FUNCTION "salus"."_revoke_users_access_internal"("p_user_ids" "uuid"[]) TO "service_role";

GRANT ALL ON FUNCTION "salus"."business_profiles_touch_updated_at"() TO "anon";

GRANT ALL ON FUNCTION "salus"."business_profiles_touch_updated_at"() TO "authenticated";

GRANT ALL ON FUNCTION "salus"."business_profiles_touch_updated_at"() TO "service_role";

REVOKE ALL ON FUNCTION "salus"."ensure_user_role"() FROM PUBLIC;

GRANT ALL ON FUNCTION "salus"."ensure_user_role"() TO "authenticated";

GRANT ALL ON FUNCTION "salus"."ensure_user_role"() TO "anon";

GRANT ALL ON FUNCTION "salus"."ensure_user_role"() TO "service_role";

GRANT ALL ON FUNCTION "salus"."has_access"() TO "authenticated";

GRANT ALL ON FUNCTION "salus"."has_access"() TO "anon";

GRANT ALL ON FUNCTION "salus"."has_access"() TO "service_role";

REVOKE ALL ON FUNCTION "salus"."has_active_event"() FROM PUBLIC;

GRANT ALL ON FUNCTION "salus"."has_active_event"() TO "anon";

GRANT ALL ON FUNCTION "salus"."has_active_event"() TO "authenticated";

GRANT ALL ON FUNCTION "salus"."has_active_event"() TO "service_role";

GRANT ALL ON FUNCTION "salus"."is_admin"() TO "authenticated";

GRANT ALL ON FUNCTION "salus"."is_admin"() TO "anon";

GRANT ALL ON FUNCTION "salus"."is_admin"() TO "service_role";

REVOKE ALL ON FUNCTION "salus"."restore_event_users_access"("p_event_id" "uuid") FROM PUBLIC;

GRANT ALL ON FUNCTION "salus"."restore_event_users_access"("p_event_id" "uuid") TO "authenticated";

GRANT ALL ON FUNCTION "salus"."restore_event_users_access"("p_event_id" "uuid") TO "anon";

GRANT ALL ON FUNCTION "salus"."restore_event_users_access"("p_event_id" "uuid") TO "service_role";

REVOKE ALL ON FUNCTION "salus"."revoke_event_users_access"("p_event_id" "uuid") FROM PUBLIC;

GRANT ALL ON FUNCTION "salus"."revoke_event_users_access"("p_event_id" "uuid") TO "authenticated";

GRANT ALL ON FUNCTION "salus"."revoke_event_users_access"("p_event_id" "uuid") TO "anon";

GRANT ALL ON FUNCTION "salus"."revoke_event_users_access"("p_event_id" "uuid") TO "service_role";

REVOKE ALL ON FUNCTION "salus"."revoke_user_access"("p_user_id" "uuid") FROM PUBLIC;

GRANT ALL ON FUNCTION "salus"."revoke_user_access"("p_user_id" "uuid") TO "authenticated";

GRANT ALL ON FUNCTION "salus"."revoke_user_access"("p_user_id" "uuid") TO "anon";

GRANT ALL ON FUNCTION "salus"."revoke_user_access"("p_user_id" "uuid") TO "service_role";

GRANT ALL ON FUNCTION "salus"."revoke_users_on_event_delete"() TO "anon";

GRANT ALL ON FUNCTION "salus"."revoke_users_on_event_delete"() TO "authenticated";

GRANT ALL ON FUNCTION "salus"."revoke_users_on_event_delete"() TO "service_role";

GRANT ALL ON FUNCTION "salus"."toggle_essenciais"("target" integer) TO "anon";

GRANT ALL ON FUNCTION "salus"."toggle_essenciais"("target" integer) TO "authenticated";

GRANT ALL ON FUNCTION "salus"."toggle_essenciais"("target" integer) TO "service_role";

REVOKE ALL ON FUNCTION "salus"."toggle_module"("target" integer) FROM PUBLIC;

GRANT ALL ON FUNCTION "salus"."toggle_module"("target" integer) TO "authenticated";

GRANT ALL ON FUNCTION "salus"."toggle_module"("target" integer) TO "anon";

GRANT ALL ON FUNCTION "salus"."toggle_module"("target" integer) TO "service_role";

REVOKE ALL ON FUNCTION "salus"."toggle_tool"("target" integer) FROM PUBLIC;

GRANT ALL ON FUNCTION "salus"."toggle_tool"("target" integer) TO "authenticated";

GRANT ALL ON FUNCTION "salus"."toggle_tool"("target" integer) TO "anon";

GRANT ALL ON FUNCTION "salus"."toggle_tool"("target" integer) TO "service_role";

REVOKE ALL ON FUNCTION "salus"."validate_active_event_code"("p_code" "text") FROM PUBLIC;

GRANT ALL ON FUNCTION "salus"."validate_active_event_code"("p_code" "text") TO "anon";

GRANT ALL ON FUNCTION "salus"."validate_active_event_code"("p_code" "text") TO "authenticated";

GRANT ALL ON FUNCTION "salus"."validate_active_event_code"("p_code" "text") TO "service_role";

GRANT ALL ON TABLE "salus"."activity_definitions" TO "authenticated";

GRANT ALL ON TABLE "salus"."activity_definitions" TO "anon";

GRANT ALL ON TABLE "salus"."activity_definitions" TO "service_role";

GRANT ALL ON TABLE "salus"."activity_submissions" TO "authenticated";

GRANT ALL ON TABLE "salus"."activity_submissions" TO "anon";

GRANT ALL ON TABLE "salus"."activity_submissions" TO "service_role";

GRANT ALL ON TABLE "salus"."business_profiles" TO "authenticated";

GRANT ALL ON TABLE "salus"."business_profiles" TO "anon";

GRANT ALL ON TABLE "salus"."business_profiles" TO "service_role";

GRANT ALL ON TABLE "salus"."enrollment_events" TO "authenticated";

GRANT ALL ON TABLE "salus"."enrollment_events" TO "anon";

GRANT ALL ON TABLE "salus"."enrollment_events" TO "service_role";

GRANT ALL ON TABLE "salus"."event_enrollments" TO "authenticated";

GRANT ALL ON TABLE "salus"."event_enrollments" TO "anon";

GRANT ALL ON TABLE "salus"."event_enrollments" TO "service_role";

GRANT ALL ON TABLE "salus"."program_state" TO "authenticated";

GRANT ALL ON TABLE "salus"."program_state" TO "anon";

GRANT ALL ON TABLE "salus"."program_state" TO "service_role";

GRANT ALL ON TABLE "salus"."user_roles" TO "authenticated";

GRANT ALL ON TABLE "salus"."user_roles" TO "anon";

GRANT ALL ON TABLE "salus"."user_roles" TO "service_role";
