-- Create the `vanguard` product schema.
-- Mirrors the security setup of the existing product schemas (maestro, core, atlas):
--   * owned by postgres
--   * USAGE granted to anon / authenticated / service_role
--   * default privileges so future tables, sequences, and functions are reachable
--
-- NOTE: schema-level grants only make objects *reachable*. Row access is gated by
-- RLS, which must be enabled (ENABLE ROW LEVEL SECURITY) with explicit policies on
-- EVERY table added to this schema, since `anon` can reach it via the Data API.

CREATE SCHEMA IF NOT EXISTS "vanguard";

ALTER SCHEMA "vanguard" OWNER TO "postgres";

COMMENT ON SCHEMA "vanguard" IS 'Vanguard product schema. Owns Vanguard-specific tables and helpers. FKs may reference shared.* only.';

GRANT USAGE ON SCHEMA "vanguard" TO "anon";
GRANT USAGE ON SCHEMA "vanguard" TO "authenticated";
GRANT USAGE ON SCHEMA "vanguard" TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "vanguard" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "vanguard" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "vanguard" GRANT ALL ON SEQUENCES TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "vanguard" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "vanguard" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "vanguard" GRANT ALL ON TABLES TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "vanguard" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "vanguard" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "vanguard" GRANT ALL ON FUNCTIONS TO "service_role";
