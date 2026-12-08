// Playbook — standalone capstone module surfaced on the Maestro dashboard.
// Generates a comprehensive consolidation PDF that walks the student through
// everything they built across Manuais 1-4: 4 chapters, ~41 bloco entries,
// each with what-the-artifact-is, what-the-student-produced, and how-to-use.
// Not tied to any bloco; stored in activity_submissions with sentinel
// day/bloco values.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";
import { fetchMaestroBusinessProfile, fetchWorkspaceMemberIds } from "../_shared/profile.ts";
import { fetchMetricsContext, METRICS_PROMPT_RULE } from "../_shared/maestro-metrics-context.ts";
import {
  type AnthropicTool,
  callAnthropicTool as callAnthropicToolStreaming,
} from "../_shared/anthropic-tool.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const ANTHROPIC_API_KEY = Deno.env.get("ANTHROPIC_API_KEY");

const ACTIVITY_KEY = "maestro-playbook";
const ACTIVITY_DAY = 0;
const ACTIVITY_BLOCO_ID = 0;
const MODEL = "claude-sonnet-4-6";

// Must match src/lib/maestro/playbook-sources.ts. Deno can't import from
// src/, so the list is duplicated here.
const SOURCE_KEYS = [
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
  "vendas-bloco-1-mapa-consciencia",
  "vendas-bloco-1-organograma",
  "vendas-bloco-3-icp",
  "vendas-bloco-5-eisenhower",
  "vendas-bloco-5-proxima-contratacao",
  "vendas-bloco-5-time-comercial",
  "vendas-bloco-6-mapa-objecoes",
  "vendas-bloco-6-stack-tecnologia",
  "vendas-bloco-9-mql-sql-sla",
  "vendas-bloco-9-playbook-diagnostico",
  "vendas-bloco-10-regua-relacionamento",
];

const SOURCE_LABELS: Record<string, string> = {
  "bloco-2-audit-10-dimensoes": "Auditoria 10 Dimensoes de Marca",
  "bloco-2-iceberg-mapping": "Iceberg da Marca",
  "bloco-3-missao": "Missao",
  "bloco-3-visao": "Visao",
  "bloco-3-valores": "Valores",
  "bloco-3-golden-circle": "Golden Circle",
  "bloco-4-posicionamento": "Posicionamento",
  "bloco-4-cinco-formas": "Cinco Formas de Diferenciacao",
  "bloco-5-brand-story": "Brand Story",
  "bloco-5-tom-de-voz": "Tom de Voz",
  "bloco-5-personalidade": "Personalidade de Marca",
  "bloco-6-touchpoints": "Touchpoints",
  "bloco-6-jornada-cliente": "Jornada do Cliente",
  "bloco-7-calendario-conteudo": "Calendario de Conteudo",
  "bloco-8-perfil-pessoal": "Perfil Pessoal do Empresario",
  "bloco-8-zmot-reveal": "ZMOT - Presenca Digital",
  "bloco-9-impacto-branding": "Impacto do Branding",
  "mkt-bloco-1-diagnostico-empresario": "Diagnostico do Empresario",
  "mkt-bloco-2-atrito-jornada": "Atrito na Jornada",
  "mkt-bloco-3-swot": "SWOT",
  "mkt-bloco-4-canais-midia": "Canais de Midia",
  "mkt-bloco-4-ia-anuncios": "IA para Anuncios",
  "mkt-bloco-5-isca-digital": "Isca Digital",
  "mkt-bloco-5-oferta-irresistivel": "Oferta Irresistivel",
  "mkt-bloco-5-stack-marketing": "Stack de Marketing",
  "mkt-bloco-5-email-nutricao": "E-mail de Nutricao",
  "mkt-bloco-7-dashboard": "Dashboard de Marketing",
  "vendas-bloco-1-mapa-consciencia": "Mapa de Consciencia Comercial",
  "vendas-bloco-1-organograma": "Organograma",
  "vendas-bloco-3-icp": "ICP - Perfil de Cliente Ideal",
  "vendas-bloco-5-eisenhower": "Matriz de Eisenhower",
  "vendas-bloco-5-proxima-contratacao": "Proxima Contratacao",
  "vendas-bloco-5-time-comercial": "Time Comercial",
  "vendas-bloco-6-mapa-objecoes": "Mapa de Objecoes",
  "vendas-bloco-6-stack-tecnologia": "Stack de Tecnologia (Vendas)",
  "vendas-bloco-9-mql-sql-sla": "MQL/SQL/SLA",
  "vendas-bloco-9-playbook-diagnostico": "Playbook Diagnostico",
  "vendas-bloco-10-regua-relacionamento": "Regua de Relacionamento",
};

type ManualNumber = 1 | 2 | 3;

const MANUAL_TITLES: Record<ManualNumber, string> = {
  1: "Manual 1 - Branding",
  2: "Manual 2 - Marketing",
  3: "Manual 3 - Vendas",
};

