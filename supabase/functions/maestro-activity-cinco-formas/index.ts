import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { callAnthropicJson } from "../_shared/parse-ai-json.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-4-cinco-formas";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 4;
const MODEL = "claude-haiku-4-5-20251001";
const MAX_FIELD_LEN = 3000;

const FORMA_ORDER = ["produto", "servico", "experiencia", "marca", "preco"] as const;
type Forma = typeof FORMA_ORDER[number];

const SYSTEM_PROMPT = `Voce e um consultor senior de branding para pequenos empresarios brasileiros, especializado em diferenciacao estrategica.

Voce vai receber 5 descricoes do aluno, uma para cada forma de diferenciacao (Produto, Servico, Experiencia, Marca, Preco). Cada descricao conta como o aluno acha que a empresa se diferencia (ou nao) naquela dimensao hoje.

Sua tarefa e avaliar a FORCA atual de cada forma e dar uma narrativa de onde investir:

1) RATINGS: para cada uma das 5 formas, retorne:
   - forma: o identificador exato (produto | servico | experiencia | marca | preco)
   - strength: um de "fraco" | "medio" | "forte"
      * fraco: descricao vaga, sem diferencial real, ou commoditizado
      * medio: alguma diferenciacao mas facil de copiar ou nao sustentavel
      * forte: diferencial especifico, dificil de replicar, sustentavel
   - justification: UMA frase curta (max 22 palavras) explicando o rating com base nos detalhes dados pelo aluno

Regras importantes:
- Preco: quase nunca deve ser "forte" — no maximo "medio". Se o aluno escolheu preco como diferencial principal, sinalize isso.
- Experiencia e Marca: tendem a ser os mais duraveis. Se bem descritos, avalie como forte.
- Seja honesto: se o aluno escreveu algo generico ("atendemos bem"), classifique como fraco.

2) NARRATIVE: paragrafo curto (max 100 palavras) com:
- Qual forma mais forte ele tem hoje
- Qual forma tem mais potencial de evolucao (fraco->forte) com base no contexto
- Aviso especifico se Preco estiver entre os mais fortes
- 1 acao concreta para reforcar a forma com mais potencial
Pode usar markdown leve (**negrito**).

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto antes ou depois, no formato EXATO. A lista ratings deve ter exatamente 5 itens, NA ORDEM: produto, servico, experiencia, marca, preco.
{
  "ratings": [
    { "forma": "produto", "strength": string, "justification": string },
    { "forma": "servico", "strength": string, "justification": string },
    { "forma": "experiencia", "strength": string, "justification": string },
    { "forma": "marca", "strength": string, "justification": string },
    { "forma": "preco", "strength": string, "justification": string }
  ],
  "narrative": string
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


function clampStrength(s: unknown): "fraco" | "medio" | "forte" {
  const v = typeof s === "string" ? s.toLowerCase().trim() : "";
  if (v === "forte") return "forte";
  if (v === "medio" || v === "médio") return "medio";
  return "fraco";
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
    const rawFormas = Array.isArray(body?.formas) ? body.formas : null;
    if (!rawFormas || rawFormas.length !== 5) {
      return json({ error: "formas must be an array of 5 items" }, 400);
    }

    const formas = FORMA_ORDER.map((expected, i) => {
      const raw = rawFormas[i] as Record<string, unknown> | undefined;
      const description = readField(raw?.description);
      return { forma: expected, description };
    });
    for (const f of formas) {
      if (!f.description) return json({ error: `descrição de ${f.forma} é obrigatória` }, 400);
      if (f.description.length > MAX_FIELD_LEN) {
        return json(
          { error: `A descrição de "${f.forma}" tem ${f.description.length} caracteres — limite ${MAX_FIELD_LEN}. Encurte e tente de novo.` },
          400,
        );
      }
    }

    const detail = formas.map((f) =>
      `${f.forma.toUpperCase()}: ${f.description}`,
    ).join("\n\n");
    const userMessage = `${detail}\n\nAvalie cada forma (fraco/medio/forte) e escreva narrative conforme instrucoes.`;

    const result = await callAnthropicJson<{
      ratings: Array<{ forma: string; strength: string; justification: string }>;
      narrative: string;
    }>({
      apiKey: ANTHROPIC_API_KEY,
      model: MODEL,
      maxTokens: 1800,
      system: comRegrasDeEstilo(SYSTEM_PROMPT),
      messages: [{ role: "user", content: userMessage }],
    });
    if (!result.ok) {
      return json({ error: result.error === "AI_PROVIDER" ? "AI provider error" : "Invalid AI JSON" }, 502);
    }
    const parsed = result.parsed;

    const byForma = new Map<Forma, { forma: Forma; strength: "fraco" | "medio" | "forte"; justification: string }>();
    (parsed.ratings ?? []).forEach((r) => {
      const f = (typeof r?.forma === "string" ? r.forma : "").toLowerCase() as Forma;
      if (FORMA_ORDER.includes(f)) {
        byForma.set(f, {
          forma: f,
          strength: clampStrength(r.strength),
          justification: typeof r.justification === "string" ? r.justification.trim() : "",
        });
      }
    });
    const ratings = FORMA_ORDER.map((f) => byForma.get(f) ?? {
      forma: f,
      strength: "fraco" as const,
      justification: "(não avaliado)",
    });

    const output = {
      ratings,
      narrative: typeof parsed.narrative === "string" ? parsed.narrative.trim() : "",
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { formas },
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
