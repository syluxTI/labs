-- Feedback rico do consultor nas evidências de KR (Vanguard) — BRL-145.
--
-- Hoje (20260618120000_vanguard_kr_evidence_review) o consultor só pode Aprovar (sem
-- texto) ou Reprovar (texto simples em kr_evidence_review.evidence_rejection_reason).
-- A issue pede dar feedback que possa conter TEXTO + LINK + DOCUMENTO, disponível tanto
-- ao aprovar quanto ao reprovar, mantendo um HISTÓRICO (thread) por ação.
--
-- Esta migration adiciona vanguard.kr_evidence_feedback — uma linha por mensagem de
-- feedback do consultor, atrelada à ação (sessão/KR/ação) e à decisão que a acompanhou.
-- Espelha o padrão de vanguard.kr_evidence_rejections: só staff escreve, cliente lê.
--
-- evidence_rejection_reason continua sendo populado no fluxo de reprovação (mantém o
-- trigger de snapshot kr_evidence_rejections, o gating e os displays legados intactos);
-- o feedback rico vive aqui, em paralelo.

-- ─────────────────────────────────────────────────────────────────────────────
-- Thread de feedback do consultor por ação de KR.
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "vanguard"."kr_evidence_feedback" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "review_id" "uuid",
    "company_id" "uuid" NOT NULL,
    "consulting_session_id" "uuid" NOT NULL,
    "kr_number" integer NOT NULL,
    "action_index" integer NOT NULL,
    -- A decisão que este feedback acompanhou (approve/reject). Pode ser nulo (feedback avulso).
    "decision" "text",
    -- O conteúdo do feedback. Pelo menos um destes deve estar presente (ver CHECK).
    "feedback_text" "text",
    "links" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,        -- [{ title?, url }]
    "attachments" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,  -- [{ path, name, type?, size? }]
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "kr_evidence_feedback_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "kr_evidence_feedback_decision_check"
        CHECK ("decision" IS NULL OR "decision" = ANY (ARRAY['approved'::"text", 'rejected'::"text"])),
    CONSTRAINT "kr_evidence_feedback_kr_number_check" CHECK (("kr_number" >= 1) AND ("kr_number" <= 6)),
    -- Não aceitar feedback completamente vazio.
    CONSTRAINT "kr_evidence_feedback_not_empty_check" CHECK (
        ("feedback_text" IS NOT NULL AND "btrim"("feedback_text") <> '')
        OR "jsonb_array_length"("links") > 0
        OR "jsonb_array_length"("attachments") > 0
    ),
    CONSTRAINT "kr_evidence_feedback_review_id_fkey"
        FOREIGN KEY ("review_id") REFERENCES "vanguard"."kr_evidence_review"("id") ON DELETE CASCADE,
    CONSTRAINT "kr_evidence_feedback_company_id_fkey"
        FOREIGN KEY ("company_id") REFERENCES "shared"."companies"("id") ON DELETE CASCADE,
    CONSTRAINT "kr_evidence_feedback_consulting_session_id_fkey"
        FOREIGN KEY ("consulting_session_id") REFERENCES "public"."consulting_sessions"("id") ON DELETE CASCADE,
    CONSTRAINT "kr_evidence_feedback_created_by_fkey"
        FOREIGN KEY ("created_by") REFERENCES "shared"."profiles"("id")
);

ALTER TABLE "vanguard"."kr_evidence_feedback" OWNER TO "postgres";

COMMENT ON TABLE "vanguard"."kr_evidence_feedback" IS
    'Feedback do consultor (texto + links + documentos) por ação de KR (Vanguard), em thread. Acompanha aprovação ou reprovação. Só staff escreve; cliente lê. BRL-145.';
COMMENT ON COLUMN "vanguard"."kr_evidence_feedback"."decision" IS
    'approved | rejected | NULL — a decisão que este feedback acompanhou.';
COMMENT ON COLUMN "vanguard"."kr_evidence_feedback"."links" IS
    'Array de links: [{ title?, url }].';
COMMENT ON COLUMN "vanguard"."kr_evidence_feedback"."attachments" IS
    'Array de anexos no bucket diagnostic-materials: [{ path, name, type?, size? }].';

CREATE INDEX IF NOT EXISTS "idx_kr_evidence_feedback_company"
    ON "vanguard"."kr_evidence_feedback" USING "btree" ("company_id");
CREATE INDEX IF NOT EXISTS "idx_kr_evidence_feedback_action"
    ON "vanguard"."kr_evidence_feedback" USING "btree" ("consulting_session_id", "kr_number", "action_index", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_kr_evidence_feedback_review"
    ON "vanguard"."kr_evidence_feedback" USING "btree" ("review_id");

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS — kr_evidence_feedback.
--   • Cliente (dono da company): só leitura.
--   • Staff interno (consultor): lê tudo, insere, e remove as próprias linhas
--     (corrigir um feedback enviado por engano).
-- CREATE POLICY não tem IF NOT EXISTS — os DROPs garantem replay idempotente
-- (preview branch / supabase:reset). Ver memória migration-idempotency.
-- ─────────────────────────────────────────────────────────────────────────────
ALTER TABLE "vanguard"."kr_evidence_feedback" ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "kr_evidence_feedback: client read own" ON "vanguard"."kr_evidence_feedback";
DROP POLICY IF EXISTS "kr_evidence_feedback: staff read all" ON "vanguard"."kr_evidence_feedback";
DROP POLICY IF EXISTS "kr_evidence_feedback: staff insert" ON "vanguard"."kr_evidence_feedback";
DROP POLICY IF EXISTS "kr_evidence_feedback: staff delete own" ON "vanguard"."kr_evidence_feedback";

CREATE POLICY "kr_evidence_feedback: client read own"
    ON "vanguard"."kr_evidence_feedback" FOR SELECT
    USING (("company_id" IN ( SELECT "profiles"."company_id"
        FROM "shared"."profiles"
       WHERE ("profiles"."id" = "auth"."uid"()))));

CREATE POLICY "kr_evidence_feedback: staff read all"
    ON "vanguard"."kr_evidence_feedback" FOR SELECT
    USING ("public"."is_internal_staff"("auth"."uid"()));

CREATE POLICY "kr_evidence_feedback: staff insert"
    ON "vanguard"."kr_evidence_feedback" FOR INSERT
    WITH CHECK ("public"."is_internal_staff"("auth"."uid"()) AND "created_by" = "auth"."uid"());

CREATE POLICY "kr_evidence_feedback: staff delete own"
    ON "vanguard"."kr_evidence_feedback" FOR DELETE
    USING ("public"."is_internal_staff"("auth"."uid"()) AND "created_by" = "auth"."uid"());
