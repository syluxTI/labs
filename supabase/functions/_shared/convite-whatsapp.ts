import { sendWhatsApp, type WhatsAppInstance } from "./uazapi.ts";

export const DEFAULT_CONVITE_TEMPLATE = `Oi, {{primeiro_nome}}! Você recebeu acesso aos conteúdos da BRL Educação: {{produtos}}.

Para criar sua senha e entrar, use este link: {{link}}

Qualquer dúvida, responda esta mensagem.`;

export interface ConviteWhatsAppConfig {
  enabled: boolean;
  instance: WhatsAppInstance | null;
  template: string;
  updated_at: string | null;
}

// deno-lint-ignore no-explicit-any
export async function loadConviteWhatsApp(admin: any): Promise<ConviteWhatsAppConfig> {
  const { data: settings } = await admin
    .from("convite_whatsapp_settings")
    .select("enabled, instance_id, template, updated_at")
    .eq("id", true)
    .maybeSingle();
  const template = String(settings?.template ?? "").trim() || DEFAULT_CONVITE_TEMPLATE;
  if (!settings?.instance_id) {
    return {
      enabled: Boolean(settings?.enabled),
      instance: null,
      template,
      updated_at: settings?.updated_at ?? null,
    };
  }
  const { data: instance } = await admin
    .from("whatsapp_instances")
    .select("id, name, api_url, api_key")
    .eq("id", settings.instance_id)
    .maybeSingle();
  return {
    enabled: Boolean(settings.enabled),
    instance: (instance as WhatsAppInstance | null) ?? null,
    template,
    updated_at: settings.updated_at ?? null,
  };
}

export function renderConviteTemplate(
  text: string,
  vars: Record<string, string | null | undefined>,
): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_m, name) => {
    const v = vars[name];
    return v == null ? "" : String(v);
  });
}

export function conviteTargetNumber(raw: string | null | undefined): string | null {
  let d = String(raw ?? "").replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if (d.length >= 12 && d.length <= 15) return d;
  return null;
}

export function conviteE164(raw: string | null | undefined): string | null {
  const digits = conviteTargetNumber(raw);
  return digits ? `+${digits}` : null;
}

export interface ConviteWhatsAppVars {
  nome: string;
  produtos: string;
  empresa: string;
  link: string;
}

export interface ConviteWhatsAppResult {
  status: string;
  error: string | null;
}

export function conviteMessage(template: string, vars: ConviteWhatsAppVars): string {
  return renderConviteTemplate(template, {
    ...vars,
    primeiro_nome: vars.nome.split(" ")[0] || vars.nome,
  });
}

export async function enviarConviteWhatsApp(
  // deno-lint-ignore no-explicit-any
  admin: any,
  params: { phone: string | null; vars: ConviteWhatsAppVars; trackId?: string },
): Promise<ConviteWhatsAppResult> {
  const number = conviteTargetNumber(params.phone);
  if (!number) return { status: "skipped_sem_whatsapp", error: null };
  const config = await loadConviteWhatsApp(admin);
  if (!config.enabled) return { status: "skipped_desligado", error: null };
  if (!config.instance) return { status: "skipped_sem_instancia", error: null };

  const r = await sendWhatsApp(
    config.instance,
    number,
    conviteMessage(config.template, params.vars),
    undefined,
    { trackSource: "brl_convite_cadastro", trackId: params.trackId },
  );
  return { status: r.status, error: r.ok ? null : `A uazapi não enviou (${r.status}).` };
}
