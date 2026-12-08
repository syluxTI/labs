-- Admin global sem admin no Maestro.
--
-- Caso admin@brleducacao.com.br (set/2026): conta criada como admin do
-- Vanguard não conseguia bloquear/desbloquear blocos nem criar eventos no
-- Maestro, enquanto admin.teste@vanguard.com.br (mesmo cargo) conseguia.
--
-- Causa: as policies do Maestro (program_state, enrollment_events,
-- event_config...) usam maestro.is_admin(), que exige a linha
-- shared.user_roles_v2 (product='maestro', role='admin'). Salus e Atlas têm
-- um ramo em <produto>.ensure_user_role() que, na primeira visita de um admin
-- global (role='admin' em QUALQUER produto), semeia a linha de admin do
-- produto — foi assim que a mesma conta ganhou atlas/admin e salus/admin
-- sozinha. O maestro.ensure_user_role() nunca ganhou esse ramo: um admin
-- global sem entitlement do Maestro caía em NULL (sem acesso) e, com
-- entitlement, virava 'client' (caso consultoria@brleducacao.com.br).
--
-- O que esta migration faz:
--   1. maestro.ensure_user_role() ganha o ramo de admin global (paridade com
--      salus/atlas) e ainda promove a linha maestro/client de um admin global
--      para admin — o estado "admin global que é aluno no Maestro" é sempre
--      um bug de provisionamento, nunca uma escolha.
--   2. Backfill: todo admin global recebe admin em maestro, salus e atlas.
--
-- ATENÇÃO: a PK de shared.user_roles_v2 é (user_id, product, role), então
-- "promover" é apagar a linha client e inserir a admin — nunca UPDATE, e nunca
-- deixar as duas: os hooks useMaestroRole/useSalusRole/useAtlasRole leem o
-- produto com maybeSingle() e quebram com duas linhas.

CREATE OR REPLACE FUNCTION maestro.ensure_user_role()
 RETURNS maestro.app_role
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'maestro', 'shared', 'public'
AS $$
DECLARE
  v_user_id         uuid := auth.uid();
  v_role_v2         shared.app_role_v2;
  v_is_global_admin boolean;
BEGIN
  IF v_user_id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT role INTO v_role_v2
  FROM shared.user_roles_v2
  WHERE user_id = v_user_id AND product = 'maestro'
  ORDER BY (role = 'admin') DESC
  LIMIT 1;

  IF v_role_v2 = 'admin' THEN
    RETURN 'admin'::maestro.app_role;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM shared.user_roles_v2
    WHERE user_id = v_user_id AND role = 'admin'
  ) INTO v_is_global_admin;

  -- Admin global: garante UMA linha maestro/admin (troca a de client, se houver).
  IF v_is_global_admin THEN
    DELETE FROM shared.user_roles_v2
     WHERE user_id = v_user_id AND product = 'maestro' AND role <> 'admin';
    INSERT INTO shared.user_roles_v2 (user_id, product, role)
    VALUES (v_user_id, 'maestro', 'admin')
    ON CONFLICT DO NOTHING;
    RETURN 'admin'::maestro.app_role;
  END IF;

  IF v_role_v2 IS NOT NULL THEN
    RETURN 'student'::maestro.app_role;
  END IF;

  IF NOT shared.has_active_entitlement(v_user_id, 'maestro'::public.product_name) THEN
    RETURN NULL;
  END IF;

  INSERT INTO shared.user_roles_v2 (user_id, product, role)
  VALUES (v_user_id, 'maestro', 'client')
  ON CONFLICT DO NOTHING;

  RETURN 'student'::maestro.app_role;
END;
$$;

-- 2. Backfill dos admins globais existentes -----------------------------------
-- Para cada admin global e cada produto de evento: remove a linha não-admin do
-- produto (se houver) e garante a linha admin.
WITH admins AS (
  SELECT DISTINCT user_id FROM shared.user_roles_v2 WHERE role = 'admin'
),
alvos AS (
  SELECT a.user_id, p.product
  FROM admins a
  CROSS JOIN unnest(ARRAY['maestro', 'salus', 'atlas']::public.product_name[]) AS p(product)
),
apagadas AS (
  DELETE FROM shared.user_roles_v2 r
   USING alvos t
   WHERE r.user_id = t.user_id AND r.product = t.product AND r.role <> 'admin'
  RETURNING r.user_id
)
INSERT INTO shared.user_roles_v2 (user_id, product, role)
SELECT user_id, product, 'admin'::shared.app_role_v2 FROM alvos
ON CONFLICT DO NOTHING;
