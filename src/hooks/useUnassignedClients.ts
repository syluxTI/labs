/**
 * BRL-349 — clientes do Vanguard sem CS responsável.
 *
 * "Sem CS" = empresa sem linha em `company_team_members` com role='cs' (mesmo
 * critério de `AdminCarteirasCS`). A UI (aba "Mensagem de clientes sem Cs")
 * mostra os que mandaram mensagem e não têm dono; qualquer CS pode se atribuir.
 *
 * O RLS já deixa qualquer staff LER as mensagens Vanguard — o Vanguard continua
 * NÃO sendo grupo; a atribuição é que passa a existir de forma self-service.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";

/** Nº de empresas com mensagem de cliente não-lida e sem CS atribuído. */
export function useUnassignedClientsCount() {
  const { isCS, isAdmin } = useAuthContext();
  return useQuery({
    queryKey: ["vanguard-unassigned-clients-count"],
    queryFn: async (): Promise<number> => {
      const { data: msgs } = await supabase
        .from("chat_messages")
        .select("company_id")
        .eq("product", "vanguard")
        .eq("sender_type", "client")
        .eq("is_read", false);
      const withUnread = [
        ...new Set((msgs ?? []).map((m) => m.company_id).filter(Boolean)),
      ] as string[];
      if (withUnread.length === 0) return 0;
      const { data: csRows } = await supabase
        .from("company_team_members")
        .select("company_id")
        .eq("role", "cs");
      const hasCs = new Set((csRows ?? []).map((r) => r.company_id));
      return withUnread.filter((id) => !hasCs.has(id)).length;
    },
    enabled: isCS || isAdmin,
    refetchInterval: 15_000,
  });
}

/**
 * Atribui a empresa ao CS logado: vira responsável em `company_team_members`
 * (role='cs', is_primary) e passa a ser o destinatário do chat
 * (`companies.chat_recipient_user_id`). Mesmo padrão do `csSwap`, mas sem CS
 * anterior pra remover (a empresa estava sem dono).
 */
export function useClaimCompanyAsCs() {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (companyId: string) => {
      if (!user?.id) throw new Error("Sem usuário autenticado");
      const { error: upErr } = await supabase
        .from("company_team_members")
        .upsert(
          { company_id: companyId, user_id: user.id, role: "cs", is_primary: true },
          { onConflict: "company_id,user_id,role" },
        );
      if (upErr) throw upErr;
      const { error: chatErr } = await supabase
        .from("companies")
        .update({ chat_recipient_user_id: user.id })
        .eq("id", companyId);
      if (chatErr) throw chatErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inbox-conversations"] });
      queryClient.invalidateQueries({ queryKey: ["inbox-linked-companies"] });
      queryClient.invalidateQueries({ queryKey: ["inbox-sem-cs-companies"] });
      queryClient.invalidateQueries({ queryKey: ["vanguard-unassigned-clients-count"] });
      toast.success("Cliente atribuído a você.");
    },
    onError: (error) => {
      toast.error(
        "Erro ao atribuir: " + (error instanceof Error ? error.message : "tente novamente"),
      );
    },
  });
}
