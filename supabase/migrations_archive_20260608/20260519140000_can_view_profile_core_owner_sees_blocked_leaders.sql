-- Ajusta `public.can_view_profile` pra que o dono do engagement continue
-- enxergando os profiles dos seus líderes **mesmo após bloqueio**.
--
-- Contexto: a migration `20260519120000_can_view_profile_core_owner_sees_leaders`
-- liberou a leitura quando `engagement_participants.active = true`. Acontece
-- que quando o dono bloqueia um líder (`active = false`), a UI ainda precisa
-- mostrar o card do líder bloqueado pra poder editar ou desbloquear depois.
-- Com a cláusula anterior, o profile sumia (RLS bloqueava) e a UI mostrava
-- "Líder — email não disponível".
--
-- Política do produto: "nunca excluímos, só bloqueamos". Logo, o dono deve
-- enxergar TODOS os participants históricos do seu engagement, inclusive os
-- inativos. A relação engagement→participant é o que dá visibilidade; o
-- bit `active` controla acesso à plataforma, não visibilidade pro dono.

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
    -- CORE: dono do engagement vê profiles dos seus líderes (ativos OU bloqueados).
    -- Bloqueio é reversível e o dono precisa enxergar o cadastro pra editar/desbloquear.
    EXISTS (
      SELECT 1
      FROM core.engagement_participants ep
      JOIN core.engagements e ON e.id = ep.engagement_id
      WHERE ep.user_id = _profile_id
        AND e.owner_user_id = _viewer_id
    )
$function$;
