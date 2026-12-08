import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { fetchProfileFromHistory, parseTicketMedio } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-9-impacto-branding";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 9;
const MODEL = "claude-haiku-4-5-20251001";

const SYSTEM_PROMPT = `Voce e um consultor senior que combina branding e financas.

Voce vai receber metricas atuais do negocio de um empresario brasileiro (nicho, CAC, ticket medio, conversao, ciclo, indicacao, LTV, novos clientes/mes). Sua tarefa:

1) IDEAL: para cada metrica, sugira um valor realisticamente alcançavel em 6 meses de investimento em branding para o nicho dele. Seja conservador mas ambicioso. Inclua uma justificativa curta (max 50 palavras) explicando porque esses numeros fazem sentido para o nicho.

2) RECOMENDACOES: 3 a 5 acoes de branding ORDENADAS por maior retorno, cada uma com max 22 palavras. Acoes concretas (ex: "Publicar 3 cases com metricas reais no Instagram", nao "Fortalecer marca").

3) NARRATIVE: 1 paragrafo (max 110 palavras) em portugues do Brasil, markdown leve (**negrito**), conectando numeros com branding: qual metrica e o gargalo, qual acao tem impacto maior, qual composicao 6-12 meses tem o maior efeito financeiro.

Responda SOMENTE com JSON valido, sem cercas, sem texto extra, no formato EXATO:
{
  "ideal": {
    "cac": number,
    "ticket_medio": number,
    "conversao_percent": number,
    "ciclo_venda_dias": number,
    "indicacao_percent": number,
    "ltv_12m": number,
    "justificativa": string
  },
  "recomendacoes": [string],
  "narrative": string
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}


function num(v: unknown, min = 0): number | null {
  const n = Number(v);
  if (!Number.isFinite(n) || n < min) return null;
  return n;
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
    const profile = await fetchProfileFromHistory(userClient, user.id);
    const bodyNicho = typeof body?.nicho === "string" ? body.nicho.trim() : "";
    const nicho = bodyNicho || profile.nicho || "";
    if (!nicho) return json({ error: "nicho obrigatorio" }, 400);

    // ticket_medio can also come from profile as a string like "R$ 4.800"
    const bodyTicket = num(body?.ticket_medio);
    const ticket_medio = bodyTicket ?? parseTicketMedio(profile.ticket_medio);
    if (ticket_medio === null) return json({ error: "ticket_medio invalid" }, 400);

    const metrics = {
      cac: num(body?.cac),
      ticket_medio,
      conversao_percent: num(body?.conversao_percent),
      ciclo_venda_dias: num(body?.ciclo_venda_dias),
      indicacao_percent: num(body?.indicacao_percent),
      ltv_12m: num(body?.ltv_12m),
      novos_clientes_mes: num(body?.novos_clientes_mes, 1),
    };
    for (const [k, v] of Object.entries(metrics)) {
      if (v === null) return json({ error: `${k} invalid` }, 400);
    }
    const input = { nicho, ...metrics } as Record<string, number | string>;

    const prompt = `NICHO: ${nicho}\n\nMETRICAS ATUAIS:\n- CAC: R$ ${metrics.cac}\n- Ticket medio: R$ ${metrics.ticket_medio}\n- Conversao: ${metrics.conversao_percent}%\n- Ciclo: ${metrics.ciclo_venda_dias} dias\n- Indicacao: ${metrics.indicacao_percent}%\n- LTV 12m: R$ ${metrics.ltv_12m}\n- Novos clientes/mes: ${metrics.novos_clientes_mes}\n\nGere ideal + recomendacoes + narrative.`;

    const result = await callAnthropicJson<{
      ideal: { cac: number; ticket_medio: number; conversao_percent: number; ciclo_venda_dias: number; indicacao_percent: number; ltv_12m: number; justificativa: string };
      recomendacoes: string[];
      narrative: string;
    }>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: 1800,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: prompt }],
    });
    if (!result.ok) {
      return json({ error: result.error === "AI_PROVIDER" ? "AI provider error" : "Invalid AI JSON" }, 502);
    }
    const parsed = result.parsed;

    const ideal = {
      cac: Number(parsed.ideal?.cac) || metrics.cac!,
      ticket_medio: Number(parsed.ideal?.ticket_medio) || metrics.ticket_medio!,
      conversao_percent: Number(parsed.ideal?.conversao_percent) || metrics.conversao_percent!,
      ciclo_venda_dias: Number(parsed.ideal?.ciclo_venda_dias) || metrics.ciclo_venda_dias!,
      indicacao_percent: Number(parsed.ideal?.indicacao_percent) || metrics.indicacao_percent!,
      ltv_12m: Number(parsed.ideal?.ltv_12m) || metrics.ltv_12m!,
      justificativa: typeof parsed.ideal?.justificativa === "string" ? parsed.ideal.justificativa.trim() : "",
    };

    const faturamento_mensal_atual = Math.round((metrics.novos_clientes_mes! * metrics.ticket_medio!) * 100) / 100;
    const faturamento_mensal_ideal = Math.round((metrics.novos_clientes_mes! * ideal.ticket_medio) * 100) / 100;
    const impacto_anual = Math.round((faturamento_mensal_ideal - faturamento_mensal_atual) * 12 * 100) / 100;

    const output = {
      ideal,
      faturamento_mensal_atual,
      faturamento_mensal_ideal,
      impacto_anual,
      recomendacoes: Array.isArray(parsed.recomendacoes) ? parsed.recomendacoes.map((r) => typeof r === "string" ? r.trim() : "").filter(Boolean).slice(0, 6) : [],
      narrative: typeof parsed.narrative === "string" ? parsed.narrative.trim() : "",
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input,
        output,
        model: MODEL,
      })
      .select()
      .single();
    if (insertError) {
      console.error("insert error", insertError);
      return json({ error: "Failed to save submission" }, 500);
    }
    return json({ submission: row });
  } catch (err) {
    console.error("Unhandled", err);
    return json({ error: "Internal server error" }, 500);
  }
});