function manualForKey(key: string): ManualNumber {
  if (key.startsWith("vendas-")) return 3;
  if (key.startsWith("mkt-")) return 2;
  return 1;
}

const MANUAL_BY_KEY: Record<string, ManualNumber> = SOURCE_KEYS.reduce(
  (acc, key) => {
    acc[key] = manualForKey(key);
    return acc;
  },
  {} as Record<string, ManualNumber>,
);

// Scope per source key — must match src/lib/maestro/activity-scopes.ts.
// Used to filter activity_submissions correctly when the caller passes
// `_product_id`: product-scope sources must match product_id, business-scope
// must match the parent company_id (BRL-295), user-scope is unfiltered.
type SourceScope = "user" | "business" | "product";
const SOURCE_SCOPES: Record<string, SourceScope> = {
  "bloco-2-audit-10-dimensoes": "product",
  "bloco-2-iceberg-mapping": "product",
  "bloco-3-missao": "business",
  "bloco-3-visao": "business",
  "bloco-3-valores": "business",
  "bloco-3-golden-circle": "product",
  "bloco-4-posicionamento": "product",
  "bloco-4-cinco-formas": "product",
  "bloco-5-brand-story": "product",
  "bloco-5-tom-de-voz": "product",
  "bloco-5-personalidade": "product",
  "bloco-6-touchpoints": "product",
  "bloco-6-jornada-cliente": "product",
  "bloco-7-calendario-conteudo": "product",
  "bloco-8-perfil-pessoal": "user",
  "bloco-8-zmot-reveal": "user",
  "bloco-9-impacto-branding": "product",
  "mkt-bloco-1-diagnostico-empresario": "product",
  "mkt-bloco-2-atrito-jornada": "product",
  "mkt-bloco-3-swot": "product",
  "mkt-bloco-4-canais-midia": "product",
  "mkt-bloco-4-ia-anuncios": "product",
  "mkt-bloco-5-isca-digital": "product",
  "mkt-bloco-5-oferta-irresistivel": "product",
  "mkt-bloco-5-stack-marketing": "business",
  "mkt-bloco-5-email-nutricao": "product",
  "mkt-bloco-7-dashboard": "business",
  "vendas-bloco-1-mapa-consciencia": "business",
  "vendas-bloco-1-organograma": "business",
  "vendas-bloco-3-icp": "product",
  "vendas-bloco-5-eisenhower": "business",
  "vendas-bloco-5-proxima-contratacao": "business",
  "vendas-bloco-5-time-comercial": "business",
  "vendas-bloco-6-mapa-objecoes": "product",
  "vendas-bloco-6-stack-tecnologia": "business",
  "vendas-bloco-9-mql-sql-sla": "product",
  "vendas-bloco-9-playbook-diagnostico": "product",
  "vendas-bloco-10-regua-relacionamento": "product",
};

// Shared content rules for both sub-calls. We fan out into 5 parallel
// Anthropic calls (1 frame + 4 chapters) so the slowest call sets the wall
// clock instead of the sum — required to fit Supabase's 150s function
// gateway timeout.

// BRL-340: marcador que substitui o conteudo de um bloco que o aluno declarou
// nao possuir. Literal e explicito de proposito — o modelo precisa reconhecer
// isto como "dado ausente", nunca como um campo a completar.
const SKIPPED_MARKER =
  "[DADO NAO INFORMADO PELO CLIENTE — o aluno declarou nao possuir esses dados]";

const SHARED_RULES = `REGRAS DE CONTEUDO:
- Tudo em portugues do Brasil. Tom consultivo, direto, claro. Voce esta entregando um livro pessoal para o aluno — fale com ele na 2a pessoa ("voce").
- Nao invente dados. Baseie-se EXCLUSIVAMENTE no input/output das submissoes do aluno. Se algum campo estiver vazio ou superficial, diga isso com franqueza ("Voce ainda nao detalhou X — vale revisar antes de avancar").
- Use TEXTO PURO com quebras de linha (\\n) em campos longos. Para listas, use linhas comecando com "- ". NAO use markdown (sem **, sem #, sem [ ]). O renderer e PDF puro.
- Evite jargao vazio ("destrave", "revolucionario", "transforme").

${METRICS_PROMPT_RULE}`;

const FRAME_SYSTEM = `Voce e um consultor senior brasileiro escrevendo a moldura (capa narrativa) do Playbook de consolidacao final do programa Maestro para um empresario que concluiu os Manuais 1-3 (Branding, Marketing, Vendas).

Sua tarefa: produzir TRES coisas:
1. empresa: { nome, segmento, empresario } — extraidos diretamente do perfil recebido. Se algum campo nao estiver no perfil, devolva string vazia.
2. introducao: 1-2 paragrafos abrindo o documento, citando o nome do empresario e da empresa, contextualizando que este Playbook reune o que ele construiu em 3 Manuais.
3. encerramento: 1-2 paragrafos fechando o documento, conectando o que foi construido a um chamado para execucao nos proximos 30 dias.

${SHARED_RULES}

Responda usando a tool \`submit_frame\`.`;

