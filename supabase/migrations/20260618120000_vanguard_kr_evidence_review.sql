-- Validação de evidências de KR pelo consultor (Vanguard) — BRL-109.
--
-- Hoje o cliente marca ações da KR como concluídas e anexa evidência no JSON
-- consulting_sessions.planning_progress, mas não há retorno do consultor: ele só
-- descobre se mandou certo ~1 mês depois, na reunião. Esta migration replica o
-- padrão do CORE Fase 5 (core.plan_action_progress + rejection history + trigger)
-- para o Vanguard:
--
--   • vanguard.kr_evidence_review     — uma linha por (sessão, KR, ação) enviada,
--     com estado submitted | approved | rejected + justificativa.
--   • vanguard.kr_evidence_rejections — snapshot de cada reprovação (histórico),
--     alimentado por trigger; clients só leem.
--   • trigger de gating: quando TODAS as ações da KR ficam approved, avança o
--     journey_status do cliente de action_plan_krN_doing → meeting_krN_pending_schedule.
--     Enquanto não aprovado, o cliente fica bloqueado (não agenda a próxima reunião).
--
-- Mora em `vanguard` espelhando nps_surveys (também per-KR, do cliente) e mantém
-- FKs cross-schema legais para public.consulting_sessions e shared.companies.

-- ─────────────────────────────────────────────────────────────────────────────
-- Tabela principal: estado de revisão da prova de cada ação da KR.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "vanguard"."kr_evidence_review" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "consulting_session_id" "uuid" NOT NULL,
    "kr_number" integer NOT NULL,
    "action_index" integer NOT NULL,
    "action_title" "text",
    -- A prova enviada pelo cliente.
    "evidence_note" "text",
    "evidence_file_url" "text",
    "evidence_file_name" "text",
    -- O ciclo de revisão.
    "evidence_status" "text" DEFAULT 'submitted'::"text" NOT NULL,
    "evidence_rejection_reason" "text",
    "evidence_submitted_at" timestamp with time zone DEFAULT "now"(),
    "evidence_reviewed_at" timestamp with time zone,
    "evidence_reviewed_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "kr_evidence_review_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kr_evidence_review_status_check"
        CHECK ("evidence_status" = ANY (ARRAY['submitted'::"text", 'approved'::"text", 'rejected'::"text"])),
    CONSTRAINT "kr_evidence_review_kr_number_check" CHECK (("kr_number" >= 1) AND ("kr_number" <= 6)),
    CONSTRAINT "kr_evidence_review_company_id_fkey"
        FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE,
    CONSTRAINT "kr_evidence_review_consulting_session_id_fkey"
        FOREIGN KEY ("consulting_session_id") REFERENCES "public"."consulting_sessions"("id") ON DELETE CASCADE,
    CONSTRAINT "kr_evidence_review_reviewed_by_fkey"
        FOREIGN KEY ("evidence_reviewed_by") REFERENCES "shared"."profiles"("id"),
    CONSTRAINT "uq_kr_evidence_review_session_kr_action"
        UNIQUE ("consulting_session_id", "kr_number", "action_index")
);

ALTER TABLE "vanguard"."kr_evidence_review" OWNER TO "postgres";

COMMENT ON TABLE "vanguard"."kr_evidence_review" IS
    'Revisão da prova de execução de cada ação de KR (Vanguard). submitted → approved | rejected. Espelha o fluxo do Kanban Fase 5 do CORE.';
COMMENT ON COLUMN "vanguard"."kr_evidence_review"."evidence_status" IS
    'submitted = aguardando consultor · approved = aprovada · rejected = ajustes solicitados (cliente reenvia).';

CREATE INDEX IF NOT EXISTS "idx_kr_evidence_review_company"
    ON "vanguard"."kr_evidence_review" USING "btree" ("company_id");
CREATE INDEX IF NOT EXISTS "idx_kr_evidence_review_session"
    ON "vanguard"."kr_evidence_review" USING "btree" ("consulting_session_id", "kr_number");
CREATE INDEX IF NOT EXISTS "idx_kr_evidence_review_status"
    ON "vanguard"."kr_evidence_review" USING "btree" ("evidence_status");

-- ─────────────────────────────────────────────────────────────────────────────
-- Histórico de reprovações: snapshot do que foi enviado em cada rejeição, para o
-- consultor comparar a evolução entre os reenvios. Só o trigger escreve.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "vanguard"."kr_evidence_rejections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "review_id" "uuid" NOT NULL,
    "company_id" "uuid" NOT NULL,
    "consulting_session_id" "uuid" NOT NULL,
    "kr_number" integer NOT NULL,
    "action_index" integer NOT NULL,
    "action_title" "text",
    -- Snapshot da prova como estava quando foi rejeitada.
    "evidence_note" "text",
    "evidence_file_url" "text",
    "evidence_file_name" "text",
    "evidence_submitted_at" timestamp with time zone,
    -- A rejeição em si.
    "rejection_reason" "text" NOT NULL,
    "rejected_by" "uuid",
    "rejected_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "kr_evidence_rejections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kr_evidence_rejections_review_id_fkey"
        FOREIGN KEY ("review_id") REFERENCES "vanguard"."kr_evidence_review"("id") ON DELETE CASCADE
);

