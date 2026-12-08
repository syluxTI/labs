-- Reenvio nativo do convite de entrevista de líder (CORE)
--
-- Até aqui o convite era um tiro no escuro: `core-send-leader-invites` criava o
-- token, mandava o email e ninguém mais sabia de nada. Link expirado (14 dias)
-- só era consertado com UPDATE manual no banco.
--
-- Duas colunas novas em core.booking_tokens dão ao dono o retorno que faltava:
--   * opened_at     — o líder chegou a abrir o link de agendamento?
--   * superseded_at — este token foi substituído por um reenvio.
-- E uma RPC devolve esse estado por líder SEM expor o token em si.

ALTER TABLE core.booking_tokens
  ADD COLUMN IF NOT EXISTS opened_at timestamptz,
  ADD COLUMN IF NOT EXISTS superseded_at timestamptz;

COMMENT ON COLUMN core.booking_tokens.opened_at IS
  'Primeira vez que a página pública de agendamento carregou este token (carimbado por core-get-booking). Confiável como sinal de "o líder abriu": /core/book/:token é rota de SPA, então o token só chega ao servidor quando o JS roda — scanner de link corporativo que faz GET na URL recebe o index.html e não marca nada.';

COMMENT ON COLUMN core.booking_tokens.superseded_at IS
  'Preenchido quando um reenvio (core-resend-leader-invite) mintou um token novo para o mesmo leader_contact. O link antigo passa a responder status "superseded" em vez de "expired", para o líder saber que deve procurar o email mais recente.';

-- Estado do convite por líder, para o card do kanban da Imersão.
--
-- SECURITY DEFINER porque core.booking_tokens só tem policy de staff — e é
-- deliberado que continue assim: uma policy de leitura para o dono entregaria
-- o `token` cru ao browser dele, e com ele a possibilidade de agendar no lugar
-- do próprio líder. Esta função nunca seleciona `t.token`.
--
-- A checagem de autorização é um RAISE, não um filtro no WHERE (como fazem as
-- RPCs do chat): conjunto vazio seria indistinguível de "nenhum convite ainda"
-- e a UI mostraria "Convite ainda não enviado" para quem não tem permissão.
CREATE OR REPLACE FUNCTION public.core_leader_invite_status(p_engagement_id uuid)
RETURNS TABLE (
  leader_contact_id uuid,
  sent_at timestamptz,
  expires_at timestamptz,
  opened_at timestamptz,
  consumed_at timestamptz,
  ever_opened boolean,
  send_count integer
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
SET search_path TO 'core', 'public', 'pg_temp'
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR NOT (
       public.is_internal_staff(auth.uid())
       OR core.is_engagement_owner(auth.uid(), p_engagement_id)
     )
  THEN
    RAISE EXCEPTION 'not_authorized' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT DISTINCT ON (t.leader_contact_id)
    t.leader_contact_id,
    t.created_at AS sent_at,
    t.expires_at,
    t.opened_at,
    t.consumed_at,
    -- Agregados sobre TODOS os tokens do contato, não só o último: depois de
    -- um reenvio o token novo nasce com opened_at NULL, e sem isto a copy de
    -- expirado mentiria ("expirou sem ser aberto") para quem tinha aberto o
    -- link anterior.
    EXISTS (
      SELECT 1 FROM core.booking_tokens t2
      WHERE t2.leader_contact_id = t.leader_contact_id
        AND t2.opened_at IS NOT NULL
    ) AS ever_opened,
    (
      SELECT count(*)::integer FROM core.booking_tokens t3
      WHERE t3.leader_contact_id = t.leader_contact_id
    ) AS send_count
  FROM core.booking_tokens t
  JOIN core.leader_contacts lc
    ON lc.id = t.leader_contact_id
   AND lc.removed_at IS NULL
  WHERE t.engagement_id = p_engagement_id
    AND t.purpose = 'entrevista_lider'
  ORDER BY t.leader_contact_id, t.created_at DESC;
END;
$$;

COMMENT ON FUNCTION public.core_leader_invite_status(uuid) IS
  'Estado do convite de agendamento (último token) de cada líder ativo do engagement. Dono ou staff interno. Nunca devolve o token em si.';

REVOKE ALL ON FUNCTION public.core_leader_invite_status(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.core_leader_invite_status(uuid) TO authenticated;
