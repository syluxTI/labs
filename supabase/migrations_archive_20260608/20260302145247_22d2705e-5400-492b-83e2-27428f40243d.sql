-- Create the consultant user via Supabase Auth admin
-- Note: This needs to be done via Edge Function with proper auth.
-- Instead, we'll use a workaround: insert into auth.users is not allowed via migrations.
-- Let me check if there's another way.
SELECT 1; -- placeholder, we need edge function approach
