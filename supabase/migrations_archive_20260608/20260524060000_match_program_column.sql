-- ============================================================================
-- Match: coluna `program` em match.profiles (filtro admin-only no diretório)
-- ============================================================================
--
-- Atende ao filtro de "programa" do CLAUDE.md ("vanguard | iron | external").
-- Visível só pra staff no AdminMatch — cliente comum não vê este filtro nem
-- consegue editar o próprio program (igual ao tratamento de tags/indústria).
--
-- Backfill inicial usa o que existe em shared.companies.source:
--   - 'Vanguard' (69 empresas) → 'vanguard'
--   - todo o resto              → NULL (admin classifica manualmente depois)

BEGIN;

ALTER TABLE match.profiles
  ADD COLUMN IF NOT EXISTS program TEXT
    CHECK (program IS NULL OR program IN ('vanguard', 'iron', 'external'));

CREATE INDEX IF NOT EXISTS idx_match_profiles_program
  ON match.profiles(program)
  WHERE program IS NOT NULL;

-- Backfill via companies.source. Idempotente: só popula onde program ainda é NULL.
UPDATE match.profiles mp
   SET program = 'vanguard'
  FROM shared.companies c
 WHERE mp.company_id = c.id
   AND mp.program IS NULL
   AND c.source = 'Vanguard';

COMMENT ON COLUMN match.profiles.program IS
  'Programa BRL do membro (vanguard | iron | external). NULL = não classificado. Admin-only no editor; visível no card e filtro.';

COMMIT;
