import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-8-churn-retencao";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 8;
const MODEL = "claude-haiku-4-5-20251001";

const SYSTEM_PROMPT = `Voce e um consultor senior de retencao e customer success para pequenos e medios empresarios brasileiros.

Voce recebe o churn mensal, retencao mensal e churn anual projetado do aluno (ja calculados), mais o modelo do negocio (saas / consultoria / b2c / outro), a leitura vs benchmark, a tendencia entre safras (cohorts), a causa principal de cancelamento que ele identificou, a acao prioritaria que ele pretende tomar e o impacto financeiro estimado.

Benchmarks de churn anual saudavel: SaaS < 10% / consultoria recorrente < 20% / assinatura B2C < 30%.

Sua tarefa e gerar tres campos:

1) ANALISE_RETENCAO: 1 paragrafo (max 150 palavras) que conecta o numero do churn ao modelo do negocio e ao benchmark, comenta a tendencia de cohorts (especialmente se estiver piorando ou nao medida) e avalia a causa identificada pelo aluno. Use markdown leve.

2) TACTICAS_RECOMENDADAS: lista de 3 a 5 taticas concretas e ESPECIFICAS para o modelo de negocio do aluno. Cada item: frase curta (< 30 palavras), comecando com verbo de acao, focada em uma alavanca real (onboarding, sucesso ativacao, customer health score, save flow, expansao, etc.). Evite generalidades.

3) PROXIMA_METRICA: uma unica frase curta (max 25 palavras) indicando a metrica complementar que o aluno deveria comecar a medir semanalmente para acompanhar o impacto da acao prioritaria. Seja especifico (ex: "Taxa de ativacao no D7" ou "NPS de clientes < 90 dias").

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto extra, no formato EXATO:
{
  "analise_retencao": string,
  "tacticas_recomendadas": string[],
  "proxima_metrica": string
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readNum(v: unknown): number {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return 0;
}

function readStr(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function extractJson(raw: string): string | null {
  let s = raw.trim();
  const fence = s.match(/^```(?:json)?\s*([\s\S]*?)```\s*$/i);
  if (fence) s = fence[1].trim();
  if (s.startsWith("{") && s.endsWith("}")) return s;
  const m = s.match(/\{[\s\S]*\}/);
  return m ? m[0] : null;
}

const VALID_MODELOS = new Set(["saas", "consultoria", "b2c", "outro"]);
const VALID_DIAGS = new Set(["abaixo", "no_limite", "acima"]);
const VALID_TENDS = new Set(["melhorando", "estavel", "piorando", "nao_sei"]);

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

    const modelo = readStr(body?.modelo_negocio);
    const base = readNum(body?.base_ativa_inicio_mes);
    const perdidos = readNum(body?.clientes_perdidos_mes);
    const diag = readStr(body?.diagnostico_vs_benchmark);
    const tend = readStr(body?.tendencia_cohorts);
    const causa = readStr(body?.causa_principal);
    const acao = readStr(body?.acao_prioritaria);
    const impacto = readNum(body?.impacto_ltv_estimado_reais);

    if (!VALID_MODELOS.has(modelo)) return json({ error: "Modelo de negocio invalido" }, 400);
    if (!VALID_DIAGS.has(diag)) return json({ error: "Diagnostico invalido" }, 400);
    if (!VALID_TENDS.has(tend)) return json({ error: "Tendencia invalida" }, 400);
    if (base <= 0) return json({ error: "Base ativa deve ser maior que zero" }, 400);
    if (perdidos < 0) return json({ error: "Clientes perdidos invalido" }, 400);
    if (causa.length < 3) return json({ error: "Informe a causa principal" }, 400);
    if (acao.length < 10) return json({ error: "Descreva a acao prioritaria" }, 400);

    const churnMensal = (perdidos / base) * 100;
    const retencaoMensal = 100 - churnMensal;
    const churnAnualProj = churnMensal * 12;

    const userMessage =
      `Modelo do negocio: ${modelo}\n` +
      `Base ativa no inicio do mes: ${base}\n` +
      `Clientes perdidos no mes: ${perdidos}\n\n` +
      `Indicadores calculados:\n` +
      `- Churn mensal: ${churnMensal.toFixed(2)}%\n` +
      `- Retencao mensal: ${retencaoMensal.toFixed(2)}%\n` +
      `- Churn anual projetado (x12): ${churnAnualProj.toFixed(2)}%\n\n` +
      `Diagnostico que o aluno marcou vs benchmark: ${diag}\n` +
      `Tendencia entre safras (cohorts) nos ultimos 3-6 meses: ${tend}\n` +
      `Causa principal de cancelamento que o aluno identificou: "${causa}"\n` +
      `Acao prioritaria que o aluno pretende tomar: "${acao}"\n` +
      `Impacto estimado no LTV (1pp de churn reduzido): R$ ${impacto.toFixed(2)}\n\n` +
      `Gere analise_retencao + tacticas_recomendadas + proxima_metrica conforme as instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1400,
        system: comRegrasDeEstilo(SYSTEM_PROMPT),
        messages: [{ role: "user", content: userMessage }],
      }),
    });

    if (!apiResponse.ok) {
      const errBody = await apiResponse.text();
      console.error("Anthropic error", apiResponse.status, errBody);
      return json({ error: "AI provider error" }, 502);
    }

    const apiData = await apiResponse.json();
    const rawText: string = apiData?.content?.[0]?.text ?? "";
    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.error("Could not extract JSON. raw=", rawText.slice(0, 2000));
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: { analise_retencao?: string; tacticas_recomendadas?: unknown; proxima_metrica?: string };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e);
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const tacticas = Array.isArray(parsed.tacticas_recomendadas)
      ? parsed.tacticas_recomendadas.filter((s): s is string => typeof s === "string").map((s) => s.trim()).filter(Boolean)
      : [];

    const input = {
      modelo_negocio: modelo,
      base_ativa_inicio_mes: base,
      clientes_perdidos_mes: perdidos,
      diagnostico_vs_benchmark: diag,
      tendencia_cohorts: tend,
      causa_principal: causa,
      acao_prioritaria: acao,
      impacto_ltv_estimado_reais: impacto,
    };

    const output = {
      ...input,
      churn_mensal_pct: churnMensal,
      retencao_mensal_pct: retencaoMensal,
      churn_anual_projetado_pct: churnAnualProj,
      analise_retencao: typeof parsed.analise_retencao === "string" ? parsed.analise_retencao.trim() : "",
      tacticas_recomendadas: tacticas,
      proxima_metrica: typeof parsed.proxima_metrica === "string" ? parsed.proxima_metrica.trim() : "",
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
