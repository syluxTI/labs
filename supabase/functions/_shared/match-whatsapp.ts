// WhatsApp do BRL Match: a instância uazapi escolhida pelo admin em Match ›
// Configurações › WhatsApp (match.whatsapp_settings). Todos os avisos do Match
// saem por ela; sem instância escolhida, o WhatsApp do Match fica desligado.
//
// Também ficam aqui as peças do aviso de nova empresa do interesse: o id dos
// botões Match / Recomendar / Ignorar, a leitura do webhook da uazapi (onde os
// cliques voltam) e a situação da conexão e do webhook na instância.

import type { WhatsAppInstance } from "./uazapi.ts";

/** Instância do Match, ou null quando o admin ainda não escolheu (ou ela foi apagada). */
// deno-lint-ignore no-explicit-any
export async function loadMatchWhatsAppInstance(admin: any): Promise<WhatsAppInstance | null> {
  const { data: settings } = await admin
    .schema("match")
    .from("whatsapp_settings")
    .select("instance_id")
    .eq("id", true)
    .maybeSingle();
  if (!settings?.instance_id) return null;
  const { data } = await admin
    .from("whatsapp_instances")
    .select("id, name, api_url, api_key")
    .eq("id", settings.instance_id)
    .maybeSingle();
  return (data as WhatsAppInstance | null) ?? null;
}

// ── Botões do aviso de nova empresa ─────────────────────────────────────────

export type AlertAction = "match" | "recomendar" | "ignorar";

const ACTION_CODE: Record<AlertAction, string> = { match: "m", recomendar: "r", ignorar: "i" };
const CODE_ACTION: Record<string, AlertAction> = { m: "match", r: "recomendar", i: "ignorar" };

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** brlmatch:<m|r|i>:<id do aviso> — volta no webhook quando o botão é tocado. */
export const alertButtonId = (action: AlertAction, alertId: string) => `brlmatch:${ACTION_CODE[action]}:${alertId}`;

/**
 * Resposta digitada no lugar do botão (botões não aparecem no WhatsApp Web e em
 * alguns aparelhos): só as palavras exatas, sem acento nem caixa.
 */
export function typedAlertAction(text: string | null | undefined): AlertAction | null {
  const t = String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/^[*_]+|[.!*_]+$/g, "");
  if (t === "match" || t === "dar match") return "match";
  if (t === "recomendar") return "recomendar";
  if (t === "ignorar") return "ignorar";
  return null;
}

export function parseAlertButtonId(id: string | null | undefined): { action: AlertAction; alertId: string } | null {
  const m = /^brlmatch:([mri]):([0-9a-f-]{36})$/i.exec(String(id ?? "").trim());
  if (!m || !UUID_RE.test(m[2])) return null;
  return { action: CODE_ACTION[m[1].toLowerCase()], alertId: m[2].toLowerCase() };
}

// ── Webhook da uazapi ───────────────────────────────────────────────────────

export interface UazapiMessage {
  id: string | null;
  /** Telefone de quem mandou (só dígitos, com DDI), quando dá para saber. */
  from: string | null;
  /** Id do botão / item de lista escolhido, se for um clique. */
  selectedId: string | null;
  /** Texto digitado (ou o rótulo do botão). */
  text: string;
  fromMe: boolean;
  isGroup: boolean;
}

/** Só os dígitos de um JID de pessoa (5561…@s.whatsapp.net); null para grupos, LIDs etc. */
export function jidDigits(jid: unknown): string | null {
  const value = String(jid ?? "");
  if (!value || /@(lid|g\.us|newsletter|broadcast)$/.test(value)) return null;
  const user = value.split("@")[0].split(":")[0];
  return /^\d{8,15}$/.test(user) ? user : null;
}

// deno-lint-ignore no-explicit-any
function selectedIdOf(msg: any): string | null {
  if (msg.buttonOrListid) return String(msg.buttonOrListid);
  let content = msg.content;
  if (typeof content === "string") {
    try {
      content = JSON.parse(content);
    } catch {
      content = null;
    }
  }
  const c = content || {};
  return (
    c.selectedButtonId ||
    c.selectedId ||
    c.singleSelectReply?.selectedRowId ||
    c.selectedRowId ||
    c.nativeFlowResponseMessage?.paramsJson?.match?.(/"id"\s*:\s*"([^"]+)"/)?.[1] ||
    null
  );
}

/** Mensagem recebida de um evento do webhook da uazapi (null se não for mensagem). */
// deno-lint-ignore no-explicit-any
export function parseUazapiEvent(evt: any): UazapiMessage | null {
  if (!evt || typeof evt !== "object") return null;
  const type = String(evt.EventType || evt.type || evt.event || "").toLowerCase();
  if (type && !type.startsWith("message")) return null;
  if (type === "messages_update") return null;
  const msg = evt.message || evt.data?.message || (evt.data && typeof evt.data === "object" ? evt.data : null);
  if (!msg || typeof msg !== "object") return null;
  const chat = evt.chat || evt.data?.chat || {};
  const from = [msg.sender_pn, msg.chatid, msg.sender, chat.wa_chatid, chat.phone].map(jidDigits).find(Boolean) ?? null;
  return {
    id: msg.messageid || msg.id || null,
    from,
    selectedId: selectedIdOf(msg),
    text: String(msg.text ?? msg.body ?? "").trim(),
    fromMe: Boolean(msg.fromMe) || Boolean(msg.wasSentByApi),
    isGroup: Boolean(msg.isGroup),
  };
}

// ── Chamadas à uazapi (situação e webhook) ──────────────────────────────────

