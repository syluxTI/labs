-- Match Vanguard — in-app notifications
--
-- Tira o WhatsApp via UAZAPI do fluxo de match. O contato passa a ser revelado
-- na tela direto pra quem clicou, e a outra ponta vê o match dentro do app
-- via badge no sidebar. Esta migration suporta os dois lados:
--
--   1. read_at em match_vanguard_interests pro receptor zerar o badge
--   2. policy SELECT extra em match_vanguard_profiles pra quem matchou com
--      você ler seu perfil mesmo se despublicado (necessário pra exibir
--      contato do remetente na aba "Recebidos")

-- ── 1. read_at em interests ──────────────────────────────────────
ALTER TABLE public.match_vanguard_interests
  ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_match_vanguard_interests_unread
  ON public.match_vanguard_interests (to_company_id)
  WHERE read_at IS NULL;

-- ── 2. RLS: parceiro de match consegue ler seu perfil ────────────
-- Postgres OR-faz policies permissivas, então essa policy extra permite ler
-- profiles despublicados de quem você já matchou (em qualquer direção). Não
-- afeta as policies existentes.
DROP POLICY IF EXISTS "Match partner can view profile"
  ON public.match_vanguard_profiles;

CREATE POLICY "Match partner can view profile"
  ON public.match_vanguard_profiles FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.match_vanguard_interests i
      WHERE
        (
          i.from_company_id = match_vanguard_profiles.company_id
          AND i.to_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
        )
        OR
        (
          i.to_company_id = match_vanguard_profiles.company_id
          AND i.from_company_id IN (SELECT company_id FROM public.profiles WHERE id = auth.uid())
        )
    )
  );

COMMENT ON COLUMN public.match_vanguard_interests.read_at IS
  'Quando o destinatário (to_company) abriu a aba "Recebidos" e marcou como lido. NULL = não lido (alimenta o badge no sidebar).';