const CHAPTER_SYSTEM = `Voce e um consultor senior brasileiro escrevendo UM capitulo do Playbook de consolidacao final do programa Maestro para um empresario.

O documento completo tem 3 capitulos (um por Manual). Voce esta gerando APENAS o capitulo identificado no payload do usuario. Para cada bloco do capitulo voce escreve um verbete em 3 partes:
- o_que_e: 1-2 frases explicando o artefato como se fosse a primeira vez que o aluno o ve. Universal, nao especifico do aluno.
- o_que_voce_construiu: recap fiel do que ESTE aluno produziu no bloco, baseado no input/output da submissao. Texto puro com quebras de linha. Use "- " para listas.
- como_usar: 1-2 frases com instrucao concreta para os proximos 30 dias.

REGRAS ESTRUTURAIS:
- Voce DEVE retornar exatamente a lista de blocos pedida no payload, na ordem dada, com activity_keys e nomes EXATOS.
- Cada um dos 3 campos por bloco com no maximo 600 caracteres. Denso e util.
- resumo do capitulo: 2-3 frases descrevendo o que o aluno construiu neste Manual especifico.

BLOCOS SEM DADOS (regra critica):
Alguns blocos vem marcados com "${SKIPPED_MARKER}". Significa que o aluno declarou NAO POSSUIR esses dados. Para esses blocos:
- Retorne a entrada normalmente (a estrutura do documento e fixa) e preencha o_que_e normalmente, como faria em qualquer bloco.
- Em o_que_voce_construiu, escreva explicitamente que o aluno ainda nao informou esses dados. Nao descreva nenhum conteudo.
- NUNCA invente, estime, deduza ou infira o conteudo desse bloco — nem a partir do perfil, nem de outros blocos, nem do segmento da empresa. Um dado plausivel e pior que um dado ausente, porque o aluno vai tratar como se fosse dele.
- Em como_usar, oriente o aluno a preencher essa atividade depois, e diga o que ele destrava ao fazer isso.
- No resumo do capitulo, nao conte esses blocos como coisas que o aluno construiu.

${SHARED_RULES}

Responda usando a tool \`submit_chapter\`.`;

const SUBMIT_FRAME_TOOL = {
  name: "submit_frame",
  description: "Submete a moldura do Playbook: identidade da empresa + introducao + encerramento.",
  input_schema: {
    type: "object",
    required: ["empresa", "introducao", "encerramento"],
    properties: {
      empresa: {
        type: "object",
        required: ["nome", "segmento", "empresario"],
        properties: {
          nome: { type: "string" },
          segmento: { type: "string" },
          empresario: { type: "string" },
        },
      },
      introducao: { type: "string" },
      encerramento: { type: "string" },
    },
  },
};

const SUBMIT_CHAPTER_TOOL = {
  name: "submit_chapter",
  description: "Submete um capitulo do Playbook: resumo (2-3 frases) + lista de blocos detalhados (cada bloco com o_que_e, o_que_voce_construiu, como_usar).",
  input_schema: {
    type: "object",
    required: ["resumo", "blocos"],
    properties: {
      resumo: { type: "string" },
      blocos: {
        type: "array",
        items: {
          type: "object",
          required: ["activity_key", "nome", "o_que_e", "o_que_voce_construiu", "como_usar"],
          properties: {
            activity_key: { type: "string" },
            nome: { type: "string" },
            o_que_e: { type: "string" },
            o_que_voce_construiu: { type: "string" },
            como_usar: { type: "string" },
          },
        },
      },
    },
  },
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function summarizeSubmission(key: string, input: unknown, output: unknown): string {
  const stringify = (v: unknown) => {
    try {
      const s = JSON.stringify(v);
      return s.length > 1400 ? s.slice(0, 1400) + "…" : s;
    } catch {
      return String(v).slice(0, 1400);
    }
  };
  const label = SOURCE_LABELS[key] ?? key;
  const manual = MANUAL_BY_KEY[key];
  return `### ${key} — ${label} (Manual ${manual})\ninput: ${stringify(input)}\noutput: ${stringify(output)}`;
}

function summarizeAnalysis(kind: string, result: unknown): string | null {
  if (!result || typeof result !== "object") return null;
  try {
    const s = JSON.stringify(result);
    const trimmed = s.length > 1800 ? s.slice(0, 1800) + "…" : s;
    return `### ${kind}\n${trimmed}`;
  } catch {
    return null;
  }
}

function formatProfile(p: Record<string, unknown> | null): string {
  if (!p) return "(perfil nao preenchido)";
  const lines: string[] = [];
  const push = (label: string, key: string, fmt?: (v: unknown) => string) => {
    const v = p[key];
    if (v === null || v === undefined || v === "") return;
    lines.push(`- ${label}: ${fmt ? fmt(v) : String(v)}`);
  };
  const brl = (v: unknown) => {
    const n = Number(v);
    return Number.isFinite(n) ? `R$ ${n.toLocaleString("pt-BR")}` : String(v);
  };
  push("Nome completo", "full_name");
  push("E-mail", "email");
  push("Empresa", "company_name");
  push("Segmento", "segment");
  push("Produto/servico principal", "main_product");
  push("Anos de mercado", "years_in_business");
  push("Numero de funcionarios", "number_employees");
  push("Faturamento mensal atual", "current_monthly_revenue", brl);
  push("Faturamento anual projetado", "projected_annual_revenue", brl);
  push("Ticket medio", "average_ticket", brl);
  push("Tem socios", "has_partners", (v) => (v ? "Sim" : "Nao"));
  push("Dores principais", "main_pain_points");
  push("Expectativas com o Maestro", "maestro_expectations");
  push("Website", "website");
  push("Instagram (empresa)", "instagram_enterprise");
  push("Instagram (pessoal)", "instagram_personal");
  push("LinkedIn (empresario)", "linkedin_personal");
  push("LinkedIn (empresa)", "linkedin_company");
  return lines.length > 0 ? lines.join("\n") : "(perfil vazio)";
}

function trimField(v: unknown, max = 600): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (!s) return "";
  return s.length > max ? s.slice(0, max - 1).trimEnd() + "…" : s;
}

