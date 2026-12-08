-- ============================================================================
-- Match: stub para "Descontos" (FASE 2 — não usar ainda)
-- ============================================================================
--
-- O CLAUDE.md lista descontos como fase 2 com a observação:
--   "Resgate automático de descontos (fase 2 — deixar o data model preparado,
--    mas não implementar)."
--
-- Esta migration cria apenas a tabela vazia com RLS staff-only. SEM RPC, SEM
-- triggers, SEM UI. Quando entrar em fase 2 a gente expande policies pra
-- cliente ver descontos elegíveis, adiciona campo de uso, etc.

BEGIN;

CREATE TABLE IF NOT EXISTS match.discounts (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_company_id UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  terms            TEXT NOT NULL,
  eligibility      TEXT,
  is_active        BOOLEAN NOT NULL DEFAULT false,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_match_discounts_owner ON match.discounts(owner_company_id);
CREATE INDEX idx_match_discounts_active
  ON match.discounts(owner_company_id)
  WHERE is_active = true;

CREATE TRIGGER set_updated_at_match_discounts
  BEFORE UPDATE ON match.discounts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE match.discounts IS
  'STUB FASE 2 — modelo de descontos entre empresas-membro. Sem uso no MVP. Staff-only até a fase 2 expandir as policies.';

ALTER TABLE match.discounts ENABLE ROW LEVEL SECURITY;

-- Staff-only por enquanto. Fase 2 vai abrir SELECT pra clientes elegíveis.
CREATE POLICY "Staff only (fase 2 stub)"
  ON match.discounts FOR ALL TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON match.discounts
  TO authenticated, service_role;

COMMIT;
