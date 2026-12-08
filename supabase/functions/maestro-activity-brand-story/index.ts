import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-5-brand-story";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 3000;

const SYSTEM_PROMPT = `Voce e um consultor senior de branding e storytelling para pequenos empresarios brasileiros.

Voce vai receber 5 respostas do aluno para o Framework de Brand Story (Origem, Problema, Transformacao, Prova, Futuro). Sua tarefa e gerar TRES versoes da historia da marca:

1) NARRATIVE_60S: uma narrativa falada de ate 60 segundos (entre 120 e 180 palavras) em portugues do Brasil. Primeira pessoa do plural ("nos"). Arco: comeca na Origem, escala com o Problema, apresenta a Transformacao que voces oferecem, cita a Prova de forma especifica, termina apontando o Futuro. Pode usar markdown leve (**negrito** em palavras-chave). Nao use aspas no texto.

2) PARAGRAPH_PLUS_FRASE: um objeto com duas chaves:
   - paragraph: 1 paragrafo de 60-90 palavras condensando a narrativa (ritmo mais escrito, menos falado).
   - frase: 1 frase unica de ate 20 palavras que funciona como linha de abertura. Sem aspas.

3) TAGLINES: array de EXATAMENTE 3 taglines curtas (max 8 palavras cada), com angulos diferentes: uma emocional, uma racional/metodo, uma inspiradora/futuro. Nao numere, nao rotule; retorne so o texto de cada tagline.

Regras gerais:
- Evite palavras genericas ("excelencia", "referencia", "qualidade") sem ancoragem em fato concreto.
- Mantenha fidelidade ao que o aluno descreveu; nao invente detalhes nao ditos.
- Se a resposta do aluno em algum elemento for vaga, trabalhe com o que tem mas privilegie frases concretas.

Responda SOMENTE com JSON valido, sem markdown ao redor, sem cercas de codigo, no formato EXATO:
{
  "narrative_60s": string,
  "paragraph_plus_frase": { "paragraph": string, "frase": string },
  "taglines": [string, string, string]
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
      origem: readField(body?.origem),
      problema: readField(body?.problema),
      transformacao: readField(body?.transformacao),
      prova: readField(body?.prova),
      futuro: readField(body?.futuro),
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
      `ORIGEM: ${fields.origem}\n\n` +
      `PROBLEMA: ${fields.problema}\n\n` +
      `TRANSFORMACAO: ${fields.transformacao}\n\n` +
      `PROVA: ${fields.prova}\n\n` +
      `FUTURO: ${fields.futuro}\n\n` +
      `Gere narrative_60s + paragraph_plus_frase + taglines conforme instrucoes.`;
    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 5000,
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
    let parsed: {
      narrative_60s: string;
      paragraph_plus_frase: { paragraph: string; frase: string };
      taglines: string[];
    };
    try { parsed = JSON.parse(jsonStr); } catch { return json({ error: "Invalid AI JSON" }, 502); }
    const taglines = Array.isArray(parsed.taglines)
      ? parsed.taglines.slice(0, 3).map((t) => typeof t === "string" ? t.trim() : "").filter(Boolean)
      : [];
    while (taglines.length < 3) taglines.push("");
    const output = {
      narrative_60s: typeof parsed.narrative_60s === "string" ? parsed.narrative_60s.trim() : "",
      paragraph_plus_frase: {
        paragraph: typeof parsed.paragraph_plus_frase?.paragraph === "string" ? parsed.paragraph_plus_frase.paragraph.trim() : "",
        frase: typeof parsed.paragraph_plus_frase?.frase === "string" ? parsed.paragraph_plus_frase.frase.trim() : "",
      },
      taglines,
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