ALTER TABLE "vanguard"."kr_evidence_rejections" OWNER TO "postgres";

COMMENT ON TABLE "vanguard"."kr_evidence_rejections" IS
    'Snapshot de cada prova de KR reprovada pelo consultor (Vanguard). Inserido por trigger em kr_evidence_review; clients só leem.';

CREATE INDEX IF NOT EXISTS "idx_kr_evidence_rejections_company"
    ON "vanguard"."kr_evidence_rejections" USING "btree" ("company_id");
CREATE INDEX IF NOT EXISTS "idx_kr_evidence_rejections_review"
    ON "vanguard"."kr_evidence_rejections" USING "btree" ("review_id", "rejected_at" DESC);

-- ─────────────────────────────────────────────────────────────────────────────
-- Trigger 1 — grava o snapshot na transição * → rejected. SECURITY DEFINER para
-- inserir sem policy de escrita para authenticated.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION "vanguard"."log_kr_evidence_rejection"()
RETURNS "trigger"
LANGUAGE "plpgsql"
SECURITY DEFINER
SET "search_path" TO ''
AS $$
BEGIN
  INSERT INTO "vanguard"."kr_evidence_rejections" (
    "review_id", "company_id", "consulting_session_id", "kr_number", "action_index", "action_title",
    "evidence_note", "evidence_file_url", "evidence_file_name", "evidence_submitted_at",
    "rejection_reason", "rejected_by", "rejected_at"
  ) VALUES (
    NEW."id", NEW."company_id", NEW."consulting_session_id", NEW."kr_number", NEW."action_index", NEW."action_title",
    NEW."evidence_note", NEW."evidence_file_url", NEW."evidence_file_name", NEW."evidence_submitted_at",
    COALESCE(NEW."evidence_rejection_reason", 'Sem justificativa'),
    NEW."evidence_reviewed_by",
    COALESCE(NEW."evidence_reviewed_at", "now"())
  );
  RETURN NEW;
END;
$$;

ALTER FUNCTION "vanguard"."log_kr_evidence_rejection"() OWNER TO "postgres";

-- Fire on the transition TO rejected for both UPDATE (normal resubmit cycle) and INSERT
-- (consultant rejecting a legacy completed action that had no review row yet).
DROP TRIGGER IF EXISTS "log_kr_evidence_rejection" ON "vanguard"."kr_evidence_review";
DROP TRIGGER IF EXISTS "log_kr_evidence_rejection_ins" ON "vanguard"."kr_evidence_review";
CREATE TRIGGER "log_kr_evidence_rejection_ins"
    AFTER INSERT ON "vanguard"."kr_evidence_review"
    FOR EACH ROW
    WHEN (NEW."evidence_status" = 'rejected')
    EXECUTE FUNCTION "vanguard"."log_kr_evidence_rejection"();
DROP TRIGGER IF EXISTS "log_kr_evidence_rejection_upd" ON "vanguard"."kr_evidence_review";
CREATE TRIGGER "log_kr_evidence_rejection_upd"
    AFTER UPDATE ON "vanguard"."kr_evidence_review"
    FOR EACH ROW
    WHEN (NEW."evidence_status" = 'rejected' AND OLD."evidence_status" IS DISTINCT FROM 'rejected')
    EXECUTE FUNCTION "vanguard"."log_kr_evidence_rejection"();

-- ─────────────────────────────────────────────────────────────────────────────
-- Trigger 2 — gating bloqueante. Quando uma ação é aprovada, se TODAS as ações da
-- KR (conforme o cronograma em implementation_timeline) estiverem approved, libera
-- o cliente: action_plan_krN_doing → meeting_krN_pending_schedule. O guard por
-- journey_status atual mantém o avanço forward-only e idempotente.
-- ─────────────────────────────────────────────────────────────────────────────
-- search_path is intentionally NOT '' here: updating shared.companies fires the
-- existing log_journey_status_change trigger, which references public.company_timeline_events
-- unqualified and has no search_path of its own (it inherits ours). All references in
-- THIS function are fully schema-qualified, so a broad search_path is safe.
CREATE OR REPLACE FUNCTION "vanguard"."advance_kr_gate_on_approval"()
RETURNS "trigger"
LANGUAGE "plpgsql"
SECURITY DEFINER
SET "search_path" TO 'public', 'shared', 'vanguard', 'extensions', 'pg_temp'
AS $$
DECLARE
  v_timeline "jsonb";
  v_total integer;
  v_approved integer;