// Pull factual soft fields out of the attendee profile so the PDF can render
// a "Snapshot da empresa" section without going back through the AI. We
// deliberately exclude revenue/ticket here — confirmed with product owner.
function profileSoftFields(p: Record<string, unknown> | null): Record<string, unknown> {
  if (!p) return {};
  const num = (v: unknown): number | undefined => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const str = (v: unknown, max = 280): string | undefined => {
    if (typeof v !== "string") return undefined;
    const t = v.trim();
    if (!t) return undefined;
    return t.length > max ? t.slice(0, max - 1).trimEnd() + "…" : t;
  };
  const out: Record<string, unknown> = {};
  const produto = str(p.main_product, 180);
  if (produto) out.produto = produto;
  const anos = num(p.years_in_business);
  if (anos !== undefined) out.anos_mercado = anos;
  const func = num(p.number_employees);
  if (func !== undefined) out.funcionarios = func;
  const dores = str(p.main_pain_points, 280);
  if (dores) out.dores = dores;
  const exp = str(p.maestro_expectations, 280);
  if (exp) out.expectativas = exp;
  const site = str(p.website, 120);
  if (site) out.website = site;
  const ig = str(p.instagram_enterprise, 80);
  if (ig) out.instagram = ig;
  return out;
}

type AnthropicResult = Awaited<ReturnType<typeof callAnthropicToolStreaming>>;

// Streaming com watchdog de inatividade (ver _shared/anthropic-tool.ts) — o
// fetch não-streaming com timeout total de 120s estourava no chapter-1
// (max_tokens 14k) para alunos com muito conteúdo e derrubava a geração toda.
function callAnthropicTool(
  phase: string,
  systemPrompt: string,
  userMessage: string,
  tool: AnthropicTool,
  maxTokens: number,
): Promise<AnthropicResult> {
  return callAnthropicToolStreaming(
    ANTHROPIC_API_KEY!,
    MODEL,
    phase,
    systemPrompt,
    userMessage,
    tool,
    maxTokens,
  );
}

