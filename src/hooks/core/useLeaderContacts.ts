import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import type { Pilar } from "@/lib/core-methodology";

/**
 * Stage-1 leader contact: a name+email+phone captured by the owner after
 * the dono entrevista. Lives in core.leader_contacts (no auth user).
 * Promoted to core.engagement_participants in stage 2 by staff.
 *
 * `invited_at` is added by migration 20260515170000 — once the generated
 * core-types.ts is regenerated, the intersection becomes redundant and
 * can be deleted.
 */
export type LeaderContact =
  CoreDatabase["core"]["Tables"]["leader_contacts"]["Row"] & {
    invited_at: string | null;
  };

const contactsKey = (engagementId: string) =>
  ["core", "leader-contacts", engagementId] as const;

/** Active leader contacts on an engagement (removed_at IS NULL). */
export function useLeaderContacts(engagementId: string | undefined) {
  return useQuery({
    queryKey: engagementId
      ? contactsKey(engagementId)
      : ["core", "leader-contacts", "none"],
    queryFn: async (): Promise<LeaderContact[]> => {
      if (!engagementId) return [];
      const { data, error } = await coreClient
        .from("leader_contacts")
        .select("*")
        .eq("engagement_id", engagementId)
        .is("removed_at", null)
        .order("added_at", { ascending: true });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!engagementId,
  });
}

/**
 * Owner or staff: cadastra um contato de líder. NÃO dispara o email — o
 * convite só sai quando `useSendLeaderInvites` é chamado pelo botão de
 * confirmação da Passo 1 do wizard de Imersão.
 */
export function useAddLeaderContact() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagement_id: string;
      full_name: string;
      email: string;
      phone?: string | null;
      cargo?: string | null;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-add-leader-contact",
        { body: payload },
      );
      // Functions client returns an error object on non-2xx; surface the
      // function body too so the friendly `message` / `code` reaches the
      // caller. `data` may also be an envelope with { error, code, message }.
      if (error) {
        // supabase-js attaches the parsed body on FunctionsHttpError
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
      return data;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: contactsKey(variables.engagement_id) });
      toast({
        title: "Líder adicionado",
        description:
          "Os convites por e-mail só serão enviados quando você confirmar a etapa.",
        variant: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao adicionar líder",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

const cyclesKey = (engagementId: string) =>
  ["core", "cycles", engagementId] as const;

/**
 * Imersão wizard — Passo 1 "Confirmar líderes e enviar convites".
 *
 * Server-side: para cada `leader_contact` com `invited_at IS NULL`, cria
 * um booking token e dispara o e-mail com o link de agendamento. Failures
 * por contato são retornadas no campo `failures` (não bloqueiam os demais).
 */
export function useSendLeaderInvites() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { engagement_id: string }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-send-leader-invites",
        { body: payload },
      );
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
            // fall through
          }
        }
        throw error;
      }
      if (data?.error) {
        const e = new Error(data.message ?? data.error);
        (e as Error & { code?: string }).code = data.code;
        throw e;
      }
      return data as {
        success: boolean;
        invited: number;
        failures: Array<{ contact_id: string; email: string; message: string }>;
        message?: string;
      };
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({ queryKey: contactsKey(variables.engagement_id) });
      // Tokens novos: sem isto o card do líder ficaria em "Convite ainda não
      // enviado" até o refetch periódico de `useLeaderInviteStatus`.
      qc.invalidateQueries({
        queryKey: ["core", "leader-invite-status", variables.engagement_id],
      });
      const invited = data?.invited ?? 0;
      const failures = data?.failures ?? [];
      if (failures.length > 0) {
        toast({
          title:
            invited > 0
              ? `Convites enviados (${invited}), com ${failures.length} falha${failures.length === 1 ? "" : "s"}`
              : "Não conseguimos enviar os convites",
          description: failures
            .map((f) => `${f.email}: ${f.message}`)
            .join("\n")
            .slice(0, 300),
          variant: invited > 0 ? "default" : "destructive",
        });
      } else if (invited > 0) {
        toast({
          title: `${invited} convite${invited === 1 ? "" : "s"} enviado${invited === 1 ? "" : "s"}`,
          description:
            "Os líderes receberam o link para escolher o horário da entrevista.",
          variant: "success",
        });
      } else {
        // Nem sucesso nem falha — backend retorna `message` quando não há
        // contatos pendentes (todos já estão com `invited_at` setado). Sem
        // este toast o botão parece não ter feito nada e o usuário fica perdido.
        toast({
          title: "Nenhum convite enviado",
          description:
            data?.message ??
            "Não havia líderes pendentes pra convidar. Adicione novos líderes ou aguarde algum responder.",
        });
      }
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao enviar convites",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Imersão wizard — Passo 2 "Concluir esta etapa".
 *
 * Server valida que todos os documentos obrigatórios foram enviados e
 * marca `cycles.imersao_docs_confirmed_at = now()`. O wizard avança
 * automaticamente para o Passo 3 quando o ciclo é re-fetched.
 */
