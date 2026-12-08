-- ============================================================================
-- BRL Match — Status do negócio sobre cada match
-- ============================================================================
-- Em cima de match.interests, ambas as partes (from e to) atualizam o estado
-- do negócio: pendente, fechou (com valor R$), ou não fechou. Independente do
-- status técnico (pending/accepted/mutual) que vive em interests.status.
-- ============================================================================

BEGIN;

-- 1) Novas colunas
ALTER TABLE match.interests
  ADD COLUMN IF NOT EXISTS deal_status text NOT NULL DEFAULT 'pending'
    CHECK (deal_status IN ('pending', 'closed', 'not_closed')),
  ADD COLUMN IF NOT EXISTS deal_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS deal_updated_at timestamptz,
  ADD COLUMN IF NOT EXISTS deal_updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Garantia: amount só quando closed
ALTER TABLE match.interests
  DROP CONSTRAINT IF EXISTS chk_match_interest_deal_amount;
ALTER TABLE match.interests
  ADD CONSTRAINT chk_match_interest_deal_amount
  CHECK (
    (deal_status = 'closed' AND deal_amount IS NOT NULL AND deal_amount >= 0)
    OR (deal_status <> 'closed' AND deal_amount IS NULL)
  );

CREATE INDEX IF NOT EXISTS idx_match_interests_deal_status
  ON match.interests (deal_status);

-- 2) Função de update — SECURITY DEFINER pra contornar a política de UPDATE
-- (hoje só staff). Valida que o caller é uma das partes (from ou to) ou staff.
CREATE OR REPLACE FUNCTION match.update_interest_deal(
  p_interest_id uuid,
  p_status text,
  p_amount numeric DEFAULT NULL
)
RETURNS match.interests
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = match, public
AS $$
DECLARE
  v_row match.interests;
  v_caller_company_id uuid;
BEGIN
  -- Carrega a linha alvo
  SELECT * INTO v_row FROM match.interests WHERE id = p_interest_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'interest_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Caller precisa ser staff OU sócio da from/to company
  SELECT company_id INTO v_caller_company_id
  FROM public.profiles
  WHERE id = auth.uid()
  LIMIT 1;

  IF NOT (
    public.is_internal_staff(auth.uid())
    OR v_caller_company_id = v_row.from_company_id
    OR v_caller_company_id = v_row.to_company_id
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  -- Valida status
  IF p_status NOT IN ('pending', 'closed', 'not_closed') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;

  -- Valor: obrigatório quando closed, ignorado caso contrário
  IF p_status = 'closed' THEN
    IF p_amount IS NULL OR p_amount < 0 THEN
      RAISE EXCEPTION 'amount_required' USING ERRCODE = '22023';
    END IF;
  ELSE
    p_amount := NULL;
  END IF;

  UPDATE match.interests
  SET deal_status      = p_status,
      deal_amount      = p_amount,
      deal_updated_at  = now(),
      deal_updated_by  = auth.uid()
  WHERE id = p_interest_id
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

GRANT EXECUTE ON FUNCTION match.update_interest_deal(uuid, text, numeric)
  TO authenticated, service_role;

COMMIT;
