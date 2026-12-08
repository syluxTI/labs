// UAZAPI WhatsApp helpers shared across edge functions.
//
// sendWhatsApp retorna um objeto rico:
//   { ok: boolean, status: string, httpStatus?, errorKey?, providerCode? }
// O status já vem em formato pronto pra auditoria (`sent` | `failed:uazapi_<http>_<key>`).
// Callers podem usar `.ok` pra checagem booleana ou `.status` pra logar.
//
// Spec referência: uazapi v2.1 — POST /send/text e /send/menu, headers `token` + JSON body,
// erros podem trazer `error_key`/`provider_code` (ex.: WHATSAPP_REACHOUT_TIMELOCK).

export interface WhatsAppInstance {
  id: string;
  name: string;
  api_key: string;
  api_url: string;
}

export interface SendWhatsAppResult {
  ok: boolean;
  status: string;
  httpStatus?: number;
  errorKey?: string;
  providerCode?: number;
}

export interface SendWhatsAppOptions {
  /** Identifica a origem da mensagem no uazapi (ex.: "brl_match_notify"). */
  trackSource?: string;
  /** ID nosso pra correlacionar webhooks futuros (ex.: match.interests.id). */
  trackId?: string;
}

export function formatPhone(phone: string): string {
  let cleaned = phone.replace(/\D/g, "");
  if (!cleaned.startsWith("55") && cleaned.length <= 11) {
    cleaned = "55" + cleaned;
  }
  return cleaned;
}

function shortenError(s: unknown): string {
  return String(s ?? "unknown")
    .slice(0, 60)
    .replace(/[^a-zA-Z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    || "unknown";
}

// Map error response do uazapi pra audit string compacta.
// Prioridade: error_key > provider_code > http_status + mensagem.
function buildFailedStatus(httpStatus: number, body: unknown): string {
  if (httpStatus === 429) return "failed:uazapi_429_rate_limit";
  if (httpStatus === 401) return "failed:uazapi_401_invalid_token";
  const b = body as { error?: unknown; error_key?: string; provider_code?: number } | null;
  if (b?.error_key) return `failed:uazapi_${httpStatus}_${b.error_key}`;
  if (b?.provider_code) return `failed:uazapi_${httpStatus}_provider_${b.provider_code}`;
  return `failed:uazapi_${httpStatus}_${shortenError(b?.error)}`;
}

export async function sendWhatsApp(
  instance: WhatsAppInstance,
  targetNumber: string,
  message: string,
  mentions?: string[],
  opts?: SendWhatsAppOptions,
): Promise<SendWhatsAppResult> {
  const body: Record<string, unknown> = {
    number: targetNumber,
    text: message,
  };
  if (mentions && mentions.length > 0) body.mentions = mentions.join(",");
  if (opts?.trackSource) body.track_source = opts.trackSource;
  if (opts?.trackId) body.track_id = opts.trackId;
  return postSend(instance, "/send/text", body, targetNumber);
}

export interface MenuChoice {
  label: string;
  /** Volta no webhook da instância quando o contato toca o botão (message.buttonOrListid). */
  id: string;
}

/**
 * Mensagem com botões de resposta (POST /send/menu, type "button", até 3).
 * Botões não são recurso oficial do WhatsApp para APIs não oficiais: em alguns
 * aparelhos e no WhatsApp Web podem não aparecer — o texto precisa se
 * explicar sozinho.
 */
export async function sendWhatsAppMenu(
  instance: WhatsAppInstance,
  targetNumber: string,
  text: string,
  choices: MenuChoice[],
  opts?: SendWhatsAppOptions & { footer?: string },
): Promise<SendWhatsAppResult> {
  const body: Record<string, unknown> = {
    number: targetNumber,
    type: "button",
    text,
    choices: choices.slice(0, 3).map((c) => `${c.label.replace(/\|/g, "/")}|${c.id}`),
  };
  if (opts?.footer) body.footerText = opts.footer;
  if (opts?.trackSource) body.track_source = opts.trackSource;
  if (opts?.trackId) body.track_id = opts.trackId;
  return postSend(instance, "/send/menu", body, targetNumber);
}

async function postSend(
  instance: WhatsAppInstance,
  path: string,
  body: Record<string, unknown>,
  targetNumber: string,
): Promise<SendWhatsAppResult> {
  try {
    const response = await fetch(`${instance.api_url}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "token": instance.api_key,
      },
      body: JSON.stringify(body),
    });

    let result: unknown = null;
    try {
      result = await response.json();
    } catch {
      // Resposta não-JSON (raro) — tratamos como erro genérico se status != 2xx.
    }

    if (response.ok) {
      console.log(`✅ WhatsApp enviado para ${targetNumber}`);
      return { ok: true, status: "sent", httpStatus: response.status };
    }

    const status = buildFailedStatus(response.status, result);
    console.error(`❌ Erro ao enviar WhatsApp [${response.status}]:`, result);
    const r = result as { error_key?: string; provider_code?: number } | null;
    return {
      ok: false,
      status,
      httpStatus: response.status,
      errorKey: r?.error_key,
      providerCode: r?.provider_code,
    };
  } catch (error) {
    const msg = (error as Error).message ?? "exception";
    console.error(`❌ Exceção ao enviar WhatsApp:`, error);
    return { ok: false, status: `failed:exception_${shortenError(msg)}` };
  }
}