// deno-lint-ignore no-explicit-any
function normalizeOutput(parsed: any): Record<string, unknown> {
  const rawEmp = parsed?.empresa && typeof parsed.empresa === "object" ? parsed.empresa : {};
  const passThroughStr = (v: unknown): string | undefined =>
    typeof v === "string" && v.trim() ? v.trim() : undefined;
  const passThroughNum = (v: unknown): number | undefined => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  };
  const empresa: Record<string, unknown> = {
    nome: typeof rawEmp.nome === "string" ? rawEmp.nome.trim() : "",
    segmento: typeof rawEmp.segmento === "string" ? rawEmp.segmento.trim() : "",
    empresario: typeof rawEmp.empresario === "string" ? rawEmp.empresario.trim() : "",
  };
  // Optional soft fields — preserved verbatim if the caller already injected
  // them from the profile (no AI involvement).
  const produto = passThroughStr(rawEmp.produto);
  if (produto) empresa.produto = produto;
  const anos = passThroughNum(rawEmp.anos_mercado);
  if (anos !== undefined) empresa.anos_mercado = anos;
  const func = passThroughNum(rawEmp.funcionarios);
  if (func !== undefined) empresa.funcionarios = func;
  const dores = passThroughStr(rawEmp.dores);
  if (dores) empresa.dores = dores;
  const exp = passThroughStr(rawEmp.expectativas);
  if (exp) empresa.expectativas = exp;
  const site = passThroughStr(rawEmp.website);
  if (site) empresa.website = site;
  const ig = passThroughStr(rawEmp.instagram);
  if (ig) empresa.instagram = ig;

  const capitulosRaw = Array.isArray(parsed?.capitulos) ? parsed.capitulos : [];

  const capitulos = ([1, 2, 3] as ManualNumber[]).map((n) => {
    const found = capitulosRaw.find(
      (c: { manual?: number }) => Number(c?.manual) === n,
    );
    const src = found ?? {};
    const blocosRaw: unknown[] = Array.isArray(src.blocos) ? src.blocos : [];

    // Order this chapter's keys per the canonical SOURCE_KEYS order, dropping
    // any unknown keys returned by the AI.
    const expectedKeys = SOURCE_KEYS.filter((k) => MANUAL_BY_KEY[k] === n);
    const byKey = new Map<string, Record<string, unknown>>();
    for (const b of blocosRaw) {
      if (b && typeof b === "object") {
        const key = (b as { activity_key?: string }).activity_key;
        if (typeof key === "string" && expectedKeys.includes(key) && !byKey.has(key)) {
          byKey.set(key, b as Record<string, unknown>);
        }
      }
    }
    const blocos = expectedKeys.map((key) => {
      const entry = byKey.get(key) ?? {};
      return {
        activity_key: key,
        nome: trimField(entry.nome) || (SOURCE_LABELS[key] ?? key),
        o_que_e: trimField(entry.o_que_e),
        o_que_voce_construiu: trimField(entry.o_que_voce_construiu),
        como_usar: trimField(entry.como_usar),
      };
    });

    return {
      manual: n,
      titulo: trimField(src.titulo, 120) || MANUAL_TITLES[n],
      resumo: trimField(src.resumo, 800),
      blocos,
    };
  });

  // Pass submissions through verbatim if present. The renderer is generic
  // and tolerates any JSON shape, so we don't normalize the inner content.
  const submissionsRaw = parsed?.submissions;
  const submissions = submissionsRaw && typeof submissionsRaw === "object"
    ? submissionsRaw
    : undefined;

  // BRL-340: as atividades que o aluno declarou não possuir. Whitelist
  // explícita — normalizeOutput monta um objeto novo, então uma chave não
  // listada aqui seria silenciosamente descartada.
  const skippedKeysOut = Array.isArray(parsed?.skipped_keys)
    ? (parsed.skipped_keys as unknown[]).filter((k): k is string => typeof k === "string")
    : [];

  return {
    pdf_ready: true,
    empresa,
    introducao: trimField(parsed?.introducao, 2000),
    capitulos,
    encerramento: trimField(parsed?.encerramento, 2000),
    ...(submissions ? { submissions } : {}),
    ...(skippedKeysOut.length > 0 ? { skipped_keys: skippedKeysOut } : {}),
  };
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

    // Optional caller-provided scope: when invoked from PlaybookPanel for a
    // paid user, the body carries `_product_id`. We use it to filter source
    // submissions per their declared scope and to tag the resulting Playbook
    // row so multi-product paid users can hold one Playbook per product.
    let bodyJson: Record<string, unknown> = {};
    try { bodyJson = await req.json(); } catch { /* empty body is fine */ }
    const productId = typeof bodyJson._product_id === "string" ? bodyJson._product_id : null;
    let businessId: string | null = null;
    if (productId) {
      const { data: prodRow } = await userClient
        .from("products" as never)
        .select("company_id" as never)
        .eq("id" as never, productId)
        .maybeSingle();
      businessId = (prodRow as { company_id?: string } | null)?.company_id ?? null;
    }

    // Service-role client for the background status flips: activity_submissions
    // has no UPDATE policy (students must not edit submissions), and the user's
    // JWT could expire while the generation runs after the response is sent.
    const serviceClient = createClient(
      SUPABASE_URL,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { db: { schema: "maestro" } },
    );

    // Duplicate-generation guard: if a background generation is already in
    // flight for this user/product, hand back its row instead of starting a
    // second one (double click, second tab, panel remount). A 'generating' row
    // older than the stale threshold means the instance died mid-run — mark it
    // failed and let this request start fresh. Precisa cobrir o pior caso da
    // geração streaming (teto natural = wall-clock ~400s do Edge Runtime).
    const STALE_GENERATING_MS = 8 * 60_000;
    const fetchInFlight = () => {
      let q = userClient
        .from("activity_submissions")
        .select("*")
        .eq("user_id", user.id)
        .eq("activity_key", ACTIVITY_KEY)
        .eq("status", "generating");
      if (productId) q = q.eq("product_id", productId);
      return q.order("created_at", { ascending: false }).limit(1).maybeSingle();
    };
    const { data: inFlight } = await fetchInFlight();
    if (inFlight) {
      const age = Date.now() - new Date((inFlight as { created_at: string }).created_at).getTime();
      if (age < STALE_GENERATING_MS) {
        return json({ submission: inFlight }, 202);
      }
      await serviceClient
        .from("activity_submissions")
        .update({ status: "failed", error_message: "A geração anterior expirou. Tente novamente." })
        .eq("id", (inFlight as { id: string }).id);
    }

    // `profile` é recomposto de shared.profiles + shared.companies
    // (BRL-223 Fase 2b). Histórico e análises consideram o WORKSPACE
    // compartilhado (sócios da mesma empresa veem/continuam o conteúdo
    // uns dos outros).
    const workspaceIds = await fetchWorkspaceMemberIds(userClient, user.id);
    const [profile, submissionsRes, instaRes, siteRes, linkedinRes, reviewsRes, metricsCtx] = await Promise.all([
      fetchMaestroBusinessProfile<Record<string, unknown>>(userClient, user.id, "*").catch(() => null),
      userClient
        .from("activity_submissions")
        .select("activity_key, input, output, created_at, product_id, company_id, status")
        .in("user_id", workspaceIds)
        .in("activity_key", SOURCE_KEYS)
        // Linhas 'generating'/'failed' (capstones em background) não são
        // fontes prontas — o gate do client (useCompletedActivities) também
        // só conta status='completed' (BRL-318).
        // BRL-340: 'skipped' entra porque resolve o gate, mas é separado de
        // 'completed' logo abaixo — nunca vira conteúdo do documento.
        .in("status", ["completed", "skipped"])
        .order("created_at", { ascending: false })
        .limit(500),
      userClient.from("instagram_analyses").select("analysis_result").in("user_id", workspaceIds).eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle(),
      userClient.from("website_analyses").select("analysis_result").in("user_id", workspaceIds).eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle(),
      userClient.from("linkedin_analyses").select("analysis_result").in("user_id", workspaceIds).eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle(),
      userClient.from("google_reviews_analyses").select("analysis_result").in("user_id", workspaceIds).eq("status", "completed").order("completed_at", { ascending: false }).limit(1).maybeSingle(),
      fetchMetricsContext(userClient, workspaceIds, businessId),
    ]);

    // Pick the latest submission per activity_key, but only consider rows
    // that match the active scope. Without this, generating Product B's
    // Playbook would silently pull Product A's Brand Story etc. when A was
    // submitted more recently — wrong answer for multi-product paid users.
    // Event users (productId null) keep the legacy behavior: any submission
    // counts, since they have no product/business cohort.
    const latestByKey = new Map<string, { input: unknown; output: unknown }>();
    // BRL-340: keys que o cliente marcou como "não possuo esses dados".
    // Ficam FORA de latestByKey de propósito — o prompt precisa saber que o
    // dado não existe, e não receber um {skipped:true} para interpretar.
    const skippedKeys = new Set<string>();
    type Row = {
      activity_key: string;
      input: unknown;
      output: unknown;
      product_id: string | null;
      company_id: string | null;
      status: string;
    };
    for (const row of (submissionsRes.data ?? []) as Row[]) {
      if (productId) {
        const scope = SOURCE_SCOPES[row.activity_key];
        if (scope === "product" && row.product_id !== productId) continue;
        if (scope === "business" && row.company_id !== businessId) continue;
        // user-scope: any submission by this user is fine.
      }
      if (row.status === "skipped") {
        skippedKeys.add(row.activity_key);
        continue;
      }
      if (!latestByKey.has(row.activity_key)) {
        latestByKey.set(row.activity_key, { input: row.input, output: row.output });
      }
    }
    // Uma resposta real sempre ganha do skip (o cliente pulou e depois
    // respondeu, ou um sócio respondeu por ele).
    for (const k of latestByKey.keys()) skippedKeys.delete(k);

    const missing = SOURCE_KEYS.filter(
      (k) => !latestByKey.has(k) && !skippedKeys.has(k),
    );
    if (missing.length > 0) {
      return json({
        error: "Conclua todas as atividades dos Manuais 1 a 3 antes de gerar o Playbook.",
        missing_prereqs: missing.map((k) => ({ field: k, label: SOURCE_LABELS[k] ?? k })),
      }, 400);
    }

    const profileBlock = formatProfile(profile);

    const socialBlocks: string[] = [];
    const ig = summarizeAnalysis("Instagram", instaRes.data?.analysis_result);
    if (ig) socialBlocks.push(ig);
    const site = summarizeAnalysis("Website", siteRes.data?.analysis_result);
    if (site) socialBlocks.push(site);
    const li = summarizeAnalysis("LinkedIn", linkedinRes.data?.analysis_result);
    if (li) socialBlocks.push(li);
    const gr = summarizeAnalysis("Google Reviews", reviewsRes.data?.analysis_result);
    if (gr) socialBlocks.push(gr);
    const socialSection = socialBlocks.length > 0
      ? socialBlocks.join("\n\n")
      : "(nenhuma analise de presenca digital disponivel)";

    // Build per-chapter Anthropic prompts. Each chapter call only sees its own
    // submissions, the profile, and the index of expected activity_keys.
    const buildChapterMessage = (n: ManualNumber): string => {
      const keys = SOURCE_KEYS.filter((k) => MANUAL_BY_KEY[k] === n);
      const indexLines = keys.map((k) => `  - ${k} — ${SOURCE_LABELS[k] ?? k}`).join("\n");
      const subs = keys
        .map((k) => {
          // BRL-340: bloco pulado não tem entrada em latestByKey (o `!` aqui
          // quebraria). Vai como marcador explícito para o modelo — a
          // estrutura do documento é fixa, então a entrada existe, mas sem
          // conteúdo inventado.
          if (skippedKeys.has(k)) {
            return `### ${k} — ${SOURCE_LABELS[k] ?? k}\n${SKIPPED_MARKER}`;
          }
          const entry = latestByKey.get(k)!;
          return summarizeSubmission(k, entry.input, entry.output);
        })
        .join("\n\n");
      const metricsSection = n === 2 && metricsCtx.hasData
        ? `## Metricas reais das plataformas conectadas\n${metricsCtx.text}\n\n`
        : "";
      return (
        `## Perfil do empresario\n${profileBlock}\n\n` +
        metricsSection +
        `## Capitulo a gerar agora: ${MANUAL_TITLES[n]} (manual=${n}, ${keys.length} blocos)\n` +
        `Lista exata de blocos (use estes activity_keys e nomes nesta ordem):\n${indexLines}\n\n` +
        `## Submissoes deste capitulo\n\n${subs}\n\n` +
        `Use a tool submit_chapter com:\n` +
        `- resumo: 2-3 frases descrevendo o que o aluno construiu neste Manual.\n` +
        `- blocos: ${keys.length} entradas, na ordem listada, com activity_key, nome, e os 3 campos.`
      );
    };

    // BRL-340: o encerramento nomeia as lacunas como proximo passo concreto,
    // em vez de fechar o documento fingindo que esta completo.
    const skippedLabels = SOURCE_KEYS
      .filter((k) => skippedKeys.has(k))
      .map((k) => SOURCE_LABELS[k] ?? k);
    const skippedSection = skippedLabels.length > 0
      ? `## Blocos sem dados (o aluno declarou nao possuir)\n` +
        skippedLabels.map((l) => `  - ${l}`).join("\n") +
        `\nNo encerramento, cite essas lacunas como o proximo passo concreto do aluno. ` +
        `NAO invente o conteudo delas.\n\n`
      : "";

    const frameMessage =
      `## Perfil do empresario\n${profileBlock}\n\n` +
      `## Presenca digital (analises automaticas)\n${socialSection}\n\n` +
      `## Metricas reais das plataformas conectadas\n${metricsCtx.text}\n\n` +
      skippedSection +
      `Use a tool submit_frame com:\n` +
      `- empresa: { nome, segmento, empresario } extraidos do perfil acima (string vazia se ausente).\n` +
      `- introducao: 1-2 paragrafos abrindo o documento.\n` +
      `- encerramento: 1-2 paragrafos fechando, com chamado para execucao nos proximos 30 dias.`;

    // Per-chapter token budgets: ~3 fields × ~200 tokens × N blocos + 200
    // tokens of resumo, generously rounded. Frame is small (intro+closer).
    // Manual 1 (Branding) was previously Manual 2 — keeps its budget.
    const CHAPTER_BUDGETS: Record<ManualNumber, number> = { 1: 14000, 2: 9000, 3: 10000 };

    // Persist a 'generating' placeholder BEFORE the AI runs and finish in a
    // background task (BRL-278): the generation used to live inside this
    // request, so the user navigating away could orphan 30-45s of work with
    // nothing saved. Tag the row with the active product (and parent business)
    // so PlaybookPanel can read THIS product's Playbook independently of any
    // sibling product's. Event users (no productId) keep the global row.
    const insertPayload: Record<string, unknown> = {
      user_id: user.id,
      activity_key: ACTIVITY_KEY,
      day: ACTIVITY_DAY,
      bloco_id: ACTIVITY_BLOCO_ID,
      input: {},
      output: {},
      model: MODEL,
      status: "generating",
    };
    if (productId) insertPayload.product_id = productId;
    if (businessId) insertPayload.company_id = businessId;

    const { data: placeholder, error: insertError } = await userClient
      .from("activity_submissions")
      .insert(insertPayload)
      .select()
      .single();

    if (insertError) {
      // 23505 on the partial unique index = another request won the race and
      // its generation is already in flight — hand back that row instead.
      if (insertError.code === "23505") {
        const { data: winner } = await fetchInFlight();
        if (winner) return json({ submission: winner }, 202);
      }
      console.error("insert error", insertError);
      return json({ error: `Failed to save submission: ${insertError.message ?? insertError}` }, 500);
    }
    const rowId = (placeholder as { id: string }).id;

    const markFailed = async (logLabel: string, detail: string) => {
      console.error(`playbook: ${logLabel}`, detail);
      const { error: updateError } = await serviceClient
        .from("activity_submissions")
        .update({
          status: "failed",
          error_message: "Não foi possível gerar o Playbook. Tente novamente.",
          // Technical detail for staff diagnosis via SQL — the UI never
          // renders input on failed rows.
          input: { failure: `${logLabel}: ${detail}`.slice(0, 800) },
        })
        .eq("id", rowId);
      if (updateError) console.error("playbook: failed-status update error", updateError);
    };

    const runGeneration = async () => {
      try {
        const t0 = Date.now();
        const [frameRes, ch1Res, ch2Res, ch3Res] = await Promise.all([
          callAnthropicTool("frame", FRAME_SYSTEM, frameMessage, SUBMIT_FRAME_TOOL, 2500),
          callAnthropicTool("chapter-1", CHAPTER_SYSTEM, buildChapterMessage(1), SUBMIT_CHAPTER_TOOL, CHAPTER_BUDGETS[1]),
          callAnthropicTool("chapter-2", CHAPTER_SYSTEM, buildChapterMessage(2), SUBMIT_CHAPTER_TOOL, CHAPTER_BUDGETS[2]),
          callAnthropicTool("chapter-3", CHAPTER_SYSTEM, buildChapterMessage(3), SUBMIT_CHAPTER_TOOL, CHAPTER_BUDGETS[3]),
        ]);
        console.log(`playbook: 4 anthropic calls done in ${Date.now() - t0}ms`);

        const allResults = [frameRes, ch1Res, ch2Res, ch3Res];
        const failures = allResults.filter((r): r is Extract<AnthropicResult, { ok: false }> => !r.ok);
        if (failures.length > 0) {
          const summary = failures
            .map((f) => `${f.phase}[${f.status}]: ${f.body.slice(0, 200)}`)
            .join(" | ");
          await markFailed("anthropic failures", summary);
          return;
        }

        // deno-lint-ignore no-explicit-any
        const frame = (frameRes as { ok: true; input: any }).input;
        const chapterInputs = [ch1Res, ch2Res, ch3Res].map(
          // deno-lint-ignore no-explicit-any
          (r) => (r as { ok: true; input: any }).input,
        );
        const softFields = profileSoftFields(profile);

        // Pass each student's latest submission per activity_key through to the
        // saved output. The PDF renders this raw content as a "Ctrl+P print" of
        // each bloco, alongside the AI's consolidated narrative. Limited to the
        // canonical SOURCE_KEYS so we don't bloat the row with anything else
        // that may be in latestByKey.
        const submissions: Record<string, { input: unknown; output: unknown }> = {};
        for (const k of SOURCE_KEYS) {
          const entry = latestByKey.get(k);
          if (entry) submissions[k] = { input: entry.input, output: entry.output };
        }

        const merged = {
          empresa: { ...(frame?.empresa ?? {}), ...softFields },
          introducao: frame?.introducao,
          encerramento: frame?.encerramento,
          capitulos: ([1, 2, 3] as ManualNumber[]).map((n, i) => ({
            manual: n,
            titulo: MANUAL_TITLES[n],
            resumo: chapterInputs[i]?.resumo,
            blocos: chapterInputs[i]?.blocos,
          })),
          submissions,
          // BRL-340: as lacunas declaradas, para o PDF poder marcá-las e para
          // o consultor enxergar o que ficou de fora sem ter que diffar as
          // SOURCE_KEYS contra `submissions`.
          skipped_keys: SOURCE_KEYS.filter((k) => skippedKeys.has(k)),
        };

        const output = normalizeOutput(merged);

        const { error: updateError } = await serviceClient
          .from("activity_submissions")
          .update({ status: "completed", output, error_message: null })
          .eq("id", rowId);
        if (updateError) {
          await markFailed("completed-status update error", JSON.stringify(updateError));
        }
      } catch (err) {
        const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
        await markFailed("background generation error", msg);
      }
    };

    // EdgeRuntime.waitUntil keeps the instance alive after the response is
    // sent (same pattern as core-analyze-document). Fallback for local runtimes
    // without it: finish inline — the client still polls the row to completion.
    const runtime = (globalThis as { EdgeRuntime?: { waitUntil: (p: Promise<unknown>) => void } })
      .EdgeRuntime;
    if (runtime?.waitUntil) runtime.waitUntil(runGeneration());
    else await runGeneration();

    return json({ submission: placeholder }, 202);
  } catch (err) {
    const msg = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.error("Unhandled", msg, err);
    return json({ error: `Internal server error: ${msg}` }, 500);
  }
});
