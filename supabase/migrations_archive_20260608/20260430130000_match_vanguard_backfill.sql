-- ============================================================================
-- Match Vanguard: add product_name + price_text columns and backfill profiles
-- from existing client/company data so CS/admin can curate from a populated base.
-- ============================================================================

ALTER TABLE public.match_vanguard_profiles
  ADD COLUMN product_name TEXT,
  ADD COLUMN price_text TEXT;
-- Backfill: one profile per active company, pulling whatever we already know.
-- Profiles auto-publish only when both services_description and a primary
-- contact exist (matches the published-has-contact CHECK constraint).
WITH primary_contact AS (
  SELECT DISTINCT ON (company_id)
    company_id,
    NULLIF(phone, '')        AS phone,
    NULLIF(email, '')        AS email
  FROM public.company_contacts
  WHERE is_primary = true
  ORDER BY company_id, created_at DESC
)
INSERT INTO public.match_vanguard_profiles (
  company_id,
  pitch,
  product_description,
  product_name,
  whatsapp_contact,
  email_contact,
  website,
  instagram,
  is_published
)
SELECT
  c.id,
  NULLIF(c.segment, ''),
  NULLIF(c.services_description, ''),
  NULLIF(c.trading_name, c.name),
  pc.phone,
  pc.email,
  NULLIF(c.website, ''),
  NULLIF(c.instagram_handle, ''),
  CASE
    WHEN NULLIF(c.services_description, '') IS NOT NULL
      AND (pc.phone IS NOT NULL OR pc.email IS NOT NULL)
    THEN true
    ELSE false
  END
FROM shared.companies c
LEFT JOIN primary_contact pc ON pc.company_id = c.id
WHERE c.is_active = true
  AND c.journey_status IN ('active', 'onboarding', 'renewed')
  AND NOT EXISTS (
    SELECT 1 FROM public.match_vanguard_profiles p WHERE p.company_id = c.id
  );
COMMENT ON COLUMN public.match_vanguard_profiles.product_name IS
  'Nome do produto/serviço principal (curado pelo dono ou CS/admin).';
COMMENT ON COLUMN public.match_vanguard_profiles.price_text IS
  'Preço em texto livre (ex: "R$ 1.500/mês", "Sob consulta", "Ticket médio R$ 5k").';
