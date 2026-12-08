import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "ia-bloco-7-maturidade-ia";
const ACTIVITY_DAY = 5;
const ACTIVITY_BLOCO_ID = 7;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 1600;

const SYSTEM_PROMPT = "Voce e um consultor de transformacao digital avaliando maturidade em IA de uma empresa brasileira. O aluno envia 8 booleans (time_usa_ia_semanalmente, biblioteca_prompts, ia_marketing, ia_vendas, automacao_ativa, crm_conversa_ia, dono_centraliza, ha_indicadores).\n\nCalcule score = soma de booleans true (0..8). Observacao: \"dono_centraliza\" e NEGATIVO \u2014 se true, subtraia 1 da soma das outras 7 (minimo 0).\n\nClassifique nivel:\n- 0: nivel 0 \"Iniciante\" \u2014 IA curiosidade, nao operacao\n- 1-2: nivel 1 \"Em transicao\" \u2014 uso isolado, sem metodo\n- 3-4: nivel 2 \"Operando\" \u2014 IA gera resultado real em 1 ou 2 areas\n- 5-6: nivel 3 \"Escalando\" \u2014 IA cruza areas com governanca\n- 7: nivel 4 \"Maduro\" \u2014 IA e parte do sistema operacional da empresa\n\nDevolva em portugues do Brasil:\n- nivel: 0, 1, 2, 3 ou 4\n- nivel_label: nome do nivel\n- score: numero final\n- descricao: 1 paragrafo explicando o que esse nivel significa na pratica\n- proximo_passo: UMA acao especifica para avancar ao proximo nivel (baseada nas respostas)\n- narrative: 2 paragrafos em markdown com leitura holistica e recomendacoes para os 90 dias\n\nResponda SOMENTE com JSON valido:\n{\n  \"nivel\": 0 | 1 | 2 | 3 | 4,\n  \"nivel_label\": string,\n  \"score\": number,\n  \"descricao\": string,\n  \"proximo_passo\": string,\n  \"narrative\": string\n}";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    if (!ANTHROPIC_API_KEY) return json({ error: "ANTHROPIC_API_KEY not configured" }, 500);
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);
    const token = authHeader.replace("Bearer ", "");
    const anonClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data: { user }, error: authError } = await anonClient.auth.getUser(token);
    if (authError || !user) return json({ error: "Unauthorized" }, 401);
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authHeader } },
      db: { schema: "maestro" },
    });

    const body = await req.json().catch(() => ({}));
    const scope = readScopeFromBody(body);
    const userMessage = JSON.stringify(body, null, 2);

    const result = await callAnthropicJson<unknown>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: MAX_TOKENS,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: userMessage }],
    });
    if (!result.ok) {
      return json({ error: result.error === "AI_PROVIDER" ? "AI provider error" : "Invalid AI JSON" }, 502);
    }
    const parsed = result.parsed;

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: body,
        output: parsed,
        model: MODEL,
      })
      .select()
      .single();
    if (insertError) { console.error("insert", insertError); return json({ error: "Failed to save" }, 500); }
    return json({ submission: row });
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
