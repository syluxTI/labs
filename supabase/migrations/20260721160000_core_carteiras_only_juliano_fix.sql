-- CORE: correção do "apenas Juliano como CS" (segue 20260721140000).
--
-- A migração anterior só moveu `core.engagements.cs_user_id` de engagements
-- ATIVOS. Mas a carteira do CORE (src/hooks/core/useCoreEmpresas.ts:127-141)
-- monta `staff_user_ids` a partir de TRÊS fontes:
--   1. engagements.cs_user_id de TODOS os engagements da empresa (qualquer status);
--   2. cycles.cs_user_id (fallback legado);
--   3. cycles.consultant_user_id (fallback legado).
-- Por isso Rafaela e Sarah continuavam aparecendo: seguravam a empresa via
-- engagements concluídos/cancelados e/ou via cycles.cs_user_id — nada disso foi
-- tocado antes.
--
-- Esta migração passa para o Juliano TODA referência de CS mantida por qualquer
-- CS que não seja ele, nas duas tabelas, sem filtro de status. Alvo por papel
-- (`user_roles_v2.role = 'cs'`), então não depende do e-mail da Sarah nem de
-- `is_active_core` (já false para elas após a 20260721140000).
--
-- NÃO mexe em cycles.consultant_user_id: essa coluna é do CONSULTOR (não do CS),
-- e Rafaela/Sarah são CS — não aparecem lá. Reatribuir consultor ao Juliano
-- quebraria a carteira/pipeline de consultores (BRL-208).
--
-- Idempotente: reexecuções não têm efeito adicional.

DO $$
DECLARE
  juliano_id uuid;
  moved_eng  int;
  moved_cyc  int;
BEGIN
  SELECT id INTO juliano_id
  FROM shared.profiles
  WHERE email = 'julianoalves@brleducacao.com.br';

  -- Guard: sem o Juliano, NÃO reatribui (evitaria zerar cs_user_id para NULL).
  -- Em prod ele existe; em preview/local sem seed de staff isto é um no-op.
  IF juliano_id IS NULL THEN
    RAISE NOTICE 'Juliano não encontrado em shared.profiles — pulando (esperado em preview/local sem seed de staff).';
    RETURN;
  END IF;

  -- 1. Engagements (qualquer status) mantidos por qualquer CS != Juliano → Juliano
  UPDATE core.engagements
  SET cs_user_id = juliano_id
  WHERE cs_user_id IS DISTINCT FROM juliano_id
    AND cs_user_id IN (SELECT user_id FROM shared.user_roles_v2 WHERE role = 'cs');
  GET DIAGNOSTICS moved_eng = ROW_COUNT;

  -- 2. Cycles (fallback legado) mantidos por qualquer CS != Juliano → Juliano
  UPDATE core.cycles
  SET cs_user_id = juliano_id
  WHERE cs_user_id IS DISTINCT FROM juliano_id
    AND cs_user_id IN (SELECT user_id FROM shared.user_roles_v2 WHERE role = 'cs');
  GET DIAGNOSTICS moved_cyc = ROW_COUNT;

  RAISE NOTICE 'CORE carteiras → Juliano: % engagement(s), % cycle(s) reatribuído(s).', moved_eng, moved_cyc;
END $$;
