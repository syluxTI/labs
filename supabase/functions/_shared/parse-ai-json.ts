import { comRegrasDeEstilo, semTravessao } from "./estilo-ia.ts";
// Robust JSON extraction + Anthropic call wrapper for Maestro activity edge
// functions. Centralizes the "model returned prose around the JSON" failure
// mode that historically surfaced in Sentry as `Invalid AI JSON`.

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";

export type AnthropicMessage = { role: "user" | "assistant"; content: string };

export interface CallAnthropicJsonOptions {
  apiKey: string;
  model: string;
  system: string;
  messages: AnthropicMessage[];
  maxTokens: number;
  /** Set to true (default) to prefill `{` so the model is forced into JSON mode. */
  prefillJson?: boolean;
  /** How many additional attempts to make on parse failure. Default 1. */
  retries?: number;
  /**
   * Per-request timeout in ms. Default 50000 — must be under Deno's ~60s
   * function timeout so we surface a CORS-wrapped 504 instead of being killed
   * silently with no Access-Control-Allow-Origin (which manifests as a "CORS
   * error" in the browser).
   */
  timeoutMs?: number;
}

export interface CallAnthropicJsonResult<T> {
  ok: true;
  parsed: T;
  rawText: string;
  attempts: number;
}

export interface CallAnthropicJsonError {
  ok: false;
  error: "AI_PROVIDER" | "AI_PARSE";
  status?: number;
  detail: string;
  rawText?: string;
  attempts: number;
}

/**
 * Extract a JSON document from a noisy LLM response. Handles markdown fences,
 * leading prose ("Aqui está o JSON:"), Anthropic-style `<thinking>` blocks,
 * and trailing commentary. Returns the substring or `null` if no JSON-shaped
 * region was found.
 */
