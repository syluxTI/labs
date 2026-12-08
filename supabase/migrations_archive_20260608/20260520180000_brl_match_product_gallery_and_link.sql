-- BRL Match: múltiplas imagens por produto + link externo (compra).
--
-- Antes: products tinha `image_url TEXT` (1 imagem por produto).
-- Agora: tabela auxiliar `match_vanguard_product_images` com N imagens; sort_order=0 é a principal.
-- Também adiciona `external_url` no produto pra botão "Comprar" no pop-up detalhe.

-- 1) Tabela de imagens.
CREATE TABLE public.match_vanguard_product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.match_vanguard_profile_products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_match_vanguard_product_images_product_sort
  ON public.match_vanguard_product_images (product_id, sort_order);

COMMENT ON TABLE public.match_vanguard_product_images IS
  'Imagens por produto (até 8 enforcadas no front). A imagem com menor sort_order é a principal (exibida nos mini-cards e tiles).';

-- 2) RLS — espelha o padrão do products via JOIN no profile pai.
ALTER TABLE public.match_vanguard_product_images ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Imagens visíveis com o profile pai"
  ON public.match_vanguard_product_images FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM public.match_vanguard_profile_products pr
      JOIN public.match_vanguard_profiles p ON p.id = pr.profile_id
      WHERE pr.id = match_vanguard_product_images.product_id
        AND (
          p.is_published = true
          OR public.is_internal_staff(auth.uid())
          OR p.company_id IN (
            SELECT profiles.company_id FROM public.profiles WHERE profiles.id = auth.uid()
          )
        )
    )
  );

CREATE POLICY "Dono e staff gerenciam imagens do produto"
  ON public.match_vanguard_product_images FOR ALL
  USING (
    EXISTS (
      SELECT 1
      FROM public.match_vanguard_profile_products pr
      JOIN public.match_vanguard_profiles p ON p.id = pr.profile_id
      WHERE pr.id = match_vanguard_product_images.product_id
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
      SELECT 1
      FROM public.match_vanguard_profile_products pr
      JOIN public.match_vanguard_profiles p ON p.id = pr.profile_id
      WHERE pr.id = match_vanguard_product_images.product_id
        AND (
          public.is_internal_staff(auth.uid())
          OR p.company_id IN (
            SELECT profiles.company_id FROM public.profiles WHERE profiles.id = auth.uid()
          )
        )
    )
  );

-- 3) Coluna external_url — botão "Comprar" no pop-up detalhe do produto.
ALTER TABLE public.match_vanguard_profile_products
  ADD COLUMN external_url TEXT
  CHECK (
    external_url IS NULL
    OR (external_url ~* '^https?://' AND char_length(external_url) <= 500)
  );

COMMENT ON COLUMN public.match_vanguard_profile_products.external_url IS
  'URL externa pra comprar o produto. Aparece como botão "Comprar" no pop-up detalhe. CHECK aceita só http(s) + 500 chars.';

-- 4) Backfill: cada produto com image_url vira 1 imagem com sort_order=0.
INSERT INTO public.match_vanguard_product_images (product_id, url, sort_order)
SELECT id, image_url, 0
FROM public.match_vanguard_profile_products
WHERE image_url IS NOT NULL AND char_length(trim(image_url)) > 0;

-- 5) Drop image_url — a tabela auxiliar é a única fonte da verdade agora.
ALTER TABLE public.match_vanguard_profile_products
  DROP COLUMN image_url;
