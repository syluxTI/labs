import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-5-tom-de-voz";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";

const DIMENSIONS = [
  { key: "formal_informal",  left: "Formal",   right: "Informal" },
  { key: "tecnico_acessivel", left: "Técnico",  right: "Acessível" },
  { key: "serio_humorado",   left: "Sério",    right: "Bem-humorado" },
  { key: "direto_narrativo", left: "Direto",   right: "Narrativo" },
  { key: "distante_proximo", left: "Distante", right: "Próximo" },
] as const;

const SYSTEM_PROMPT = `Voce e um consultor senior de branding verbal para pequenos empresarios brasileiros.

Voce vai receber 5 scores (1-5) que posicionam a marca em cada dimensao do tom de voz. 1 = totalmente o termo da esquerda, 5 = totalmente o termo da direita, 3 = equilibrio.

Sua tarefa e gerar um Guia de Tom de Voz acionavel:

1) ONE_LINER: UMA frase curta (max 15 palavras) que resume o tom da marca. Sem markdown, sem aspas.

2) TOM_DE_VOZ_GUIDE: documento em markdown com 3 secoes nomeadas EXATAMENTE assim:
   ## Como a marca fala
   Lista com 4-6 bullets concretos de como a marca deve se comunicar no dia a dia.

   ## Como a marca NAO fala
   Lista com 3-5 bullets do que EVITAR (comportamentos de voz que quebram o tom).

   ## 3 exemplos prontos
   Tres exemplos de texto curtos, numerados 1 a 3, mostrando o tom em uso real. Contextos sugeridos:
   1. Email de boas-vindas para novo cliente (2-3 frases)
   2. Resposta a uma critica publica nas redes (2-3 frases)
   3. Legenda de post celebrando um resultado (1-2 frases)

Regras:
- Interprete os scores holisticamente; nao cite os numeros no texto final.
- Exemplos devem soar reais, nao genericos; use primeira pessoa do plural quando fizer sentido.
- Negrito com ** ** em palavras-chave do guia.

Responda SOMENTE com JSON valido, sem cercas, sem texto extra, no formato EXATO:
{
  "one_liner": string,
  "tom_de_voz_guide": string
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}


function readScore(v: unknown): number | null {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n) || n < 1 || n > 5) return null;
  return n;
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
    const fields: Record<string, number> = {};
    for (const d of DIMENSIONS) {
      const s = readScore(body?.[d.key]);
      if (s === null) return json({ error: `${d.key} must be 1-5` }, 400);
      fields[d.key] = s;
    }

    const readable = DIMENSIONS.map((d) =>
      `${d.left} (1) ↔ ${d.right} (5): ${fields[d.key]}`,
    ).join("\n");
    const userMessage = `Scores do aluno:\n${readable}\n\nGere one_liner + tom_de_voz_guide conforme instrucoes.`;

    const result = await callAnthropicJson<{ one_liner: string; tom_de_voz_guide: string }>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: 2000,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: userMessage }],
    });
    if (!result.ok) {
      return json({ error: result.error === "AI_PROVIDER" ? "AI provider error" : "Invalid AI JSON" }, 502);
    }
    const parsed = result.parsed;
    const output = {
      one_liner: typeof parsed.one_liner === "string" ? parsed.one_liner.trim() : "",
      tom_de_voz_guide: typeof parsed.tom_de_voz_guide === "string" ? parsed.tom_de_voz_guide.trim() : "",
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
