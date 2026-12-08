-- Gestor(a) da consultoria.
--
-- Quem está nesta tabela recebe TODAS as reuniões do Vanguard
-- (public.consulting_sessions) e do CORE (core.meetings), além do consultor
-- que atende:
--   - entra como convidado(a) no evento do Google Calendar — as edge functions
--     que criam, reagendam e transferem reuniões leem esta tabela
--     (_shared/consultoria-gestores.ts);
--   - abre as agendas da plataforma (Vanguard e CORE) já vendo a de todos os
--     consultores, em vez de só a própria.
--
-- A escrita é só pela edge function `consultoria-gestores` (service role):
-- marcar/desmarcar alguém também acrescenta/remove a pessoa das reuniões
-- futuras que já estão no Google, e isso não dá para fazer de dentro do banco.
-- A leitura é da equipe interna (o front usa para escolher a visão da agenda).

CREATE TABLE IF NOT EXISTS shared.consultoria_gestores (
  user_id    uuid PRIMARY KEY REFERENCES shared.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS consultoria_gestores_created_by_idx
  ON shared.consultoria_gestores (created_by);

COMMENT ON TABLE shared.consultoria_gestores IS
  'Gestores da consultoria: convidados em todas as reuniões do Vanguard e do CORE '
  '(Google Calendar) e com visão de todas as agendas. Escrita só pela edge function '
  'consultoria-gestores.';

ALTER TABLE shared.consultoria_gestores ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Equipe interna lê os gestores da consultoria" ON shared.consultoria_gestores;
CREATE POLICY "Equipe interna lê os gestores da consultoria"
  ON shared.consultoria_gestores
  FOR SELECT
  TO authenticated
  USING ((SELECT shared.is_staff_v2(auth.uid())));

GRANT SELECT ON shared.consultoria_gestores TO authenticated;
GRANT ALL ON shared.consultoria_gestores TO service_role;
