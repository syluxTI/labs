-- ============================================================================
-- Match: gate de "membro ativo" em todas as policies de match.*
-- ============================================================================
--
-- CLAUDE.md "Regras de RLS":
--   - Membro ativo vê todos os perfis/anúncios ativos; só edita as próprias.
--   - Usuário inativo (is_active = false) não acessa o conteúdo da plataforma.
--
-- Hoje as policies de match.* só checam autenticação + ownership; um user
-- com is_active=false continua conseguindo ler perfis publicados, abrir
-- threads de match etc. Esta migration recria todas as policies pra incluir
-- o gate `public.is_active_member(auth.uid()) OR public.is_internal_staff(auth.uid())`.
--
-- Não afeta match.discounts (já staff-only).

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Helper: o user é um membro ativo?
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.is_active_member(_user_id uuid)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = shared, public, pg_temp
AS $$
  SELECT EXISTS (
    SELECT 1 FROM shared.profiles
     WHERE id = _user_id AND is_active = true
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_active_member(uuid) TO authenticated, anon, service_role;

COMMENT ON FUNCTION public.is_active_member(uuid) IS
  'Retorna true se o user existe em shared.profiles com is_active=true. Usado pelos gates de RLS em match.*.';

-- ---------------------------------------------------------------------------
-- 2. match.profiles
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Anyone authenticated can view published profiles" ON match.profiles;
DROP POLICY IF EXISTS "Client can insert own match profile" ON match.profiles;
DROP POLICY IF EXISTS "Client can update own match profile, staff any" ON match.profiles;
DROP POLICY IF EXISTS "Match partner can view profile" ON match.profiles;
DROP POLICY IF EXISTS "Staff can delete match profiles" ON match.profiles;

CREATE POLICY "Active members view published profiles"
  ON match.profiles FOR SELECT TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND is_published = true)
    OR (public.is_active_member(auth.uid())
        AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

CREATE POLICY "Active members insert own match profile"
  ON match.profiles FOR INSERT TO authenticated
  WITH CHECK (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid())
        AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

CREATE POLICY "Active members update own match profile, staff any"
  ON match.profiles FOR UPDATE TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid())
        AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  )
  WITH CHECK (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid())
        AND company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

CREATE POLICY "Match partner can view profile"
  ON match.profiles FOR SELECT TO authenticated
  USING (
    public.is_active_member(auth.uid())
    AND EXISTS (
      SELECT 1 FROM match.interests i
      WHERE (i.from_company_id = match.profiles.company_id
              AND i.to_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
         OR (i.to_company_id   = match.profiles.company_id
              AND i.from_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  );

CREATE POLICY "Staff can delete match profiles"
  ON match.profiles FOR DELETE TO authenticated
  USING (public.is_internal_staff(auth.uid()));

-- ---------------------------------------------------------------------------
-- 3. match.interests
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Companies see interests they sent or received" ON match.interests;
DROP POLICY IF EXISTS "Sender can cancel own interest" ON match.interests;
DROP POLICY IF EXISTS "Staff can update interests" ON match.interests;

CREATE POLICY "Active members see own interests"
  ON match.interests FOR SELECT TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid())
        AND (from_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
          OR to_company_id   IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  );

CREATE POLICY "Active sender cancels own interest"
  ON match.interests FOR DELETE TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid())
        AND from_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
  );

CREATE POLICY "Staff can update interests"
  ON match.interests FOR UPDATE TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

-- ---------------------------------------------------------------------------
-- 4. match.tags / match.profile_tags / match.industries (catálogos)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Anyone authenticated can read tags catalog" ON match.tags;
DROP POLICY IF EXISTS "Only admin/cs/consultant manage tags catalog" ON match.tags;

CREATE POLICY "Active members read tags catalog"
  ON match.tags FOR SELECT TO authenticated
  USING (public.is_internal_staff(auth.uid()) OR public.is_active_member(auth.uid()));

CREATE POLICY "Only admin/cs/consultant manage tags catalog"
  ON match.tags FOR ALL TO authenticated
  USING (public.can_manage_match_tags(auth.uid()))
  WITH CHECK (public.can_manage_match_tags(auth.uid()));

DROP POLICY IF EXISTS "Anyone authenticated can read profile tags" ON match.profile_tags;
DROP POLICY IF EXISTS "Only admin/cs/consultant manage profile tags" ON match.profile_tags;

CREATE POLICY "Active members read profile tags"
  ON match.profile_tags FOR SELECT TO authenticated
  USING (public.is_internal_staff(auth.uid()) OR public.is_active_member(auth.uid()));

CREATE POLICY "Only admin/cs/consultant manage profile tags"
  ON match.profile_tags FOR ALL TO authenticated
  USING (public.can_manage_match_tags(auth.uid()))
  WITH CHECK (public.can_manage_match_tags(auth.uid()));

DROP POLICY IF EXISTS "Anyone authenticated can read industries catalog" ON match.industries;
DROP POLICY IF EXISTS "Only admin/cs/consultant manage industries catalog" ON match.industries;

CREATE POLICY "Active members read industries catalog"
  ON match.industries FOR SELECT TO authenticated
  USING (public.is_internal_staff(auth.uid()) OR public.is_active_member(auth.uid()));

