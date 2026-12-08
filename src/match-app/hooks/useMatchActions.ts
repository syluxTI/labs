import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSendMatch } from "@/hooks/match/useMatchInterests";
import { useOpenOrCreateDmThread } from "@/hooks/match/useMatchDm";
import { supabase } from "@/integrations/supabase/client";
import { useCelebrate, type CelebrationPartner } from "../components/Celebration";
import { useGoToThread } from "../lib/nav";

/** Dar Match: mútuo → tela "Deu Match!"; senão, aviso discreto. */
export function useGiveMatch() {
  const send = useSendMatch();
  const celebrate = useCelebrate();

  const give = useCallback(
    async (target: CelebrationPartner, listingId?: string | null) => {
      const res = await send.mutateAsync({ toCompanyId: target.companyId, listingId: listingId ?? null });
      if (res.isMutual) {
        celebrate(target);
      } else {
        toast.success(`Match enviado para ${target.name}`, {
          description: "Avisamos a empresa. Se ela der match de volta, vocês já podem conversar.",
        });
      }
      return res;
    },
    [send, celebrate],
  );

  return { give, isPending: send.isPending };
}

/** Abre (ou cria) a conversa com a empresa e vai para o chat. */
export function useOpenChat() {
  const goToThread = useGoToThread();
  const qc = useQueryClient();
  const open = useOpenOrCreateDmThread();
  const openChat = useCallback(
    async (companyId: string, options?: { replace?: boolean }) => {
      const threadId = await open.mutateAsync(companyId);
      // Conversa recém-criada precisa entrar na lista (o chat lê o nome dela daí).
      await qc.invalidateQueries({ queryKey: ["match-dm-threads"] });
      goToThread(threadId, options);
    },
    [open, qc, goToThread],
  );
  return { openChat, isPending: open.isPending };
}

/** Push "nova mensagem" para a outra empresa (melhor esforço, não bloqueia). */
export function notifyNewMessage(threadId: string): void {
  supabase.functions
    .invoke("match-dm-notify", { body: { thread_id: threadId } })
    .catch(() => {});
}
