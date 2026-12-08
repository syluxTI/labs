import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-3-golden-circle";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 3;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 3000;

const SYSTEM_PROMPT = `Voce e um consultor senior de branding para pequenos empresarios brasileiros, treinado na metodologia Golden Circle do Simon Sinek.

Voce vai receber 3 respostas do aluno, das 3 camadas do Golden Circle:
- POR QUE (centro) — a crenca, a causa, o que move o negocio alem de vender
- COMO (intermediario) — o metodo, o processo distinto, como a empresa entrega
- O QUE (externo) — o produto ou servico que a empresa vende

Sua tarefa e DUAS coisas:

1) PROPOSITO_STATEMENT: escreva UMA frase unica em portugues do Brasil, de 20 a 35 palavras, que sintetize o proposito da marca. Comece com "Existimos para...", "Acreditamos que..." ou "Nosso proposito e...". A frase deve integrar naturalmente:
   - a crenca/motivacao do POR QUE (alma da frase)
   - o metodo/diferencial do COMO (como essa crenca vira acao)
   - o resultado tangivel do O QUE (o que o cliente recebe)
   Evite palavras genericas como "referencia", "excelencia", "qualidade" sem ancoragem. Nao use aspas nem markdown na frase.

2) RATIONALE: paragrafo curto (max 100 palavras) explicando:
   - como voce conectou as 3 camadas
   - o que voce escolheu manter do POR QUE (essencia)
   - 1 sugestao objetiva (por exemplo: aprofundar a crenca com "porque?", tornar o como mais especifico, afiar o verbo).
   Pode usar markdown leve (**negrito**).

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto antes ou depois, no formato EXATO:
{
  "proposito_statement": string,
  "rationale": string
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readField(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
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
    const por_que = readField(body?.por_que);
    const como = readField(body?.como);
    const o_que = readField(body?.o_que);

    const fields = { por_que, como, o_que };
    for (const [k, v] of Object.entries(fields)) {
      if (!v) return json({ error: `${k} is required` }, 400);
      if (v.length > MAX_FIELD_LEN) {
        return json(
          { error: `O campo "${k}" tem ${v.length} caracteres — limite ${MAX_FIELD_LEN}. Encurte e tente de novo.` },
          400,
        );
      }
    }

    const userMessage =
      `POR QUE: ${por_que}\n\n` +
      `COMO: ${como}\n\n` +
      `O QUE: ${o_que}\n\n` +
      `Gere proposito_statement + rationale conforme instrucoes.`;

    const result = await callAnthropicJson<{ proposito_statement: string; rationale: string }>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: 1200,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: userMessage }],
    });
    if (!result.ok) {
      return json({ error: result.error === "AI_PROVIDER" ? "AI provider error" : "Invalid AI JSON" }, 502);
    }
    const parsed = result.parsed;

    const output = {
      proposito_statement: typeof parsed.proposito_statement === "string" ? parsed.proposito_statement.trim() : "",
      rationale: typeof parsed.rationale === "string" ? parsed.rationale.trim() : "",
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: fields,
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
