import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "vendas-bloco-9-playbook-diagnostico";
const ACTIVITY_DAY = 4;
const ACTIVITY_BLOCO_ID = 9;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2000;

const SYSTEM_PROMPT = "Voce e um consultor de operacoes comerciais. O aluno vai enviar uma lista de itens de playbook, cada um com status \"existe\", \"parcial\" ou \"nao_existe\", mais observacoes.\n\nCalcule score de completude (0..100): cada \"existe\" vale 100/N pontos, cada \"parcial\" vale 50/N, cada \"nao_existe\" vale 0. Arredonde para inteiro.\n\nClassifique nivel: 0-25 inexistente; 26-55 rascunho; 56-80 funcional; 81-100 vivo.\n\n\"gaps_criticos\": liste 3 a 5 secoes em \"nao_existe\" (prioridade) e \"parcial\" (se faltam as mais estruturantes). Para cada: o NOME DA SECAO apenas, nao frase.\n\n\"proximos_passos\": 3 a 5 acoes concretas e ordenadas (primeira = mais urgente) para transformar esses gaps em secoes \"existe\" nos proximos 30-60 dias. Cada item em 1 frase clara.\n\n\"narrative\": 2-3 paragrafos curtos em markdown com a leitura geral \u2014 o que o estado atual do playbook diz sobre a maturidade do time e o risco para escalar a operacao.\n\nResponda SOMENTE com JSON valido, no formato EXATO:\n{\n  \"score\": number,\n  \"nivel\": \"inexistente\" | \"rascunho\" | \"funcional\" | \"vivo\",\n  \"nivel_label\": string,\n  \"gaps_criticos\": [string],\n  \"proximos_passos\": [string],\n  \"narrative\": string\n}";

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
    const userMessage = JSON.stringify(body, null, 2);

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
