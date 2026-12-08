-- Permite o cliente marcar como lidas as mensagens de staff destinadas
-- à própria company. Hoje o RLS de `chat_messages` só permite UPDATE
-- via `is_internal_staff(auth.uid())`, então o `markAsRead()` no widget
-- do cliente (CSChatWidget + CoreCSChatWidget) falhava silenciosamente —
-- badge de unread nunca zerava ao abrir o chat.
--
-- Em vez de alargar o RLS pra UPDATE (que daria acesso a qualquer
-- coluna), expõe uma função SECURITY DEFINER restrita: só seta
-- `is_read=true` nas mensagens de staff da company do próprio usuário.

CREATE OR REPLACE FUNCTION public.mark_chat_messages_read_for_client(
  p_company_id uuid,
  p_product text
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'shared', 'pg_temp'
AS $function$
DECLARE
  v_user_company_id uuid;
  v_updated int;
BEGIN
  -- Confirma que o user logado pertence à company informada.
  SELECT company_id INTO v_user_company_id
  FROM shared.profiles
  WHERE id = auth.uid();

  IF v_user_company_id IS NULL OR v_user_company_id <> p_company_id THEN
    RAISE EXCEPTION 'Not authorized to mark messages read for this company';
  END IF;

  UPDATE public.chat_messages
  SET is_read = true, read_at = now()
  WHERE company_id = p_company_id
    AND product = p_product
    AND sender_type = 'staff'
    AND is_read = false;

  GET DIAGNOSTICS v_updated = ROW_COUNT;
  RETURN v_updated;
END;
$function$;

COMMENT ON FUNCTION public.mark_chat_messages_read_for_client(uuid, text) IS
  'Cliente marca como lidas as mensagens de staff direcionadas à própria company. SECURITY DEFINER porque o RLS bloqueia UPDATE direto pra não-staff.';

GRANT EXECUTE ON FUNCTION public.mark_chat_messages_read_for_client(uuid, text) TO authenticated;
