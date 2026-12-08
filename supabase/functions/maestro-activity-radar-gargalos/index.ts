import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "ia-bloco-2-radar-gargalos";
const ACTIVITY_DAY = 5;
const ACTIVITY_BLOCO_ID = 2;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2500;

const SYSTEM_PROMPT = "Voce e um consultor operacional analisando gargalos de uma empresa brasileira. O aluno vai enviar um contexto curto + uma lista de gargalos (10 itens) cada um com: label, ativo (boolean \u2014 se o gargalo existe hoje), impacto 1-5, frequencia 1-5, dificuldade_de_resolver 1-5. Gargalos com ativo=false devem ser IGNORADOS.\n\nPara os gargalos ativos, calcule uma pontuacao composta (impacto * frequencia * (6 - dificuldade)) para priorizar \u2014 gargalos faceis de resolver com alto impacto/frequencia recebem prioridade maior.\n\nDevolva em portugues do Brasil:\n- gargalo_principal: o nome do gargalo com maior pontuacao composta\n- custo_oculto_mensal: ESTIMATIVA monetaria do que esse gargalo custa por mes (use contexto + numeros tipicos para empresas; seja concreto: \"R$ 18.400\"). Explique brevemente na narrative como chegou nesse numero.\n- horas_desperdicadas_mes: estimativa de horas/mes perdidas por causa do gargalo (inteiro)\n- oportunidade_ganho_rapido: 1 frase com a acao que pode trazer retorno em menos de 14 dias\n- plano_acao: 3 buckets \u2014 resolver_agora (2-3 itens acionaveis esta semana), resolver_30_dias (2-3 itens para 30 dias), delegar_depois (1-2 itens que podem esperar ou ser terceirizados)\n- narrative: 2-3 paragrafos em markdown com a leitura geral + explicacao do calculo do custo oculto\n\nResponda SOMENTE com JSON valido:\n{\n  \"gargalo_principal\": string,\n  \"custo_oculto_mensal\": string,\n  \"horas_desperdicadas_mes\": number,\n  \"oportunidade_ganho_rapido\": string,\n  \"plano_acao\": {\"resolver_agora\": [string], \"resolver_30_dias\": [string], \"delegar_depois\": [string]},\n  \"narrative\": string\n}";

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
