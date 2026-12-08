-- Histórico de rejeições da prova de execução no Kanban (Fase 5).
--
-- Hoje a rejeição vive só em plan_action_progress (evidence_rejection_reason)
-- e é apagada quando o líder reenvia — o histórico se perde. Esta migration
-- cria uma tabela de snapshots alimentada por trigger: toda vez que
-- evidence_status transiciona para 'rejected', gravamos o que tinha sido
-- enviado (nota, arquivos, link) + quem rejeitou, quando e por quê.
--
-- Visível (SELECT) para dono, líder e staff — espelha as policies de
-- plan_action_progress. Clients não escrevem aqui: só o trigger
-- (SECURITY DEFINER) insere.

CREATE TABLE IF NOT EXISTS "core"."plan_action_evidence_rejections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "progress_id" "uuid" NOT NULL,
    "cycle_id" "uuid" NOT NULL,
    "pilar" "text" NOT NULL,
    -- Snapshot da prova como estava quando foi rejeitada.
    "evidence_note" "text",
    "evidence_url" "text",
    "evidence_file_paths" "text"[],
    "evidence_submitted_at" timestamp with time zone,
    -- A rejeição em si.
    "rejection_reason" "text" NOT NULL,
    "rejected_by" "uuid",
    "rejected_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "plan_action_evidence_rejections_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "plan_action_evidence_rejections_progress_id_fkey"
        FOREIGN KEY ("progress_id") REFERENCES "core"."plan_action_progress"("id") ON DELETE CASCADE,
    CONSTRAINT "plan_action_evidence_rejections_cycle_id_fkey"
        FOREIGN KEY ("cycle_id") REFERENCES "core"."cycles"("id") ON DELETE CASCADE
);

ALTER TABLE "core"."plan_action_evidence_rejections" OWNER TO "postgres";

COMMENT ON TABLE "core"."plan_action_evidence_rejections" IS
    'Snapshot de cada prova de execução rejeitada pelo consultor (Kanban Fase 5). Inserido por trigger em plan_action_progress; clients só leem.';

CREATE INDEX IF NOT EXISTS "idx_core_evidence_rejections_cycle"
    ON "core"."plan_action_evidence_rejections" USING "btree" ("cycle_id");
CREATE INDEX IF NOT EXISTS "idx_core_evidence_rejections_progress"
    ON "core"."plan_action_evidence_rejections" USING "btree" ("progress_id", "rejected_at" DESC);

-- Trigger: grava o snapshot na transição * → rejected. SECURITY DEFINER para
-- que o INSERT funcione sem policy de escrita para authenticated.
CREATE OR REPLACE FUNCTION "core"."log_plan_action_evidence_rejection"()
RETURNS "trigger"
LANGUAGE "plpgsql"
SECURITY DEFINER
SET "search_path" TO ''
AS $$
BEGIN
  INSERT INTO "core"."plan_action_evidence_rejections" (
    "progress_id", "cycle_id", "pilar",
    "evidence_note", "evidence_url", "evidence_file_paths", "evidence_submitted_at",
    "rejection_reason", "rejected_by", "rejected_at"
  ) VALUES (
    NEW."id", NEW."cycle_id", NEW."pilar",
    NEW."evidence_note", NEW."evidence_url", NEW."evidence_file_paths", NEW."evidence_submitted_at",
    COALESCE(NEW."evidence_rejection_reason", 'Sem justificativa'),
    NEW."evidence_reviewed_by",
    COALESCE(NEW."evidence_reviewed_at", "now"())
  );
  RETURN NEW;
END;
$$;

ALTER FUNCTION "core"."log_plan_action_evidence_rejection"() OWNER TO "postgres";

DROP TRIGGER IF EXISTS "log_evidence_rejection" ON "core"."plan_action_progress";
CREATE TRIGGER "log_evidence_rejection"
    AFTER UPDATE ON "core"."plan_action_progress"
    FOR EACH ROW
    WHEN (NEW."evidence_status" = 'rejected' AND OLD."evidence_status" IS DISTINCT FROM 'rejected')
    EXECUTE FUNCTION "core"."log_plan_action_evidence_rejection"();

-- RLS: leitura para líder (do engagement), dono e staff. Sem policy de
-- INSERT/UPDATE/DELETE — só o trigger escreve.
ALTER TABLE "core"."plan_action_evidence_rejections" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "core.evidence_rejections: leader read"
    ON "core"."plan_action_evidence_rejections" FOR SELECT
    USING ((EXISTS ( SELECT 1
        FROM "core"."cycles" "c"
        WHERE (("c"."id" = "plan_action_evidence_rejections"."cycle_id")
            AND "core"."is_engagement_leader"("auth"."uid"(), "c"."engagement_id")))));

CREATE POLICY "core.evidence_rejections: owner read"
    ON "core"."plan_action_evidence_rejections" FOR SELECT
    USING ((EXISTS ( SELECT 1
        FROM "core"."cycles" "c"
        WHERE (("c"."id" = "plan_action_evidence_rejections"."cycle_id")
            AND "core"."is_engagement_owner"("auth"."uid"(), "c"."engagement_id")))));

CREATE POLICY "core.evidence_rejections: staff read"
    ON "core"."plan_action_evidence_rejections" FOR SELECT
    USING ("public"."is_internal_staff"("auth"."uid"()));

GRANT SELECT ON TABLE "core"."plan_action_evidence_rejections" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "core"."plan_action_evidence_rejections" TO "service_role";

-- Backfill: rejeições atualmente pendentes (ainda visíveis no card) viram a
-- primeira entrada do histórico. Guard de NOT EXISTS p/ idempotência.
INSERT INTO "core"."plan_action_evidence_rejections" (
    "progress_id", "cycle_id", "pilar",
    "evidence_note", "evidence_url", "evidence_file_paths", "evidence_submitted_at",
    "rejection_reason", "rejected_by", "rejected_at"
)
SELECT
    "p"."id", "p"."cycle_id", "p"."pilar",
    "p"."evidence_note", "p"."evidence_url", "p"."evidence_file_paths", "p"."evidence_submitted_at",
    COALESCE("p"."evidence_rejection_reason", 'Sem justificativa'),
    "p"."evidence_reviewed_by",
    COALESCE("p"."evidence_reviewed_at", "now"())
FROM "core"."plan_action_progress" "p"
WHERE "p"."evidence_status" = 'rejected'
  AND NOT EXISTS (
    SELECT 1 FROM "core"."plan_action_evidence_rejections" "r"
    WHERE "r"."progress_id" = "p"."id"
  );
