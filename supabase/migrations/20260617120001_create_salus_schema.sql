-- Create the `salus` product schema.
-- Clone of the `atlas` schema setup (see baseline_prod_schema.sql), renamed atlas->salus.
-- Owned by postgres; USAGE granted to anon/authenticated/service_role; default
-- privileges so future objects are reachable. Row access is gated by RLS with
-- explicit policies on every table (added in the companion objects migration).
--
-- NOTE: schema-level grants only make objects *reachable*. `salus` is exposed via
-- the Data API (config.toml `schemas`), so anon can reach it — RLS is mandatory.

CREATE SCHEMA IF NOT EXISTS "salus";

ALTER SCHEMA "salus" OWNER TO "postgres";

COMMENT ON SCHEMA "salus" IS 'Salus product schema. Event-based cohort delivery with admin-controlled module unlocks. Login flows through standard BRL Labs auth; access gated by shared.product_access(product=''salus'') + salus.user_roles.';

GRANT USAGE ON SCHEMA "salus" TO "authenticated";

GRANT USAGE ON SCHEMA "salus" TO "service_role";

GRANT USAGE ON SCHEMA "salus" TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "salus" GRANT ALL ON SEQUENCES TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "salus" GRANT ALL ON SEQUENCES TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "salus" GRANT ALL ON SEQUENCES TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "salus" GRANT ALL ON FUNCTIONS TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "salus" GRANT ALL ON FUNCTIONS TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "salus" GRANT ALL ON FUNCTIONS TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "salus" GRANT ALL ON TABLES TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "salus" GRANT ALL ON TABLES TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "salus" GRANT ALL ON TABLES TO "service_role";
