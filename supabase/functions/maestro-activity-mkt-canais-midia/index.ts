import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory, fetchWorkspaceMemberIds } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";
import { fetchMetricsContext, METRICS_PROMPT_RULE } from "../_shared/maestro-metrics-context.ts";

// Read env as nullable so a missing secret returns a CORS-wrapped 500 from
// inside the handler instead of crashing Deno at module load (which yields
// a 500 with no Access-Control-Allow-Origin — a browser "CORS error").
const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY");
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-4-canais-midia";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 4;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 2500;

const SYSTEM_PROMPT = "Voce e um head de marketing performance para empresas brasileiras. O empresario vai enviar:\n- empresa\n- publico\n- meta_principal: 'leads' | 'vendas' | 'awareness'\n- orcamento_mensal (numero em BRL)\n- canais_atuais (array de canais ja usados)\n\nEntregue um plano de canais e midia em portugues do Brasil:\n- canais_recomendados: 4-6 canais (Instagram, Google Ads, Meta Ads, LinkedIn Ads, TikTok Ads, Email, WhatsApp, SEO, Parcerias, Offline), cada um com { canal, justificativa especifica (referenciando o publico + meta), prioridade: 'alta'|'media'|'baixa' }\n- alocacao_orcamento: array { canal, percentual (0-100, devem somar 100), valor_sugerido em BRL com base no orcamento_mensal }. Distribua priorizando os canais de alta prioridade. Nao invente canais fora da lista recomendada.\n- quick_wins: 3 acoes concretas para os proximos 7 dias\n- erros_evitar: 3 armadilhas comuns no segmento/meta\n- narrative: 1-2 paragrafos em markdown explicando o porque da estrategia e como validar em 30 dias\n\nTom: direto, numerico, brasileiro. Evite jargao e palavras vagas.\n\nResponda SOMENTE com JSON valido, sem markdown ao redor, no formato EXATO:\n{\n  \"canais_recomendados\": [{ \"canal\": string, \"justificativa\": string, \"prioridade\": \"alta\"|\"media\"|\"baixa\" }],\n  \"alocacao_orcamento\": [{ \"canal\": string, \"percentual\": number, \"valor_sugerido\": number }],\n  \"quick_wins\": [string],\n  \"erros_evitar\": [string],\n  \"narrative\": string\n}";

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
    if (!SUPABASE_URL || !SUPABASE_ANON_KEY) return json({ error: "Supabase env not configured" }, 500);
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
      publico: typeof body.publico === "string" && body.publico.trim() ? body.publico : (profile.publico ?? ""),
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
    if (!String(context.publico ?? "").trim()) {
      missing_prereqs.push({
        field: "publico",
        label: "Público-alvo",
        placeholder: "Ex: Pequenas empresas no setor de tecnologia",
        source: {
          kind: "activity",
          activity_key: "bloco-4-posicionamento",
          label: "Posicionamento",
          path: "/maestro/dia/2/bloco/4",
        },
      });
    }
    if (missing_prereqs.length > 0) {
      return json({
        error: "Para gerar essa estratégia com qualidade, complete os pontos abaixo.",
        missing_prereqs,
      }, 400);
    }

    const userMessage = metricsCtx.hasData
      ? `## Dados informados pelo empresario\n${JSON.stringify(context, null, 2)}\n\n## Metricas reais das plataformas conectadas\n${metricsCtx.text}`
      : JSON.stringify(context, null, 2);
    const systemPrompt = metricsCtx.hasData
      ? `${SYSTEM_PROMPT}\n\n${METRICS_PROMPT_RULE}\n- Na alocacao_orcamento e nos canais_recomendados, parta do que a plataforma mostra que ja funciona (CPL e compras por campanha e por plataforma) antes de sugerir canais novos. Cite os numeros reais na narrative.`
      : SYSTEM_PROMPT;

    // Cap Anthropic call at 50s so we always get ahead of Deno's ~60s function
    // timeout and return a CORS-wrapped 504 instead of being killed silently.
    let apiResponse: Response;
    try {
      apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        signal: AbortSignal.timeout(50_000),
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
    } catch (fetchErr) {
      if (fetchErr instanceof DOMException && fetchErr.name === "TimeoutError") {
        console.error("Anthropic timeout after 50s");
        return json({ error: "A IA demorou demais para responder. Tente novamente em alguns segundos." }, 504);
      }
      console.error("Anthropic fetch failed", fetchErr);
      return json({ error: "AI provider unreachable" }, 502);
    }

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