BEGIN
  -- Total de ações planejadas para a KR (índice kr_number-1 no array de fases).
  SELECT "cs"."implementation_timeline"
    INTO v_timeline
    FROM "public"."consulting_sessions" "cs"
   WHERE "cs"."id" = NEW."consulting_session_id";

  v_total := "jsonb_array_length"(
    v_timeline -> 'report' -> 'fases' -> (NEW."kr_number" - 1) -> 'execucoes'
  );

  IF v_total IS NULL OR v_total = 0 THEN
    RETURN NEW;
  END IF;

  SELECT count(*)
    INTO v_approved
    FROM "vanguard"."kr_evidence_review" "r"
   WHERE "r"."consulting_session_id" = NEW."consulting_session_id"
     AND "r"."kr_number" = NEW."kr_number"
     AND "r"."evidence_status" = 'approved';

  -- journey_status is the public.journey_status enum — cast text↔enum on both sides.
  IF v_approved >= v_total THEN
    UPDATE "shared"."companies"
       SET "journey_status" = ('meeting_kr' || NEW."kr_number" || '_pending_schedule')::"public"."journey_status"
     WHERE "id" = NEW."company_id"
       AND "journey_status"::"text" = ('action_plan_kr' || NEW."kr_number" || '_doing');
  END IF;

  RETURN NEW;
END;
$$;

ALTER FUNCTION "vanguard"."advance_kr_gate_on_approval"() OWNER TO "postgres";

-- Fire on the transition TO approved for both UPDATE (normal review) and INSERT (consultant
-- approving a legacy completed action with no prior row). The function is idempotent — its
-- UPDATE only matches when the client is still at action_plan_krN_doing.
DROP TRIGGER IF EXISTS "advance_kr_gate_on_approval" ON "vanguard"."kr_evidence_review";
DROP TRIGGER IF EXISTS "advance_kr_gate_on_approval_ins" ON "vanguard"."kr_evidence_review";
CREATE TRIGGER "advance_kr_gate_on_approval_ins"
    AFTER INSERT ON "vanguard"."kr_evidence_review"
    FOR EACH ROW
    WHEN (NEW."evidence_status" = 'approved')
    EXECUTE FUNCTION "vanguard"."advance_kr_gate_on_approval"();
DROP TRIGGER IF EXISTS "advance_kr_gate_on_approval_upd" ON "vanguard"."kr_evidence_review";
CREATE TRIGGER "advance_kr_gate_on_approval_upd"
    AFTER UPDATE ON "vanguard"."kr_evidence_review"
    FOR EACH ROW
    WHEN (NEW."evidence_status" = 'approved' AND OLD."evidence_status" IS DISTINCT FROM 'approved')
    EXECUTE FUNCTION "vanguard"."advance_kr_gate_on_approval"();

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS — kr_evidence_review.
--   • Cliente (dono da company): lê e insere as próprias linhas; UPDATE só pode
--     deixar a prova em 'submitted' (não pode se auto-aprovar/reprovar).
--   • Staff interno (consultor): lê tudo e faz a revisão (approve/reject).
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE "vanguard"."kr_evidence_review" ENABLE ROW LEVEL SECURITY;

-- Idempotência: CREATE POLICY não tem IF NOT EXISTS. Sem estes DROPs, um replay
-- do zero (preview branch / db reset) falhava com "policy already exists" (42710).
DROP POLICY IF EXISTS "kr_evidence_review: client read own" ON "vanguard"."kr_evidence_review";
DROP POLICY IF EXISTS "kr_evidence_review: client insert own" ON "vanguard"."kr_evidence_review";
DROP POLICY IF EXISTS "kr_evidence_review: client resubmit own" ON "vanguard"."kr_evidence_review";
DROP POLICY IF EXISTS "kr_evidence_review: staff read all" ON "vanguard"."kr_evidence_review";
DROP POLICY IF EXISTS "kr_evidence_review: staff review" ON "vanguard"."kr_evidence_review";
DROP POLICY IF EXISTS "kr_evidence_review: staff insert" ON "vanguard"."kr_evidence_review";

CREATE POLICY "kr_evidence_review: client read own"
    ON "vanguard"."kr_evidence_review" FOR SELECT
    USING (("company_id" IN ( SELECT "profiles"."company_id"
        FROM "shared"."profiles"
       WHERE ("profiles"."id" = "auth"."uid"()))));

