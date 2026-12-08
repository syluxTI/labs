-- Vanguard: o chat com o cliente passa a ser da EQUIPE, não só da carteira.
--
-- Até aqui o Inbox, o aviso de mensagem nova e os contadores do Vanguard
-- olhavam só as empresas "minhas" (company_team_members + chat_participants
-- ativo). Trocar o consultor principal tirava a pessoa da carteira, o trigger
-- `sync_team_member_to_chat_participant` marcava left_at e a conversa sumia
-- para quem estava falando com o cliente. A leitura nunca foi o problema: a
-- policy "Internal staff can view all messages" já libera tudo para a equipe.
--
-- Agora todo consultor/CS vê e é avisado de toda conversa (como o CORE,
-- BRL-348). Com a aba "Todas" cobrindo todas as empresas, montar a lista
-- buscando todas as mensagens no navegador esbarra no limite de 1000 linhas
-- do PostgREST — esta função devolve uma linha por conversa.
--
-- SECURITY INVOKER: a RLS de chat_messages continua decidindo o que cada um
-- enxerga.

CREATE OR REPLACE FUNCTION public.vanguard_chat_inbox(p_company_ids uuid[] DEFAULT NULL)
RETURNS TABLE (
  company_id uuid,
  company_name text,
  company_logo text,
  chat_recipient_user_id uuid,
  last_content text,
  last_attachment_path text,
  last_attachment_type text,
  last_sender_type text,
  last_created_at timestamptz,
  unread_count integer
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path TO 'public', 'shared', 'pg_temp'
AS $$
  WITH msgs AS (
    SELECT m.company_id, m.content, m.attachment_path, m.attachment_type,
           m.sender_type, m.created_at, m.is_read
      FROM public.chat_messages m
     WHERE m.product = 'vanguard'
       AND (p_company_ids IS NULL OR m.company_id = ANY (p_company_ids))
  ),
  ultima AS (
    SELECT DISTINCT ON (company_id)
           company_id, content, attachment_path, attachment_type, sender_type, created_at
      FROM msgs
     ORDER BY company_id, created_at DESC
  ),
  nao_lidas AS (
    SELECT company_id, count(*)::integer AS n
      FROM msgs
     WHERE sender_type = 'client' AND NOT coalesce(is_read, false)
     GROUP BY company_id
  )
  SELECT u.company_id, coalesce(c.trading_name, c.name), c.logo_url, c.chat_recipient_user_id,
         u.content, u.attachment_path, u.attachment_type,
         u.sender_type, u.created_at, coalesce(n.n, 0)
    FROM ultima u
    LEFT JOIN nao_lidas n USING (company_id)
    LEFT JOIN shared.companies c ON c.id = u.company_id;
$$;

COMMENT ON FUNCTION public.vanguard_chat_inbox(uuid[]) IS
  'Inbox do Vanguard: uma linha por empresa (nome, logo, destinatário do chat) com a última mensagem e as não lidas do cliente. p_company_ids NULL = todas as conversas que a RLS deixa ver (a equipe vê todas).';

REVOKE ALL ON FUNCTION public.vanguard_chat_inbox(uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.vanguard_chat_inbox(uuid[]) TO authenticated, service_role;
