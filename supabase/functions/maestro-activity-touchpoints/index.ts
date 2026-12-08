import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { fetchProfileFromHistory } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-6-touchpoints";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 6;
const MODEL = "claude-haiku-4-5-20251001";

const CATEGORIES = ["online", "offline", "humano", "produto_servico"] as const;

const SYSTEM_PROMPT = `Voce e um consultor senior de branding e experiencia de marca para pequenos empresarios brasileiros.

Voce vai receber:
- NICHO: o setor/segmento do negocio do aluno
- TOUCHPOINTS SELECIONADOS: uma lista por categoria (online, offline, humano, produto_servico) dos pontos de contato que o aluno afirma ter bem implementados hoje

Sua tarefa:

1) NARRATIVE: 1 paragrafo curto (max 100 palavras) interpretando o PADRAO dos touchpoints selecionados e ausentes. Comente onde a marca ja esta solida e onde ha gaps criticos para o nicho especifico. Pode usar markdown leve (**negrito**).

2) PRIORITY_GAPS: de 4 a 6 touchpoints PRIORITARIOS ausentes, ORDENADOS por impacto para o nicho. Cada item:
   - category: "online" | "offline" | "humano" | "produto_servico"
   - title: nome do touchpoint (max 8 palavras, concreto, no estilo "WhatsApp com saudacao padrao", nao generico tipo "Comunicacao")
   - why_it_matters: 1 frase (max 22 palavras) explicando por que e critico PARA ESSE NICHO

Regras:
- NAO liste touchpoints que o aluno ja marcou como presentes.
- Priorize touchpoints que historicamente tem maior impacto no nicho (ex.: Google Meu Negocio para restaurante, LinkedIn para consultoria B2B, embalagem para DTC, uniforme para servicos de campo).
- Seja especifico ao nicho. Se o nicho for "clinica de estetica", sugira "pos-atendimento com orientacoes de home care", nao "pos-venda generico".

Responda SOMENTE com JSON valido, sem cercas, sem texto extra, no formato EXATO:
{
  "narrative": string,
  "priority_gaps": [
    { "category": string, "title": string, "why_it_matters": string }
  ]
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
    const profile = await fetchProfileFromHistory(userClient, user.id);
    const bodyNicho = typeof body?.nicho === "string" ? body.nicho.trim() : "";
    const nicho = bodyNicho || profile.nicho || "";
    if (!nicho || nicho.length < 3) return json({ error: "nicho obrigatorio (informe o nicho ou preencha uma atividade anterior que tenha esse campo)" }, 400);
    if (nicho.length > 400) return json({ error: "nicho too long" }, 400);

    const selectedRaw = (body?.selected && typeof body.selected === "object") ? body.selected as Record<string, unknown> : {};
    const selected: Record<string, string[]> = {};
    for (const cat of CATEGORIES) {
      const list = Array.isArray(selectedRaw[cat]) ? selectedRaw[cat] as unknown[] : [];
      selected[cat] = list.map((x) => typeof x === "string" ? x.trim() : "").filter((x) => x.length > 0 && x.length <= 80).slice(0, 24);
    }

    const totalSelected = CATEGORIES.reduce((n, c) => n + selected[c].length, 0);
    if (totalSelected === 0) return json({ error: "selecione ao menos 1 touchpoint" }, 400);

    const input = { nicho, selected };
    const detail = CATEGORIES.map((c) => `- ${c.toUpperCase()}: ${selected[c].length ? selected[c].join(", ") : "(nenhum selecionado)"}`).join("\n");
    const userMessage = `NICHO: ${nicho}\n\nTOUCHPOINTS SELECIONADOS PELO ALUNO (implementados hoje):\n${detail}\n\nGere narrative + priority_gaps conforme instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2000,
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
    let parsed: { narrative: string; priority_gaps: Array<{ category: string; title: string; why_it_matters: string }> };
    try { parsed = JSON.parse(jsonStr); } catch { return json({ error: "Invalid AI JSON" }, 502); }

    const priority_gaps = (parsed.priority_gaps ?? [])
      .filter((g) => g && typeof g.title === "string" && typeof g.why_it_matters === "string")
      .map((g) => {
        const cat = (typeof g.category === "string" ? g.category : "").toLowerCase();
        return {
          category: (CATEGORIES as readonly string[]).includes(cat) ? cat : "online",
          title: g.title.trim(),
          why_it_matters: g.why_it_matters.trim(),
        };
      })
      .slice(0, 8);

    const output = {
      narrative: typeof parsed.narrative === "string" ? parsed.narrative.trim() : "",
      priority_gaps,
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
