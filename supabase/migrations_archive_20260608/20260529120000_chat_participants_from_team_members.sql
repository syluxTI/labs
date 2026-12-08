-- Fecha o gap deixado pela migração 20260526150000_chat_participants_authoritative.
--
-- Aquele backfill só adicionava chat_participants pra empresas que JÁ tinham
-- chat_messages no produto. Como o RLS de INSERT (sender_type='staff') agora
-- exige participação ativa, qualquer consultor/CS tentando mandar a PRIMEIRA
-- mensagem de uma empresa via Vanguard ou CORE recebe 403. Auditoria em prod
-- (2026-05-29) mostra 125/141 empresas Vanguard e 3/6 CORE nesse estado.
--
-- Esta migração:
--   1. Re-backfill sem o gate de "existing messages": todo
--      company_team_members consultant/cs vira chat_participant ativo
--      em Vanguard; todo core.engagements.cs_user_id vira ativo em CORE.
--   2. Adiciona trigger em company_team_members pra mirror automático no
--      Vanguard (CORE já tem trg_engagement_cs_chat_participants).
--      DELETE / mudança de role / mudança de user_id são tratados: a row
--      ativa antiga recebe left_at = NOW(); novo participante vira ativo.

-- ─────────────────────── Backfill (idempotente) ───────────────────────

INSERT INTO public.chat_participants (company_id, user_id, role, product)
SELECT DISTINCT ctm.company_id, ctm.user_id, 'consultant', 'vanguard'
FROM public.company_team_members ctm
WHERE ctm.role IN ('consultant', 'cs')
  AND NOT EXISTS (
    SELECT 1 FROM public.chat_participants cp
    WHERE cp.company_id = ctm.company_id
      AND cp.user_id = ctm.user_id
      AND cp.product = 'vanguard'
      AND cp.left_at IS NULL
  );

INSERT INTO public.chat_participants (company_id, user_id, role, product)
SELECT DISTINCT e.company_id, e.cs_user_id, 'consultant', 'core'
FROM core.engagements e
WHERE e.cs_user_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.chat_participants cp
    WHERE cp.company_id = e.company_id
      AND cp.user_id = e.cs_user_id
      AND cp.product = 'core'
      AND cp.left_at IS NULL
  );

-- ─────────────────────── Trigger: company_team_members ↔ chat_participants ─────────

CREATE OR REPLACE FUNCTION public.sync_team_member_to_chat_participant()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  old_was_chat BOOLEAN := (TG_OP IN ('UPDATE', 'DELETE')) AND OLD.role IN ('consultant', 'cs');
  new_is_chat  BOOLEAN := (TG_OP IN ('INSERT', 'UPDATE')) AND NEW.role IN ('consultant', 'cs');
BEGIN
  -- Saída: row antiga era chat-eligible e nova não é (ou foi deletada, ou
  -- mudou user_id). Marca left_at na participação ativa correspondente.
  IF old_was_chat AND (
       TG_OP = 'DELETE'
       OR NOT new_is_chat
       OR NEW.user_id <> OLD.user_id
       OR NEW.company_id <> OLD.company_id
     ) THEN
    UPDATE public.chat_participants
       SET left_at = NOW()
     WHERE company_id = OLD.company_id
       AND user_id = OLD.user_id
       AND product = 'vanguard'
       AND left_at IS NULL;
  END IF;

  -- Entrada: row nova é chat-eligible. Garante uma row ativa (idempotente).
  IF new_is_chat THEN
    INSERT INTO public.chat_participants (company_id, user_id, role, product)
    SELECT NEW.company_id, NEW.user_id, 'consultant', 'vanguard'
    WHERE NOT EXISTS (
      SELECT 1 FROM public.chat_participants cp
      WHERE cp.company_id = NEW.company_id
        AND cp.user_id = NEW.user_id
        AND cp.product = 'vanguard'
        AND cp.left_at IS NULL
    );
  END IF;

  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END;
$$;

DROP TRIGGER IF EXISTS trg_team_member_chat_participants ON public.company_team_members;
CREATE TRIGGER trg_team_member_chat_participants
  AFTER INSERT OR UPDATE OR DELETE ON public.company_team_members
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_team_member_to_chat_participant();
