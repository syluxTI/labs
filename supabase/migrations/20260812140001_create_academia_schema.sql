-- Academia do Gestor — passo 2/4: schema do produto.
-- Espelha o setup de segurança dos demais schemas de produto (vanguard, core,
-- maestro, atlas, salus, match):
--   * owned by postgres
--   * USAGE para anon / authenticated / service_role
--   * default privileges para tabelas, sequences e funções futuras
--
-- NOTA: grants de schema só tornam os objetos *alcançáveis*. O acesso a linha é
-- controlado por RLS, que precisa estar habilitada (ENABLE ROW LEVEL SECURITY)
-- com policies explícitas em TODA tabela deste schema, já que `anon` chega nele
-- pela Data API.

CREATE SCHEMA IF NOT EXISTS "academia";

ALTER SCHEMA "academia" OWNER TO "postgres";

COMMENT ON SCHEMA "academia" IS
  'Academia do Gestor. Trilha estruturada em módulos com videoaulas, materiais, livro didático, exercícios e prova final. Acesso por empresa (shared.users_companies ⋈ shared.company_entitlements, product=''academia''). FKs podem referenciar shared.* apenas — nunca outro schema de produto.';

GRANT USAGE ON SCHEMA "academia" TO "anon";
GRANT USAGE ON SCHEMA "academia" TO "authenticated";
GRANT USAGE ON SCHEMA "academia" TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "academia" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "academia" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "academia" GRANT ALL ON SEQUENCES TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "academia" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "academia" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "academia" GRANT ALL ON TABLES TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "academia" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "academia" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "academia" GRANT ALL ON FUNCTIONS TO "service_role";
