-- Permite que o dono CORE veja o profile do CS responsável
-- (engagements.cs_user_id). Sem essa branch, o widget de chat do cliente
-- não conseguia puxar nome+avatar do CS porque can_view_profile retornava
-- false: cs.teste tem role 'cs' (não 'consultant'), e
-- companies.chat_recipient_user_id estava NULL.

CREATE OR REPLACE FUNCTION public.can_view_profile(_viewer_id uuid, _profile_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT
    -- Próprio profile
    _viewer_id = _profile_id
    OR
    -- Staff vê todos os profiles
    EXISTS (
      SELECT 1 FROM user_roles ur
      WHERE ur.user_id = _viewer_id
        AND ur.role IN ('admin', 'director', 'consultant', 'cs')
    )
    OR
    -- Cliente vê o chat_recipient da sua company (mantido — Vanguard)
    EXISTS (
      SELECT 1 FROM companies c
      WHERE c.chat_recipient_user_id = _profile_id
        AND c.id = (SELECT company_id FROM profiles WHERE id = _viewer_id)
    )
    OR
    -- Cliente vê profiles de consultores ativos (para agendamento + display)
    (
      EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = _profile_id AND ur.role = 'consultant'
      )
      AND (SELECT is_active FROM profiles WHERE id = _profile_id) = true
    )
    OR
    -- CORE: dono vê profile do CS responsável (engagements.cs_user_id) —
    -- necessário pro widget de chat mostrar nome+foto do CS.
    EXISTS (
      SELECT 1
      FROM core.engagements e
      WHERE e.owner_user_id = _viewer_id
        AND e.cs_user_id = _profile_id
    )
    OR
    -- CORE: dono do engagement vê profiles dos seus líderes (ativos OU
    -- bloqueados). Bloqueio é reversível e o dono precisa enxergar o
    -- cadastro pra editar/desbloquear.
    EXISTS (
      SELECT 1
      FROM core.engagement_participants ep
      JOIN core.engagements e ON e.id = ep.engagement_id
      WHERE ep.user_id = _profile_id
        AND e.owner_user_id = _viewer_id
    )
$function$;
