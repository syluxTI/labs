import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-5-personalidade";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 5;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_ITEM_LEN = 60;

const SYSTEM_PROMPT = `Voce e um consultor senior de branding verbal para pequenos empresarios brasileiros.

Voce vai receber 4 listas sobre a personalidade da marca:
- ADJETIVOS QUE A MARCA E (5 itens)
- ADJETIVOS QUE A MARCA NUNCA E (5 itens)
- PALAVRAS QUE USA SEMPRE (3 itens)
- PALAVRAS QUE NUNCA USA (3 itens)

Sua tarefa: escreva UM unico paragrafo de sintese (100-140 palavras) em portugues do Brasil descrevendo a personalidade da marca como se ela fosse uma pessoa. O paragrafo deve:
- Integrar os 5 adjetivos positivos de forma natural (pode reagrupar/parafrasear para fluir).
- Usar pelo menos 1 das 3 palavras-que-usa-sempre dentro do texto.
- Mencionar 1 ou 2 contrastes do que a marca NAO e, usando "nao e" / "evita" / "recusa" — sem transformar em lista.
- Terminar com uma frase curta que soa como assinatura da marca.
- Pode usar markdown leve (**negrito** em 2-3 palavras-chave no maximo).

Nao liste os adjetivos. Nao numere. Escreva como texto corrido.

Responda SOMENTE com JSON valido, sem cercas, sem texto extra, no formato EXATO:
{
  "synthesis": string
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

function readList(raw: unknown, expected: number): string[] | null {
  if (!Array.isArray(raw)) return null;
  const cleaned = raw
    .map((x) => typeof x === "string" ? x.trim() : "")
    .filter((x) => x.length > 0 && x.length <= MAX_ITEM_LEN)
    .slice(0, expected);
  if (cleaned.length !== expected) return null;
  return cleaned;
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
    const adjetivos_e = readList(body?.adjetivos_e, 5);
    const adjetivos_nunca_e = readList(body?.adjetivos_nunca_e, 5);
    const palavras_sempre = readList(body?.palavras_sempre, 3);
    const palavras_nunca = readList(body?.palavras_nunca, 3);
    if (!adjetivos_e || !adjetivos_nunca_e || !palavras_sempre || !palavras_nunca) {
      return json({ error: "preencha 5 adjetivos é / 5 nunca é / 3 palavras sempre / 3 nunca" }, 400);
    }
    const fields = { adjetivos_e, adjetivos_nunca_e, palavras_sempre, palavras_nunca };

    const userMessage =
      `ADJETIVOS QUE A MARCA E: ${adjetivos_e.join(", ")}\n\n` +
      `ADJETIVOS QUE A MARCA NUNCA E: ${adjetivos_nunca_e.join(", ")}\n\n` +
      `PALAVRAS QUE USA SEMPRE: ${palavras_sempre.join(", ")}\n\n` +
      `PALAVRAS QUE NUNCA USA: ${palavras_nunca.join(", ")}\n\n` +
      `Gere synthesis conforme instrucoes.`;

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
    if (!jsonStr) return json({ error: "Could not parse AI response" }, 502);
    let parsed: { synthesis: string };
    try { parsed = JSON.parse(jsonStr); } catch { return json({ error: "Invalid AI JSON" }, 502); }
    const output = {
      synthesis: typeof parsed.synthesis === "string" ? parsed.synthesis.trim() : "",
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
