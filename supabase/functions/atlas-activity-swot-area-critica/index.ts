// atlas-activity-swot-area-critica
//
// Atlas — Dia 1, Bloco 2, Ferramenta 3 · SWOT aplicada à área crítica do
// trimestre (a dimensão de menor score no Raio-X 360°). The user submits a
// short description of the área crítica + 3-5 items per SWOT quadrante. The
// edge function critiques each item, generates 5 SMART action priorities for
// the critical area, and a short narrative. Mirrors maestro-activity-mkt-swot
// but is domain-agnostic (not marketing-specific) and enforces the 3-5 rule.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchAtlasBusinessProfile } from "../_shared/profile.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "d1-b2-swot-area-critica";
const ACTIVITY_DAY = 1;
const ACTIVITY_BLOCO_ID = 2;
const MODEL = "claude-haiku-4-5-20251001";

const MIN_AREA_LEN = 10;
const MAX_AREA_LEN = 2000;
const MIN_ITEM_LEN = 3;
const MAX_ITEM_LEN = 200;
const MIN_ITEMS_PER_QUADRANT = 3;
const MAX_ITEMS_PER_QUADRANT = 5;

const QUADRANTS = ["forcas", "fraquezas", "oportunidades", "ameacas"] as const;
type QuadrantKey = typeof QUADRANTS[number];

