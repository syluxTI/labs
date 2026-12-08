// AI quality check on the "O que voce espera do Maestro?" textarea do
// onboarding — mirror of maestro-validate-pain-points, scoped to program
// expectations. Catches gibberish, placeholders ("teste", "asdf") and
// non-answers that pass the length check but offer no real expectation.
//
// Fail-open: if Claude/network errors, return valid=true so a transient
// outage never blocks the onboarding.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");
const MODEL = "claude-haiku-4-5-20251001";

const SYSTEM_PROMPT = `Voce avalia se o texto digitado no campo "O que voce espera do Maestro?" (programa de mentoria de marketing/vendas para empresarios brasileiros) descreve uma expectativa real do usuario com o programa.

Aceite (valid=true) qualquer expectativa razoavel, mesmo curta:
- "Estruturar meu marketing e parar de depender de indicacao"
- "Aprender a vender pelo Instagram"
- "Ter previsibilidade de receita"
- "Montar um processo comercial que funcione sem mim"
- "Clareza sobre onde investir em marketing"

Rejeite (valid=false) somente quando esta CLARAMENTE errado:
- Lixo / aleatorio: "asdf", "tttt", "abc123", "lorem ipsum"
- Placeholder: "teste", "test", "x", "nada"
- Deboche / off-topic sem relacao com negocio: "ganhar na loteria", "nao sei"
- Palavra unica generica sem contexto: "dinheiro", "vendas", "sucesso"

Em caso de duvida (parece curto ou vago mas plausivel como expectativa), aceite. Sempre responda em portugues brasileiro.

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
      return json({ valid: false, reason: "Muito curto — descreva sua expectativa." });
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
    console.error("validate-expectations unhandled", e);
    return json({ valid: true, reason: "" });
  }
});
