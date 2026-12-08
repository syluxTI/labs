-- ============================================================================
-- Match: registro de vendas confirmadas dentro da plataforma
-- ============================================================================
BEGIN;

CREATE TABLE IF NOT EXISTS match.deals (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  from_company_id UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  to_company_id   UUID NOT NULL REFERENCES shared.companies(id) ON DELETE CASCADE,
  interest_id     UUID REFERENCES match.interests(id) ON DELETE SET NULL,
  listing_id      UUID REFERENCES match.profile_products(id) ON DELETE SET NULL,
  amount_cents    BIGINT NOT NULL CHECK (amount_cents > 0),
  closed_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  confirmed_by    UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  notes           TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (from_company_id <> to_company_id)
);

COMMENT ON TABLE match.deals IS
  'Vendas confirmadas dentro da plataforma Match (vendedor=from_company → comprador=to_company). Liga a um interest opcionalmente. amount_cents em BRL cents.';

CREATE INDEX idx_match_deals_from_closed ON match.deals(from_company_id, closed_at DESC);
CREATE INDEX idx_match_deals_to_closed   ON match.deals(to_company_id, closed_at DESC);
CREATE INDEX idx_match_deals_closed_at   ON match.deals(closed_at DESC);

ALTER TABLE match.deals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Match team reads deals"
  ON match.deals FOR SELECT TO authenticated
  USING (match.has_level(auth.uid(), 'moderator'::match.team_level));

CREATE POLICY "Involved companies read own deals"
  ON match.deals FOR SELECT TO authenticated
  USING (
    from_company_id IN (SELECT company_id FROM shared.profiles WHERE id = auth.uid())
    OR to_company_id IN (SELECT company_id FROM shared.profiles WHERE id = auth.uid())
  );

CREATE POLICY "Admin manages deals"
  ON match.deals FOR ALL TO authenticated
  USING (match.has_level(auth.uid(), 'admin'::match.team_level))
  WITH CHECK (match.has_level(auth.uid(), 'admin'::match.team_level));

GRANT SELECT, INSERT, UPDATE, DELETE ON match.deals TO authenticated, service_role;

COMMIT;
