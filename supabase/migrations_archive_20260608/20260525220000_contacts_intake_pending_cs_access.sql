-- ============================================================================
-- Permite que users com role='cs' também gerenciem o intake
-- ============================================================================
-- Antes só admin podia ler/escrever em contacts_intake_pending; CS ficava
-- sem ver a aba "Novos Clientes" em /vanguard/cadastros. Como o fluxo de
-- validação é justamente responsabilidade de CS, expandimos a policy.

BEGIN;

DROP POLICY IF EXISTS "Admin manages contact intake" ON public.contacts_intake_pending;

CREATE POLICY "Staff manages contact intake"
  ON public.contacts_intake_pending FOR ALL TO authenticated
  USING (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'cs'::public.app_role)
  )
  WITH CHECK (
    public.has_role(auth.uid(), 'admin'::public.app_role)
    OR public.has_role(auth.uid(), 'cs'::public.app_role)
  );

COMMIT;
