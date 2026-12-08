-- BRL Match: múltiplos produtos por perfil + banner separado da logo.
--
-- Antes desta migration cada perfil tinha 1 produto, mantido em três colunas
-- escalares no profile: product_name / product_description / price_text.
-- Agora o cliente pode cadastrar quantos produtos quiser via tabela N:1,
-- e o card / profile dialog ganham um banner horizontal próprio
-- (featured_image_url continua sendo a logo).

-- 1) Coluna de banner (continua null pra empresas que ainda não subiram um).
ALTER TABLE public.match_vanguard_profiles
  ADD COLUMN banner_image_url TEXT;

COMMENT ON COLUMN public.match_vanguard_profiles.banner_image_url IS
  'Banner horizontal (~3:1) exibido no topo do card e do profile dialog. Separado de featured_image_url, que continua sendo exclusivamente a logo/avatar.';

-- 2) Tabela de produtos N:1 com o profile.
CREATE TABLE public.match_vanguard_profile_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES public.match_vanguard_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (char_length(name) <= 80),
  description TEXT CHECK (char_length(description) <= 280),
  price_text TEXT CHECK (char_length(price_text) <= 40),
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.match_vanguard_profile_products IS
  'Produtos/serviços de cada perfil do BRL Match. N produtos por profile. Substitui as colunas escalares product_name/product_description/price_text.';

CREATE INDEX idx_match_vanguard_profile_products_profile_sort
  ON public.match_vanguard_profile_products (profile_id, sort_order);

CREATE TRIGGER set_match_vanguard_profile_products_updated_at
  BEFORE UPDATE ON public.match_vanguard_profile_products
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3) RLS — espelha o padrão dos profiles via EXISTS no profile pai.
ALTER TABLE public.match_vanguard_profile_products ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Produtos visíveis com o profile pai"
  ON public.match_vanguard_profile_products FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.match_vanguard_profiles p
      WHERE p.id = match_vanguard_profile_products.profile_id
        AND (
          p.is_published = true
          OR public.is_internal_staff(auth.uid())
          OR p.company_id IN (
            SELECT profiles.company_id FROM public.profiles WHERE profiles.id = auth.uid()
          )
        )
    )
  );

CREATE POLICY "Dono e staff gerenciam produtos do perfil"
  ON public.match_vanguard_profile_products FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.match_vanguard_profiles p
      WHERE p.id = match_vanguard_profile_products.profile_id
        AND (
          public.is_internal_staff(auth.uid())
          OR p.company_id IN (
            SELECT profiles.company_id FROM public.profiles WHERE profiles.id = auth.uid()
          )
        )
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.match_vanguard_profiles p
      WHERE p.id = match_vanguard_profile_products.profile_id
        AND (
          public.is_internal_staff(auth.uid())
          OR p.company_id IN (
            SELECT profiles.company_id FROM public.profiles WHERE profiles.id = auth.uid()
          )
        )
    )
  );

-- 4) Backfill: cada profile com product_name vira 1 produto inicial.
INSERT INTO public.match_vanguard_profile_products (profile_id, name, description, price_text, sort_order)
SELECT
  id,
  product_name,
  NULLIF(product_description, ''),
  NULLIF(price_text, ''),
  0
FROM public.match_vanguard_profiles
WHERE product_name IS NOT NULL AND char_length(trim(product_name)) > 0;

-- 5) Dropa as 3 colunas antigas no profile.
ALTER TABLE public.match_vanguard_profiles
  DROP COLUMN product_name,
  DROP COLUMN product_description,
  DROP COLUMN price_text;
