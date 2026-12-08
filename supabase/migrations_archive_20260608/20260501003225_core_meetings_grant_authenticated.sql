
-- The original core_meetings_table migration enabled RLS + policies but
-- forgot the table-level GRANTs that PostgREST needs to even expose the
-- table to the `authenticated` role. Without these, every request hits
-- "42501 permission denied for table meetings" before RLS even runs.
--
-- All other core.* tables already have these grants — bringing meetings
-- in line with the convention.

GRANT SELECT, INSERT, UPDATE, DELETE
  ON core.meetings
  TO authenticated, service_role;
;
