-- Co-domínio dinâmico no nível de PROFILE: um usuário vinculado a uma empresa
-- (dono primário OU membro, via shared.company_products) passa a poder LER o
-- profile do DONO PRIMÁRIO dessa empresa — o perfil cujo shared.profiles.company_id
-- aponta pra ela.
--
-- Sintoma corrigido: no dashboard do Core, ao entrar como MEMBRO de uma empresa
-- (ex.: cliente.teste, membro de "Fontes Media") e abrir o engajamento, o campo
-- "Dono" aparecia como "—". O dado já está correto — engagements.owner_user_id
-- aponta pro dono primário (parceiro.teste) — mas o RLS de shared.profiles
-- escondia esse profile do membro: can_view_profile não tinha cláusula que
-- reconhecesse o vínculo membro→dono. O hook (useEngagements.decorate) lia o
-- profile do dono via shared.profiles, recebia nada e caía no fallback "—".
--
-- Alinha can_view_profile ao modelo de co-domínio das migrações 20260626160000
-- (core.is_engagement_owner dinâmico) e 20260626170000 (shared.user_in_company):
-- quem co-opera a empresa enxerga quem é o dono dela.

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
    -- CORE: dono vê profile do CS responsável (engagements.cs_user_id) — necessário
    -- pro widget de chat mostrar nome+foto do CS.
    EXISTS (
      SELECT 1
      FROM core.engagements e
      WHERE e.owner_user_id = _viewer_id
        AND e.cs_user_id = _profile_id
    )
    OR
    -- CORE: dono do engagement vê profiles dos seus líderes (ativos OU bloqueados).
    EXISTS (
      SELECT 1
      FROM core.engagement_participants ep
      JOIN core.engagements e ON e.id = ep.engagement_id
      WHERE ep.user_id = _profile_id
        AND e.owner_user_id = _viewer_id
    )
    OR
    -- Co-domínio: usuário vinculado a uma empresa (dono primário OU membro) vê o
    -- profile do DONO PRIMÁRIO dessa empresa (shared.profiles.company_id = C).
    -- Espelha shared.user_in_company / o modelo de co-domínio dinâmico — sem isso
    -- o membro abre o engajamento Core da empresa e vê "Dono: —".
    EXISTS (
      SELECT 1 FROM profiles owner_p
      WHERE owner_p.id = _profile_id
        AND owner_p.company_id IS NOT NULL
        AND shared.user_in_company(_viewer_id, owner_p.company_id)
    )
$function$;
