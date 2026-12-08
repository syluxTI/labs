// Shared helpers for the official WhatsApp Cloud API (Meta Graph).
//
// Used by whatsapp-blast (template sends) and whatsapp-webhook (interactive
// reply with a CTA URL button).
//
// Env:
//   WHATSAPP_ACCESS_TOKEN    Permanent token for the WhatsApp Business app.
//   WHATSAPP_PHONE_NUMBER_ID  The sending phone number's ID (Graph "from").
//   WHATSAPP_GRAPH_VERSION    Optional, defaults to v21.0.
//   WHATSAPP_TEMPLATE_LANG    Optional template language, defaults to pt_BR.

const GRAPH_VERSION = Deno.env.get("WHATSAPP_GRAPH_VERSION") ?? "v21.0";
export const TEMPLATE_LANG = Deno.env.get("WHATSAPP_TEMPLATE_LANG") ?? "pt_BR";

export interface WhatsAppConfig {
  accessToken: string;
  phoneNumberId: string;
}

export function getWhatsAppConfig(): WhatsAppConfig | null {
  // WHATSAPP_TOKEN is the project's canonical name (from .env); accept the
  // older WHATSAPP_ACCESS_TOKEN as a fallback.
  const accessToken = Deno.env.get("WHATSAPP_TOKEN") ??
    Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  if (!accessToken || !phoneNumberId) return null;
  return { accessToken, phoneNumberId };
}

export interface SendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
  status?: number;
}

// Normalize a Brazilian phone string to Graph's expected international digits
// (country code + DDD + number, no '+', no punctuation). Returns null when the
// input clearly isn't a usable number.
//
//   "(11) 99999-9999"  -> "5511999999999"
//   "11999999999"      -> "5511999999999"
//   "+55 11 99999-9999"-> "5511999999999"
//   "5511999999999"    -> "5511999999999"
export function normalizeBrPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let d = String(raw).replace(/\D/g, "");
  // Strip a leading international call prefix "00" if present.
  if (d.startsWith("00")) d = d.slice(2);
  // Already has the 55 country code (12 digits = landline, 13 = mobile).
  if (d.startsWith("55") && (d.length === 12 || d.length === 13)) return d;
  // Local number with DDD (10 = landline, 11 = mobile) — prepend 55.
  if (d.length === 10 || d.length === 11) return "55" + d;
  // Anything else is ambiguous; let the caller decide what to do with null.
  return null;
}

// Posts to one of the phone number's Graph edges. `edge` is "messages" for
// everything inside the customer-service window and for non-MM-Lite templates,
// and "marketing_messages" for MM Lite (see sendMarketingTemplate below).
async function postGraph(
  cfg: WhatsAppConfig,
  edge: "messages" | "marketing_messages",
  body: Record<string, unknown>,
): Promise<SendResult> {
  const url =
    `https://graph.facebook.com/${GRAPH_VERSION}/${cfg.phoneNumberId}/${edge}`;
  let resp: Response;
  try {
    resp = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${cfg.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", ...body }),
    });
  } catch (e) {
    return { ok: false, error: `network: ${String(e)}` };
  }

  const text = await resp.text();
  if (!resp.ok) {
    return { ok: false, status: resp.status, error: text.slice(0, 500) };
  }
  let messageId: string | undefined;
  try {
    messageId = JSON.parse(text)?.messages?.[0]?.id;
  } catch { /* keep ok=true; id is best-effort */ }
  return { ok: true, status: resp.status, messageId };
}

// Sends an approved template with a single named body parameter.
// `salus_sao_paulo_junho` uses {{customer_name}}.
export function sendTemplate(
  cfg: WhatsAppConfig,
  to: string,
  templateName: string,
  customerName: string,
  langCode: string = TEMPLATE_LANG,
): Promise<SendResult> {
  return postGraph(cfg, "messages", {
    to,
    type: "template",
    template: {
      name: templateName,
      language: { code: langCode },
      components: [
        {
          type: "body",
          parameters: [
            { type: "text", parameter_name: "customer_name", text: customerName },
          ],
        },
      ],
    },
  });
}

// Sends an approved template that has NO body variables (e.g. turbo_invite).
// Graph rejects a components array whose parameter count differs from the
// template's, so templates without variables must omit body parameters.
// Templates with a media header (turbo_invite has an IMAGE header) must carry
// the media in EVERY send — the image uploaded at template creation is only
// the sample used for approval, Meta does not reuse it.
export function sendTemplateSimple(
  cfg: WhatsAppConfig,
  to: string,
  templateName: string,
  headerImageLink?: string,
  langCode: string = TEMPLATE_LANG,
): Promise<SendResult> {
  const template: Record<string, unknown> = {
    name: templateName,
    language: { code: langCode },
  };
  if (headerImageLink) {
    template.components = [
      {
        type: "header",
        parameters: [{ type: "image", image: { link: headerImageLink } }],
      },
    ];
  }
  return postGraph(cfg, "messages", { to, type: "template", template });
}

// Quick-reply button (max 3 per message; title max 20 chars — Graph rejects
// anything longer, so keep copy within the limit).
export interface ReplyButton {
  id: string;
  title: string;
}

// Sends an interactive message with quick-reply buttons and, optionally, a
// video header (fetched by Meta from a public https link). Only valid inside
// the 24h customer-service window — we always send these in direct reply to an
// inbound message.
export function sendButtons(
  cfg: WhatsAppConfig,
  to: string,
  bodyText: string,
  buttons: ReplyButton[],
  videoLink?: string,
): Promise<SendResult> {
  const interactive: Record<string, unknown> = {
    type: "button",
    body: { text: bodyText },
    action: {
      buttons: buttons.map((b) => ({
        type: "reply",
        reply: { id: b.id, title: b.title },
      })),
    },
  };
  if (videoLink) {
    interactive.header = { type: "video", video: { link: videoLink } };
  }
  return postGraph(cfg, "messages", { to, type: "interactive", interactive });
}