CREATE POLICY "Only admin/cs/consultant manage industries catalog"
  ON match.industries FOR ALL TO authenticated
  USING (public.can_manage_match_tags(auth.uid()))
  WITH CHECK (public.can_manage_match_tags(auth.uid()));

-- ---------------------------------------------------------------------------
-- 5. match.profile_products / match.product_images
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Produtos visíveis com o profile pai" ON match.profile_products;
DROP POLICY IF EXISTS "Dono e staff gerenciam produtos do perfil" ON match.profile_products;

CREATE POLICY "Active members see products of visible profiles"
  ON match.profile_products FOR SELECT
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND EXISTS (
      SELECT 1 FROM match.profiles p
      WHERE p.id = match.profile_products.profile_id
        AND (p.is_published = true
             OR p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))))
  );

CREATE POLICY "Owner and staff manage products"
  ON match.profile_products FOR ALL
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND EXISTS (
      SELECT 1 FROM match.profiles p
      WHERE p.id = match.profile_products.profile_id
        AND p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  )
  WITH CHECK (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND EXISTS (
      SELECT 1 FROM match.profiles p
      WHERE p.id = match.profile_products.profile_id
        AND p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  );

DROP POLICY IF EXISTS "Imagens visíveis com o profile pai" ON match.product_images;
DROP POLICY IF EXISTS "Dono e staff gerenciam imagens do produto" ON match.product_images;

CREATE POLICY "Active members see images of visible products"
  ON match.product_images FOR SELECT
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND EXISTS (
      SELECT 1 FROM match.profile_products pr
      JOIN match.profiles p ON p.id = pr.profile_id
      WHERE pr.id = match.product_images.product_id
        AND (p.is_published = true
             OR p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))))
  );

CREATE POLICY "Owner and staff manage product images"
  ON match.product_images FOR ALL
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND EXISTS (
      SELECT 1 FROM match.profile_products pr
      JOIN match.profiles p ON p.id = pr.profile_id
      WHERE pr.id = match.product_images.product_id
        AND p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  )
  WITH CHECK (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND EXISTS (
      SELECT 1 FROM match.profile_products pr
      JOIN match.profiles p ON p.id = pr.profile_id
      WHERE pr.id = match.product_images.product_id
        AND p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  );

-- ---------------------------------------------------------------------------
-- 6. match.referrals
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Referrer can view own referrals" ON match.referrals;
DROP POLICY IF EXISTS "Referrer can insert own referrals" ON match.referrals;

CREATE POLICY "Active referrer views own referrals"
  ON match.referrals FOR SELECT TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND referrer_user_id = auth.uid())
  );

CREATE POLICY "Active referrer inserts own referrals"
  ON match.referrals FOR INSERT TO authenticated
  WITH CHECK (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND referrer_user_id = auth.uid())
  );

-- "Staff can manage referrals" (ALL) sobrevive intacto.

-- ---------------------------------------------------------------------------
-- 7. match.dm_threads / match.dm_messages
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Thread visible to its two companies" ON match.dm_threads;
DROP POLICY IF EXISTS "Mutual matches can open a thread" ON match.dm_threads;

CREATE POLICY "Active members see own threads"
  ON match.dm_threads FOR SELECT TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid())
        AND (company_a_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
          OR company_b_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  );

CREATE POLICY "Active mutual matches can open a thread"
  ON match.dm_threads FOR INSERT TO authenticated
  WITH CHECK (
    public.is_internal_staff(auth.uid())
    OR (
      public.is_active_member(auth.uid())
      AND (company_a_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
        OR company_b_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))
      AND match.companies_are_mutually_matched(company_a_id, company_b_id)
    )
  );

-- "Staff can update threads" sobrevive intacto.

DROP POLICY IF EXISTS "Messages visible to thread members" ON match.dm_messages;
DROP POLICY IF EXISTS "Thread members can send messages" ON match.dm_messages;
DROP POLICY IF EXISTS "Recipient can mark messages as read" ON match.dm_messages;

CREATE POLICY "Active members see own thread messages"
  ON match.dm_messages FOR SELECT TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND EXISTS (
      SELECT 1 FROM match.dm_threads t
       WHERE t.id = match.dm_messages.thread_id
         AND (t.company_a_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
           OR t.company_b_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid()))))
  );

CREATE POLICY "Active members send messages"
  ON match.dm_messages FOR INSERT TO authenticated
  WITH CHECK (
    public.is_active_member(auth.uid())
    AND sender_user_id = auth.uid()
    AND sender_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
    AND EXISTS (
      SELECT 1 FROM match.dm_threads t
       WHERE t.id = match.dm_messages.thread_id
         AND (t.company_a_id = sender_company_id OR t.company_b_id = sender_company_id))
  );

CREATE POLICY "Active recipient marks messages as read"
  ON match.dm_messages FOR UPDATE TO authenticated
  USING (
    public.is_active_member(auth.uid())
    AND sender_user_id <> auth.uid()
    AND EXISTS (
      SELECT 1 FROM match.dm_threads t
       WHERE t.id = match.dm_messages.thread_id
         AND (t.company_a_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
           OR t.company_b_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())))
  )
  WITH CHECK (
    public.is_active_member(auth.uid())
    AND sender_user_id <> auth.uid()
  );

-- "Staff can manage messages" (ALL) sobrevive intacto.

COMMIT;