export function useConfirmImersaoDocs() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { engagement_id: string }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-confirm-imersao-docs",
        { body: payload },
      );
      if (error) {
        const ctxBody = (error as unknown as { context?: { body?: string } })
          ?.context?.body;
        if (ctxBody) {
          try {
            const parsed = JSON.parse(ctxBody) as {
              error?: string;
              code?: string;
              message?: string;
              missing?: string[];
            };
            const e = new Error(parsed.message ?? parsed.error ?? error.message);
            (e as Error & { code?: string; missing?: string[] }).code = parsed.code;
            (e as Error & { missing?: string[] }).missing = parsed.missing;
            throw e;
          } catch {
            // fall through
          }
        }
        throw error;
      }
      if (data?.error) {
        const e = new Error(data.message ?? data.error);
        (e as Error & { code?: string }).code = data.code;
        throw e;
      }
      return data as { success: boolean; confirmed_at: string };
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: cyclesKey(variables.engagement_id) });
      toast({
        title: "Documentos confirmados",
        description: "Próximo passo: agendar sua entrevista com o time CS.",
        variant: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao concluir a etapa",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Soft-delete a leader contact (cascades any pending booking_tokens via FK).
 *
 * Optionally cancels active meetings for that leader first — used by the
 * Imersão kanban when the owner removes a líder that already has a
 * scheduled interview. The edge function `core-delete-meeting` flips
 * status=cancelled and clears the GCal event.
 */
export function useRemoveLeaderContact() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      contactId: string;
      engagementId: string;
      cancelMeetingIds?: string[];
    }) => {
      for (const meetingId of payload.cancelMeetingIds ?? []) {
        const { error: cancelErr } = await supabase.functions.invoke(
          "core-delete-meeting",
          { body: { meeting_id: meetingId } },
        );
        if (cancelErr) throw cancelErr;
      }
      const { error } = await coreClient
        .from("leader_contacts")
        .update({
          removed_at: new Date().toISOString(),
          status: "archived",
        })
        .eq("id", payload.contactId);
      if (error) throw error;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: contactsKey(variables.engagementId) });
      if ((variables.cancelMeetingIds ?? []).length > 0) {
        qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      }
      toast({ title: "Contato removido" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao remover contato",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Staff-only: promove um contato para conta de plataforma. Dispara o
 * email de definição de senha e cria a `engagement_participants` row.
 * Guard: a entrevista do líder precisa estar com `extraction_status='ready'`.
 */
export function usePromoteLeaderContact() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      contact_id: string;
      engagement_id: string;
      /** Single pilar or array — a leader can own multiple pilares. */
      pilar_responsavel?: Pilar | Pilar[] | null;
      cargo?: string | null;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-promote-leader-contact",
        {
          body: {
            contact_id: payload.contact_id,
            pilar_responsavel: payload.pilar_responsavel ?? null,
            cargo: payload.cargo ?? null,
          },
        },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: contactsKey(variables.engagement_id) });
      qc.invalidateQueries({
        queryKey: ["core", "participants", variables.engagement_id],
      });
      toast({
        title: "Líder promovido",
        description: "O líder receberá email para definir senha e acessar a plataforma.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao promover líder",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Convite definitivo de líder ao CORE — momento 2 do fluxo metodológico.
 * Diferente de `useSendLeaderInvites` (que manda convite pra agendar entrevista
 * a um *candidato* sem conta na plataforma): este hook chama a edge function
 * `core-promote-leader-to-platform`, que:
 *   1. Cria/reusa o auth.users + shared.profiles.
 *   2. Garante acesso só ao CORE via `shared.product_access`.
 *   3. Cria/ativa o `engagement_participants` com pilar atribuído.
 *   4. Manda email branded via Resend com link de "definir senha".
 *
 * Pensado pra ser plugado na UI futura da Execução Guiada onde o dono confirma
 * os líderes definitivos (que podem ou não ser os mesmos da Imersão).
 */
export function useInviteDefinitiveLeader() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagement_id: string;
      full_name: string;
      email: string;
      /** Single pilar or array — a leader can own multiple pilares. */
      pilar: Pilar | Pilar[];
      phone?: string | null;
      /** Opcional: se for promoção de um contato existente, marca como promoted. */
      leader_contact_id?: string | null;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-promote-leader-to-platform",
        { body: payload },
      );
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
            // fall through
          }
        }
        throw error;
      }
      if (data?.error) {
        const e = new Error(data.message ?? data.error);
        (e as Error & { code?: string }).code = data.code;
        throw e;
      }
      return data as {
        success: boolean;
        user_id: string;
        participant_id: string;
        email_sent: boolean;
        email_error?: string;
        message: string;
      };
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({
        queryKey: ["core", "leader-contacts", variables.engagement_id],
      });
      qc.invalidateQueries({
        queryKey: ["core", "participants", variables.engagement_id],
      });
      if (data.email_sent) {
        toast({
          title: "Líder confirmado e convite enviado",
          description: `${variables.full_name} vai receber email pra definir senha e acessar o CORE.`,
          variant: "success",
        });
      } else {
        toast({
          title: "Líder confirmado, mas o email falhou",
          description:
            data.email_error?.slice(0, 200) ??
            "O líder foi cadastrado mas o email de senha não saiu. Reenvie depois.",
          variant: "destructive",
        });
      }
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao confirmar líder",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Atualiza nome, email e/ou senha de um líder definitivo. Usado pelo dono
 * (ou staff) quando precisa corrigir cadastro ou resetar acesso.
 *
 * Chama a edge function `core-manage-leader` com `action: 'update'`. Pelo
 * menos um dos 3 campos deve ser informado.
 */
