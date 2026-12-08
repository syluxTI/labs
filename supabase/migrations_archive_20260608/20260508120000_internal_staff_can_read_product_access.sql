-- Internal staff (CS + consultant) need to SELECT shared.product_access so the
-- /admin/cadastros and /consultor/cadastros tables render correctly. Without
-- this they only see their own row (via "Users can view own product access"),
-- so every company appears as "Sem produtos" — the table is structurally
-- broken for staff workflows even though the grant_product_access RPC works.
--
-- Existing policies cover admin/director (manage all) and self (view own).
-- This adds the missing SELECT for cs/consultant. Writes still go through
-- the SECURITY DEFINER grant_product_access / revoke_product_access RPCs,
-- so we deliberately do NOT grant INSERT/UPDATE/DELETE here.

DROP POLICY IF EXISTS "CS and consultants can view all product access"
  ON shared.product_access;

CREATE POLICY "CS and consultants can view all product access"
  ON shared.product_access FOR SELECT
  USING (
    public.has_role(auth.uid(), 'cs')
    OR public.has_role(auth.uid(), 'consultant')
  );