export function extractJson(raw: string): string | null {
  let s = (raw ?? "").trim();
  if (!s) return null;

  // Strip any thinking blocks Claude emits with extended thinking enabled.
  s = s.replace(/<thinking>[\s\S]*?<\/thinking>/gi, "").trim();

  // Strip a leading ```json or ``` fence.
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) s = fence[1].trim();

  if (
    (s.startsWith("{") && s.endsWith("}")) ||
    (s.startsWith("[") && s.endsWith("]"))
  ) {
    return s;
  }

  // Find the first balanced object/array. Track strings & escapes so braces
  // inside JSON string literals don't trip the counter.
  const openIdx = s.search(/[{[]/);
  if (openIdx < 0) return null;
  const open = s[openIdx];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  let escape = false;
  for (let i = openIdx; i < s.length; i++) {
    const c = s[i];
    if (escape) { escape = false; continue; }
    if (c === "\\") { escape = true; continue; }
    if (c === '"') { inStr = !inStr; continue; }
    if (inStr) continue;
    if (c === open) depth++;
    else if (c === close) {
      depth--;
      if (depth === 0) return s.slice(openIdx, i + 1);
    }
  }
  return null;
}

/**
 * Call Anthropic's Messages API, extract JSON from the response, and parse it.
 * On parse failure, retries once (by default) with a prefilled `{` so the model
 * is constrained to emit JSON only. Returns a tagged result, never throws.
 */
export async function callAnthropicJson<T = unknown>(
  opts: CallAnthropicJsonOptions,
): Promise<CallAnthropicJsonResult<T> | CallAnthropicJsonError> {
  const retries = opts.retries ?? 1;
  const prefill = opts.prefillJson ?? true;
  const timeoutMs = opts.timeoutMs ?? 50_000;
  let attempts = 0;
  let lastRaw = "";

  for (let attempt = 0; attempt <= retries; attempt++) {
    attempts++;

    // On retry, append a stricter assistant turn telling the model to only
    // emit raw JSON. Prefilling `{` (Anthropic's documented technique) forces
    // the response to start with a JSON object.
    const messages: AnthropicMessage[] = prefill
      ? [...opts.messages, { role: "assistant", content: "{" }]
      : [...opts.messages];

    const system = attempt === 0
      ? comRegrasDeEstilo(opts.system)
      : comRegrasDeEstilo(`${opts.system}\n\nRESPONDA APENAS com JSON válido começando por {: sem markdown, sem fences, sem texto explicativo, sem <thinking>.`);

    let apiResponse: Response;
    try {
      apiResponse = await fetch(ANTHROPIC_URL, {
        method: "POST",
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          "Content-Type": "application/json",
          "x-api-key": opts.apiKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: opts.model,
          max_tokens: opts.maxTokens,
          system,
          messages,
        }),
      });
    } catch (fetchErr) {
      if (fetchErr instanceof DOMException && fetchErr.name === "TimeoutError") {
        console.error(`Anthropic timeout after ${timeoutMs}ms (attempt ${attempt + 1}/${retries + 1})`);
        return {
          ok: false,
          error: "AI_PROVIDER",
          status: 504,
          detail: "timeout",
          attempts,
        };
      }
      console.error("Anthropic fetch failed", fetchErr);
      return {
        ok: false,
        error: "AI_PROVIDER",
        detail: fetchErr instanceof Error ? fetchErr.message : String(fetchErr),
        attempts,
      };
    }

    if (!apiResponse.ok) {
      const errBody = await apiResponse.text();
      console.error("Anthropic error", apiResponse.status, errBody.slice(0, 500));
      return {
        ok: false,
        error: "AI_PROVIDER",
        status: apiResponse.status,
        detail: errBody.slice(0, 1000),
        attempts,
      };
    }

    const apiData = await apiResponse.json();
    const text: string = apiData?.content?.[0]?.text ?? "";
    // When prefilling with "{", Anthropic doesn't echo the prefill — the
    // response continues from there. Re-add it so extractJson sees a balanced
    // object to walk.
    const rawText = prefill ? `{${text}` : text;
    lastRaw = rawText;

    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.warn(
        `extractJson failed (attempt ${attempt + 1}/${retries + 1}); stop_reason=`,
        apiData?.stop_reason,
        "raw=", rawText.slice(0, 500),
      );
      continue;
    }
    try {
      const parsed = semTravessao(JSON.parse(jsonStr) as T);
      return { ok: true, parsed, rawText, attempts };
    } catch (err) {
      console.warn(
        `JSON.parse failed (attempt ${attempt + 1}/${retries + 1})`,
        err instanceof Error ? err.message : String(err),
        "jsonStr=", jsonStr.slice(0, 500),
      );
    }
  }

  return {
    ok: false,
    error: "AI_PARSE",
    detail: "Failed to parse AI response as JSON after retry",
    rawText: lastRaw.slice(0, 2000),
    attempts,
  };
}


// ─────────────────────────── Tool-use mode ───────────────────────────
//
// Sibling of `callAnthropicJson` for structured output via Anthropic's
// tool-use API. The model is forced into a single tool call whose
// `input` is validated against the tool's `input_schema` before
// Anthropic returns — eliminating the markdown-fence / hallucinated-key
// failure modes that the JSON-via-prompt path has to guard against.
//
// Used by `core-extract-interview` and `core-score-pilar`. Devolutiva
// (`generate-ai-report`) uses the same pattern with an inline tool def.

export interface AnthropicToolDef {
  name: string;
  description: string;
  /** JSON Schema (Draft 2020-12-ish) defining the tool's parameters.
   * Produced via `zod-to-json-schema(zodSchema)`. */
  input_schema: Record<string, unknown>;
  /** Structured outputs: quando true, a API valida o input da tool por
   * decodificação restrita — campos `required` são GARANTIDOS (o modelo
   * não consegue omiti-los). Exige additionalProperties:false em todos os
   * objetos e rejeita keywords não suportados (minimum/maximum etc.). */
  strict?: boolean;
}

