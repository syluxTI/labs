import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { exigeJwtDoProjeto } from "../_shared/exige-jwt-do-projeto.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "mkt-bloco-3-swot";
const ACTIVITY_DAY = 3;
const ACTIVITY_BLOCO_ID = 3;
const MODEL = "claude-haiku-4-5-20251001";
const MIN_CONTEXT_LEN = 10;
const MAX_CONTEXT_LEN = 2000;
const MIN_ITEM_LEN = 3;
const MAX_ITEM_LEN = 200;
const MAX_ITEMS_PER_QUADRANT = 10;

const QUADRANTS = ["forcas", "fraquezas", "oportunidades", "ameacas"] as const;
type QuadrantKey = typeof QUADRANTS[number];

const SYSTEM_PROMPT = `Voce e um consultor senior de marketing para empresas brasileiras.

O aluno preencheu uma SWOT aplicada ao marketing como LISTAS de itens por quadrante (forcas, fraquezas, oportunidades, ameacas) + contexto do negocio. Cada item eh uma entrada individual digitada pelo aluno.

Sua tarefa tem DUAS ETAPAS.

==== ETAPA 1 - INPUT_CRITIQUE (analise obrigatoria de TODOS os quadrantes) ====

PARTE A - quadrants: obrigatorio produzir UMA analise para CADA UM dos 4 quadrantes. SEM EXCECAO. O objeto \`quadrants\` DEVE conter exatamente as 4 chaves abaixo, todas preenchidas:
  - forcas: 1-2 frases (max 280 chars) avaliando o CONJUNTO de itens desse quadrante. Aponte se os itens sao observaveis/acionaveis ou abstratos, se cobrem dimensoes importantes (produto, equipe, processo, marca, etc.), e o que falta.
  - fraquezas: mesmo padrao para fraquezas.
  - oportunidades: mesmo padrao para oportunidades.
  - ameacas: mesmo padrao para ameacas.

Se um quadrante estiver vazio, diga isso explicitamente. Se estiver bem preenchido, reconheca o que ta bom e aponte 1 melhoria possivel. NUNCA omita nenhum quadrante.

PARTE B - issues: para cada ITEM individual problematico, registre:
  - quadrante: "forcas" | "fraquezas" | "oportunidades" | "ameacas"
  - item: texto exato (ou quase exato) do item analisado (max 200 chars)
  - problema: 1 frase curta (max 140 chars) explicando o que esta errado. Use as categorias:
      * quadrante_errado: item pertence a outro quadrante (ex.: algo EXTERNO listado em FORCAS)
      * muito_vago: abstrato demais, sem como agir
      * duplicado: repete ideia de outro item do mesmo quadrante
      * fora_de_marketing: nao eh relevante para marketing
      * inconsistente_com_contexto: contradiz o contexto do negocio
  - sugestao: 1 frase (max 140 chars) com reformulacao concreta, quando aplicavel. Omita se nao houver boa sugestao.
Se um item estiver OK, NAO inclua em issues.

PARTE C - overall: 1-2 frases (max 240 chars) com a qualidade geral do input. Ex.: "Forcas e oportunidades estao claras, mas fraquezas e ameacas abstratas. Melhore observabilidade."

==== ETAPA 2 - SMART_GOALS + NARRATIVE ====

SMART_GOALS: EXATAMENTE 5 metas SMART de marketing para os proximos 6 meses, ordenadas por alavancagem (mais impactante primeiro). Cada item:
  - titulo: nome curto (max 70 chars)
  - specific: o que sera feito (max 180 chars)
  - measurable: numero/indicador (max 180 chars)
  - attainable: realista dado o contexto (max 180 chars)
  - relevant: por que importa para o negocio (max 180 chars)
  - timely: prazo concreto (max 120 chars)

As metas devem EXPLORAR forcas especificas, MITIGAR fraquezas especificas, CAPTURAR oportunidades especificas ou PROTEGER contra ameacas especificas. Referencie itens do aluno quando possivel (use o texto do item entre aspas). Se houver itens problematicos listados em issues, considere a versao reformulada (sugestao) ou ignore-os - MAS nunca invente informacao que o aluno nao deu.

NARRATIVE: UM paragrafo (max 160 palavras) em markdown explicando a logica da ordenacao, qual quadrante pesou mais e mencionando brevemente a qualidade do input. Pode usar **negrito**.

Responda SOMENTE com JSON valido, sem cercas nem texto extra:
{
  "input_critique": {
    "overall": string,
    "quadrants": {
      "forcas": string,
      "fraquezas": string,
      "oportunidades": string,
      "ameacas": string
    },
    "issues": [
      { "quadrante": "forcas"|"fraquezas"|"oportunidades"|"ameacas", "item": string, "problema": string, "sugestao": string }
    ]
  },
  "smart_goals": [
    { "titulo": string, "specific": string, "measurable": string, "attainable": string, "relevant": string, "timely": string }
  ],
  "narrative": string
}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function readText(v: unknown, max: number): string {
  if (typeof v !== "string") return "";
  return v.trim().slice(0, max);
}

function readList(v: unknown): string[] {
  const collect = (items: unknown[]): string[] => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const raw of items) {
      const item = readText(raw, MAX_ITEM_LEN);
      if (item.length < MIN_ITEM_LEN) continue;
      const key = item.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
      if (out.length >= MAX_ITEMS_PER_QUADRANT) break;
    }
    return out;
  };
  if (Array.isArray(v)) return collect(v);
  // Legacy fallback: aceita string multilinha vinda de clientes antigos.
  if (typeof v === "string") return collect(v.split(/\r?\n|,/));
  return [];
}

function formatList(items: string[]): string {
  if (items.length === 0) return "(vazio)";
  return items.map((it, i) => `${i + 1}. ${it}`).join("\n");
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
      contexto: readText(body?.contexto, MAX_CONTEXT_LEN),
      forcas: readList(body?.forcas),
      fraquezas: readList(body?.fraquezas),
      oportunidades: readList(body?.oportunidades),
      ameacas: readList(body?.ameacas),
    };

    if (input.contexto.length < MIN_CONTEXT_LEN) {
      return json({ error: `contexto precisa ter pelo menos ${MIN_CONTEXT_LEN} caracteres` }, 400);
    }
    for (const q of QUADRANTS) {
      if (input[q].length === 0) {
        return json({ error: `${q} precisa de pelo menos 1 item (com mínimo ${MIN_ITEM_LEN} caracteres cada)` }, 400);
      }
    }

    const userMessage =
      `CONTEXTO DO NEGOCIO:\n${input.contexto}\n\n` +
      `FORCAS (interno +):\n${formatList(input.forcas)}\n\n` +
      `FRAQUEZAS (interno -):\n${formatList(input.fraquezas)}\n\n` +
      `OPORTUNIDADES (externo +):\n${formatList(input.oportunidades)}\n\n` +
      `AMEACAS (externo -):\n${formatList(input.ameacas)}\n\n` +
      `Execute ETAPA 1 (input_critique) e ETAPA 2 (smart_goals + narrative) conforme instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 3200,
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

    let parsed: { smart_goals?: unknown; narrative?: unknown; input_critique?: unknown };
    try {
      parsed = JSON.parse(jsonStr);
    } catch {
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const smart_goals = Array.isArray(parsed.smart_goals)
      ? parsed.smart_goals
          .filter((g: unknown): g is Record<string, unknown> => g !== null && typeof g === "object")
          .map((g) => ({
            titulo: typeof g.titulo === "string" ? g.titulo.trim() : "",
            specific: typeof g.specific === "string" ? g.specific.trim() : "",
            measurable: typeof g.measurable === "string" ? g.measurable.trim() : "",
            attainable: typeof g.attainable === "string" ? g.attainable.trim() : "",
            relevant: typeof g.relevant === "string" ? g.relevant.trim() : "",
            timely: typeof g.timely === "string" ? g.timely.trim() : "",
          }))
          .slice(0, 5)
      : [];

    const critiqueRaw =
      parsed.input_critique && typeof parsed.input_critique === "object"
        ? (parsed.input_critique as Record<string, unknown>)
        : null;

    const issues = Array.isArray(critiqueRaw?.issues)
      ? (critiqueRaw!.issues as unknown[])
          .filter((i): i is Record<string, unknown> => i !== null && typeof i === "object")
          .map((i) => {
            const quadrante = typeof i.quadrante === "string" && (QUADRANTS as readonly string[]).includes(i.quadrante)
              ? (i.quadrante as QuadrantKey)
              : "forcas";
            const item = typeof i.item === "string" ? i.item.trim().slice(0, MAX_ITEM_LEN) : "";
            const problema = typeof i.problema === "string" ? i.problema.trim().slice(0, 280) : "";
            const sugestao = typeof i.sugestao === "string" ? i.sugestao.trim().slice(0, 280) : "";
            return sugestao
              ? { quadrante, item, problema, sugestao }
              : { quadrante, item, problema };
          })
          .filter((i) => i.item && i.problema)
          .slice(0, 20)
      : [];

    const quadrantsRaw =
      critiqueRaw?.quadrants && typeof critiqueRaw.quadrants === "object"
        ? (critiqueRaw.quadrants as Record<string, unknown>)
        : {};
    const quadrants: Record<QuadrantKey, string> = {
      forcas: "",
      fraquezas: "",
      oportunidades: "",
      ameacas: "",
    };
    for (const q of QUADRANTS) {
      const raw = quadrantsRaw[q];
      quadrants[q] = typeof raw === "string" ? raw.trim().slice(0, 500) : "";
    }

    const input_critique = {
      overall:
        typeof critiqueRaw?.overall === "string"
          ? (critiqueRaw.overall as string).trim().slice(0, 500)
          : "",
      quadrants,
      issues,
    };

    const output = {
      smart_goals,
      narrative: typeof parsed.narrative === "string" ? parsed.narrative.trim() : "",
      input_critique,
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
