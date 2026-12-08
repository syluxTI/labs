// Chamada única à Messages API com tool_choice forçando o tool estruturado,
// via STREAMING. Extraído de maestro-playbook/maestro-planejamento (BRL-278),
// que usavam fetch não-streaming com AbortSignal.timeout total (120s/145s) —
// capítulos grandes (max_tokens 14k, ~50-70 tok/s) estouravam o teto e TODA a
// geração falhava com "TimeoutError: Signal timed out" (caso hrmassas, jul/26).
//
// Com streaming, tempo total não é mais limitado (o wall-clock de ~400s do
// Edge Runtime é o teto natural); o watchdog aborta apenas INATIVIDADE real
// (nenhum chunk por IDLE_TIMEOUT_MS). Quem chama deve manter o stale-guard da
// linha 'generating' acima do pior caso de geração (ver STALE_GENERATING_MS
// nas duas functions).

import { comRegrasDeEstilo, semTravessao } from "./estilo-ia.ts";

export type AnthropicTool = {
  name: string;
  description: string;
  input_schema: unknown;
  /**
   * Structured outputs: garante que o input do tool valida exatamente contra o
   * schema. Exige `additionalProperties: false` e `required` em todo objeto, e
   * REJEITA `minItems`/`minimum`/`maxLength` — validações de quantidade ficam
   * em código, no chamador.
   */
  strict?: boolean;
};
/** Tokens da chamada, quando o stream reporta. Sem isto não há como saber
 * quanto custa cada geração depois que ela vira rotina. */
export type AnthropicUsage = { input_tokens?: number; output_tokens?: number };

export type AnthropicResult =
  | { ok: true; phase: string; input: Record<string, unknown>; usage?: AnthropicUsage }
  | { ok: false; phase: string; status: number; body: string };

const IDLE_TIMEOUT_MS = 60_000;

// Truncagens com String.slice() podem partir o par de surrogates de um emoji;
// um surrogate solto sobrevive ao JSON.stringify como escape \udXXX e a API
// rejeita com 400 "no low surrogate in string". Mesmo comportamento de
// String.toWellFormed, aplicado na fronteira da API.
export function toWellFormedString(s: string): string {
  return s.replace(
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g,
    "�",
  );
}

export function extractJson(raw: string): string | null {
  let s = raw.trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)```\s*$/i);
  if (fence) s = fence[1].trim();
  if (s.startsWith("{") && s.endsWith("}")) return s;
  const m = s.match(/\{[\s\S]*\}/);
  return m ? m[0] : null;
}

export async function callAnthropicTool(
  apiKey: string,
  model: string,
  phase: string,
  systemPrompt: string,
  userMessage: string,
  tool: AnthropicTool,
  maxTokens: number,
  /**
   * Blocos extras anexados à mensagem do usuário — `document` (PDF em base64)
   * ou `image`. Ver `buildContentBlock()` em `_shared/file-helpers.ts`.
   *
   * Ausente, `content` continua sendo a string de sempre (os callers que já
   * existiam não mudam de comportamento). Presente, vira array de blocos com o
   * texto primeiro.
   */
  extraContent?: Array<Record<string, unknown>>,
): Promise<AnthropicResult> {
  const controller = new AbortController();
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const resetIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => controller.abort(new Error("idle timeout")), IDLE_TIMEOUT_MS);
  };

  let res: Response;
  try {
    resetIdle();
    res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        stream: true,
        system: toWellFormedString(comRegrasDeEstilo(systemPrompt)),
        // toWellFormedString roda SÓ no bloco de texto: passar o base64 de um
        // PDF por ele não teria efeito no melhor caso e o corromperia no pior.
        messages: [
          {
            role: "user",
            content: extraContent?.length
              ? [{ type: "text", text: toWellFormedString(userMessage) }, ...extraContent]
              : toWellFormedString(userMessage),
          },
        ],
        tools: [tool],
        tool_choice: { type: "tool", name: tool.name },
      }),
    });
  } catch (e) {
    clearTimeout(idleTimer);
    return { ok: false, phase, status: 0, body: `fetch error: ${String(e)}` };
  }

  if (!res.ok) {
    clearTimeout(idleTimer);
    const body = await res.text().catch(() => "");
    return { ok: false, phase, status: res.status, body: body.slice(0, 600) };
  }

  // Acumula o SSE: partial_json do tool_use forçado + text como fallback.
  let toolJson = "";
  let sawToolBlock = false;
  let text = "";
  let stopReason = "";
  let apiError = "";
  // message_start traz input_tokens; message_delta traz output_tokens no fim.
  const usage: AnthropicUsage = {};

  try {
    const reader = res.body!.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      resetIdle();
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        // deno-lint-ignore no-explicit-any
        let ev: any;
        try {
          ev = JSON.parse(payload);
        } catch {
          continue;
        }
        switch (ev?.type) {
          case "message_start":
            if (ev.message?.usage?.input_tokens != null) {
              usage.input_tokens = ev.message.usage.input_tokens;
            }
            break;
          case "content_block_start":
            if (ev.content_block?.type === "tool_use" && ev.content_block?.name === tool.name) {
              sawToolBlock = true;
            }
            break;
          case "content_block_delta":
            if (ev.delta?.type === "input_json_delta") toolJson += ev.delta.partial_json ?? "";
            else if (ev.delta?.type === "text_delta") text += ev.delta.text ?? "";
            break;
          case "message_delta":
            if (ev.delta?.stop_reason) stopReason = ev.delta.stop_reason;
            if (ev.usage?.output_tokens != null) usage.output_tokens = ev.usage.output_tokens;
            break;
          case "error":
            apiError = JSON.stringify(ev.error ?? ev).slice(0, 400);
            break;
        }
      }
    }
  } catch (e) {
    return { ok: false, phase, status: 0, body: `stream error: ${String(e)}` };
  } finally {
    clearTimeout(idleTimer);
  }

  if (apiError) return { ok: false, phase, status: 502, body: `stream error event: ${apiError}` };

  if (sawToolBlock && toolJson) {
    try {
      return { ok: true, phase, input: semTravessao(JSON.parse(toolJson) as Record<string, unknown>), usage };
    } catch {
      // max_tokens no meio do JSON do tool — cai no fallback de texto abaixo.
    }
  }

  const jsonStr = extractJson(toolJson || text);
  if (!jsonStr) {
    return {
      ok: false,
      phase,
      status: 502,
      body: `no tool_use; stop=${stopReason}; text=${(toolJson || text).slice(0, 200)}`,
    };
  }
  try {
    return { ok: true, phase, input: semTravessao(JSON.parse(jsonStr) as Record<string, unknown>), usage };
  } catch (e) {
    // stop=max_tokens aqui significa budget insuficiente na chamada (JSON do
    // tool truncado no meio) — o fix é subir o maxTokens de quem chamou.
    return {
      ok: false,
      phase,
      status: 502,
      body: `JSON parse fallback failed (stop=${stopReason || "?"}; len=${(toolJson || text).length}): ${String(e)}`,
    };
  }
}
