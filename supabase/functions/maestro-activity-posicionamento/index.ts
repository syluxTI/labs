import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-4-posicionamento";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 4;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 3000;

const SYSTEM_PROMPT = `Voce e um consultor senior de branding para pequenos empresarios brasileiros, especializado em posicionamento estrategico.

Voce vai receber 6 respostas do aluno para o Framework de Posicionamento (Geoffrey Moore):
- PARA (publico-alvo)
- QUE PRECISA DE (necessidade central)
- CATEGORIA ([marca] e...)
- BENEFICIO (que oferece)
- DIFERENTE DE (concorrentes)
- PORQUE (razao para acreditar)

Sua tarefa e DUAS coisas:

1) DECLARACAO: escreva a declaracao de posicionamento em UM paragrafo unico (em portugues do Brasil), seguindo o formato classico:
"Para [publico], que precisa de [necessidade], [marca] e [categoria] que oferece [beneficio]. Diferente de [concorrentes], [marca] [razao para acreditar]."

A frase deve:
- Integrar os 6 componentes de forma natural, nao mecanica (pode reordenar pontualmente se soar melhor).
- Ser especifica: evite palavras genericas como "referencia", "excelencia", "qualidade" sem ancoragem em dado ou metodo concreto.
- Ter 40 a 80 palavras.
- Nao usar aspas ao redor da frase nem markdown.

2) EXPLANATION: paragrafo curto (max 100 palavras) explicando:
- O que voce manteve palavra por palavra das respostas do aluno
- O que tornou mais especifico ou cortou como redundante
- 1 sugestao objetiva para fortalecer o posicionamento (por exemplo: tornar a categoria mais estreita, afiar o beneficio com um numero, mudar o comparativo de "consultorias tradicionais" para um concorrente nominado).
Pode usar markdown leve (**negrito**).

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto antes ou depois, no formato EXATO:
{
  "declaracao": string,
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
    const fields = {
      para: readField(body?.para),
      que_precisa_de: readField(body?.que_precisa_de),
      categoria: readField(body?.categoria),
      beneficio: readField(body?.beneficio),
      diferente_de: readField(body?.diferente_de),
      porque: readField(body?.porque),
    };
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
      `PARA: ${fields.para}\n\n` +
      `QUE PRECISA DE: ${fields.que_precisa_de}\n\n` +
      `CATEGORIA: ${fields.categoria}\n\n` +
      `BENEFICIO: ${fields.beneficio}\n\n` +
      `DIFERENTE DE: ${fields.diferente_de}\n\n` +
      `PORQUE: ${fields.porque}\n\n` +
      `Gere declaracao + explanation conforme instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 4000,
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
    if (apiData?.stop_reason === "max_tokens") {
      console.error("Anthropic truncated response", { stop_reason: apiData.stop_reason });
      return json({ error: "Resposta da IA muito longa, tente de novo" }, 504);
    }
    const jsonStr = extractJson(rawText);
    if (!jsonStr) return json({ error: "Could not parse AI response" }, 502);

    let parsed: { declaracao: string; explanation: string };
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const output = {
      declaracao: typeof parsed.declaracao === "string" ? parsed.declaracao.trim() : "",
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
