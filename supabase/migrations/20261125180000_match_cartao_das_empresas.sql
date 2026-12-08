-- Match: nome e logo das OUTRAS empresas para o cliente.
--
-- O PWA e o Match web montam o card de cada empresa juntando match.profiles
-- com public.companies (view security_invoker sobre shared.companies). As
-- policies de SELECT de shared.companies só deixam o cliente ler as PRÓPRIAS
-- empresas, então para qualquer outra empresa o join voltava vazio e a tela
-- caía no fallback "Empresa" (72 dos 130 perfis publicados não têm
-- display_name próprio). Staff não via o problema porque lê tudo.
--
-- Abrir uma policy em shared.companies exporia a linha inteira (cnpj, notes,
-- journey_status…). Esta função devolve só os campos de cartão, e só das
-- empresas que o usuário já pode enxergar no Match:
--   - as próprias;
--   - perfil publicado no Match;
--   - interesse (match) com uma empresa do usuário, em qualquer direção;
--   - conversa (dm_threads) com uma empresa do usuário;
--   - indicação (company_recommendations) envolvendo uma empresa do usuário;
--   - destaque ativo (featured_companies).
-- Staff interno vê qualquer uma (já lê shared.companies direto).

CREATE OR REPLACE FUNCTION match.company_cards(p_company_ids uuid[])
RETURNS TABLE (
  id uuid,
  name text,
  trading_name text,
  logo_url text,
  segment text,
  website text,
  instagram_handle text
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  WITH me AS (
    SELECT auth.uid() AS uid,
           public.is_internal_staff(auth.uid()) AS staff
  ), mine AS (
    SELECT shared.my_company_ids() AS company_id
  )
  SELECT c.id, c.name, c.trading_name, c.logo_url, c.segment, c.website, c.instagram_handle
    FROM shared.companies c, me
   WHERE c.id = ANY (p_company_ids)
     AND me.uid IS NOT NULL
     AND (
       me.staff
       OR (
         shared.has_product_access(me.uid, 'match'::public.product_name)
         AND (
           c.id IN (SELECT company_id FROM mine)
           OR EXISTS (
             SELECT 1 FROM match.profiles p
              WHERE p.company_id = c.id AND p.is_published
           )
           OR EXISTS (
             SELECT 1 FROM match.interests i
              WHERE (i.from_company_id = c.id AND i.to_company_id IN (SELECT company_id FROM mine))
                 OR (i.to_company_id = c.id AND i.from_company_id IN (SELECT company_id FROM mine))
           )
           OR EXISTS (
             SELECT 1 FROM match.dm_threads t
              WHERE (t.company_a_id = c.id AND t.company_b_id IN (SELECT company_id FROM mine))
                 OR (t.company_b_id = c.id AND t.company_a_id IN (SELECT company_id FROM mine))
           )
           OR EXISTS (
             SELECT 1 FROM match.company_recommendations r
              WHERE (r.from_company_id = c.id AND r.to_company_id IN (SELECT company_id FROM mine))
                 OR (r.to_company_id = c.id AND r.from_company_id IN (SELECT company_id FROM mine))
           )
           OR EXISTS (
             SELECT 1 FROM match.featured_companies f
              WHERE f.company_id = c.id
                AND f.active
                AND f.starts_at <= now()
                AND (f.ends_at IS NULL OR f.ends_at >= now())
           )
         )
       )
     );
$$;

COMMENT ON FUNCTION match.company_cards(uuid[]) IS
  'Campos de cartão (nome, nome fantasia, logo, segmento, site, Instagram) das empresas que o usuário pode ver no Match. O cliente não lê shared.companies de outra empresa; sem isto o PWA mostrava "Empresa" no lugar do nome.';

REVOKE ALL ON FUNCTION match.company_cards(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION match.company_cards(uuid[]) TO authenticated, service_role;
