import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-2-iceberg-mapping";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 2;
const MODEL = "claude-haiku-4-5-20251001";

const ELEMENTS = [
  { key: "proposito",     title: "Propósito",        prompt: "Por que sua empresa existe além do lucro?" },
  { key: "visao",         title: "Visão",            prompt: "Onde você quer chegar em 5-10 anos?" },
  { key: "missao",        title: "Missão",           prompt: "O que faz, para quem e como?" },
  { key: "valores",       title: "Valores",          prompt: "Quais 3-5 princípios guiam cada decisão?" },
  { key: "posicionamento",title: "Posicionamento",   prompt: "Qual espaço único você ocupa na mente do cliente?" },
  { key: "personalidade", title: "Personalidade",    prompt: "Se a marca fosse uma pessoa, quem seria? (5 adjetivos)" },
  { key: "tom_de_voz",    title: "Tom de voz",       prompt: "Como a marca fala, escreve, se comunica?" },
  { key: "historia",      title: "História da marca", prompt: "Qual a narrativa que conecta emocionalmente?" },
  { key: "experiencia",   title: "Experiência de marca", prompt: "Como cada ponto de contato reforca a marca?" },
];

const SYSTEM_PROMPT = `Voce e um consultor senior de branding para pequenos empresarios brasileiros.

Voce vai receber o resultado do Mapeamento do Iceberg da marca do aluno: para cada um dos 9 fundamentos invisiveis, ele marcou se esta DEFINIDO ou NAO, e quando definido, escreveu uma descricao curta do estado atual.

Sua tarefa e produzir uma analise direta e acionavel:

1) NARRATIVA (1 a 2 paragrafos, max 120 palavras): interprete o PADRAO do que esta definido e do que esta faltando. Se o aluno tem descricoes fracas ou genericas em itens marcados como definidos, sinalize isso. Pode usar markdown leve (**negrito**).

2) STARTING_POINT (1 frase curta, max 25 palavras): qual elemento atacar PRIMEIRO. Regra: se Proposito NAO esta definido, o starting_point sempre comeca por Proposito ("Comece pelo Proposito, tudo o mais deriva dele"). Se Proposito ja esta definido mas descricao fraca, recomende refinar. Caso contrario escolha o elemento fundamental mais critico em falta.

3) PRIORITY_ACTIONS (3 a 4 acoes): para os itens em branco OU com descricao fraca, recomende o que fazer nos proximos 7 a 14 dias. Cada acao tem:
   - title: 3 a 6 palavras, imperativo
   - description: 1 a 2 frases especificas e concretas
   - addresses: array com os NUMEROS dos elementos que a acao ataca (1 a 9 na ordem da lista)

4) ELEMENT_FEEDBACK (opcional, so para itens definidos com descricao presente): uma frase por elemento avaliando se a descricao esta forte, media ou fraca e sugerindo um ajuste rapido se for media/fraca. Use array com exatamente 9 posicoes; use note = "" para os que estao em branco ou nao exigem feedback.

Responda SOMENTE com JSON valido, sem markdown, sem cercas, sem texto extra, no formato EXATO:
{
  "narrative": string,
  "starting_point": string,
  "priority_actions": [ { "title": string, "description": string, "addresses": number[] } ],
  "element_feedback": [ { "note": string } ]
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
    const raw = Array.isArray(body?.elements) ? body.elements : null;
    if (!raw || raw.length !== 9) return json({ error: "elements must be an array of 9 entries" }, 400);

    const elements = raw.map((e: unknown) => {
      const obj = (e && typeof e === "object") ? e as Record<string, unknown> : {};
      const defined = obj.defined === true;
      const description = typeof obj.description === "string" ? obj.description.trim() : "";
      return { defined, description };
    });

    for (const e of elements) {
      if (e.defined && e.description.length === 0) {
        return json({ error: "elementos marcados como definidos precisam de descrição" }, 400);
      }
    }

    const defined_count = elements.filter((e) => e.defined).length;

    const details = ELEMENTS.map((el, i) => {
      const state = elements[i].defined
        ? `DEFINIDO — descricao: "${elements[i].description}"`
        : "EM BRANCO";
      return `${i + 1}. ${el.title} (${el.prompt}) -> ${state}`;
    }).join("\n");

    const userMessage = `Mapeamento do Iceberg — ${defined_count}/9 elementos definidos.\n\n${details}\n\nGere a analise conforme as instrucoes do sistema.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 2200,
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

    let parsed: {
      narrative: string;
      starting_point: string;
      priority_actions: Array<{ title: string; description: string; addresses: number[] }>;
      element_feedback?: Array<{ note: string }>;
    };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("JSON.parse failed", e, "jsonStr=", jsonStr.slice(0, 2000));
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const priority_actions = (parsed.priority_actions ?? [])
      .filter((a) => a && typeof a.title === "string" && typeof a.description === "string")
      .map((a) => ({
        title: a.title,
        description: a.description,
        addresses: (Array.isArray(a.addresses) ? a.addresses : [])
          .map((n: unknown) => Math.round(Number(n)))
          .filter((n: number) => Number.isFinite(n) && n >= 1 && n <= 9),
      }))
      .slice(0, 6);

    const element_feedback = Array.isArray(parsed.element_feedback)
      ? parsed.element_feedback
          .slice(0, 9)
          .map((f) => ({ note: typeof f?.note === "string" ? f.note : "" }))
      : undefined;

    const output = {
      defined_count,
      total: 9,
      narrative: typeof parsed.narrative === "string" ? parsed.narrative : "",
      starting_point: typeof parsed.starting_point === "string" ? parsed.starting_point : "",
      priority_actions,
      ...(element_feedback ? { element_feedback } : {}),
    };

    const { data: row, error: insertError } = await userClient
      .from("activity_submissions")
      .insert({
        user_id: user.id, ...scope,
        activity_key: ACTIVITY_KEY,
        day: ACTIVITY_DAY,
        bloco_id: ACTIVITY_BLOCO_ID,
        input: { elements },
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
