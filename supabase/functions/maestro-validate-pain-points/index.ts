// AI quality check on the "Principais dores do negócio hoje?" textarea —
// mirror of maestro-validate-main-product, scoped to business pain points.
// The Zod schema enforces a 5-character minimum; this catches gibberish,
// placeholders ("teste", "asdf"), single-word answers ("dinheiro", "vendas"),
// and "no pain" deflections that pass the length check but offer no real
// description.
//
// Fail-open: if Claude/network errors, return valid=true so a transient
// outage never blocks a save.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const MODEL = "claude-haiku-4-5-20251001";

const SYSTEM_PROMPT = `Voce avalia se o texto digitado no campo "Principais dores do negocio hoje?" descreve de fato problemas/desafios reais que uma empresa brasileira enfrenta.

Aceite (valid=true) qualquer descricao razoavel de dor de negocio, mesmo curta:
- "Falta de organizacao no time comercial — perdemos leads sem follow-up"
- "Margem apertada por causa do custo de aquisicao"
- "Cliente entra na operacao e nao sabe o proximo passo"
- "Time de vendas nao bate meta ha 3 meses"
- "Atendimento demorado no whatsapp afasta cliente"
- "Dificuldade em precificar servico"

Rejeite (valid=false) somente quando esta CLARAMENTE errado:
- Lixo / aleatorio: "asdf", "tttt", "abc123", "lorem ipsum"
- Placeholder: "teste", "test", "x"
- Negacao de problema: "tudo bem", "nao tenho dor", "esta tudo otimo"
- Palavra unica generica sem contexto: "dinheiro", "vendas", "tempo", "gente"
- Texto que e um objetivo, nao uma dor: "quero crescer", "quero vender mais"
- Texto que e uma pergunta, nao uma dor: "como vender mais?", "o que fazer?"

Em caso de duvida (parece curto ou vago mas plausivel como dor), aceite. Sempre responda em portugues brasileiro.

Devolva JSON com:
{
  "valid": boolean,
  "reason": "Mensagem curta para o usuario (max 100 chars). Se valid=false, explique brevemente o problema e oriente."
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (!ANTHROPIC_API_KEY) {
    // Fail-open when no key is configured (local dev without Anthropic).
    return json({ valid: true, reason: "" });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const value = String(body?.value ?? "").trim().slice(0, 4000);

    if (!value) return json({ valid: false, reason: "Campo vazio." });
    if (value.length < 5) {
      return json({ valid: false, reason: "Muito curto — descreva sua dor." });
    }

    const result = await callAnthropicJson<{ valid: boolean; reason: string }>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: 200,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: `Texto digitado: "${value}"` }],
      timeoutMs: 12000,
    });

    if (!result.ok) {
      // Fail-open on AI errors — don't block saves due to provider hiccups.
      return json({ valid: true, reason: "" });
    }

    return json({
      valid: result.parsed.valid !== false,
      reason: typeof result.parsed.reason === "string"
        ? result.parsed.reason.slice(0, 200)
        : "",
    });
  } catch (e) {
    console.error("validate-pain-points unhandled", e);
    return json({ valid: true, reason: "" });
  }
});
