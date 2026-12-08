-- Estende `public.can_view_profile` pra permitir que o dono de um engagement
-- CORE veja os profiles dos seus líderes ativos (engagement_participants).
--
-- Contexto: a UI `ConvidarLiderDefinitivoPage` lista os líderes ativos do
-- pilar com nome + email. O hook `useParticipants` faz JOIN com
-- `public.profiles` (que é VIEW sobre `shared.profiles`, com RLS via
-- `can_view_profile`). Sem essa cláusula adicional, o dono (role=client)
-- não tinha permissão de ler o profile dos líderes do próprio engagement,
-- e a UI mostrava "Líder — email não disponível".
--
-- A nova cláusula libera leitura quando:
--   - o profile alvo (_profile_id) é um `engagement_participants` ATIVO
--   - num engagement cujo `owner_user_id` é o viewer (_viewer_id)

CREATE OR REPLACE FUNCTION public.can_view_profile(_viewer_id uuid, _profile_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
  SELECT
    -- Can view own profile
    _viewer_id = _profile_id
    OR
    -- Staff can view all profiles
    EXISTS (SELECT 1 FROM user_roles ur WHERE ur.user_id = _viewer_id AND ur.role IN ('admin', 'director', 'consultant', 'cs'))
    OR
    -- Client can view their company's chat recipient
    EXISTS (
      SELECT 1 FROM companies c
      WHERE c.chat_recipient_user_id = _profile_id
      AND c.id = (SELECT company_id FROM profiles WHERE id = _viewer_id)
    )
    OR
    -- Client can view active consultant profiles (for scheduling + session display)
    (
      EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = _profile_id AND ur.role = 'consultant'
      )
      AND (SELECT is_active FROM profiles WHERE id = _profile_id) = true
    )
    OR
    -- CORE: dono do engagement vê profiles dos seus líderes ativos
    EXISTS (
      SELECT 1
      FROM core.engagement_participants ep
      JOIN core.engagements e ON e.id = ep.engagement_id
      WHERE ep.user_id = _profile_id
        AND ep.active = true
        AND e.owner_user_id = _viewer_id
    )
$function$;
