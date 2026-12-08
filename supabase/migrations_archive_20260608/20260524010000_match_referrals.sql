-- ============================================================================
-- Match: rastreamento de indicações ("referrals")
-- ============================================================================
--
-- Atende ao item 6 do MVP do CLAUDE.md:
--   "Rastreamento de indicações — link/código por membro; atribuição automática
--    de novos cadastros (`referred_by`)."
--
-- Modela duas coisas:
--   1. `match.profiles.referral_code` — o código permanente do membro (aparece
--      no link público https://app.brl/?ref=ABC12345).
--   2. `match.profiles.referred_by_user_id` — atribuição: quem indicou esta
--      empresa quando ela entrou.
--   3. `match.referrals` — log de eventos. Uma linha por convite enviado;
--      `status` vai de 'pending' → 'joined' quando o convidado se cadastra.
--
-- A atribuição automática (signup → preenche referred_by_user_id + insert em
-- match.referrals) será feita por edge function num PR posterior; este
-- migration só cria a estrutura.

BEGIN;

-- ---------------------------------------------------------------------------
-- 1. Colunas em match.profiles
-- ---------------------------------------------------------------------------

ALTER TABLE match.profiles
  ADD COLUMN IF NOT EXISTS referral_code TEXT,
  ADD COLUMN IF NOT EXISTS referred_by_user_id UUID
    REFERENCES auth.users(id) ON DELETE SET NULL;

-- Unicidade do código pra que ?ref=XYZ resolva sempre pra um perfil único.
-- Aceita NULL durante o backfill (constraint só vale depois que população).
CREATE UNIQUE INDEX IF NOT EXISTS uq_match_profiles_referral_code
  ON match.profiles(referral_code)
  WHERE referral_code IS NOT NULL;

-- Index pra lookups "todos os perfis indicados por X" (admin / dashboards).
CREATE INDEX IF NOT EXISTS idx_match_profiles_referred_by
  ON match.profiles(referred_by_user_id)
  WHERE referred_by_user_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2. Helper: gera código de 8 chars (base32 sem ambíguos)
-- ---------------------------------------------------------------------------
-- Espaço: 32^8 = 1.1 trilhão. Pra 95 perfis a chance de colisão é ~10⁻¹⁰.

CREATE OR REPLACE FUNCTION match.gen_referral_code()
RETURNS TEXT
LANGUAGE sql
VOLATILE
AS $$
  SELECT upper(
    translate(
      substr(encode(gen_random_bytes(8), 'base64'), 1, 8),
      '/+=il0O',
      'XYZABCDE'
    )
  );
$$;

GRANT EXECUTE ON FUNCTION match.gen_referral_code() TO authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 3. Trigger: stamp referral_code ao inserir um profile
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION match.set_referral_code()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = match, pg_temp
AS $$
DECLARE
  attempt INT := 0;
BEGIN
  IF NEW.referral_code IS NOT NULL THEN
    RETURN NEW;
  END IF;
  -- Retry on the absurdly-rare collision case (UNIQUE catches it).
  LOOP
    NEW.referral_code := match.gen_referral_code();
    BEGIN
      PERFORM 1 FROM match.profiles WHERE referral_code = NEW.referral_code;
      IF NOT FOUND THEN EXIT; END IF;
    EXCEPTION WHEN OTHERS THEN
      -- Defensive — keep looping if something weird happens.
      NULL;
    END;
    attempt := attempt + 1;
    IF attempt > 5 THEN
      RAISE EXCEPTION 'Could not generate unique referral code after 5 attempts';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_set_referral_code
  BEFORE INSERT ON match.profiles
  FOR EACH ROW EXECUTE FUNCTION match.set_referral_code();

-- ---------------------------------------------------------------------------
-- 4. Backfill: gera código pra todos os perfis existentes
-- ---------------------------------------------------------------------------

UPDATE match.profiles
   SET referral_code = match.gen_referral_code()
 WHERE referral_code IS NULL;

-- ---------------------------------------------------------------------------
-- 5. match.referrals — log de convites
-- ---------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS match.referrals (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_code   TEXT NOT NULL,
  invited_email   TEXT,
  invited_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  status          TEXT NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'joined')),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  joined_at       TIMESTAMPTZ
);

CREATE INDEX idx_match_referrals_referrer ON match.referrals(referrer_user_id);
CREATE INDEX idx_match_referrals_code     ON match.referrals(referral_code);
CREATE INDEX idx_match_referrals_invited_email
  ON match.referrals(invited_email)
  WHERE invited_email IS NOT NULL;

COMMENT ON TABLE match.referrals IS
  'Log de convites. Uma linha por invite. status=pending até o convidado se cadastrar (vira joined + joined_at preenchido).';

ALTER TABLE match.referrals ENABLE ROW LEVEL SECURITY;

-- Referrer vê seus próprios convites.
CREATE POLICY "Referrer can view own referrals"
  ON match.referrals FOR SELECT TO authenticated
  USING (
    referrer_user_id = auth.uid()
    OR public.is_internal_staff(auth.uid())
  );

-- Referrer pode criar convite em seu próprio nome (mas o frontend valida
-- o referral_code via o helper abaixo). Edge function de signup com service
-- role bypassa esta política.
CREATE POLICY "Referrer can insert own referrals"
  ON match.referrals FOR INSERT TO authenticated
  WITH CHECK (
    referrer_user_id = auth.uid()
    OR public.is_internal_staff(auth.uid())
  );

-- Staff pode tudo (operação / suporte).
CREATE POLICY "Staff can manage referrals"
  ON match.referrals FOR ALL TO authenticated
  USING (public.is_internal_staff(auth.uid()))
  WITH CHECK (public.is_internal_staff(auth.uid()));

GRANT SELECT, INSERT, UPDATE, DELETE ON match.referrals TO authenticated, service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA match TO authenticated, service_role;

COMMIT;