// Sends a plain text message (24h window only).
export function sendText(
  cfg: WhatsAppConfig,
  to: string,
  bodyText: string,
): Promise<SendResult> {
  return postGraph(cfg, "messages", { to, type: "text", text: { body: bodyText } });
}

// Sends a free-form interactive message with a single call-to-action URL
// button. Only valid inside the 24h customer-service window — fine here because
// we send it in direct reply to the contact's inbound message.
export function sendCtaUrl(
  cfg: WhatsAppConfig,
  to: string,
  bodyText: string,
  buttonText: string,
  url: string,
): Promise<SendResult> {
  return postGraph(cfg, "messages", {
    to,
    type: "interactive",
    interactive: {
      type: "cta_url",
      body: { text: bodyText },
      action: {
        name: "cta_url",
        parameters: { display_text: buttonText, url },
      },
    },
  });
}

// --- MM Lite (Marketing Messages Lite) --------------------------------------
//
// Marketing templates managed under the "MM Lite" tab in WhatsApp Manager are
// sent to /{phone_number_id}/marketing_messages, NOT /messages. Same template,
// same token, same payload shape — only the edge changes.
//
// Why it matters: MM Lite is what yields Meta's delivery optimization and click
// reporting. An MM Lite template pushed through /messages still delivers, but
// it bills and reports as ordinary Cloud API marketing traffic — status
// callbacks come back with pricing category `marketing` instead of
// `marketing_lite`, which is the cheap way to tell the two paths apart in the
// webhook.
//
// Caveat: in the EEA, UK, Japan and Korea the send works but no optimization or
// click reporting is applied.
export interface TemplateParam {
  /** Named parameter ({{customer_name}}). Omit for positional ({{1}}) templates. */
  name?: string;
  text: string;
}

export function sendMarketingTemplate(
  cfg: WhatsAppConfig,
  to: string,
  templateName: string,
  bodyParams: TemplateParam[] = [],
  langCode: string = TEMPLATE_LANG,
  headerImageLink?: string,
): Promise<SendResult> {
  return sendTemplateMessage(cfg, "marketing_messages", to, templateName, bodyParams, langCode, headerImageLink);
}

/**
 * Envio genérico de template: qualquer combinação de header de imagem +
 * parâmetros de corpo (nomeados ou posicionais), em qualquer um dos dois edges.
 *
 * `sendTemplate` (um parâmetro nomeado, sem header) e `sendTemplateSimple`
 * (header, sem parâmetros) cobrem só os extremos; um template com imagem E
 * {{customer_name}} — como o do BRL FOCUS — precisa dos dois blocos no mesmo
 * components[].
 */
export function sendTemplateMessage(
  cfg: WhatsAppConfig,
  edge: "messages" | "marketing_messages",
  to: string,
  templateName: string,
  bodyParams: TemplateParam[] = [],
  langCode: string = TEMPLATE_LANG,
  headerImageLink?: string,
): Promise<SendResult> {
  const components: Record<string, unknown>[] = [];

  // A media header must carry its media on EVERY send — the asset uploaded at
  // template creation is only the approval sample, Meta does not reuse it.
  if (headerImageLink) {
    components.push({
      type: "header",
      parameters: [{ type: "image", image: { link: headerImageLink } }],
    });
  }

  // Graph rejects a components array whose parameter count differs from the
  // template's, so a template with no body variables must omit the body block
  // entirely rather than send an empty parameters array.
  if (bodyParams.length > 0) {
    components.push({
      type: "body",
      parameters: bodyParams.map((p) =>
        p.name
          ? { type: "text", parameter_name: p.name, text: p.text }
          : { type: "text", text: p.text }
      ),
    });
  }

  const template: Record<string, unknown> = {
    name: templateName,
    language: { code: langCode },
  };
  if (components.length > 0) template.components = components;

  return postGraph(cfg, edge, {
    recipient_type: "individual",
    to,
    type: "template",
    template,
  });
}

/**
 * Todas as grafias plausíveis de um celular BR, para casar telefone guardado
 * por nós com o `wa_id` que a Meta manda.
 *
 * O WhatsApp entrega o remetente SEM o nono dígito para muitos celulares
 * brasileiros: um número que gravamos como 5561991414524 chega como
 * 556191414524. Comparar por igualdade exata simplesmente não acha a pessoa —
 * e o custo disso não é um erro visível, é o contato cair na rota errada.
 *
 * Devolve a forma recebida mais a variante com/sem o 9, sempre com DDI 55.
 */
export function brPhoneVariants(raw: string | null | undefined): string[] {
  const d = String(raw ?? "").replace(/\D/g, "");
  if (!d) return [];
  const nat = d.startsWith("55") && (d.length === 12 || d.length === 13) ? d.slice(2) : d;
  if (nat.length !== 10 && nat.length !== 11) return d ? [d] : [];

  const ddd = nat.slice(0, 2);
  const rest = nat.slice(2); // 8 dígitos (sem o 9) ou 9 dígitos (com o 9)
  const sem9 = rest.length === 9 && rest.startsWith("9") ? rest.slice(1) : rest;
  const com9 = rest.length === 8 ? `9${rest}` : rest;

  const out = new Set<string>();
  out.add(`55${ddd}${com9}`);
  out.add(`55${ddd}${sem9}`);
  return [...out];
}
