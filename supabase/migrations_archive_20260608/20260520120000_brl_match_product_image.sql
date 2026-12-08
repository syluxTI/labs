-- Foto por produto no BRL Match. Coluna nullable — produtos sem foto continuam
-- válidos (mostram fallback Package icon no card e bloco-só-texto no profile).
ALTER TABLE public.match_vanguard_profile_products
  ADD COLUMN image_url TEXT;

COMMENT ON COLUMN public.match_vanguard_profile_products.image_url IS
  'Foto do produto exibida no mini-card da vitrine e no profile dialog. Bucket: match-vanguard, path: {companyId}/product-{ts}.webp.';