const SYSTEM_PROMPT = `Voce e um consultor senior para empresarios brasileiros (PMEs).

O aluno preencheu uma SWOT aplicada a AREA CRITICA DO TRIMESTRE (a dimensao de menor score no Raio-X 360° dele). Cada quadrante (forcas, fraquezas, oportunidades, ameacas) deve conter de ${MIN_ITEMS_PER_QUADRANT} a ${MAX_ITEMS_PER_QUADRANT} itens, com nome / numero / data sempre que possivel — concretos, observaveis. O aluno tambem descreveu a area critica em 1-2 frases.

Voce vai receber: (a) o CONTEXTO do negocio (perfil), (b) a descricao da AREA CRITICA, (c) os 4 quadrantes da SWOT como listas. Sua tarefa tem DUAS ETAPAS.

==== ETAPA 1 - INPUT_CRITIQUE (analise obrigatoria de TODOS os quadrantes) ====

PARTE A - quadrants: obrigatorio produzir UMA analise para CADA UM dos 4 quadrantes. SEM EXCECAO. O objeto \`quadrants\` DEVE conter exatamente as 4 chaves abaixo, todas preenchidas:
  - forcas: 1-2 frases (max 280 chars) avaliando o CONJUNTO de itens. Aponte se os itens sao observaveis/acionaveis ou abstratos, se cobrem dimensoes importantes da area critica, e o que falta.
  - fraquezas: mesmo padrao.
  - oportunidades: mesmo padrao.
  - ameacas: mesmo padrao.

Se um item generico aparecer ("inovacao", "qualidade", "comprometimento") sem qualificacao, marque isso na critica do quadrante. NUNCA omita nenhum quadrante.

PARTE B - issues: para cada ITEM individual problematico, registre:
  - quadrante: "forcas" | "fraquezas" | "oportunidades" | "ameacas"
  - item: texto exato (ou quase exato) do item analisado (max ${MAX_ITEM_LEN} chars)
  - problema: 1 frase curta (max 140 chars) explicando o que esta errado. Use as categorias:
      * quadrante_errado: pertence a outro quadrante (ex.: algo EXTERNO listado em FORCAS)
      * muito_vago: abstrato demais, sem como agir
      * duplicado: repete ideia de outro item do mesmo quadrante
      * fora_da_area_critica: nao se relaciona com a area critica que o aluno declarou
      * inconsistente_com_contexto: contradiz o contexto declarado do negocio
  - sugestao: 1 frase (max 140 chars) com reformulacao concreta, quando aplicavel. Omita se nao houver boa sugestao.
Se um item estiver OK, NAO inclua em issues.

PARTE C - overall: 1-2 frases (max 240 chars) com a qualidade geral do input. Ex.: "Forcas e oportunidades estao concretas; fraquezas e ameacas abstratas — falta observabilidade."

==== ETAPA 2 - SMART_GOALS + NARRATIVE ====

SMART_GOALS: EXATAMENTE 5 metas SMART para atacar a AREA CRITICA nos proximos 90 dias, ordenadas da mais alavancada para a menos alavancada. Cada item:
  - titulo: nome curto (max 70 chars), imperativo
  - specific: o que sera feito (max 180 chars)
  - measurable: numero/indicador (max 180 chars)
  - attainable: realista dado o porte e contexto (max 180 chars)
  - relevant: por que importa para a area critica (max 180 chars)
  - timely: prazo concreto (max 120 chars)

As metas devem EXPLORAR forcas, MITIGAR fraquezas, CAPTURAR oportunidades ou PROTEGER contra ameacas — sempre dentro da area critica declarada. Referencie itens do aluno quando possivel (use o texto entre aspas). Se um item estiver listado em issues com sugestao, use a versao reformulada. NUNCA invente fatos que o aluno nao deu.

NARRATIVE: UM paragrafo (max 160 palavras) em markdown explicando a logica da ordenacao e os cruzamentos importantes (forca x oportunidade = onde investir; fraqueza x ameaca = o que blindar). Pode usar **negrito**.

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
      db: { schema: "atlas" },
    });

    const body = await req.json().catch(() => ({}));
    const input = {
      area_critica: readText(body?.area_critica, MAX_AREA_LEN),
      forcas: readList(body?.forcas),
      fraquezas: readList(body?.fraquezas),
      oportunidades: readList(body?.oportunidades),
      ameacas: readList(body?.ameacas),
    };

    if (input.area_critica.length < MIN_AREA_LEN) {
      return json({ error: `area_critica precisa ter pelo menos ${MIN_AREA_LEN} caracteres` }, 400);
    }
    for (const q of QUADRANTS) {
      if (input[q].length < MIN_ITEMS_PER_QUADRANT) {
        return json({
          error: `${q} precisa de pelo menos ${MIN_ITEMS_PER_QUADRANT} itens (com mínimo ${MIN_ITEM_LEN} caracteres cada)`,
        }, 400);
      }
    }

    // Pull a light business-context block (Fase 2c: shared.profiles +
    // shared.companies + onboarding-atlas) to
    // calibrate the analysis. All fields optional — missing ones are skipped.
    const profile = await fetchAtlasBusinessProfile<Record<string, unknown>>(
      userClient,
      user.id,
    );

    const fmtBRL = (n: unknown) => {
      const v = Number(n);
      return Number.isFinite(v) && v > 0 ? `R$ ${v.toLocaleString("pt-BR")}` : null;
    };
    const contextLines: string[] = [];
    const push = (label: string, value: string | null | undefined) => {
      if (typeof value === "string" && value.trim().length > 0) {
        contextLines.push(`- ${label}: ${value.trim()}`);
      }
    };
    const p = profile as Record<string, unknown> | null;
    if (p) {
      push("Empresa", typeof p.company_name === "string" ? p.company_name : null);
      push("Segmento", typeof p.segment === "string" ? p.segment : null);
      push("Produto principal", typeof p.main_product === "string" ? p.main_product : null);
      if (typeof p.years_in_business === "number" && p.years_in_business > 0) {
        contextLines.push(`- Anos de mercado: ${p.years_in_business}`);
      }
      if (typeof p.number_employees === "number" && p.number_employees > 0) {
        contextLines.push(`- Tamanho do time: ${p.number_employees}`);
      }
      push("Faturamento mensal atual", fmtBRL(p.current_monthly_revenue));
      push("Ticket medio", fmtBRL(p.average_ticket));
      push("Principais dores declaradas", typeof p.main_pain_points === "string" ? p.main_pain_points : null);
    }
    const contextBlock = contextLines.length > 0
      ? `CONTEXTO DO NEGOCIO (dados ja informados pelo usuario — use para calibrar, nao repita):\n${contextLines.join("\n")}`
      : `CONTEXTO DO NEGOCIO: (nao ha dados previos do usuario — gere analise baseada apenas na area critica e nos quadrantes)`;

    const userMessage =
      `${contextBlock}\n\n` +
      `AREA CRITICA DO TRIMESTRE (declarada pelo aluno):\n${input.area_critica}\n\n` +
      `FORCAS (interno +):\n${formatList(input.forcas)}\n\n` +
      `FRAQUEZAS (interno -):\n${formatList(input.fraquezas)}\n\n` +
      `OPORTUNIDADES (externo +):\n${formatList(input.oportunidades)}\n\n` +
      `AMEACAS (externo -):\n${formatList(input.ameacas)}\n\n` +
      `Execute ETAPA 1 (input_critique) e ETAPA 2 (smart_goals + narrative) conforme instrucoes do sistema.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 6000,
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
      overall: typeof critiqueRaw?.overall === "string"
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
        user_id: user.id,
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
