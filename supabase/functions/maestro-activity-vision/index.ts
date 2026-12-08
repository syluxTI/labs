import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-3-visao";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 3;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 3000;

const SYSTEM_PROMPT = `Voce e um consultor senior de branding para pequenos empresarios brasileiros.

Voce vai receber 4 respostas do aluno para construir a Visao da marca dele:
- ONDE ESTARA (posicao, geografia, segmento)
- FAZENDO O QUE (oferta, escopo)
- PARA QUANTAS PESSOAS (escala: clientes, usuarios, pessoas impactadas)
- ATE QUANDO (horizonte temporal)

A visao deve ter 3 qualidades: INSPIRADORA (motiva), ESPECIFICA (orienta) e TEMPORAL (tem horizonte).

Sua tarefa e DUAS coisas:

1) VISION_STATEMENT: escreva a visao em UMA frase unica, em portugues do Brasil, com 18 a 35 palavras. Deve soar ambiciosa mas crivel, com metrica concreta (numero, escala ou marco) e horizonte temporal explicito (ano ou prazo). Evite palavras genericas como "referencia", "lideranca", "excelencia" sem ancoragem. Nao use aspas nem markdown na frase. Comece com verbo de estado ou acao futura ("Seremos", "Transformaremos", "Ter").

2) EXPLANATION: paragrafo curto (max 90 palavras) cobrindo:
   - Como voce integrou os 4 componentes
   - Qual metrica ou marco voce tornou tangivel
   - 1 sugestao objetiva para tornar ainda mais forte (por exemplo: subir ou calibrar a escala, ajustar o prazo, afiar o verbo)
   Pode usar markdown leve (**negrito**).

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto antes ou depois, no formato EXATO:
{
  "vision_statement": string,
  "explanation": string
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
    const onde_estara = readField(body?.onde_estara);
    const fazendo_o_que = readField(body?.fazendo_o_que);
    const para_quantas_pessoas = readField(body?.para_quantas_pessoas);
    const ate_quando = readField(body?.ate_quando);

    const fields = { onde_estara, fazendo_o_que, para_quantas_pessoas, ate_quando };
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
      `ONDE ESTARA: ${onde_estara}\n\n` +
      `FAZENDO O QUE: ${fazendo_o_que}\n\n` +
      `PARA QUANTAS PESSOAS: ${para_quantas_pessoas}\n\n` +
      `ATE QUANDO: ${ate_quando}\n\n` +
      `Gere vision_statement + explanation conforme instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1200,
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

    let parsed: { vision_statement: string; explanation: string };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e);
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const output = {
      vision_statement: typeof parsed.vision_statement === "string" ? parsed.vision_statement.trim() : "",
      explanation: typeof parsed.explanation === "string" ? parsed.explanation.trim() : "",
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