export function useUpdateLeader() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagement_id: string;
      user_id: string;
      full_name?: string;
      email?: string;
      password?: string;
      /** Pilares do líder. `null` limpa, omitido não toca. */
      pilar_responsavel?: Pilar | Pilar[] | null;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-manage-leader",
        { body: { ...payload, action: "update" } },
      );
      if (error) {
        const ctxBody = (error as unknown as { context?: { body?: string } })
          ?.context?.body;
        if (ctxBody) {
          try {
            const parsed = JSON.parse(ctxBody) as {
              error?: string;
              message?: string;
            };
            throw new Error(parsed.message ?? parsed.error ?? error.message);
          } catch {
            // fall through
          }
        }
        throw error;
      }
      if (data?.error) throw new Error(data.message ?? data.error);
      return data as {
        success: boolean;
        action: "update";
        user_id: string;
        updated: {
          full_name: boolean;
          email: boolean;
          password: boolean;
          pilar_responsavel: boolean;
        };
        email_changed: boolean;
        invite_sent: boolean;
        invite_error: string | null;
        message: string;
      };
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({
        queryKey: ["core", "participants", variables.engagement_id],
      });
      if (data.email_changed) {
        toast({
          title: data.invite_sent
            ? "Líder atualizado e novo link enviado"
            : "Líder atualizado, mas o reenvio falhou",
          description: data.invite_sent
            ? "O líder vai receber email no endereço novo pra redefinir a senha."
            : data.invite_error?.slice(0, 200) ??
              "Salvamos a alteração mas não conseguimos reenviar o link de senha.",
          variant: data.invite_sent ? "success" : "destructive",
        });
      } else {
        toast({
          title: "Líder atualizado",
          description: "As informações foram salvas.",
          variant: "success",
        });
      }
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao atualizar líder",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Desbloqueia um líder previamente bloqueado. Reativa o participant e
 * reverte o revoked_at do `shared.product_access` do CORE. Idempotente —
 * pode ser chamado em líder já ativo sem efeito colateral.
 */
export function useUnblockLeader() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagement_id: string;
      user_id: string;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-manage-leader",
        { body: { ...payload, action: "unblock" } },
      );
      if (error) {
        const ctxBody = (error as unknown as { context?: { body?: string } })
          ?.context?.body;
        if (ctxBody) {
          try {
            const parsed = JSON.parse(ctxBody) as {
              error?: string;
              message?: string;
            };
            throw new Error(parsed.message ?? parsed.error ?? error.message);
          } catch {
            // fall through
          }
        }
        throw error;
      }
      if (data?.error) throw new Error(data.message ?? data.error);
      return data as {
        success: boolean;
        action: "unblock";
        user_id: string;
        message: string;
      };
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({
        queryKey: ["core", "participants", variables.engagement_id],
      });
      toast({
        title: "Líder desbloqueado",
        description:
          "Acesso à plataforma e ao engagement reativado.",
        variant: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao desbloquear líder",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Bloqueia um líder no engagement — desativa o participant e revoga
 * `shared.product_access` do CORE (a menos que o líder tenha participation
 * ativa em outro engagement). A conta `auth.users` continua existindo;
 * política do produto é "nunca excluir, só bloquear".
 */
export function useBlockLeader() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagement_id: string;
      user_id: string;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-manage-leader",
        { body: { ...payload, action: "block" } },
      );
      if (error) {
        const ctxBody = (error as unknown as { context?: { body?: string } })
          ?.context?.body;
        if (ctxBody) {
          try {
            const parsed = JSON.parse(ctxBody) as {
              error?: string;
              message?: string;
            };
            throw new Error(parsed.message ?? parsed.error ?? error.message);
          } catch {
            // fall through
          }
        }
        throw error;
      }
      if (data?.error) throw new Error(data.message ?? data.error);
      return data as {
        success: boolean;
        action: "block";
        user_id: string;
        message: string;
      };
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({
        queryKey: ["core", "participants", variables.engagement_id],
      });
      toast({
        title: "Líder bloqueado",
        description:
          "O líder não tem mais acesso a este engagement. A conta continua existindo.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao bloquear líder",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
