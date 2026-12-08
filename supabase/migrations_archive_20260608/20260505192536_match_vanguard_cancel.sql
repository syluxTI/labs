-- Match Vanguard: permitir o remetente cancelar o próprio match.
--
-- 1. Policy: cliente pode DELETE row onde from_company = sua empresa
-- 2. Trigger: ao apagar, se o status era 'mutual', reverte o recíproco
--    pra 'pending' (limpando mutual_at) — assim o outro lado fica sabendo
--    que ainda manifestou interesse, mas não tem match mútuo confirmado.

DROP POLICY IF EXISTS "Sender can cancel own interest"
  ON public.match_vanguard_interests;

CREATE POLICY "Sender can cancel own interest"
  ON public.match_vanguard_interests FOR DELETE TO authenticated
  USING (
    public.is_internal_staff(auth.uid())
    OR from_company_id IN (
      SELECT company_id FROM public.profiles WHERE id = auth.uid()
    )
  );

CREATE OR REPLACE FUNCTION public.revert_mutual_on_cancel()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF OLD.status = 'mutual' THEN
    UPDATE public.match_vanguard_interests
       SET status = 'pending',
           mutual_at = NULL
     WHERE from_company_id = OLD.to_company_id
       AND to_company_id = OLD.from_company_id;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS revert_mutual_on_cancel_trg
  ON public.match_vanguard_interests;
CREATE TRIGGER revert_mutual_on_cancel_trg
  AFTER DELETE ON public.match_vanguard_interests
  FOR EACH ROW
  EXECUTE FUNCTION public.revert_mutual_on_cancel();
