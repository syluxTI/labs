-- Fold mini_quiz.* into the leads schema.
--
-- `leads` represents everyone captured through traffic (lead magnets, forms,
-- waitlists). The mini quiz is one of several capture channels, so its
-- profile / progress / submission tables live inside `leads` alongside the
-- core identity row, namespaced by a `mini_quiz_` table prefix.

ALTER TABLE mini_quiz.lead_profile SET SCHEMA leads;
ALTER TABLE leads.lead_profile RENAME TO mini_quiz_profile;

ALTER TABLE mini_quiz.progress SET SCHEMA leads;
ALTER TABLE leads.progress RENAME TO mini_quiz_progress;

ALTER TABLE mini_quiz.submissions SET SCHEMA leads;
ALTER TABLE leads.submissions RENAME TO mini_quiz_submissions;

GRANT SELECT, INSERT, UPDATE, DELETE ON leads.mini_quiz_profile TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON leads.mini_quiz_profile TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON leads.mini_quiz_progress TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE ON leads.mini_quiz_progress TO anon;

GRANT SELECT, INSERT, UPDATE, DELETE ON leads.mini_quiz_submissions TO authenticated, service_role;
GRANT SELECT, INSERT ON leads.mini_quiz_submissions TO anon;

DROP SCHEMA mini_quiz CASCADE;

ALTER ROLE authenticator SET pgrst.db_schemas TO 'public, leads, maestro, core, shared';
NOTIFY pgrst, 'reload config';
