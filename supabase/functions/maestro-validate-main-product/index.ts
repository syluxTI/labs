// Lightweight AI validator for the "Qual é seu principal produto?" field on
// the Maestro enrollment form and the editar-dados profile form. The Zod
// schema already enforces a 5-character minimum; this catches gibberish,
// placeholders ("teste", "asdf"), and overly-vague single-word answers
// ("vendas", "consultoria") that pass the length check but offer no real
// product description.
//
// Fail-open: if Claude/network errors, we return valid=true so a transient
// outage never blocks a save.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const MODEL = "claude-haiku-4-5-20251001";

const SYSTEM_PROMPT = `Voce avalia se o texto digitado no campo "Qual e seu principal produto?" descreve de fato um produto ou servico real de uma empresa brasileira.

Aceite (valid=true) qualquer descricao razoavel de produto ou servico, mesmo curta:
- "Roupas femininas plus size"
- "Consultoria de TI para empresas"
- "Hamburgueres artesanais"
- "Software de gestao financeira"
- "Aulas de yoga online"

Rejeite (valid=false) somente quando esta CLARAMENTE errado:
- Lixo / aleatorio: "asdf", "tttt", "abc123", "lorem ipsum"
- Placeholder: "teste", "test", "x"
- Palavra unica generica sem contexto: "vendas", "produto", "servico", "consultoria" (sozinho)
- Frase sem sentido como produto: "comer pizza", "matar cliente", "ganhar dinheiro"
- Texto que e um pedido/duvida e nao um produto: "Como fazer X?", "Preciso de ajuda"

Em caso de duvida (parece curto/vago mas plausivel), aceite. Sempre responda em portugues brasileiro.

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
    const value = String(body?.value ?? "").trim().slice(0, 500);

    if (!value) return json({ valid: false, reason: "Campo vazio." });
    if (value.length < 5) {
      return json({ valid: false, reason: "Muito curto — descreva seu produto." });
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
    console.error("validate-main-product unhandled", e);
    return json({ valid: true, reason: "" });
  }
});
