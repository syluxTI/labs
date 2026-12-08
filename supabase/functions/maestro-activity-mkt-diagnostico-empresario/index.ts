import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { exigeJwtDoProjeto } from "../_shared/exige-jwt-do-projeto.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-1-diagnostico-empresario";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 1;
const MODEL = "claude-haiku-4-5-20251001";

const QUESTIONS = [
  "Consegue explicar em 1 frase o posicionamento do seu negócio?",
  "Sabe quantos leads entram/mês e qual a taxa de conversão?",
  "Acompanha resultados com frequência definida (semanal ou mensal)?",
  'Marketing e vendas têm clareza sobre o que é "lead qualificado"?',
  "Sabe qual canal gera o melhor retorno hoje?",
  "Existe plano de marketing documentado com metas e ações?",
];

const SYSTEM_PROMPT = `Voce e um consultor senior de marketing para pequenos empresarios brasileiros.

O aluno respondeu 6 perguntas Sim/Nao sobre o papel dele no marketing. Voce vai receber as respostas e o score final (0 a 6), e precisa gerar:

1) URGENT_POINTS: array com EXATAMENTE 2 strings. Escolha as 2 perguntas respondidas "Nao" que trazem maior risco para o negocio no curto prazo. Cada string deve ser uma acao objetiva (imperativa, comecando com verbo), nao uma lamentacao. Max 120 chars cada. Se o aluno respondeu tudo "Sim", foque nos pontos de maior alavancagem para escalar.

2) RECOMMENDATION: UM paragrafo curto em markdown (max 120 palavras) com a leitura mais importante do cenario. Pode usar **negrito** em 1-2 trechos. Nao repita os urgent_points literalmente. Nao use listas, apenas paragrafo corrido.

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto extra:
{
  "urgent_points": [string, string],
  "recommendation": string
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

function classify(score: number): { tier: "fundacao" | "gaps_criticos" | "otimizacao"; tier_label: string } {
  if (score <= 2) return { tier: "fundacao", tier_label: "Fundação — ainda falta estruturar o básico" };
  if (score <= 4) return { tier: "gaps_criticos", tier_label: "Gaps críticos — alguns pilares faltando" };
  return { tier: "otimizacao", tier_label: "Otimização — base sólida, refinar alavancas" };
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
    const answers = Array.isArray(body?.answers) ? body.answers : null;
    if (!answers || answers.length !== 6 || !answers.every((a: unknown) => typeof a === "boolean")) {
      return json({ error: "answers must be an array of 6 booleans" }, 400);
    }
    const boolAnswers = answers as boolean[];

    const score = boolAnswers.filter(Boolean).length;
    const { tier, tier_label } = classify(score);

    const userMessage =
      `Respostas do aluno:\n` +
      QUESTIONS.map((q, i) => `${i + 1}. ${q} — ${boolAnswers[i] ? "Sim" : "Nao"}`).join("\n") +
      `\n\nScore final: ${score}/6 (${tier_label}).\n\n` +
      `Gere urgent_points (2 itens) e recommendation conforme instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 800,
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

    let parsed: { urgent_points?: unknown; recommendation?: unknown };
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const urgent_points = Array.isArray(parsed.urgent_points)
      ? parsed.urgent_points.filter((p: unknown): p is string => typeof p === "string").slice(0, 2)
      : [];

    const output = {
      score,
      tier,
      tier_label,
      urgent_points,
      recommendation: typeof parsed.recommendation === "string" ? parsed.recommendation.trim() : "",
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { answers: boolAnswers },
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
