import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";
import type { BrlMatchInterest, SendMatchResponse } from "@/components/match/types";
import {
  loadPartners,
  INTERESTS_KEY,
  UNREAD_KEY,
  type MatchInterestWithPartner,
  type MatchPartnerInfo,
} from "./match-helpers";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";

export type { MatchInterestWithPartner, MatchPartnerInfo };

export function useMyInterests(companyIdOverride?: string | null) {
  const { company } = useAuthContext();
  const companyId = companyIdOverride ?? (company?.id ?? null);
  return useQuery({
    enabled: !!companyId,
    queryKey: [...INTERESTS_KEY, companyId],
    queryFn: async (): Promise<{
      sent: MatchInterestWithPartner[];
      received: MatchInterestWithPartner[];
    }> => {
      if (!companyId) return { sent: [], received: [] };
      const { data, error } = await (matchClient as any)
        .from("interests")
        .select("*")
        .or(`from_company_id.eq.${companyId},to_company_id.eq.${companyId}`)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const all = (data ?? []) as BrlMatchInterest[];

      const partnerIds = Array.from(
        new Set(
          all.flatMap((i) =>
            i.from_company_id === companyId ? [i.to_company_id] : [i.from_company_id],
          ),
        ),
      );
      const partners = await loadPartners(partnerIds);

      const decorate = (i: BrlMatchInterest): MatchInterestWithPartner => {
        const partnerCompanyId =
          i.from_company_id === companyId ? i.to_company_id : i.from_company_id;
        return {
          ...i,
          partner:
            partners.get(partnerCompanyId) ?? {
              company: null,
              whatsapp: null,
              email: null,
              profile: null,
            },
        };
      };

      return {
        sent: all.filter((i) => i.from_company_id === companyId).map(decorate),
        received: all.filter((i) => i.to_company_id === companyId).map(decorate),
      };
    },
  });
}

export interface SendMatchParams {
  toCompanyId: string;
  /** Quando o match foi disparado a partir de um produto específico. */
  listingId?: string | null;
}

export function useSendMatch() {
  const qc = useQueryClient();
  const { company } = useAuthContext();
  return useMutation({
    mutationFn: async (
      params: string | SendMatchParams,
    ): Promise<SendMatchResponse> => {
      // Backwards-compat: callers antigos passam string direto.
      const { toCompanyId, listingId } =
        typeof params === "string" ? { toCompanyId: params, listingId: null } : params;
      // from_company_id = empresa selecionada na tela. Sem ele, a função usava a
      // empresa mais antiga do usuário (errado para quem tem mais de uma).
      // invokeEdgeFunction: token renovado e a mensagem da própria função no erro.
      const { data, error } = await invokeEdgeFunction<SendMatchResponse & { error?: string }>("match-notify", {
        to_company_id: toCompanyId,
        listing_id: listingId ?? null,
        from_company_id: company?.id ?? null,
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data as SendMatchResponse;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: INTERESTS_KEY });
      qc.invalidateQueries({ queryKey: UNREAD_KEY });
    },
    onError: (err: Error) => {
      toast.error(sendMatchErrorMessage(err));
    },
  });
}

/** Mensagem do erro ao dar match: a da função quando ela explica; senão, uma que o cliente entenda. */
export function sendMatchErrorMessage(err: { message?: string } | null | undefined): string {
  const msg = err?.message ?? "";
  if (/failed to send a request|failed to fetch|load failed|networkerror/i.test(msg)) {
    return "Sem conexão. Verifique a internet e tente de novo.";
  }
  if (!msg || /non-2xx|status code/i.test(msg)) {
    return "Não foi possível enviar o match agora. Tente de novo em instantes.";
  }
  return msg;
}

export function useUnreadReceivedMatchesCount() {
  const { company } = useAuthContext();
  return useQuery({
    enabled: !!company?.id,
    queryKey: [...UNREAD_KEY, company?.id],
    queryFn: async () => {
      if (!company?.id) return 0;
      const { count, error } = await (matchClient as any)
        .from("interests")
        .select("id", { count: "exact", head: true })
        .eq("to_company_id", company.id)
        .is("read_at", null);
      if (error) throw error;
      return count ?? 0;
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

export function useMarkMatchesRead() {
  const qc = useQueryClient();
  const { company } = useAuthContext();
  return useMutation({
    mutationFn: async () => {
      if (!company?.id) return;
      // RPC: o UPDATE direto em match.interests é só da equipe (RLS), então o
      // cliente nunca conseguia marcar como lido e o contador não zerava.
      const { error } = await (matchClient as any).rpc("mark_received_interests_read", {
        p_company_id: company.id,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: UNREAD_KEY });
      qc.invalidateQueries({ queryKey: INTERESTS_KEY });
    },
  });
}

export interface UpdateMatchDealParams {
  interestId: string;
  status: "pending" | "closed" | "not_closed";
  amount?: number | null;
}

export function useUpdateMatchDeal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: UpdateMatchDealParams) => {
      const { data, error } = await (matchClient as any).rpc("update_interest_deal", {
        p_interest_id: params.interestId,
        p_status: params.status,
        p_amount: params.status === "closed" ? params.amount ?? null : null,
      });
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      toast.success("Status atualizado");
      qc.invalidateQueries({ queryKey: INTERESTS_KEY });
    },
    onError: (err: Error) => {
      const msg = err.message;
      if (msg === "amount_required") toast.error("Informe o valor do negócio");
      else if (msg === "forbidden") toast.error("Sem permissão pra editar este match");
      else toast.error(msg || "Erro ao atualizar status");
    },
  });
}

export function useCancelMatch() {
  const qc = useQueryClient();
  const { company } = useAuthContext();
  return useMutation({
    mutationFn: async (toCompanyId: string) => {
      if (!company?.id) throw new Error("Empresa não identificada");
      const { error } = await (matchClient as any)
        .from("interests")
        .delete()
        .eq("from_company_id", company.id)
        .eq("to_company_id", toCompanyId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Match cancelado");
      qc.invalidateQueries({ queryKey: INTERESTS_KEY });
      qc.invalidateQueries({ queryKey: UNREAD_KEY });
    },
    onError: (err: Error) => {
      toast.error(err.message || "Erro ao cancelar match");
    },
  });
}
