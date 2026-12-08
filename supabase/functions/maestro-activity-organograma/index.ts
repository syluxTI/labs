import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "vendas-bloco-1-organograma";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 1;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 1800;

const SYSTEM_PROMPT = "Voce e um consultor senior de vendas estruturando o time comercial de empresas brasileiras.\n\nO aluno vai enviar uma lista de cargos com os nomes das pessoas responsaveis (ou vazio se nao existe ninguem). Tambem pode enviar um campo \"notes\" com contexto extra.\n\nPara cada cargo, devolva um node em \"chart\" com:\n- role: o cargo\n- name: o nome informado (ou null se vazio)\n- status: \"filled\" se tem nome proprio; \"gap\" se esta vazio; \"shared\" se o mesmo nome aparece em outros cargos (cumulo de funcoes)\n- note: 1 frase em portugues do Brasil dizendo o que esse cargo ocupa no time comercial ou o impacto de nao existir\n\nEm \"gaps\", liste os cargos em status \"gap\" com 1 frase cada explicando o risco imediato. Em \"shared_load\", liste as pessoas que cumulam >= 2 cargos com 1 frase cada sobre o que isso ameaca.\n\n\"recomendacao\" = 2-3 paragrafos curtos em markdown com a leitura geral: qual cargo contratar primeiro, qual pode ser terceirizado, qual o risco operacional principal.\n\nResponda SOMENTE com JSON valido, no formato EXATO:\n{\n  \"chart\": [{\"role\": string, \"name\": string | null, \"status\": \"filled\" | \"gap\" | \"shared\", \"note\": string}],\n  \"gaps\": [string],\n  \"shared_load\": [string],\n  \"recomendacao\": string\n}";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function extractJson(raw: string): string | null {
  let s = raw.trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)```\s*$/i);
  if (fence) s = fence[1].trim();
  if (s.startsWith("{") && s.endsWith("}")) return s;
  const m = s.match(/\{[\s\S]*\}/);
  return m ? m[0] : null;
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
    const userMessage = JSON.stringify({roles: body?.roles ?? [], notes: body?.notes ?? ""}, null, 2);

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!apiResponse.ok) {
      const err = await apiResponse.text();
      console.error("Anthropic error", apiResponse.status, err);
      return json({ error: "AI provider error" }, 502);
    }

    const apiData = await apiResponse.json();
    const rawText: string = apiData?.content?.[0]?.text ?? "";
    const jsonStr = extractJson(rawText);
    if (!jsonStr) return json({ error: "Could not parse AI response" }, 502);
    let parsed: unknown;
    try { parsed = JSON.parse(jsonStr); } catch { return json({ error: "Invalid AI JSON" }, 502); }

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