CREATE POLICY "kr_evidence_review: client insert own"
    ON "vanguard"."kr_evidence_review" FOR INSERT
    WITH CHECK ((("company_id" IN ( SELECT "profiles"."company_id"
        FROM "shared"."profiles"
       WHERE ("profiles"."id" = "auth"."uid"())))
        AND "evidence_status" = 'submitted'));

CREATE POLICY "kr_evidence_review: client resubmit own"
    ON "vanguard"."kr_evidence_review" FOR UPDATE
    USING (("company_id" IN ( SELECT "profiles"."company_id"
        FROM "shared"."profiles"
       WHERE ("profiles"."id" = "auth"."uid"()))))
    WITH CHECK ((("company_id" IN ( SELECT "profiles"."company_id"
        FROM "shared"."profiles"
       WHERE ("profiles"."id" = "auth"."uid"())))
        AND "evidence_status" = 'submitted'));

CREATE POLICY "kr_evidence_review: staff read all"
    ON "vanguard"."kr_evidence_review" FOR SELECT
    USING ("public"."is_internal_staff"("auth"."uid"()));

CREATE POLICY "kr_evidence_review: staff review"
    ON "vanguard"."kr_evidence_review" FOR UPDATE
    USING ("public"."is_internal_staff"("auth"."uid"()))
    WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));

-- Staff pode criar a linha de revisão ao validar uma ação que o cliente já concluiu
-- mas que ainda não tem linha (dados legados / anteriores a esta feature).
CREATE POLICY "kr_evidence_review: staff insert"
    ON "vanguard"."kr_evidence_review" FOR INSERT
    WITH CHECK ("public"."is_internal_staff"("auth"."uid"()));

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS — kr_evidence_rejections. Leitura para dono e staff; sem INSERT/UPDATE/DELETE
-- (só o trigger SECURITY DEFINER escreve).
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE "vanguard"."kr_evidence_rejections" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kr_evidence_rejections: client read own" ON "vanguard"."kr_evidence_rejections";
DROP POLICY IF EXISTS "kr_evidence_rejections: staff read all" ON "vanguard"."kr_evidence_rejections";

CREATE POLICY "kr_evidence_rejections: client read own"
    ON "vanguard"."kr_evidence_rejections" FOR SELECT
    USING (("company_id" IN ( SELECT "profiles"."company_id"
        FROM "shared"."profiles"
       WHERE ("profiles"."id" = "auth"."uid"()))));

CREATE POLICY "kr_evidence_rejections: staff read all"
    ON "vanguard"."kr_evidence_rejections" FOR SELECT
    USING ("public"."is_internal_staff"("auth"."uid"()));

-- ─────────────────────────────────────────────────────────────────────────────
-- Backfill — ações já concluídas hoje (planning_progress JSON) viram linhas
-- 'approved', para não bloquear clientes que já estão no meio da jornada. Idempotente.
-- ─────────────────────────────────────────────────────────────────────────────
INSERT INTO "vanguard"."kr_evidence_review" (
    "company_id", "consulting_session_id", "kr_number", "action_index",
    "evidence_note", "evidence_file_url", "evidence_file_name",
    "evidence_status", "evidence_submitted_at", "evidence_reviewed_at"
)
SELECT
    "cs"."company_id",
    "cs"."id",
    ("phase"."key")::integer + 1,
    ("action"."ordinality" - 1)::integer,
    CASE WHEN "jsonb_typeof"("action"."value") = 'object' THEN "action"."value" ->> 'description' END,
    CASE WHEN "jsonb_typeof"("action"."value") = 'object' THEN "action"."value" ->> 'file_url' END,
    CASE WHEN "jsonb_typeof"("action"."value") = 'object' THEN "action"."value" ->> 'file_name' END,
    'approved',
    CASE WHEN "jsonb_typeof"("action"."value") = 'object' THEN ("action"."value" ->> 'completed_at')::timestamp with time zone END,
    "now"()
FROM "public"."consulting_sessions" "cs"
CROSS JOIN LATERAL "jsonb_each"("cs"."planning_progress") AS "phase"("key", "value")
CROSS JOIN LATERAL "jsonb_array_elements"("phase"."value") WITH ORDINALITY AS "action"("value", "ordinality")
WHERE "cs"."company_id" IS NOT NULL
  AND "cs"."planning_progress" IS NOT NULL
  AND "jsonb_typeof"("cs"."planning_progress") = 'object'
  AND "phase"."key" ~ '^[0-9]+$'
  AND "jsonb_typeof"("phase"."value") = 'array'
  AND (
        ("jsonb_typeof"("action"."value") = 'object' AND ("action"."value" ->> 'completed')::boolean IS TRUE)
     OR ("jsonb_typeof"("action"."value") = 'boolean' AND "action"."value"::text::boolean IS TRUE)
  )
ON CONFLICT ("consulting_session_id", "kr_number", "action_index") DO NOTHING;
