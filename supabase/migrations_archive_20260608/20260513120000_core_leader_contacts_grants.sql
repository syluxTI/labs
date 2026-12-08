-- Fix: core.leader_contacts and core.booking_tokens were created without
-- table-level GRANTs to `authenticated`, so even users covered by RLS
-- policies got "permission denied for table leader_contacts". The original
-- core_engagement_tables.sql migration GRANTed each table explicitly to
-- `authenticated` and `service_role`; this migration brings the stage-1
-- contact tables in line with that pattern.

GRANT SELECT, INSERT, UPDATE, DELETE ON core.leader_contacts TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.booking_tokens  TO authenticated, service_role;
