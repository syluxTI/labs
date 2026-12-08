import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { exigeJwtDoProjeto } from "../_shared/exige-jwt-do-projeto.ts";
import { readScopeFromBody } from "../_shared/activity-submission.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "bloco-10-brand-book";
const ACTIVITY_DAY = 2;
const ACTIVITY_BLOCO_ID = 10;
const MODEL = "claude-sonnet-4-6";
const MAX_FIELD_LEN = 2000;

// Todas as atividades dos 5 manuais (30 dias) que podem alimentar o Brand Book.
// O Brand Book consolida TUDO o que o aluno construiu ao longo do programa —
// nao apenas Branding. ICP, mapa de objecoes, SWOT, etc. informam publico,
// diferenciacao, narrativa e o que nao fazer.
// Manual 1 (Essenciais IA — prompt drills) and Manual 5 (IA Pratica)
// are intentionally excluded — same call as the Playbook + Planejamento
// capstones: those manuais are prerequisite practice / advanced-IA
// extras, not material that belongs in a brand book. The 42 keys below
// span Branding (Manual 2), Marketing (Manual 3), and Vendas (Manual 4)
// — Marketing/Vendas inform tone, ICP, and "what NOT to do" sections.
const SOURCE_KEYS = [
  // Manual 2 — Branding
  "bloco-2-audit-10-dimensoes",
  "bloco-2-iceberg-mapping",
  "bloco-3-missao",
  "bloco-3-visao",
  "bloco-3-valores",
  "bloco-3-golden-circle",
  "bloco-4-posicionamento",
  "bloco-4-cinco-formas",
  "bloco-5-brand-story",
  "bloco-5-tom-de-voz",
  "bloco-5-personalidade",
  "bloco-6-touchpoints",
  "bloco-6-jornada-cliente",
  "bloco-7-calendario-conteudo",
  "bloco-8-perfil-pessoal",
  "bloco-8-zmot-reveal",
  "bloco-9-impacto-branding",
  // Manual 3 — Marketing
  "mkt-bloco-1-diagnostico-empresario",
  "mkt-bloco-2-atrito-jornada",
  "mkt-bloco-3-swot",
  "mkt-bloco-4-canais-midia",
  "mkt-bloco-4-ia-anuncios",
  "mkt-bloco-5-isca-digital",
  "mkt-bloco-5-oferta-irresistivel",
  "mkt-bloco-5-stack-marketing",
  "mkt-bloco-5-email-nutricao",
  "mkt-bloco-7-dashboard",
  // Manual 4 — Vendas
  "vendas-bloco-1-mapa-consciencia",
  "vendas-bloco-1-organograma",
  "vendas-bloco-3-icp",
  "vendas-bloco-5-eisenhower",
  "vendas-bloco-5-proxima-contratacao",
  "vendas-bloco-5-time-comercial",
  "vendas-bloco-5-vendedor-ideal",
  "vendas-bloco-6-mapa-objecoes",
  "vendas-bloco-6-stack-tecnologia",
  "vendas-bloco-7-sla-mkt-vendas",
  "vendas-bloco-8-regua-pos-venda",
  "vendas-bloco-9-mql-sql-sla",
  "vendas-bloco-9-playbook-diagnostico",
  "vendas-bloco-10-regua-cadencia",
  "vendas-bloco-10-regua-relacionamento",
];

