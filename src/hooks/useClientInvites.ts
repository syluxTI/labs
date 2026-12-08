import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

// Convites de cadastro que o CS dispara pra clientes futuros na aba
// /vanguard/cadastros. Cada convite aponta para uma empresa (escolhida ou
// criada no envio): os produtos marcados são liberados nela na hora e o
// cliente entra nela ao se cadastrar. Histórico read-only + rastreio de
// abertura (opened_at) e da liberação (produtos_liberados_em / produtos_erro).

const KEY = ["client-invites"] as const;

// Tem que acompanhar ALLOWED_PRODUCTS de `cs-send-client-invite`: produto que
// aparece como checkbox aqui e não está lá é recusado pelo servidor.
export type ClientInviteProduct = "vanguard" | "maestro" | "core" | "match" | "academia";

export interface ClientInviteRow {
  id: string;
  client_email: string;
  client_name: string | null;
  client_whatsapp: string | null;
  whatsapp_status: string | null;
  whatsapp_error: string | null;
  products: ClientInviteProduct[];
  sent_at: string;
  opened_at: string | null;
  /** Empresa escolhida/criada no envio; null em convites anteriores a essa regra. */
  company_id: string | null;
  /** false = convite anterior à liberação automática (liberação manual). */
  libera_produtos: boolean;
  /** Quando todos os produtos ficaram ativos na empresa; null = pendente. */
  produtos_liberados_em: string | null;
  /** Produtos que ainda não liberaram e o motivo (tentados de novo no cadastro). */
  produtos_erro: string | null;
  sender: { full_name: string | null; email: string | null } | null;
}

export function useClientInvites() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<ClientInviteRow[]> => {
      // client_invites ainda não está nos tipos gerados — cast como em useTrilhas.
      const { data, error } = await (supabase as any)
        .from("client_invites")
        .select(
          "id, client_email, client_name, client_whatsapp, whatsapp_status, whatsapp_error, products, sent_at, opened_at, company_id, libera_produtos, produtos_liberados_em, produtos_erro, sender:profiles!client_invites_sent_by_fkey(full_name, email)",
        )
        .order("sent_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as ClientInviteRow[];
    },
  });
}

export interface SendClientInviteParams {
  email: string;
  full_name?: string | null;
  whatsapp?: string | null;
  products: ClientInviteProduct[];
  /** Obrigatório quando "maestro" está em products. */
  maestro_plan?: "pro" | "business" | null;
  /** Empresa existente do cliente... */
  company_id?: string | null;
  /** ...ou o nome de uma empresa nova. Uma das duas é obrigatória. */
  new_company_name?: string | null;
}

export function useSendClientInvite() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: SendClientInviteParams) => {
      const { data, error } = await supabase.functions.invoke(
        "cs-send-client-invite",
        { body: params },
      );
      if (error) {
        // supabase-js lança FunctionsHttpError em non-2xx; a mensagem útil
        // (ex.: "E-mail inválido") fica em error.context (Response).
        const ctx = (error as { context?: Response }).context;
        let bodyMessage: string | undefined;
        if (ctx && typeof ctx.json === "function") {
          try {
            const body = (await ctx.json()) as { error?: string } | null;
            if (body?.error) bodyMessage = body.error;
          } catch {
            // body não era JSON — cai no erro genérico
          }
        }
        if (bodyMessage) throw new Error(bodyMessage);
        throw error;
      }
      if ((data as { error?: string })?.error) {
        throw new Error((data as { error: string }).error);
      }
      return data as {
        success: true;
        invite_id: string;
        company?: { id: string; name: string; created: boolean };
        /** Todos os produtos marcados estão ativos na empresa. */
        products_granted?: boolean;
        /** Produtos pendentes e o motivo (tentados de novo no cadastro). */
        products_error?: string | null;
        account_exists?: boolean;
        email_status?: string;
        email_error?: string | null;
        whatsapp?: string | null;
        whatsapp_status?: string | null;
        whatsapp_error?: string | null;
      };
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: KEY });
      // A empresa ganhou produtos (mudou de aba, Sem → Com produtos) ou é nova.
      qc.invalidateQueries({ queryKey: ["cadastros-multi-product"] });
      if (data.company?.created) {
        qc.invalidateQueries({ queryKey: ["companies-list"] });
      }
      const empresa = data.company?.name ? ` em ${data.company.name}` : "";
      const acesso = data.products_granted
        ? data.account_exists
          ? `Produtos liberados${empresa}. O cliente já tinha conta e entra com acesso.`
          : `Produtos liberados${empresa}. O cliente entra na empresa ao se cadastrar.`
        : undefined;
      if (data.email_status === "sent") {
        toast.success("Convite enviado para o cliente", { description: acesso });
      } else {
        toast.warning(
          `Convite registrado, mas o email não foi enviado (${data.email_error ?? "sem motivo"})`,
          { description: acesso },
        );
      }
      const zap = data.whatsapp_status ?? null;
      if (zap === "sent") {
        toast.success("Convite também enviado por WhatsApp");
      } else if (zap?.startsWith("failed")) {
        toast.warning("O convite não saiu por WhatsApp", {
          description: data.whatsapp_error ?? zap,
        });
      } else if (zap === "skipped_desligado" && data.whatsapp) {
        toast.warning("WhatsApp informado, mas a integração está desligada", {
          description: "Ligue em Hub › Configurações › Convite por WhatsApp.",
        });
      } else if (zap === "skipped_sem_instancia" && data.whatsapp) {
        toast.warning("WhatsApp informado, mas nenhuma instância está escolhida", {
          description: "Escolha a instância em Hub › Configurações › Convite por WhatsApp.",
        });
      }
      if (data.products_error) {
        toast.warning("Parte dos produtos ficou pendente", {
          description: `${data.products_error}. Será tentado de novo quando o cliente se cadastrar.`,
        });
      }
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao enviar convite"),
  });
}
