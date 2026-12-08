import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory, fetchWorkspaceMemberIds } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";
import { fetchMetricsContext, METRICS_PROMPT_RULE } from "../_shared/maestro-metrics-context.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-7-dashboard";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 7;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2800;

const SYSTEM_PROMPT = "Voce e um analista senior de marketing digital para empresas brasileiras. O empresario vai enviar os numeros do dashboard dele:\n- empresa\n- leads_ultimos_30_dias (number)\n- custo_total (number em BRL)\n- conversao_lead_venda (percentual 0-100)\n- ticket_medio (number em BRL)\n- principais_canais (string)\n- principal_gargalo_percebido (string)\n\nDevolva um diagnostico + 3-5 ajustes para os proximos 7 dias:\n- diagnostico: 2-3 paragrafos em markdown avaliando o funil (volume, custo, conversao, receita estimada). Seja numerico.\n- cpl_atual: number (custo_total / leads_ultimos_30_dias)\n- cpl_benchmark: 1 string com faixa saudavel para o segmento/canal (ex: \"CPL saudavel para servicos B2B no Brasil: R$ 40-100\")\n- ctr_estimado: 'saudavel' | 'atencao' | 'critico' (com base na conversao_lead_venda: >20% saudavel, 8-20% atencao, <8% critico)\n- gargalo_confirmado: 1 string referenciando numeros reais que confirmam (ou desmentem) o gargalo percebido\n- ajustes_7_dias: 3-5 itens { acao (concreta), impacto_esperado (em numeros quando possivel), quem_executa, esforco: 'baixo'|'medio'|'alto' }\n- kpis_semana: 4-5 KPIs prioritarios para a proxima semana\n- alerta_critico: null OU 1 string curta se houver risco urgente (caixa queimando, CPL explodindo, etc)\n\nTom: direto, numerico, brasileiro. Prefira numeros ao inves de palavras vagas.\n\nResponda SOMENTE com JSON valido, sem markdown ao redor, no formato EXATO:\n{\n  \"diagnostico\": string,\n  \"cpl_atual\": number,\n  \"cpl_benchmark\": string,\n  \"ctr_estimado\": \"saudavel\"|\"atencao\"|\"critico\",\n  \"gargalo_confirmado\": string,\n  \"ajustes_7_dias\": [{ \"acao\": string, \"impacto_esperado\": string, \"quem_executa\": string, \"esforco\": \"baixo\"|\"medio\"|\"alto\" }],\n  \"kpis_semana\": [string],\n  \"alerta_critico\": string | null\n}";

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
    const workspaceIds = await fetchWorkspaceMemberIds(userClient, user.id);
    const [profile, metricsCtx] = await Promise.all([
      fetchProfileFromHistory(userClient, user.id),
      fetchMetricsContext(userClient, workspaceIds, scope.company_id ?? null),
    ]);
    const context = {
      ...body,
      empresa: typeof body.empresa === "string" && body.empresa.trim() ? body.empresa : (profile.empresa ?? ""),
      ticket_medio: typeof body.ticket_medio === "number" && body.ticket_medio > 0 ? body.ticket_medio : (profile.ticket_medio ? Number(profile.ticket_medio.replace(/[^0-9.,]/g, "").replace(",", ".")) || 0 : 0),
    };

    const missing_prereqs: Array<Record<string, unknown>> = [];
    if (!String(context.empresa ?? "").trim()) {
      missing_prereqs.push({
        field: "empresa",
        label: "Nome da empresa",
        placeholder: "Ex: Acme Ltda",
        source: { kind: "profile" },
      });
    }
    if (!(typeof context.ticket_medio === "number") || context.ticket_medio <= 0) {
      missing_prereqs.push({
        field: "ticket_medio",
        label: "Ticket médio (R$)",
        placeholder: "Ex: 4800",
        source: { kind: "profile" },
      });
    }
    if (missing_prereqs.length > 0) {
      return json({
        error: "Para montar o dashboard, complete os pontos abaixo.",
        missing_prereqs,
      }, 400);
    }

    const userMessage = metricsCtx.hasData
      ? `## Numeros declarados pelo empresario\n${JSON.stringify(context, null, 2)}\n\n## Metricas reais das plataformas conectadas\n${metricsCtx.text}`
      : JSON.stringify(context, null, 2);
    const systemPrompt = metricsCtx.hasData
      ? `${SYSTEM_PROMPT}\n\n${METRICS_PROMPT_RULE}\n- No diagnostico, compare explicitamente leads e custo declarados com os da plataforma e calcule cpl_atual com o custo e os leads REAIS quando a plataforma cobrir o periodo. Em gargalo_confirmado, use os numeros reais.`
      : SYSTEM_PROMPT;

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
        system: comRegrasDeEstilo(systemPrompt),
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
