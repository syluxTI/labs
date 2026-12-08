import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";

const KEY = ["match-notification-templates"] as const;

export type NotificationTemplateKey =
  | "match_received"
  | "match_mutual"
  | "referral_joined"
  | "new_company_interest"
  | "new_product_interest";

export type NotificationTemplateChannel = "email" | "whatsapp";

export interface NotificationTemplate {
  id: string;
  key: NotificationTemplateKey;
  channel: NotificationTemplateChannel;
  subject: string | null;
  body: string | null;
  title: string | null;
  intro: string | null;
  cta_label: string | null;
  footer_note: string | null;
  variables: string[];
  enabled: boolean;
  updated_at: string;
  updated_by: string | null;
}

export const TEMPLATE_KEY_LABELS: Record<NotificationTemplateKey, string> = {
  match_received: "Match recebido",
  match_mutual: "Match mútuo",
  referral_joined: "Indicação cadastrada",
  new_company_interest: "Nova empresa do interesse",
  new_product_interest: "Produto do interesse",
};

export const TEMPLATE_KEY_DESCRIPTIONS: Record<NotificationTemplateKey, string> = {
  match_received:
    "Enviado pro recipient quando alguém dá match no perfil dele (sem reciprocidade ainda).",
  match_mutual:
    "Enviado quando o match vira mútuo (ambos os lados clicaram em match).",
  referral_joined:
    "Enviado pro membro quando alguém se cadastra usando o link de indicação dele.",
  new_company_interest:
    "Enviado às empresas interessadas no setor de uma empresa que acabou de publicar o perfil, pelo WhatsApp do Match (Configurações › WhatsApp). Os botões Match, Recomendar e Ignorar vão junto, depois do texto.",
  new_product_interest:
    "Enviado quando uma empresa cadastra um produto da categoria ou com a palavra-chave que outra marcou como interesse (no máximo um por par de empresas a cada 24 h), pelo WhatsApp do Match. Os botões Match, Recomendar e Ignorar vão junto, depois do texto.",
};

// Sender fixo da plataforma — sempre aparece como "De: BRL Match" pra quem
// recebe o email. Não é editável pelo admin (mudar o domínio exige config no
// Resend/DKIM); mostramos read-only no preview pra clareza.
export const MATCH_EMAIL_SENDER = "BRL Match <noreply@mail.brleducacao.com.br>";

// Variáveis que carregam HTML (product_line, contacts_block) são internas ao
// card auto-gerado pelo edge function — não devem aparecer como chip pro
// admin usar nos campos editáveis. WhatsApp não tem HTML então não filtra.
const EMAIL_HTML_VARS = new Set(["product_line", "contacts_block"]);

export function safeVarsForChannel(
  vars: string[],
  channel: NotificationTemplateChannel,
): string[] {
  if (channel === "email") return vars.filter((v) => !EMAIL_HTML_VARS.has(v));
  return vars;
}

export function useNotificationTemplates() {
  return useQuery({
    queryKey: KEY,
    queryFn: async (): Promise<NotificationTemplate[]> => {
      const { data, error } = await (matchClient as any)
        .from("notification_templates")
        .select("*")
        .order("key", { ascending: true })
        .order("channel", { ascending: true });
      if (error) throw error;
      return (data ?? []) as NotificationTemplate[];
    },
  });
}

export interface UpdateTemplatePatch {
  id: string;
  subject?: string | null;
  body?: string | null;
  title?: string | null;
  intro?: string | null;
  cta_label?: string | null;
  footer_note?: string | null;
  enabled?: boolean;
}

export function useUpdateNotificationTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: UpdateTemplatePatch) => {
      const { id, ...rest } = params;
      const patch: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rest)) {
        if (v !== undefined) patch[k] = v;
      }
      const { error } = await (matchClient as any)
        .from("notification_templates")
        .update(patch)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Template atualizado");
      qc.invalidateQueries({ queryKey: KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar"),
  });
}

export function renderTemplate(
  template: string,
  vars: Record<string, string | null | undefined>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_match, name) => {
    const v = vars[name];
    return v == null ? "" : String(v);
  });
}

// Valores de amostra pro preview da UI. Mantém os HTML-bearing pra renderizar
// o card auto-gerado igualzinho ao que o edge function produz.
export const SAMPLE_VARS: Record<NotificationTemplateKey, Record<string, string>> = {
  match_received: {
    sender_name: "Daniel Juswiak",
    sender_company: "BRL Educação",
    product_line:
      '<p style="margin:8px 0;color:#374151"><strong>Sobre:</strong> Consultoria 360°</p>',
    product_text: "\n📦 Sobre: Consultoria 360°\n",
    contacts_block:
      '<p style="margin:8px 0;color:#374151;font-size:13px"><strong>WhatsApp:</strong> +55 11 99999-0000</p><p style="margin:8px 0;color:#374151;font-size:13px"><strong>Email:</strong> daniel@brleducacao.com.br</p>',
    contacts_text:
      "\n📱 WhatsApp dele(a): +55 11 99999-0000\n✉️ Email: daniel@brleducacao.com.br",
    matches_url: "https://app.brl/match/matches",
  },
  match_mutual: {
    sender_name: "Daniel Juswiak",
    sender_company: "BRL Educação",
    product_line:
      '<p style="margin:8px 0;color:#374151"><strong>Sobre:</strong> Consultoria 360°</p>',
    product_text: "\n📦 Sobre: Consultoria 360°\n",
    contacts_block:
      '<p style="margin:8px 0;color:#374151;font-size:13px"><strong>WhatsApp:</strong> +55 11 99999-0000</p>',
    contacts_text: "\n📱 WhatsApp dele(a): +55 11 99999-0000",
    matches_url: "https://app.brl/match/matches",
  },
  referral_joined: {
    referrer_name: "Maria Souza",
    invited_name: "João Silva",
    invited_company: "Acme Software",
    invited_email: "joao@acme.com.br",
    perfil_url: "https://app.brl/match/perfil",
  },
  new_company_interest: {
    recipient_name: "Padaria Sol",
    company_name: "Acme Software",
    sector: "Tecnologia",
    pitch_text: "\nSistemas de gestão para padarias e mercados.\n",
    profile_url: "https://app.brl/match/empresa/123",
  },
  new_product_interest: {
    recipient_name: "Padaria Sol",
    company_name: "Acme Temperos",
    product_name: "Páprica picante defumada 30g",
    product_category: " (Alimentação e Bebidas)",
    match_reason: "a palavra-chave *páprica*",
    profile_url: "https://app.brl/match/empresa/123",
  },
};
