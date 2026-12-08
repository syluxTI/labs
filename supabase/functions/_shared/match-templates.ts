// Helper compartilhado: edge functions de Match leem templates editáveis pelo
// admin em match.notification_templates.
//
// Email é renderizado a partir de campos ESTRUTURADOS (title, intro,
// cta_label, footer_note) — o wrapper visual (cores, layout, frame) é fixo
// aqui pra que o admin só edite texto, nunca HTML. WhatsApp continua usando
// `body` como texto puro com placeholders {{var}}.

import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

export type TemplateKey =
  | "match_received"
  | "match_mutual"
  | "referral_joined"
  | "new_company_interest"
  | "new_product_interest";
export type TemplateChannel = "email" | "whatsapp";

export interface RenderedTemplate {
  subject: string | null;
  body: string;
}

export function renderTemplate(
  text: string,
  vars: Record<string, string | null | undefined>,
): string {
  return text.replace(/\{\{(\w+)\}\}/g, (_m, name) => {
    const v = vars[name];
    return v == null ? "" : String(v);
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Card auto-gerado por template key. Mantém HTML pré-renderizado nas vars
// (product_line, contacts_block, etc.) que vêm dos edge functions.
function buildCardHtml(
  key: TemplateKey,
  vars: Record<string, string | null | undefined>,
): string {
  const open =
    '<div style="background:#fafafa;border:1px solid #e5e5e5;border-radius:8px;padding:16px;margin-bottom:20px">';
  const close = "</div>";
  if (key === "referral_joined") {
    const name = escapeHtml(String(vars.invited_name ?? ""));
    const company = escapeHtml(String(vars.invited_company ?? ""));
    const email = escapeHtml(String(vars.invited_email ?? ""));
    return (
      open +
      `<p style="margin:0 0 8px;color:#111;font-size:16px"><strong>${name}</strong></p>` +
      `<p style="margin:0 0 8px;color:#6b7280;font-size:13px">${company}</p>` +
      `<p style="margin:0;color:#6b7280;font-size:13px">${email}</p>` +
      close
    );
  }
  const name = escapeHtml(String(vars.sender_name ?? ""));
  const company = escapeHtml(String(vars.sender_company ?? ""));
  const productLine = String(vars.product_line ?? "");
  const contactsBlock = String(vars.contacts_block ?? "");
  return (
    open +
    `<p style="margin:0 0 8px;color:#111;font-size:16px"><strong>${name}</strong></p>` +
    `<p style="margin:0 0 8px;color:#6b7280;font-size:13px">${company}</p>` +
    productLine +
    contactsBlock +
    close
  );
}

// Pra match_received / match_mutual: prefere reply_mailto_url (deep-link no
// cliente de email do dono, já endereçado pro interessado). Só cai pra
// matches_url se vars.reply_mailto_url não vier (fluxo legado / falta de email
// do sender). referral_joined sempre usa perfil_url.
function ctaUrlForKey(
  key: TemplateKey,
  vars: Record<string, string | null | undefined>,
): string {
  if (key === "referral_joined") return String(vars.perfil_url ?? "#");
  return String(vars.reply_mailto_url ?? vars.matches_url ?? "#");
}

function buildEmailHtml(
  key: TemplateKey,
  fields: { title: string; intro: string; cta_label: string; footer_note: string },
  vars: Record<string, string | null | undefined>,
): string {
  const card = buildCardHtml(key, vars);
  const ctaUrl = ctaUrlForKey(key, vars);
  // Quando o CTA é mailto:, mantém o link "Ver no BRL Match" como secundário
  // (rodapé) pra não perder o caminho de volta pra plataforma.
  const isMailto = ctaUrl.startsWith("mailto:");
  const matchesUrl = String(vars.matches_url ?? "");
  const secondaryFooterLink =
    isMailto && matchesUrl
      ? `<p style="margin:12px 0 0;color:#6b7280;font-size:11px">Ou <a href="${matchesUrl}" style="color:#93000E;text-decoration:underline">veja no BRL Match</a>.</p>`
      : "";
  return (
    '<!DOCTYPE html><html><body style="font-family:Inter,system-ui,sans-serif;background:#f5f5f5;margin:0;padding:24px">' +
    '<table role="presentation" style="max-width:560px;margin:0 auto;background:#fff;border-radius:12px;padding:32px"><tr><td>' +
    `<h1 style="margin:0 0 8px;color:#93000E;font-size:22px">${escapeHtml(fields.title)}</h1>` +
    `<p style="margin:0 0 20px;color:#374151;font-size:14px">${escapeHtml(fields.intro)}</p>` +
    card +
    `<a href="${ctaUrl}" style="display:inline-block;background:#93000E;color:#fff;text-decoration:none;padding:12px 24px;border-radius:6px;font-weight:600;font-size:14px">${escapeHtml(fields.cta_label)}</a>` +
    secondaryFooterLink +
    `<p style="margin:24px 0 0;color:#9ca3af;font-size:11px">${escapeHtml(fields.footer_note)}</p>` +
    "</td></tr></table></body></html>"
  );
}

export async function loadAndRenderTemplate(
  admin: SupabaseClient,
  key: TemplateKey,
  channel: TemplateChannel,
  vars: Record<string, string | null | undefined>,
): Promise<RenderedTemplate | null> {
  try {
    const { data, error } = await admin
      .schema("match")
      .from("notification_templates")
      .select("subject, body, enabled, title, intro, cta_label, footer_note")
      .eq("key", key)
      .eq("channel", channel)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as {
      subject: string | null;
      body: string | null;
      enabled: boolean;
      title: string | null;
      intro: string | null;
      cta_label: string | null;
      footer_note: string | null;
    };
    if (!row.enabled) return null;

    if (channel === "email") {
      // Render estruturado quando os campos novos foram populados (caminho
      // padrão pós-migration 20260524100000). Fallback pro body cru caso
      // alguém tenha um template legado sem title ainda.
      if (row.title) {
        const fields = {
          title: renderTemplate(row.title, vars),
          intro: renderTemplate(row.intro ?? "", vars),
          cta_label: renderTemplate(row.cta_label ?? "Abrir", vars),
          footer_note: renderTemplate(row.footer_note ?? "", vars),
        };
        return {
          subject: row.subject ? renderTemplate(row.subject, vars) : null,
          body: buildEmailHtml(key, fields, vars),
        };
      }
      if (row.body) {
        return {
          subject: row.subject ? renderTemplate(row.subject, vars) : null,
          body: renderTemplate(row.body, vars),
        };
      }
      return null;
    }

    if (!row.body) return null;
    return { subject: null, body: renderTemplate(row.body, vars) };
  } catch (e) {
    console.error("loadAndRenderTemplate failed", key, channel, e);
    return null;
  }
}
