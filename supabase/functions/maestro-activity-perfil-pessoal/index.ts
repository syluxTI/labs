import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { exigeJwtDoProjeto } from "../_shared/exige-jwt-do-projeto.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-8-perfil-pessoal";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 8;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 1500;

const SYSTEM_PROMPT = `Voce e um copywriter senior especializado em marca pessoal para empresarios brasileiros de empresas.

O aluno respondeu 4 perguntas sobre posicionamento pessoal:
- ESPECIALIDADE (o dominio unico)
- PARA QUEM (cliente ideal)
- TRANSFORMACAO (o que o cliente SE TORNA)
- PROVA AUTORIDADE (resultado/numero/experiencia concreta)

Gere 4 entregaveis, todos em portugues do Brasil, tom confiante sem ser arrogante:

1) BIO_INSTAGRAM: ate 150 caracteres. Use quebras de linha com \\n se fizer sentido. Pode ter 1-2 emojis funcionais (nao decorativos). Termine com call-to-action implicito ou explicito.

2) LINKEDIN_HEADLINE: estrutura "Cargo/Especialidade | Para quem | Resultado quantificavel". Max 220 chars. Sem emojis.

3) PITCH_60S: 150-200 palavras em markdown leve (pode usar **negrito** em 1-2 trechos). Estrutura:
   - Gancho (1 frase)
   - Para quem voce faz (1-2 frases)
   - Como voce faz diferente (1-2 frases)
   - Prova concreta (1 frase)
   - Convite/acao (1 frase)

4) VARIACOES_CURTAS: array com EXATAMENTE 5 strings de ate 150 chars cada. Cada variacao explora UM angulo diferente (ex.: problema que voce resolve, quem voce ja ajudou, numero de prova, contra-intuicao, convite direto). Sem hashtags.

Responda SOMENTE com JSON valido, sem cercas nem texto extra:
{
  "bio_instagram": string,
  "linkedin_headline": string,
  "pitch_60s": string,
  "variacoes_curtas": [string, string, string, string, string]
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readField(v: unknown, max = MAX_FIELD_LEN): string {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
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
    const input = {
      especialidade: readField(body?.especialidade),
      para_quem: readField(body?.para_quem),
      transformacao: readField(body?.transformacao),
      prova_autoridade: readField(body?.prova_autoridade),
    };

    for (const [k, v] of Object.entries(input)) {
      if (!v) return json({ error: `${k} is required` }, 400);
    }

    const userMessage =
      `ESPECIALIDADE: ${input.especialidade}\n\n` +
      `PARA QUEM: ${input.para_quem}\n\n` +
      `TRANSFORMACAO: ${input.transformacao}\n\n` +
      `PROVA DE AUTORIDADE: ${input.prova_autoridade}\n\n` +
      `Gere os 4 entregaveis conforme instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 1800,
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

    let parsed: { bio_instagram?: unknown; linkedin_headline?: unknown; pitch_60s?: unknown; variacoes_curtas?: unknown };
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const variacoes_curtas = Array.isArray(parsed.variacoes_curtas)
      ? parsed.variacoes_curtas
          .filter((v: unknown): v is string => typeof v === "string")
          .map((v) => v.trim())
          .slice(0, 5)
      : [];

    const output = {
      bio_instagram: typeof parsed.bio_instagram === "string" ? parsed.bio_instagram.trim() : "",
      linkedin_headline: typeof parsed.linkedin_headline === "string" ? parsed.linkedin_headline.trim() : "",
      pitch_60s: typeof parsed.pitch_60s === "string" ? parsed.pitch_60s.trim() : "",
      variacoes_curtas,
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
