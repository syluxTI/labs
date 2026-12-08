-- Re-route the Real Laine persona to the admin account ti.brl.edu@gmail.com
-- so the admin can log in normally and act as the consultor for the live
-- event. Keeps the production seeder pointing at consultoriavp.brl@gmail.com
-- (the canonical Laine email) but overrides every existing Laine row with
-- a human_user_id when that account is available — and falls back to the
-- admin account when it isn't.
--
-- Idempotent: safe to re-run.

DO $$
DECLARE
  v_target_user uuid;
BEGIN
  -- Prefer the canonical Laine account if it exists in auth.
  SELECT id INTO v_target_user
    FROM auth.users
   WHERE lower(email) = 'consultoriavp.brl@gmail.com'
   LIMIT 1;

  -- Fall back to the BRL admin account so testing doesn't depend on the
  -- consultor's mailbox being provisioned in this environment.
  IF v_target_user IS NULL THEN
    SELECT id INTO v_target_user
      FROM auth.users
     WHERE lower(email) = 'ti.brl.edu@gmail.com'
     LIMIT 1;
  END IF;

  IF v_target_user IS NULL THEN
    RAISE NOTICE 'No matching auth user found; Laine personas keep current human_user_id';
    RETURN;
  END IF;

  -- Apply to every Laine persona that has a human slot (capacity > 0)
  -- so existing events route their lucky participant to a real human.
  UPDATE public.turing_personas
     SET human_user_id = v_target_user
   WHERE display_name ILIKE 'Laine%'
     AND human_capacity > 0
     AND human_user_id IS DISTINCT FROM v_target_user;
END $$;
