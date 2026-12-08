CREATE SCHEMA IF NOT EXISTS "talentos";

ALTER SCHEMA "talentos" OWNER TO "postgres";

COMMENT ON SCHEMA "talentos" IS
  'BRL Talentos. Unidade de recrutamento e selecao: vagas, candidatos avaliados nos tres pilares, pos-contratacao em garantia e scorecard das consultoras. Produto INTERNO: o acesso e de staff (public.is_internal_staff), nunca de cliente nem de candidato. FKs podem referenciar shared.* e auth.users apenas, nunca outro schema de produto.';

GRANT USAGE ON SCHEMA "talentos" TO "anon";
GRANT USAGE ON SCHEMA "talentos" TO "authenticated";
GRANT USAGE ON SCHEMA "talentos" TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "talentos" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "talentos" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "talentos" GRANT ALL ON SEQUENCES TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "talentos" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "talentos" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "talentos" GRANT ALL ON TABLES TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "talentos" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "talentos" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "talentos" GRANT ALL ON FUNCTIONS TO "service_role";
