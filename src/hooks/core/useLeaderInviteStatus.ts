import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

/**
 * Estado do convite de agendamento de cada líder de um engagement — o último
 * token de `core.booking_tokens` por contato, sem o token em si.
 *
 * Vem de uma RPC SECURITY DEFINER (`public.core_leader_invite_status`) porque
 * `core.booking_tokens` só tem policy de staff, e abrir leitura para o dono
 * entregaria o token cru ao browser dele.
 */
export interface LeaderInviteStatusRow {
  leader_contact_id: string;
  /** `created_at` do token — quando o convite saiu. */
  sent_at: string;
  expires_at: string;
  /** Primeira abertura DESTE token (null = ainda não abriu). */
  opened_at: string | null;
  consumed_at: string | null;
  /** Algum token do contato já foi aberto (sobrevive a reenvios). */
  ever_opened: boolean;
  send_count: number;
}

const statusKey = (engagementId: string) =>
  ["core", "leader-invite-status", engagementId] as const;

const contactsKey = (engagementId: string) =>
  ["core", "leader-contacts", engagementId] as const;

/** Mapa contactId → estado do convite. Contato sem token não aparece. */
export function useLeaderInviteStatus(engagementId: string | undefined) {
  return useQuery({
    queryKey: engagementId
      ? statusKey(engagementId)
      : ["core", "leader-invite-status", "none"],
    queryFn: async (): Promise<Map<string, LeaderInviteStatusRow>> => {
      if (!engagementId) return new Map();
      const { data, error } = await (
        supabase as unknown as {
          rpc: (
            fn: string,
            args: Record<string, unknown>,
          ) => Promise<{
            data: LeaderInviteStatusRow[] | null;
            error: { message: string } | null;
          }>;
        }
      ).rpc("core_leader_invite_status", { p_engagement_id: engagementId });
      if (error) throw new Error(error.message);
      return new Map((data ?? []).map((r) => [r.leader_contact_id, r]));
    },
    enabled: !!engagementId,
    // A abertura do link acontece fora do app (o líder clica no email), então
    // um refetch periódico é o que faz o card sair de "não aberto" sozinho.
    staleTime: 30_000,
    refetchInterval: 60_000,
  });
}

interface ResendResult {
  success: boolean;
  expires_at: string;
  email: string;
}

/** Reenvia o convite de um líder (mint de token novo + email). */
export function useResendLeaderInvite() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      leader_contact_id: string;
      engagement_id: string;
    }): Promise<ResendResult> => {
      const { data, error } = await supabase.functions.invoke(
        "core-resend-leader-invite",
        { body: { leader_contact_id: payload.leader_contact_id } },
      );
      // O functions client devolve erro genérico em non-2xx; o corpo da função
      // é onde vivem `code`/`message` amigáveis.
      if (error) {
        const ctxBody = (error as unknown as { context?: { body?: string } })
          ?.context?.body;
        if (ctxBody) {
          try {
            const parsed = JSON.parse(ctxBody) as {
              error?: string;
              code?: string;
              message?: string;
            };
            const e = new Error(parsed.message ?? parsed.error ?? error.message);
            (e as Error & { code?: string }).code = parsed.code;
            throw e;
          } catch {
            // fall through to raw error
          }
        }
        throw error;
      }
      if (data?.error) {
        const e = new Error(data.message ?? data.error);
        (e as Error & { code?: string }).code = data.code;
        throw e;
      }
      return data as ResendResult;
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({ queryKey: statusKey(variables.engagement_id) });
      // `invited_at` pode ter sido preenchido agora (primeiro envio que falhou).
      qc.invalidateQueries({ queryKey: contactsKey(variables.engagement_id) });
      toast({
        title: "Convite reenviado",
        description: `Um novo link de agendamento foi enviado para ${data?.email ?? "o líder"}. O link anterior deixou de valer.`,
        variant: "success",
      });
    },
    onError: (err: Error & { code?: string }) => {
      const title =
        err.code === "cooldown"
          ? "Convite enviado há pouco"
          : err.code === "already_booked"
            ? "Esse líder já agendou"
            : "Não conseguimos reenviar";
      toast({ title, description: err.message, variant: "destructive" });
    },
  });
}
