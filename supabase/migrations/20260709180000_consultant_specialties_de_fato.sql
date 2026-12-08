-- Especialidades de consultor viram especialidades DE FATO.
--
-- Antes (BRL-5), shared.consultant_specialties usava o próprio pilar como
-- vocabulário (gestao/pessoas/operacao/receita). Agora o consultor é atrelado
-- a uma especialidade, e um catálogo + mapeamento traduzem especialidade →
-- pilar:
--
--   Receita    → comercial, marketing
--   Operação   → processos
--   Pessoas    → rh
--   Gestão     → planejamento_estrategico
--   Financeiro → financeiro   (5º pilar; antes era tratado como subárea de
--                              gestão em core-consultant-attention)
--
-- Dados existentes migram pelo mapeamento inverso: quem cobria um pilar passa
-- a ter TODAS as especialidades daquele pilar (receita → comercial+marketing).

-- ── Catálogo de especialidades ─────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS "shared"."specialties" (
    "slug" "text" NOT NULL,
    "nome" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "specialties_pkey" PRIMARY KEY ("slug")
);

ALTER TABLE "shared"."specialties" OWNER TO "postgres";

COMMENT ON TABLE "shared"."specialties" IS
    'Catálogo de especialidades de consultor. O pilar coberto por cada especialidade vive em shared.specialty_pillars.';

ALTER TABLE "shared"."specialties" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "shared.specialties: staff read"
    ON "shared"."specialties" FOR SELECT
    USING ("public"."is_internal_staff"("auth"."uid"()));

CREATE POLICY "shared.specialties: admin write"
    ON "shared"."specialties" FOR ALL
    USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))
    WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."specialties" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."specialties" TO "service_role";

INSERT INTO "shared"."specialties" ("slug", "nome") VALUES
    ('comercial',                'Comercial'),
    ('marketing',                'Marketing'),
    ('processos',                'Processos'),
    ('rh',                       'RH'),
    ('planejamento_estrategico', 'Planejamento Estratégico'),
    ('financeiro',               'Financeiro')
ON CONFLICT ("slug") DO NOTHING;

-- ── Mapeamento especialidade → pilar ───────────────────────────────────────
-- N:N por desenho (hoje cada especialidade cobre exatamente 1 pilar).
-- O vocabulário de pilar é o do CORE (core-methodology) + 'financeiro'.

CREATE TABLE IF NOT EXISTS "shared"."specialty_pillars" (
    "specialty_slug" "text" NOT NULL,
    "pilar" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "specialty_pillars_pkey" PRIMARY KEY ("specialty_slug", "pilar"),
    CONSTRAINT "specialty_pillars_specialty_slug_fkey"
        FOREIGN KEY ("specialty_slug") REFERENCES "shared"."specialties"("slug") ON DELETE CASCADE,
    CONSTRAINT "specialty_pillars_pilar_check"
        CHECK ("pilar" = ANY (ARRAY['gestao'::"text", 'pessoas'::"text", 'operacao'::"text", 'receita'::"text", 'financeiro'::"text"]))
);

ALTER TABLE "shared"."specialty_pillars" OWNER TO "postgres";

COMMENT ON TABLE "shared"."specialty_pillars" IS
    'Pilar(es) cobertos por cada especialidade. Espelhado no frontend em src/lib/consultant-specialties.ts — manter os dois em sincronia.';

CREATE INDEX IF NOT EXISTS "idx_shared_specialty_pillars_pilar"
    ON "shared"."specialty_pillars" USING "btree" ("pilar");

ALTER TABLE "shared"."specialty_pillars" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "shared.specialty_pillars: staff read"
    ON "shared"."specialty_pillars" FOR SELECT
    USING ("public"."is_internal_staff"("auth"."uid"()));

CREATE POLICY "shared.specialty_pillars: admin write"
    ON "shared"."specialty_pillars" FOR ALL
    USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))
    WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."specialty_pillars" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."specialty_pillars" TO "service_role";

INSERT INTO "shared"."specialty_pillars" ("specialty_slug", "pilar") VALUES
    ('comercial',                'receita'),
    ('marketing',                'receita'),
    ('processos',                'operacao'),
    ('rh',                       'pessoas'),
    ('planejamento_estrategico', 'gestao'),
    ('financeiro',               'financeiro')
ON CONFLICT ("specialty_slug", "pilar") DO NOTHING;

-- ── consultant_specialties: pilar → especialidade (FK) ─────────────────────

ALTER TABLE "shared"."consultant_specialties" ADD COLUMN "specialty" "text";

-- Guarda as linhas atuais (user_id × pilar) para reconstruir por especialidade.
CREATE TEMP TABLE "_consultant_pilares" ON COMMIT DROP AS
    SELECT "user_id", "pilar", "created_at" FROM "shared"."consultant_specialties";

DELETE FROM "shared"."consultant_specialties";

ALTER TABLE "shared"."consultant_specialties"
    DROP CONSTRAINT "consultant_specialties_pkey",
    DROP CONSTRAINT "consultant_specialties_pilar_check";

DROP INDEX IF EXISTS "shared"."idx_shared_consultant_specialties_pilar";

ALTER TABLE "shared"."consultant_specialties" DROP COLUMN "pilar";

ALTER TABLE "shared"."consultant_specialties"
    ALTER COLUMN "specialty" SET NOT NULL,
    ADD CONSTRAINT "consultant_specialties_pkey" PRIMARY KEY ("user_id", "specialty"),
    ADD CONSTRAINT "consultant_specialties_specialty_fkey"
        FOREIGN KEY ("specialty") REFERENCES "shared"."specialties"("slug") ON DELETE CASCADE;

INSERT INTO "shared"."consultant_specialties" ("user_id", "specialty", "created_at")
SELECT o."user_id", sp."specialty_slug", MIN(o."created_at")
FROM "_consultant_pilares" o
JOIN "shared"."specialty_pillars" sp ON sp."pilar" = o."pilar"
GROUP BY o."user_id", sp."specialty_slug";

CREATE INDEX "idx_shared_consultant_specialties_specialty"
    ON "shared"."consultant_specialties" USING "btree" ("specialty");

COMMENT ON TABLE "shared"."consultant_specialties" IS
    'Especialidades de cada consultor (FK para shared.specialties). N:N — um consultor pode ter mais de uma especialidade. O pilar coberto é derivado via shared.specialty_pillars.';
