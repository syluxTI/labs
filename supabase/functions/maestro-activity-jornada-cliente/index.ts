import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { exigeJwtDoProjeto } from "../_shared/exige-jwt-do-projeto.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-6-jornada-cliente";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 6;
const MODEL = "claude-haiku-4-5-20251001";

type Stage = "descoberta" | "primeiro_contato" | "durante_compra" | "entrega" | "pos_venda";
const STAGES: Stage[] = ["descoberta", "primeiro_contato", "durante_compra", "entrega", "pos_venda"];

const STAGE_LABEL: Record<Stage, string> = {
  descoberta: "Descoberta",
  primeiro_contato: "Primeiro contato",
  durante_compra: "Durante a compra",
  entrega: "Entrega",
  pos_venda: "Pós-venda",
};

const SYSTEM_PROMPT = `Voce e um consultor senior de branding e experiencia do cliente para empresas brasileiras.

O aluno avaliou de 1 a 5 cada etapa da Jornada do Cliente. Voce vai receber as medias por etapa + etapa mais fraca identificada. Sua tarefa:

1) NARRATIVE: 1-2 paragrafos curtos (max 180 palavras total) em markdown interpretando o resultado. Foque no gap entre as etapas fortes e a mais fraca. Pode usar **negrito** em 1-2 trechos.

2) RECOMMENDATIONS: array com 3 a 5 strings, ordenadas por prioridade. A PRIMEIRA deve atacar a etapa mais fraca. Cada uma e uma acao objetiva, comecando com verbo imperativo. Max 180 chars cada. Sem numeracao (o front renderiza em lista).

Responda SOMENTE com JSON valido, sem cercas nem texto extra:
{
  "narrative": string,
  "recommendations": [string, ...]
}`;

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

function verdictFor(avg: number): "critico" | "atencao" | "saudavel" {
  if (avg < 3) return "critico";
  if (avg < 4) return "atencao";
  return "saudavel";
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  // Segunda camada do verify_jwt do gateway: sem ele (auto-hospedado), a função se protege sozinha.
  const jwt = await exigeJwtDoProjeto(req);
  if (!jwt.ok) return jwt.resposta;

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
    const stagesIn = Array.isArray(body?.stages) ? body.stages : null;
    if (!stagesIn) return json({ error: "stages required" }, 400);

    const byKey = new Map<Stage, number[]>();
    for (const s of stagesIn) {
      if (!s || typeof s !== "object") continue;
      const stage = s.stage as Stage;
      if (!STAGES.includes(stage)) continue;
      const ans = Array.isArray(s.answers)
        ? s.answers.filter((n: unknown): n is number => typeof n === "number" && n >= 1 && n <= 5)
        : [];
      if (ans.length > 0) byKey.set(stage, ans);
    }

    if (byKey.size !== STAGES.length) {
      return json({ error: "all 5 stages must have answers" }, 400);
    }

    const stage_results = STAGES.map((stage) => {
      const answers = byKey.get(stage)!;
      const average = answers.reduce((n, v) => n + v, 0) / answers.length;
      return { stage, average, verdict: verdictFor(average) };
    });

    const overall_average = stage_results.reduce((n, r) => n + r.average, 0) / stage_results.length;
    const weakest = stage_results.reduce((a, b) => (a.average <= b.average ? a : b));
    const weakest_stage = weakest.stage;

    const userMessage =
      `Medias por etapa da jornada (1-5):\n` +
      stage_results
        .map((r) => `- ${STAGE_LABEL[r.stage]}: ${r.average.toFixed(1)} (${r.verdict})`)
        .join("\n") +
      `\n\nMedia geral: ${overall_average.toFixed(2)}\n` +
      `Etapa mais fraca: ${STAGE_LABEL[weakest_stage]}\n\n` +
      `Gere narrative + recommendations conforme instrucoes. Comece as recomendacoes pela etapa mais fraca.`;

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
    if (!jsonStr) return json({ error: "Could not parse AI response" }, 502);

    let parsed: { narrative?: unknown; recommendations?: unknown };
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const recommendations = Array.isArray(parsed.recommendations)
      ? parsed.recommendations.filter((r: unknown): r is string => typeof r === "string").slice(0, 5)
      : [];

    const output = {
      overall_average,
      stage_results,
      weakest_stage,
      narrative: typeof parsed.narrative === "string" ? parsed.narrative.trim() : "",
      recommendations,
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { stages: stagesIn },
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
