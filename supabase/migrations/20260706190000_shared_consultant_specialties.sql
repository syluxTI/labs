-- BRL-5: especialidades dos consultores.
--
-- Diferente do Vanguard (generalistas), os consultores do CORE são
-- especialistas e trabalham por área — as mesmas 4 áreas dos pilares que o
-- programa ataca (receita, pessoas, gestao, operacao; ver
-- src/lib/core-methodology.ts). Um consultor pode ter mais de uma
-- especialidade, daí a N:N (user_id, pilar).
--
-- Vive em `shared` (não em `core`): a especialidade é um atributo da pessoa,
-- não de um produto — outros produtos podem consumir a mesma informação no
-- futuro. O vocabulário de pilares hoje é o do CORE.
--
-- Escrita restrita a admin (gerida no Admin > Usuários); leitura para todo o
-- staff interno, que precisa saber quem cobre qual pilar (BRL-208 consome
-- isso para a revisão de pilar pelo consultor especialista).

CREATE TABLE IF NOT EXISTS "shared"."consultant_specialties" (
    "user_id" "uuid" NOT NULL,
    "pilar" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "consultant_specialties_pkey" PRIMARY KEY ("user_id", "pilar"),
    CONSTRAINT "consultant_specialties_user_id_fkey"
        FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE,
    CONSTRAINT "consultant_specialties_pilar_check"
        CHECK ("pilar" = ANY (ARRAY['gestao'::"text", 'pessoas'::"text", 'operacao'::"text", 'receita'::"text"]))
);

ALTER TABLE "shared"."consultant_specialties" OWNER TO "postgres";

COMMENT ON TABLE "shared"."consultant_specialties" IS
    'Especialidades (pilares CORE) de cada consultor. N:N — um consultor pode cobrir mais de um pilar. Vocabulário idêntico ao Pilar de core-methodology.';

CREATE INDEX IF NOT EXISTS "idx_shared_consultant_specialties_pilar"
    ON "shared"."consultant_specialties" USING "btree" ("pilar");

ALTER TABLE "shared"."consultant_specialties" ENABLE ROW LEVEL SECURITY;

CREATE POLICY "shared.consultant_specialties: staff read"
    ON "shared"."consultant_specialties" FOR SELECT
    USING ("public"."is_internal_staff"("auth"."uid"()));

CREATE POLICY "shared.consultant_specialties: admin write"
    ON "shared"."consultant_specialties" FOR ALL
    USING ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"))
    WITH CHECK ("public"."has_role"("auth"."uid"(), 'admin'::"public"."app_role"));

GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."consultant_specialties" TO "authenticated";
GRANT SELECT,INSERT,DELETE,UPDATE ON TABLE "shared"."consultant_specialties" TO "service_role";
