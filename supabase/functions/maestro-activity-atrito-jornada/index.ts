import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-2-atrito-jornada";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 2;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2200;

const SYSTEM_PROMPT = "Voce e um consultor senior de marketing analisando a jornada do cliente de uma empresa brasileira. O aluno vai enviar:\n- contexto do negocio\n- uma lista de atritos: cada item tem etapa (atracao / consideracao / decisao / primeira_venda / pos_venda), problema (frase curta) e score de 1 a 5 (1 = nao e problema, 5 = problema grave).\n\nMonte um \"mapa\" ordenado por prioridade (severidade_alta primeiro): para cada atrito, gere:\n- etapa: mesma etapa recebida\n- titulo: re-expressao do problema em 4-6 palavras\n- severidade: \"baixa\" (1-2), \"media\" (3), \"alta\" (4-5)\n- causa_provavel: 1 frase em portugues do Brasil identificando o que provavelmente esta causando (seja especifico ao contexto)\n- acao_recomendada: 1 frase com a acao concreta e de baixo custo para atacar essa causa nos proximos 30 dias\n\n\"gargalo_principal\": copie aqui o atrito com maior severidade + maior impacto (se empate, escolha o da etapa mais proxima de receita \u2014 decisao ou primeira_venda).\n\n\"narrative\": 2 paragrafos curtos em markdown ligando os atritos \u2014 padroes que se repetem ao longo da jornada, e o que isso diz sobre a maturidade do funil.\n\nResponda SOMENTE com JSON valido, no formato EXATO:\n{\n  \"mapa\": [{\"etapa\": string, \"titulo\": string, \"severidade\": \"baixa\" | \"media\" | \"alta\", \"causa_provavel\": string, \"acao_recomendada\": string}],\n  \"gargalo_principal\": {\"etapa\": string, \"titulo\": string, \"severidade\": \"baixa\" | \"media\" | \"alta\", \"causa_provavel\": string, \"acao_recomendada\": string},\n  \"narrative\": string\n}";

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
