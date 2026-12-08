-- Permite que um líder cubra múltiplos pilares — `core.leader_contacts.cargo`
-- muda de TEXT pra TEXT[]. Mesma estratégia da BRL-28 que migrou
-- `engagement_participants.pilar_responsavel`.
--
-- Constraint de produto (validada no frontend): cada pilar é exclusivo
-- de um líder, mas um líder pode cobrir N pilares. O DB aceita qualquer
-- combinação válida; a checagem de "1 pilar = 1 líder" fica em
-- `ImersaoPage.AddLeaderContactDialog` (igual já era antes da migração).

ALTER TABLE core.leader_contacts DROP CONSTRAINT IF EXISTS leader_contacts_cargo_check;

ALTER TABLE core.leader_contacts
  ALTER COLUMN cargo TYPE TEXT[]
  USING CASE
    WHEN cargo IS NULL OR trim(cargo) = '' THEN NULL
    ELSE ARRAY[cargo]
  END;

ALTER TABLE core.leader_contacts
  ADD CONSTRAINT leader_contacts_cargo_check
  CHECK (
    cargo IS NULL
    OR cargo <@ ARRAY['receita','operacao','financeiro','pessoas','gestao']::TEXT[]
  );

CREATE INDEX IF NOT EXISTS idx_leader_contacts_cargo_gin
  ON core.leader_contacts USING GIN (cargo);
