-- ============================================================================
-- Match Vanguard: peer-to-peer networking between member companies
-- ============================================================================
--
--   match_vanguard_profiles  — networking profile per company (1:1, opt-in publish)
--   match_vanguard_interests — "Match" clicks; reciprocal pair flips both to 'mutual'
--
-- Privacy rule: a profile's whatsapp_contact / email_contact are curated by the
-- owner specifically for networking. They are NEVER joined back to
-- company_contacts. Mutual-only contact reveal is enforced at the API layer
-- (edge function returns contacts only when isMutual = true).

-- =========================================================================
-- 1. match_vanguard_profiles
-- =========================================================================

CREATE TABLE public.match_vanguard_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id UUID NOT NULL UNIQUE REFERENCES shared.companies(id) ON DELETE CASCADE,
  pitch TEXT,
  product_description TEXT,
  categories TEXT[] NOT NULL DEFAULT '{}',
  looking_for TEXT,
  featured_image_url TEXT,
  whatsapp_contact TEXT,
  email_contact TEXT,
  website TEXT,
  instagram TEXT,
  is_published BOOLEAN NOT NULL DEFAULT false,
  unpublished_at TIMESTAMPTZ,
  last_edited_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT match_vanguard_profiles_published_has_contact
    CHECK (
      is_published = false
      OR whatsapp_contact IS NOT NULL
      OR email_contact IS NOT NULL
    )
);
CREATE INDEX idx_match_vanguard_profiles_published
  ON public.match_vanguard_profiles(is_published)
  WHERE is_published = true;
CREATE INDEX idx_match_vanguard_profiles_categories
  ON public.match_vanguard_profiles USING GIN(categories);
CREATE TRIGGER set_updated_at_match_vanguard_profiles
  BEFORE UPDATE ON public.match_vanguard_profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
ALTER TABLE public.match_vanguard_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone authenticated can view published profiles"
  ON public.match_vanguard_profiles FOR SELECT TO authenticated
  USING (
    is_published = true
    OR is_internal_staff(auth.uid())
    OR company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
  );
CREATE POLICY "Client can insert own match profile"
  ON public.match_vanguard_profiles FOR INSERT TO authenticated
  WITH CHECK (
    company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
    OR is_internal_staff(auth.uid())
  );
CREATE POLICY "Client can update own match profile, staff any"
  ON public.match_vanguard_profiles FOR UPDATE TO authenticated
  USING (
    company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
    OR is_internal_staff(auth.uid())
  )
  WITH CHECK (
    company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
    OR is_internal_staff(auth.uid())
  );
CREATE POLICY "Staff can delete match profiles"
  ON public.match_vanguard_profiles FOR DELETE TO authenticated
  USING (is_internal_staff(auth.uid()));
-- =========================================================================
-- 2. match_vanguard_interests
-- =========================================================================

CREATE TABLE public.match_vanguard_interests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_company_id UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  to_company_id UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  from_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'mutual', 'contacted', 'dismissed')),
  notified_at TIMESTAMPTZ,
  mutual_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (from_company_id, to_company_id),
  CHECK (from_company_id <> to_company_id)
);
CREATE INDEX idx_match_vanguard_interests_from ON public.match_vanguard_interests(from_company_id);
CREATE INDEX idx_match_vanguard_interests_to ON public.match_vanguard_interests(to_company_id);
CREATE INDEX idx_match_vanguard_interests_status ON public.match_vanguard_interests(status);
CREATE INDEX idx_match_vanguard_interests_recent
  ON public.match_vanguard_interests(from_company_id, created_at DESC);
ALTER TABLE public.match_vanguard_interests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Companies see interests they sent or received"
  ON public.match_vanguard_interests FOR SELECT TO authenticated
  USING (
    is_internal_staff(auth.uid())
    OR from_company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
    OR to_company_id IN (SELECT company_id FROM profiles WHERE id = auth.uid())
  );
-- INSERT goes through edge function with service role only — no client policy.

CREATE POLICY "Staff can update interests"
  ON public.match_vanguard_interests FOR UPDATE TO authenticated
  USING (is_internal_staff(auth.uid()))
  WITH CHECK (is_internal_staff(auth.uid()));
-- =========================================================================
-- 3. Mutual-match trigger (atomic, race-safe)
-- =========================================================================
-- After a new interest is inserted, if a reciprocal interest already exists,
-- mark BOTH rows as 'mutual' and stamp mutual_at.

CREATE OR REPLACE FUNCTION public.detect_mutual_match()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  reciprocal_id UUID;
BEGIN
  SELECT id INTO reciprocal_id
  FROM public.match_vanguard_interests
  WHERE from_company_id = NEW.to_company_id
    AND to_company_id = NEW.from_company_id
    AND id <> NEW.id
    AND status IN ('pending', 'mutual', 'contacted')
  LIMIT 1;

  IF reciprocal_id IS NOT NULL THEN
    UPDATE public.match_vanguard_interests
       SET status = 'mutual',
           mutual_at = COALESCE(mutual_at, now())
     WHERE id IN (NEW.id, reciprocal_id);
  END IF;

  RETURN NEW;
END;
$$;
CREATE TRIGGER detect_mutual_match_after_insert
  AFTER INSERT ON public.match_vanguard_interests
  FOR EACH ROW EXECUTE FUNCTION public.detect_mutual_match();
COMMENT ON TABLE public.match_vanguard_profiles IS
  'Networking profile per company. Curated by owner; admins/cs/consultor can edit any.';
COMMENT ON TABLE public.match_vanguard_interests IS
  'Match clicks. UNIQUE(from,to) prevents duplicates. Reciprocal pair auto-flips to mutual via trigger.';