export interface CallAnthropicToolOptions {
  apiKey: string;
  model: string;
  system: string;
  messages: AnthropicMessage[];
  tool: AnthropicToolDef;
  maxTokens: number;
  timeoutMs?: number;
  /** Per-message-content blocks: image, document, etc. Optional. */
  extraUserContent?: Array<Record<string, unknown>>;
}

export interface CallAnthropicToolResult<T> {
  ok: true;
  parsed: T;
  /** Raw tool_use block from the API response — keep for debugging. */
  rawInput: unknown;
}

export interface CallAnthropicToolError {
  ok: false;
  error: "AI_PROVIDER" | "AI_PARSE";
  status?: number;
  detail: string;
  rawText?: string;
}

/** Anthropic Messages API in tool-use mode. Forces the model to call
 * a single tool whose input matches the schema. Returns the tool's
 * `input` typed as T (the caller normally pairs this with `z.infer<>`
 * of the Zod schema that generated the JSON Schema). */
export async function callAnthropicTool<T = unknown>(
  opts: CallAnthropicToolOptions,
): Promise<CallAnthropicToolResult<T> | CallAnthropicToolError> {
  const timeoutMs = opts.timeoutMs ?? 50_000;

  // Build user content (text + optional document/image blocks).
  const lastUser = opts.messages[opts.messages.length - 1];
  if (!lastUser || lastUser.role !== "user") {
    return {
      ok: false,
      error: "AI_PROVIDER",
      detail: "callAnthropicTool requires the last message to be a user message",
    };
  }
  const userContent: Array<Record<string, unknown>> = [
    { type: "text", text: lastUser.content },
    ...(opts.extraUserContent ?? []),
  ];
  const restMessages = opts.messages.slice(0, -1).map((m) => ({
    role: m.role,
    content: m.content,
  }));

  let apiResponse: Response;
  try {
    apiResponse = await fetch(ANTHROPIC_URL, {
      method: "POST",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "Content-Type": "application/json",
        "x-api-key": opts.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: opts.model,
        max_tokens: opts.maxTokens,
        system: comRegrasDeEstilo(opts.system),
        messages: [...restMessages, { role: "user", content: userContent }],
        tools: [opts.tool],
        tool_choice: { type: "tool", name: opts.tool.name },
      }),
    });
  } catch (fetchErr) {
    if (fetchErr instanceof DOMException && fetchErr.name === "TimeoutError") {
      console.error(`Anthropic tool-call timeout after ${timeoutMs}ms`);
      return { ok: false, error: "AI_PROVIDER", status: 504, detail: "timeout" };
    }
    console.error("Anthropic tool-call fetch failed", fetchErr);
    return {
      ok: false,
      error: "AI_PROVIDER",
      detail: fetchErr instanceof Error ? fetchErr.message : String(fetchErr),
    };
  }

  if (!apiResponse.ok) {
    const errText = await apiResponse.text();
    console.error(`Anthropic tool-call non-2xx ${apiResponse.status}`, errText.slice(0, 500));
    return {
      ok: false,
      error: "AI_PROVIDER",
      status: apiResponse.status,
      detail: errText.slice(0, 500),
    };
  }

  const apiJson = await apiResponse.json();
  const toolBlock = (apiJson.content ?? []).find(
    (b: { type: string; name?: string }) =>
      b.type === "tool_use" && b.name === opts.tool.name,
  ) as { input?: unknown } | undefined;

  if (!toolBlock || toolBlock.input === undefined) {
    // Fallback: some models return a text block when tool use fails.
    const textBlock = (apiJson.content ?? []).find(
      (b: { type: string }) => b.type === "text",
    );
    const rawText = (textBlock as { text?: string } | undefined)?.text ?? "";
    return {
      ok: false,
      error: "AI_PARSE",
      detail: "No tool_use block in response",
      rawText: rawText.slice(0, 2000),
    };
  }

  return { ok: true, parsed: semTravessao(toolBlock.input as T), rawInput: toolBlock.input };
}