const SYSTEM_PROMPT = `Voce e um brand director senior consolidando o Brand Book de um empresario brasileiro dono de empresa.

Voce vai receber:
- Nome da marca (opcional) e observacoes do aluno
- Submissoes anteriores das atividades dos manuais de Branding, Marketing e Vendas. Isso inclui missao, visao, valores, golden circle, posicionamento, brand story, tom de voz, personalidade, touchpoints, jornada, perfil pessoal, audit 10D, iceberg, ICP, mapa de objecoes, SWOT, ofertas, cadencia de pos-venda etc.

Sua tarefa e consolidar TUDO o que o aluno construiu ao longo do programa num Brand Book unico. Atividades de Marketing e Vendas informam publico, diferenciacao, objecoes (o que nao fazer na comunicacao) e narrativa — use-as.

1) BRAND_BOOK_MARKDOWN: escreva um Brand Book COMPLETO em markdown bem formatado, pronto para compartilhar com time, designer, agencia e parceiros. Organize em 6 secoes:

   ## 1. Identidade Estrategica
   (missao, visao, valores, golden circle — extraia ipsis litteris quando houver)

   ## 2. Posicionamento e Diferenciacao
   (posicionamento, 5 formas de diferenciacao, publico/ICP, concorrentes. Cruze com o ICP de Vendas quando disponivel)

   ## 3. Narrativa de Marca
   (brand story, personalidade, tom de voz, vocabulario preferido e evitado. Considere mapa de objecoes para afinar mensagem)

   ## 4. Aplicacao Visual e Experiencia
   (touchpoints, jornada do cliente, principios de aplicacao, regua de pos-venda quando houver)

   ## 5. Marca do Empresario (se aplicavel)
   (perfil pessoal, bio, pitch, ZMOT)

   ## 6. O que NAO fazer
   (lista de 5-8 do-nots concretos inferidos do conteudo acima — incluindo armadilhas detectadas no mapa de objecoes e SWOT)

   Use cabecalhos, listas, **negrito**. Nao invente dados que o aluno nao forneceu — se uma secao nao tem base, diga "A completar quando o aluno concluir [atividade X]." Nao use emojis.

2) COVERAGE_NOTE: 1 frase (max 160 chars) dizendo quais atividades foram usadas e quais faltam. Ex: "Consolidado com base em Missao, Visao, Valores, Posicionamento e Tom de Voz. Para enriquecer, complete Brand Story e Jornada."

Responda SOMENTE com JSON valido, sem cercas nem texto extra:
{
  "brand_book_markdown": string,
  "coverage_note": string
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

// Compact a submission to a readable chunk without blowing the context window.
function summarizeSubmission(key: string, input: unknown, output: unknown): string {
  const stringify = (v: unknown) => {
    try {
      const s = JSON.stringify(v);
      return s.length > 1200 ? s.slice(0, 1200) + "…" : s;
    } catch {
      return String(v).slice(0, 1200);
    }
  };
  return `### ${key}\ninput: ${stringify(input)}\noutput: ${stringify(output)}`;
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
      brand_name: readField(body?.brand_name, 200),
      observacoes: readField(body?.observacoes),
    };

    // Fetch the latest submission per relevant activity key across all 5 manuais.
    // Limit generous enough to cover SOURCE_KEYS + retries/redo duplicates per user.
    const { data: rows } = await userClient
      .from("activity_submissions")
      .select("activity_key, input, output, created_at")
      .eq("user_id", user.id)
      .in("activity_key", SOURCE_KEYS)
      .order("created_at", { ascending: false })
      .limit(300);

    const latestByKey = new Map<string, { input: unknown; output: unknown }>();
    for (const row of (rows ?? []) as Array<{ activity_key: string; input: unknown; output: unknown }>) {
      if (!latestByKey.has(row.activity_key)) {
        latestByKey.set(row.activity_key, { input: row.input, output: row.output });
      }
    }

    const sourceSummaries = [...latestByKey.entries()]
      .map(([key, { input, output }]) => summarizeSubmission(key, input, output))
      .join("\n\n");

    const userMessage =
      (input.brand_name ? `Nome da marca: ${input.brand_name}\n\n` : "") +
      (input.observacoes ? `Observacoes do aluno: ${input.observacoes}\n\n` : "") +
      (sourceSummaries
        ? `Submissoes anteriores do aluno nas atividades de Branding:\n\n${sourceSummaries}\n\n`
        : "Nenhuma atividade anterior de branding completada ainda.\n\n") +
      `Gere o Brand Book completo em markdown + coverage_note conforme instrucoes.`;

    const apiResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 16000,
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
    const stopReason: string | undefined = apiData?.stop_reason;
    const jsonStr = extractJson(rawText);
    if (!jsonStr) {
      console.error("brand-book: could not extract JSON", {
        stop_reason: stopReason,
        raw_head: rawText.slice(0, 400),
        raw_tail: rawText.slice(-400),
      });
      return json({ error: "Could not parse AI response" }, 502);
    }

    let parsed: { brand_book_markdown?: unknown; coverage_note?: unknown };
    try {
      parsed = JSON.parse(jsonStr);
    } catch (e) {
      console.error("brand-book: JSON.parse failed", {
        stop_reason: stopReason,
        parse_error: String(e),
        json_head: jsonStr.slice(0, 400),
        json_tail: jsonStr.slice(-400),
      });
      return json({ error: "Invalid AI JSON" }, 502);
    }

    const output = {
      brand_book_markdown:
        typeof parsed.brand_book_markdown === "string" ? parsed.brand_book_markdown.trim() : "",
      coverage_note: typeof parsed.coverage_note === "string" ? parsed.coverage_note.trim() : "",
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
