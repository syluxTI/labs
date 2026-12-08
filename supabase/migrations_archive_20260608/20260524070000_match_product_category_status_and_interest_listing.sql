-- ============================================================================
-- Match: campos faltantes em produtos + listing_id em interests
-- ============================================================================
--
-- Atende ao item "Anúncios de produtos/serviços" do CLAUDE.md, que pede
-- "título, descrição, categoria, imagens, status" — faltavam categoria e
-- status. Também adiciona `listing_id` ao registro de match pra rastrear
-- qual produto motivou a "Solicitar apresentação".
--
-- Mudanças:
--   1. match.profile_products.category TEXT NULL — texto livre por enquanto;
--      futuro: migrar pra catálogo se a granularidade dos perfis (industry +
--      tags) não bastar pra agrupar produtos.
--   2. match.profile_products.status TEXT NOT NULL DEFAULT 'active' CHECK
--      ('active','paused','archived'). Não-donos só veem 'active'; donos +
--      staff veem todos os estados.
--   3. match.interests.listing_id UUID NULL → match.profile_products(id)
--      ON DELETE SET NULL — rastreia qual produto disparou o match. Nullable
--      porque o user pode dar match no perfil inteiro (sem produto
--      específico), igual à spec do CLAUDE.md.
--   4. RLS: recria SELECT em match.profile_products e match.product_images
--      adicionando o gate de status='active' pra não-donos.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Colunas novas
-- ---------------------------------------------------------------------------

ALTER TABLE match.profile_products
  ADD COLUMN IF NOT EXISTS category TEXT,
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'archived'));

CREATE INDEX IF NOT EXISTS idx_match_profile_products_status_active
  ON match.profile_products(profile_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_match_profile_products_category
  ON match.profile_products(category)
  WHERE category IS NOT NULL;

COMMENT ON COLUMN match.profile_products.category IS
  'Categoria opcional do produto (texto livre). Filtros agregam por valor.';
COMMENT ON COLUMN match.profile_products.status IS
  'active = visível pra todos os membros; paused = oculto, dono pode reativar; archived = oculto, dono mantém pra histórico.';

ALTER TABLE match.interests
  ADD COLUMN IF NOT EXISTS listing_id UUID
    REFERENCES match.profile_products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_match_interests_listing
  ON match.interests(listing_id)
  WHERE listing_id IS NOT NULL;

COMMENT ON COLUMN match.interests.listing_id IS
  'Produto que motivou a solicitação. NULL = match no perfil inteiro (não veio de produto específico).';

-- ---------------------------------------------------------------------------
-- 2. RLS: esconder produtos paused/archived de não-donos
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Active members see products of visible profiles" ON match.profile_products;

CREATE POLICY "Active members see active products of visible profiles"
  ON match.profile_products FOR SELECT
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND EXISTS (
      SELECT 1 FROM match.profiles p
      WHERE p.id = match.profile_products.profile_id
        AND (
          -- Dono vê todos os status
          p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
          -- Não-dono só vê active de perfis publicados
          OR (p.is_published = true AND match.profile_products.status = 'active')
        )
    ))
  );

-- "Owner and staff manage products" (ALL) sobrevive intacto — dono pode
-- inserir/editar/deletar com qualquer status; staff também.

-- ---------------------------------------------------------------------------
-- 3. RLS: esconder images cujo produto pai está paused/archived (não-dono)
-- ---------------------------------------------------------------------------

DROP POLICY IF EXISTS "Active members see images of visible products" ON match.product_images;

CREATE POLICY "Active members see images of visible active products"
  ON match.product_images FOR SELECT
  USING (
    public.is_internal_staff(auth.uid())
    OR (public.is_active_member(auth.uid()) AND EXISTS (
      SELECT 1 FROM match.profile_products pr
      JOIN match.profiles p ON p.id = pr.profile_id
      WHERE pr.id = match.product_images.product_id
        AND (
          p.company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
          OR (p.is_published = true AND pr.status = 'active')
        )
    ))
  );

-- "Owner and staff manage product images" (ALL) sobrevive intacto.

COMMIT;
