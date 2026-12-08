import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "ia-bloco-5-raio-x-pipeline";
const ACTIVITY_DAY = 5;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2000;

const SYSTEM_PROMPT = "Voce e um consultor comercial analisando o pipeline CRM de uma empresa brasileira. O aluno vai enviar: leads por etapa (novo_lead, contato_feito, proposta_enviada, negociacao, fechamento), quantos estao parados ha mais de 7 dias, ticket medio, taxa de fechamento atual (%), CRM atual.\n\nCalcule e devolva em portugues do Brasil:\n- leads_em_risco: numero inteiro \u2014 quantos leads estao em risco de esfriamento (baseado nos parados_7_dias + heuristica de estagios lentos)\n- receita_potencial_travada: ESTIMATIVA em reais (ex: \"R$ 94.000\") \u2014 leads_em_risco * ticket_medio * taxa_fechamento (arredonde para numero redondo e formatado com R$)\n- etapa_maior_vazamento: a transicao com maior perda (ex: \"Proposta enviada -> Negociacao\") \u2014 deduza analisando a queda entre etapas\n- acao_automatica_recomendada: UMA automacao concreta para implementar essa semana (ex: \"sequencia de follow-up D+1 / D+3 / D+5 para leads em Proposta sem retorno\")\n- alerta_gestao: frase direta sobre o que o CRM atual ESTA falhando em fazer (registrar vs. gerar decisoes)\n- narrative: 2 paragrafos em markdown explicando a leitura e sugerindo a proxima evolucao do pipeline\n\nResponda SOMENTE com JSON valido:\n{\n  \"leads_em_risco\": number,\n  \"receita_potencial_travada\": string,\n  \"etapa_maior_vazamento\": string,\n  \"acao_automatica_recomendada\": string,\n  \"alerta_gestao\": string,\n  \"narrative\": string\n}";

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
