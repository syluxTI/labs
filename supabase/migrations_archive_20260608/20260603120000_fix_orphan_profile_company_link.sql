-- Fix: client profiles intermittently end up with company_id = NULL after signup.
--
-- Symptom: a company + its primary company_contact are created, the auth user +
-- profile are created, but profiles.company_id never lands. Those clients show up
-- in the "Cadastros / Sem produtos" tab with no primary user (row.userId = null),
-- so staff get a dead "—" cell instead of a "Liberar" button and can't grant any
-- product (grant_product_access also refuses a user without a company).
--
-- Root cause: register-company -> bootstrap_account.upsertProfile() writes
-- company_id right after auth.users insert, racing the handle_new_user trigger
-- that creates the bare profile row. The write occasionally doesn't persist the
-- company_id (this codepath has a history of "user creation race condition" fixes).
-- ~6% of client profiles (15 of 240) were affected.
--
-- This migration closes the gap at the database layer (covers every signup flow,
-- no edge-function deploy needed) and backfills the existing orphans.

-- 1) Self-healing link: every signup inserts a primary row into company_contacts
--    *after* the profile exists. Use that as the reliable point to bind any
--    still-orphaned profile (company_id IS NULL) sharing the contact's email to
--    the contact's company. Conservative: only touches profiles with no company.
CREATE OR REPLACE FUNCTION public.link_orphan_profile_to_company()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
BEGIN
  IF NEW.email IS NOT NULL AND NEW.company_id IS NOT NULL THEN
    UPDATE shared.profiles p
       SET company_id = NEW.company_id
     WHERE p.company_id IS NULL
       AND lower(p.email) = lower(NEW.email);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS link_orphan_profile_on_contact ON public.company_contacts;
CREATE TRIGGER link_orphan_profile_on_contact
AFTER INSERT OR UPDATE OF email, company_id ON public.company_contacts
FOR EACH ROW EXECUTE FUNCTION public.link_orphan_profile_to_company();

-- 2) Backfill existing orphans. Only link when an email maps to exactly one
--    company across company_contacts, to avoid mis-binding shared emails. The
--    AFTER UPDATE trigger on shared.profiles (dw_profile_company_id_to_members)
--    will create the matching company_members rows automatically.
WITH email_company AS (
  SELECT lower(cc.email) AS email,
         (array_agg(DISTINCT cc.company_id))[1] AS company_id,
         count(DISTINCT cc.company_id) AS n
    FROM public.company_contacts cc
   WHERE cc.email IS NOT NULL
   GROUP BY lower(cc.email)
)
UPDATE shared.profiles p
   SET company_id = ec.company_id
  FROM email_company ec
 WHERE p.company_id IS NULL
   AND ec.n = 1
   AND lower(p.email) = ec.email;