async function uazapi(
  instance: Pick<WhatsAppInstance, "api_url" | "api_key">,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const r = await fetch(`${instance.api_url}${path}`, {
    method: init.method ?? "GET",
    headers: {
      token: instance.api_key,
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
    signal: AbortSignal.timeout(15_000),
  });
  const text = await r.text();
  let data: unknown = text;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // resposta não-JSON
  }
  return { ok: r.ok, status: r.status, data };
}

export interface InstanceConnection {
  connected: boolean;
  state: string;
  number: string | null;
  profileName: string | null;
  error: string | null;
}

/** Situação da conexão (GET /instance/status). Nunca lança: erro vira `error`. */
export async function instanceConnection(
  instance: Pick<WhatsAppInstance, "api_url" | "api_key">,
): Promise<InstanceConnection> {
  try {
    const r = await uazapi(instance, "/instance/status");
    if (!r.ok) {
      const msg = r.status === 401 ? "Token recusado pela uazapi (use o token da instância)." : `A uazapi respondeu HTTP ${r.status}.`;
      return { connected: false, state: "error", number: null, profileName: null, error: msg };
    }
    // deno-lint-ignore no-explicit-any
    const d = r.data as any;
    const inst = d?.instance ?? {};
    return {
      connected: Boolean(d?.status?.connected && d?.status?.loggedIn !== false),
      state: String(inst.status || (d?.status?.connected ? "connected" : "disconnected")),
      number: d?.status?.jid?.user ? String(d.status.jid.user) : null,
      profileName: inst.profileName || inst.name || null,
      error: null,
    };
  } catch (e) {
    return { connected: false, state: "error", number: null, profileName: null, error: `Sem resposta da uazapi: ${(e as Error).message}` };
  }
}

/** URL que a uazapi chama com as mensagens (cliques nos botões). */
export function matchWebhookUrl(): string {
  return (
    Deno.env.get("MATCH_WHATSAPP_WEBHOOK_URL") ??
    `${Deno.env.get("SUPABASE_URL")}/functions/v1/match-whatsapp-webhook`
  );
}

// Mensagens que o Match ignora: a uazapi nem precisa avisar.
const WEBHOOK_EXCLUDE = ["wasSentByApi", "fromMeYes", "isGroupYes"];

const sameUrl = (a: unknown, b: unknown) => {
  const clean = (u: unknown) => String(u ?? "").trim().replace(/\/+$/, "").toLowerCase();
  return clean(a) === clean(b);
};

export interface WebhookStatus {
  url: string;
  registered: boolean;
  ok: boolean;
  problems: string[];
}

// deno-lint-ignore no-explicit-any
async function findWebhook(instance: Pick<WhatsAppInstance, "api_url" | "api_key">, url: string): Promise<any | null> {
  const r = await uazapi(instance, "/webhook");
  if (!r.ok) throw new Error(`A uazapi respondeu HTTP ${r.status} ao listar os webhooks.`);
  const list = Array.isArray(r.data) ? r.data : r.data && typeof r.data === "object" ? [r.data] : [];
  // deno-lint-ignore no-explicit-any
  return list.find((w: any) => sameUrl(w?.url, url)) ?? null;
}

/** O webhook do Match está cadastrado e ativo na instância? */
export async function webhookStatus(instance: Pick<WhatsAppInstance, "api_url" | "api_key">): Promise<WebhookStatus> {
  const url = matchWebhookUrl();
  try {
    const hook = await findWebhook(instance, url);
    const problems: string[] = [];
    if (!hook) problems.push("O webhook do Match não está cadastrado na instância.");
    else {
      if (!hook.enabled) problems.push("O webhook do Match está cadastrado, mas desativado.");
      if (!(hook.events ?? []).includes("messages")) problems.push('Falta o evento "messages".');
    }
    return { url, registered: Boolean(hook), ok: problems.length === 0, problems };
  } catch (e) {
    return { url, registered: false, ok: false, problems: [(e as Error).message] };
  }
}

/**
 * Cadastra (ou corrige) o webhook do Match na instância. Sempre com `action`:
 * sem ela a uazapi mantém um webhook só e trocaria o de outra integração
 * (ex.: Chatwoot, n8n, Disparos) que use o mesmo número.
 */
export async function registerWebhook(instance: Pick<WhatsAppInstance, "api_url" | "api_key">): Promise<WebhookStatus> {
  const url = matchWebhookUrl();
  const hook = await findWebhook(instance, url);
  const settings = { url, enabled: true, events: ["messages"], excludeMessages: WEBHOOK_EXCLUDE, addUrlEvents: false, addUrlTypesMessages: false };
  const r = await uazapi(instance, "/webhook", {
    method: "POST",
    body: hook ? { action: "update", id: hook.id, ...settings } : { action: "add", ...settings },
  });
  if (!r.ok) throw new Error(`A uazapi recusou o webhook (HTTP ${r.status}).`);
  return webhookStatus(instance);
}

// ── Pequenos utilitários ────────────────────────────────────────────────────

/** Comparação de segredo em tempo constante (sem retorno antecipado). */
export function secretEquals(received: string | null | undefined, expected: string | null | undefined): boolean {
  if (!received || !expected || received.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < received.length; i++) diff |= received.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

/**
 * O WhatsApp que tocou o botão é o do perfil avisado? Compara os 8 últimos
 * dígitos: o número chega do WhatsApp com DDI e, em alguns aparelhos, sem o
 * nono dígito — o resto do número é o que identifica a linha.
 */
export function sameWhatsApp(a: string | null | undefined, b: string | null | undefined): boolean {
  const da = String(a ?? "").replace(/\D/g, "");
  const db = String(b ?? "").replace(/\D/g, "");
  if (da.length < 8 || db.length < 8) return false;
  return da.slice(-8) === db.slice(-8);
}
