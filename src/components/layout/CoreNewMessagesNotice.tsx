/**
 * BRL-348 — aviso de entrada no CORE para consultores/CS.
 *
 * Toda vez que o staff interno ENTRA no produto CORE (monta o CoreLayout) e há
 * conversas de cliente com mensagens que ELE ainda não leu, dispara um toast
 * (topo da tela) + som apontando pro inbox. Dispara UMA vez por entrada no
 * CORE — não a cada poll, nem a cada navegação interna (o CoreLayout não
 * remonta ao trocar de página dentro do CORE). Sair e voltar ao CORE reavalia.
 *
 * As mensagens que CHEGAM durante a sessão são tratadas pelo
 * `CoreIncomingMessageToaster` (evita toast dobrado): aqui só avaliamos o
 * estado no momento da entrada (primeiro resultado da query).
 */
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCoreUnreadCompanyChats } from "@/hooks/core/useCoreUnreadCompanyChats";
import { playChatPing } from "@/lib/chat-sound";

export function CoreNewMessagesNotice() {
  const { user, isStaff, role } = useAuthContext();
  const navigate = useNavigate();
  const { data: unreadCompanies = [], isSuccess } = useCoreUnreadCompanyChats();
  const count = unreadCompanies.length;
  // BRL-349: admin acessa o inbox do CORE mas NÃO recebe o resumo/som.
  const canNotify = isStaff && role !== "admin";
  // Avalia só o estado de ENTRADA (1º resultado da query após montar). Reseta
  // a cada remontagem do CoreLayout (= a cada vez que o user entra no CORE).
  const settledRef = useRef(false);

  useEffect(() => {
    if (!canNotify || !user?.id || !isSuccess || settledRef.current) return;
    // Primeiro resultado da query chegou — marca como avaliado (não reavalia
    // em polls/arrivals subsequentes; esses ficam com o toaster).
    settledRef.current = true;
    if (count <= 0) return;

    // Som de notificação (best-effort — pode ser bloqueado pelo browser até a
    // 1ª interação do usuário na página).
    playChatPing();

    toast.info(
      count === 1
        ? "Você tem mensagens de 1 cliente aguardando resposta"
        : `Você tem mensagens de ${count} clientes aguardando resposta`,
      {
        description: "Abra o Inbox do CORE para responder.",
        duration: 8000,
        action: {
          label: "Ver mensagens",
          onClick: () => navigate("/core/inbox"),
        },
      },
    );
  }, [canNotify, user?.id, isSuccess, count, navigate]);

  return null;
}
