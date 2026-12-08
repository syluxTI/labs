import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo } from "../_shared/estilo-ia.ts";

const FN = "generate-ai-report";
const log = createLogger(FN);

// --- Tool definition for structured output (schema source of truth: docs/devolutiva-schema.json) ---
const SUBMIT_DEVOLUTIVA_TOOL = {
  name: "submit_devolutiva",
  description: "Submete o relatório Insight 360° Estratégico completo com todas as 13 seções do diagnóstico de maturidade empresarial.",
  input_schema: {
    type: "object",
    required: ["capa","perfil_empresa","resumo_executivo","priorizacao_matematica","ranking_urgencia","visao_360","analise_gap","pontos_criticos","contradicoes","diagnostico_completo","objetivos_anuais","cronograma","conclusao"],
    properties: {
      capa: {
        type: "object", required: ["empresa","subtitulo","marca","data"],
        properties: {
          empresa: { type: "string" }, subtitulo: { type: "string" },
          marca: { type: "string" }, data: { type: "string" },
        },
      },
      perfil_empresa: {
        type: "object", required: ["descricao","proprietario","faturamento_medio","segmento","momento_estrategico","localizacao","classificacao_geral","classificacao_nivel","citacao"],
        properties: {
          descricao: { type: "string" }, proprietario: { type: "string" },
          faturamento_medio: { type: "string" }, segmento: { type: "string" },
          momento_estrategico: { type: "string" }, localizacao: { type: "string" },
          classificacao_geral: { type: "string" },
          classificacao_nivel: { type: "string", enum: ["critico","fragilidade_relevante","em_desenvolvimento","estruturado"] },
          citacao: { type: "string" },
        },
      },
      resumo_executivo: {
        type: "object", required: ["titulo","descricao","pontos_chave","nota_media_geral"],
        properties: {
          titulo: { type: "string" }, descricao: { type: "string" },
          pontos_chave: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 3 },
          nota_media_geral: { type: "number" },
        },
      },
      priorizacao_matematica: {
        type: "object", required: ["titulo","tabela","foco_estrategico","foco_estrategico_indice"],
        properties: {
          titulo: { type: "string" },
          tabela: { type: "array", items: { type: "object", required: ["area","maturidade","status","peso","gap","indice","ranking"], properties: {
            area: { type: "string" }, maturidade: { type: "number" },
            status: { type: "string", enum: ["critico","maior_gap","alerta","em_desenvolvimento","estruturado"] },
            peso: { type: "integer" }, gap: { type: "number" }, indice: { type: "number" }, ranking: { type: "integer" },
          }}},
          foco_estrategico: { type: "string" }, foco_estrategico_indice: { type: "number" },
        },
      },
      ranking_urgencia: {
        type: "object", required: ["titulo","descricao","ranking","insight_estrategico"],
        properties: {
          titulo: { type: "string" }, descricao: { type: "string" },
          ranking: { type: "array", items: { type: "object", required: ["area","indice"], properties: { area: { type: "string" }, indice: { type: "number" } }}},
          insight_estrategico: { type: "string" },
        },
      },
      visao_360: {
        type: "object", required: ["titulo","diagnostico_geral","maior_gap","media_geral","meta_minima","radar"],
        properties: {
          titulo: { type: "string" }, diagnostico_geral: { type: "string" },
          maior_gap: { type: "object", required: ["area","nota","descricao"], properties: { area: { type: "string" }, nota: { type: "number" }, descricao: { type: "string" } }},
          media_geral: { type: "number" }, meta_minima: { type: "number" },
          radar: { type: "array", items: { type: "object", required: ["area","nota"], properties: { area: { type: "string" }, nota: { type: "number" } }}, minItems: 5, maxItems: 5 },
        },
      },
      analise_gap: {
        type: "object", required: ["titulo","tabela"],
        properties: {
          titulo: { type: "string" },
          tabela: { type: "array", items: { type: "object", required: ["area","maturidade","gap","observacao"], properties: {
            area: { type: "string" }, maturidade: { type: "number" }, gap: { type: "number" }, observacao: { type: "string" },
          }}},
        },
      },
      pontos_criticos: {
        type: "object", required: ["titulo","pontos"],
        properties: {
          titulo: { type: "string" },
          pontos: { type: "array", items: { type: "object", required: ["titulo","descricao","risco","nivel"], properties: {
            titulo: { type: "string" }, descricao: { type: "string" }, risco: { type: "integer", minimum: 0, maximum: 10 },
            nivel: { type: "string", enum: ["CRÍTICO","ALTO","MÉDIO"] },
          }}},
        },
      },
      contradicoes: {
        type: "object", required: ["titulo","internas","cruzadas","percepcao_inflada"],
        properties: {
          titulo: { type: "string" },
          internas: { type: "array", items: { type: "object", required: ["area","evidencia","interpretacao"], properties: { area: { type: "string" }, evidencia: { type: "string" }, interpretacao: { type: "string" } }}},
          cruzadas: { type: "array", items: { type: "object", required: ["area_a","area_b","evidencia","risco"], properties: { area_a: { type: "string" }, area_b: { type: "string" }, evidencia: { type: "string" }, risco: { type: "string" } }}},
          percepcao_inflada: { type: "array", items: { type: "object", required: ["area","pontos_criticos","impacto"], properties: { area: { type: "string" }, pontos_criticos: { type: "string" }, impacto: { type: "string" } }}},
        },
      },
      diagnostico_completo: {
        type: "object", required: ["titulo","tabela","acao_imediata_30_dias"],
        properties: {
          titulo: { type: "string" },
          tabela: { type: "array", items: { type: "object", required: ["ponto_critico","risco_principal","causa_raiz","solucao_imediata"], properties: {
            ponto_critico: { type: "string" }, risco_principal: { type: "string" }, causa_raiz: { type: "string" }, solucao_imediata: { type: "string" },
          }}},
          acao_imediata_30_dias: { type: "string" },
        },
      },
      objetivos_anuais: {
        type: "object", required: ["titulo","objetivo_anual","key_results","kpis"],
        properties: {
          titulo: { type: "string" }, objetivo_anual: { type: "string" },
          key_results: { type: "array", items: { type: "object", required: ["id","descricao","meta"], properties: { id: { type: "string" }, descricao: { type: "string" }, meta: { type: "string" }, prazo: { type: "string" } }}},
          kpis: { type: "array", items: { type: "object", required: ["nome","meta"], properties: { nome: { type: "string" }, meta: { type: "string" } }}},
        },
      },
      cronograma: {
        type: "object", required: ["titulo","fases"],
        properties: {
          titulo: { type: "string" },
          fases: { type: "array", items: { type: "object", required: ["fase","nome","periodo","foco"], properties: {
            fase: { type: "integer" }, nome: { type: "string" }, periodo: { type: "string" }, foco: { type: "string" },
          }}, minItems: 5, maxItems: 5 },
        },
      },
      conclusao: {
        type: "object", required: ["titulo","descricao","diretrizes","resultado_esperado"],
        properties: {
          titulo: { type: "string" }, descricao: { type: "string" },
          diretrizes: { type: "array", items: { type: "object", required: ["titulo","descricao"], properties: { titulo: { type: "string" }, descricao: { type: "string" } }}, minItems: 3, maxItems: 3 },
          resultado_esperado: { type: "string" },
        },
      },
    },
  },
} as const;

// --- Vanguard Methodology (inlined — cannot import from src/) ---

type EstagioMaturidade = "critico" | "fragilidade_relevante" | "em_desenvolvimento" | "estruturado";

const IMPACTO_PILARES: Record<string, 1 | 2 | 3> = {
  pessoas: 2,
  financeiro: 3,
  vendas: 3,
  processos: 2,
  marketing: 2,
};

const ESTAGIO_LABELS: Record<EstagioMaturidade, string> = {
  critico: "Crítico",
  fragilidade_relevante: "Fragilidade Relevante",
  em_desenvolvimento: "Em Desenvolvimento",
  estruturado: "Estruturado",
};

function getEstagioFromLikert(media: number): EstagioMaturidade {
  if (media <= 2.0) return "critico";
  if (media <= 3.0) return "fragilidade_relevante";
  if (media <= 4.0) return "em_desenvolvimento";
  return "estruturado";
}

function likertToPercentual(media: number): number {
  return Math.round(((media - 1) / 4) * 100);
}

function percentualToLikert(percentual: number): number {
  return 1 + (percentual / 100) * 4;
}

function aplicarValidacaoPorEvidencia(mediaOriginal: number, temEvidencia: boolean): number {
  if (mediaOriginal >= 4 && !temEvidencia) return 3;
  return mediaOriginal;
}

function calcularIndicePrioridade(score: number, impacto: 1 | 2 | 3): number {
  return (5 - score) * impacto;
}

interface DadosPilar {
  pilarId: string;
  pilarNome: string;
  respostasLikert: number[];
  materiaisEnviados: number;
  materiaisObrigatorios: number;
}

function analisarMaturidade(dadosDiagnostico: DadosPilar[]) {
  const maturidades = dadosDiagnostico.map((pilar) => {
    const mediaLikert =
      pilar.respostasLikert.length > 0
        ? pilar.respostasLikert.reduce((a, b) => a + b, 0) / pilar.respostasLikert.length
        : 1;
    const temEvidencia = pilar.materiaisEnviados >= pilar.materiaisObrigatorios;
    const mediaAjustada = aplicarValidacaoPorEvidencia(mediaLikert, temEvidencia);

    return {
      pilarId: pilar.pilarId,
      pilarNome: pilar.pilarNome,
      mediaLikert: Math.round(mediaLikert * 10) / 10,
      estagio: getEstagioFromLikert(mediaLikert),
      scorePercentual: likertToPercentual(mediaLikert),
      temEvidencia,
      scoreAjustado: likertToPercentual(mediaAjustada),
      estagioAjustado: getEstagioFromLikert(mediaAjustada),
    };
  });

  const paretoImpacto = maturidades
    .map((mat) => {
      const impacto = IMPACTO_PILARES[mat.pilarId] || 2;
      const mediaLikertAjustada = percentualToLikert(mat.scoreAjustado);
      return {
        pilarId: mat.pilarId,
        pilarNome: mat.pilarNome,
        score: mat.scoreAjustado,
        impactoNegocio: impacto,
        indicePrioridade: calcularIndicePrioridade(mediaLikertAjustada, impacto),
        isGargaloPrincipal: false,
      };
    })
    .sort((a, b) => b.indicePrioridade - a.indicePrioridade);

  if (paretoImpacto.length > 0) paretoImpacto[0].isGargaloPrincipal = true;

  const scoreGeralBruto =
    maturidades.length > 0
      ? Math.round(maturidades.reduce((a, b) => a + b.scorePercentual, 0) / maturidades.length)
      : 0;
  const scoreGeralAjustado =
    maturidades.length > 0
      ? Math.round(maturidades.reduce((a, b) => a + b.scoreAjustado, 0) / maturidades.length)
      : 0;

  return {
    maturidades,
    paretoImpacto,
    gargaloPrincipal: paretoImpacto[0],
    scoreGeralBruto,
    scoreGeralAjustado,
    estagioGeral: getEstagioFromLikert(percentualToLikert(scoreGeralAjustado)),
  };
}

// --- Pillar name mapping ---
const PILAR_NOMES: Record<string, string> = {
  pessoas: "Gestão de Pessoas",
  financeiro: "Financeiro",
  vendas: "Vendas/Comercial",
  processos: "Processos",
  marketing: "Marketing",
};

// Materials required per pillar (only compliance has mandatory ones,
// but compliance is not a maturity pillar — the 5 pillars have 0 mandatory)
const MATERIAIS_OBRIGATORIOS: Record<string, number> = {
  pessoas: 0,
  financeiro: 0,
  vendas: 0,
  processos: 0,
  marketing: 0,
};

// Financeiro material IDs → human-readable names
const FINANCEIRO_MATERIAIS: Record<string, string> = {
  "dre-dos-ultimos-3-meses": "DRE dos últimos 3 meses",
  "estrutura-de-plano-de-contas-financeiro": "Plano de Contas Financeiro",
  "balanco-patrimonial": "Balanço Patrimonial",
  "demonstrativo-de-faturamento-mensal": "Demonstrativo de Faturamento Mensal",
  "estrutura-de-custos-fixos-e-variaveis": "Custos Fixos e Variáveis",
  "controle-de-fluxo-de-caixa": "Controle de Fluxo de Caixa",
  "precificacao-dos-produtos-servicos": "Precificação dos Produtos/Serviços",
  "margem-por-produto": "Margem por Produto",
  "contratos-ou-modelos-de-comissionamento": "Contratos/Modelos de Comissionamento",
  "relatorios-de-inadimplencia": "Relatórios de Inadimplência",
  "projecoes-financeiras": "Projeções Financeiras",
  "orcamento": "Orçamento",
};

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function guessMimeType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
  };
  return map[ext] ?? "application/octet-stream";
}

// --- Type normalization (Claude may return numbers as strings, dates as localized text) ---

const PT_MONTHS: Record<string, string> = {
  janeiro: "01", fevereiro: "02", "março": "03", marco: "03",
  abril: "04", maio: "05", junho: "06", julho: "07",
  agosto: "08", setembro: "09", outubro: "10", novembro: "11", dezembro: "12",
};

function toIsoDate(value: unknown): string {
  if (!value) return new Date().toISOString().slice(0, 10);
  const s = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  const ptMatch = s.toLowerCase().match(/(\w+)\s+(?:de\s+)?(\d{4})/);
  if (ptMatch) {
    const month = PT_MONTHS[ptMatch[1]];
    if (month) return `${ptMatch[2]}-${month}-01`;
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function toNum(value: unknown, fallback = 0): number {
  if (typeof value === "number" && !isNaN(value)) return value;
  const n = Number(value);
  return isNaN(n) ? fallback : n;
}

function normalizeReportTypes(report: Record<string, any>): void {
  if (report.capa) report.capa.data = toIsoDate(report.capa.data);
  if (report.resumo_executivo) report.resumo_executivo.nota_media_geral = toNum(report.resumo_executivo.nota_media_geral);
  if (report.priorizacao_matematica) {
    report.priorizacao_matematica.foco_estrategico_indice = toNum(report.priorizacao_matematica.foco_estrategico_indice);
    for (const row of report.priorizacao_matematica.tabela ?? []) {
      row.maturidade = toNum(row.maturidade); row.peso = toNum(row.peso);
      row.gap = toNum(row.gap); row.indice = toNum(row.indice); row.ranking = toNum(row.ranking);
    }
  }
  for (const item of report.ranking_urgencia?.ranking ?? []) item.indice = toNum(item.indice);
  if (report.visao_360) {
    report.visao_360.media_geral = toNum(report.visao_360.media_geral);
    report.visao_360.meta_minima = toNum(report.visao_360.meta_minima);
    if (report.visao_360.maior_gap) report.visao_360.maior_gap.nota = toNum(report.visao_360.maior_gap.nota);
    for (const item of report.visao_360.radar ?? []) item.nota = toNum(item.nota);
  }
  for (const row of report.analise_gap?.tabela ?? []) { row.maturidade = toNum(row.maturidade); row.gap = toNum(row.gap); }
  for (const p of report.pontos_criticos?.pontos ?? []) p.risco = toNum(p.risco);
  for (const f of report.cronograma?.fases ?? []) f.fase = toNum(f.fase);
}

// --- Report completeness validation ---
// tool_choice força a tool, mas não garante aderência ao schema: uma geração
// truncada ou parcial chegava aqui sem seções/arrays e era salva como draft,
// quebrando o render no front ("ranking_urgencia.ranking is undefined").

const REQUIRED_REPORT_ARRAYS: Array<[string, string]> = [
  ["resumo_executivo", "pontos_chave"],
  ["priorizacao_matematica", "tabela"],
  ["ranking_urgencia", "ranking"],
  ["visao_360", "radar"],
  ["analise_gap", "tabela"],
  ["pontos_criticos", "pontos"],
  ["diagnostico_completo", "tabela"],
  ["objetivos_anuais", "key_results"],
  ["cronograma", "fases"],
  ["conclusao", "diretrizes"],
];

function findReportGaps(report: Record<string, any> | null | undefined): string[] {
  if (!report || typeof report !== "object") return ["<relatorio vazio>"];
  const gaps: string[] = [];
  for (const section of SUBMIT_DEVOLUTIVA_TOOL.input_schema.required) {
    const value = report[section];
    if (!value || typeof value !== "object" || Array.isArray(value)) gaps.push(section);
  }
  for (const [section, field] of REQUIRED_REPORT_ARRAYS) {
    if (gaps.includes(section)) continue;
    const value = report[section][field];
    if (!Array.isArray(value) || value.length === 0) gaps.push(`${section}.${field}`);
  }
  return gaps;
}

// --- Main handler ---

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const t0 = performance.now();
  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");

    if (!anthropicKey) {
      return new Response(
        JSON.stringify({ error: "ANTHROPIC_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Auth: verify caller is consultant/admin OR service-role ---
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: "Missing authorization header" }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Allow service-role calls (from assign-consultant edge function)
    const isServiceCall = authHeader === `Bearer ${serviceRoleKey}`;
    if (!isServiceCall) {
      const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user }, error: authError } = await userClient.auth.getUser();
      if (authError || !user) {
        return new Response(
          JSON.stringify({ error: "Invalid authentication" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      // Verify role via shared.user_roles_v2 table
      const { data: roles } = await adminClient
        .schema("shared")
        .from("user_roles_v2")
        .select("role")
        .eq("user_id", user.id)
        .eq("product", "vanguard")
        .in("role", ["admin", "consultant", "cs"]);

      if (!roles || roles.length === 0) {
        return new Response(
          JSON.stringify({ error: "Insufficient permissions — staff role required" }),
          { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
    }

    // --- Parse request body ---
    const { company_id, consulting_session_id } = await req.json();
    if (!company_id || !consulting_session_id) {
      return new Response(
        JSON.stringify({ error: "company_id and consulting_session_id are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Set status to generating ---
    await adminClient
      .from("consulting_sessions")
      .update({ ai_report_status: "generating" })
      .eq("id", consulting_session_id);

    // --- Gather data ---

    // 1. Company info (including enriched columns from old system import)
    const { data: companyRow, error: companyError } = await adminClient
      .from("companies")
      .select("name, segment, number_employees, cnpj, trading_name, website, notes, instagram_handle, years_in_business, business_units, has_partners, services_description, current_monthly_revenue, projected_annual_revenue, average_ticket")
      .eq("id", company_id)
      .single();

    if (companyError || !companyRow) {
      return new Response(
        JSON.stringify({ error: "Company not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 1a. Dores/expectativas do typeform vivem em vanguard.company_data
    // (BRL-295: dado de produto fora do shared).
    const { data: vanguardProfile } = await adminClient
      .schema("vanguard")
      .from("company_data")
      .select("main_pain_points, vanguard_expectations")
      .eq("company_id", company_id)
      .maybeSingle();

    const company = {
      ...companyRow,
      main_pain_points: vanguardProfile?.main_pain_points ?? null,
      vanguard_expectations: vanguardProfile?.vanguard_expectations ?? null,
    };

    // 1b. Primary contact (owner)
    const { data: primaryContacts } = await adminClient
      .from("company_contacts")
      .select("name, email, phone, role, address")
      .eq("company_id", company_id)
      .or("is_primary.eq.true,is_decision_maker.eq.true")
      .order("is_primary", { ascending: false, nullsFirst: false })
      .limit(1);

    const primaryContact = primaryContacts?.[0] ?? null;

    // 2. Get completed diagnostic sessions for this company
    const { data: diagSessions } = await adminClient
      .schema('vanguard')
      .from("diagnostic_sessions")
      .select("id, metadata")
      .eq("company_id", company_id)
      .in("status", ["completed", "reviewed"]);

    if (!diagSessions || diagSessions.length === 0) {
      return new Response(
        JSON.stringify({ error: "No completed diagnostic sessions found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const sessionIds = diagSessions.map((s: any) => s.id);

    // 3. Fetch answers with question + block info
    const { data: answers } = await adminClient
      .schema('vanguard')
      .from("diagnostic_answers")
      .select(`
        raw_score,
        value,
        diagnostic_questions!inner(
          text,
          input_type,
          diagnostic_blocks!inner(slug, name)
        )
      `)
      .in("session_id", sessionIds);

    if (!answers || answers.length === 0) {
      return new Response(
        JSON.stringify({ error: "No diagnostic answers found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 4. Group answers by pillar slug AND by block name (sub-pillar)
    const pillarData: Record<string, { scores: number[]; questions: Array<{ text: string; score: number | null; value: any; blockName: string }> }> = {};
    const subPillarData: Record<string, Record<string, { scores: number[]; blockName: string }>> = {};

    for (const answer of answers) {
      const question = (answer as any).diagnostic_questions;
      const block = question.diagnostic_blocks;
      const slug = block.slug;
      const blockName = block.name;

      // Only process the 5 maturity pillars
      if (!PILAR_NOMES[slug]) continue;

      if (!pillarData[slug]) {
        pillarData[slug] = { scores: [], questions: [] };
      }

      if (!subPillarData[slug]) {
        subPillarData[slug] = {};
      }

      if (!subPillarData[slug][blockName]) {
        subPillarData[slug][blockName] = { scores: [], blockName };
      }

      if (question.input_type === "likert" && answer.raw_score != null) {
        pillarData[slug].scores.push(answer.raw_score);
        subPillarData[slug][blockName].scores.push(answer.raw_score);
      }

      pillarData[slug].questions.push({
        text: question.text,
        score: answer.raw_score,
        value: answer.value,
        blockName,
      });
    }

    // 5. Extract uploaded financeiro materials from session metadata
    const uploadedFinanceiro: Array<{ materialId: string; sessionId: string; fileName: string }> = [];
    for (const session of diagSessions) {
      const statuses = (session as any).metadata?.materialStatuses ?? {};
      for (const [materialId, status] of Object.entries(statuses)) {
        if (FINANCEIRO_MATERIAIS[materialId] && (status as any).type === "uploaded") {
          uploadedFinanceiro.push({
            materialId,
            sessionId: session.id,
            fileName: (status as any).fileName ?? "",
          });
        }
      }
    }

    // Download files from storage and build content blocks for Claude
    const MAX_TOTAL_BYTES = 10 * 1024 * 1024; // 10 MB budget
    const MAX_FILE_BYTES = 5 * 1024 * 1024;
    let totalBytes = 0;
    const documentBlocks: any[] = [];
    const documentLabels: string[] = [];

    for (const mat of uploadedFinanceiro) {
      if (totalBytes >= MAX_TOTAL_BYTES) break;

      const folder = `${company_id}/${mat.sessionId}/${mat.materialId}`;
      const { data: fileList } = await adminClient.storage
        .from("diagnostic-materials").list(folder);
      if (!fileList?.length) continue;

      const latest = fileList.sort((a, b) => b.name.localeCompare(a.name))[0];
      const fullPath = `${folder}/${latest.name}`;
      const { data: fileData } = await adminClient.storage
        .from("diagnostic-materials").download(fullPath);
      if (!fileData) continue;

      const bytes = new Uint8Array(await fileData.arrayBuffer());
      if (bytes.length > MAX_FILE_BYTES || totalBytes + bytes.length > MAX_TOTAL_BYTES) continue;
      totalBytes += bytes.length;

      const mime = (latest as any).metadata?.mimetype ?? guessMimeType(latest.name);
      const label = FINANCEIRO_MATERIAIS[mat.materialId] ?? mat.materialId;

      if (mime === "application/pdf") {
        documentLabels.push(`- ${label} [PDF]`);
        documentBlocks.push(
          { type: "text", text: `\n--- Documento: ${label} ---` },
          { type: "document", source: { type: "base64", media_type: "application/pdf", data: uint8ToBase64(bytes) } }
        );
      } else if (mime.startsWith("image/")) {
        documentLabels.push(`- ${label} [Imagem]`);
        documentBlocks.push(
          { type: "text", text: `\n--- Documento: ${label} ---` },
          { type: "image", source: { type: "base64", media_type: mime, data: uint8ToBase64(bytes) } }
        );
      } else {
        documentLabels.push(`- ${label} [${mat.fileName}] (formato não processável)`);
      }
    }

    // Derive materiaisCount from uploaded financeiro materials
    const materiaisCount: Record<string, number> = {};
    for (const mat of uploadedFinanceiro) {
      materiaisCount["financeiro"] = (materiaisCount["financeiro"] ?? 0) + 1;
    }

    // 6. Build analisarMaturidade input
    const dadosDiagnostico: DadosPilar[] = Object.keys(PILAR_NOMES).map((slug) => ({
      pilarId: slug,
      pilarNome: PILAR_NOMES[slug],
      respostasLikert: pillarData[slug]?.scores ?? [],
      materiaisEnviados: materiaisCount[slug] ?? 0,
      materiaisObrigatorios: MATERIAIS_OBRIGATORIOS[slug],
    }));

    const analise = analisarMaturidade(dadosDiagnostico);

    // 7. Build sub-pillar context for Claude
    const subPillarContext = Object.entries(subPillarData)
      .map(([slug, blocks]) => {
        const items = Object.entries(blocks)
          .map(([blockName, data]) => {
            const avg = data.scores.length > 0
              ? (data.scores.reduce((a, b) => a + b, 0) / data.scores.length).toFixed(1)
              : "N/A";
            return `  - ${blockName}: Média Likert ${avg} (${data.scores.length} questões)`;
          })
          .join("\n");
        return `### Sub-pilares de ${PILAR_NOMES[slug]}\n${items}`;
      })
      .join("\n\n");

    // 8. Build Q&A context for Claude
    const qaContext = Object.entries(pillarData)
      .map(([slug, data]) => {
        const qas = data.questions
          .map((q, i) => `  ${i + 1}. [${q.blockName}] ${q.text} → ${q.score != null ? `Nota ${q.score}/5` : JSON.stringify(q.value)}`)
          .join("\n");
        return `### ${PILAR_NOMES[slug]} (Score ajustado: ${analise.maturidades.find((m) => m.pilarId === slug)?.scoreAjustado ?? "N/A"}%)\n${qas}`;
      })
      .join("\n\n");

    const analiseContext = analise.maturidades
      .map((m) =>
        `- ${m.pilarNome}: Likert ${m.mediaLikert}, Estágio ${ESTAGIO_LABELS[m.estagioAjustado]}, Score ${m.scoreAjustado}%, Evidência: ${m.temEvidencia ? "Sim" : "Não"}`
      )
      .join("\n");

    const paretoContext = analise.paretoImpacto
      .map((p, i) =>
        `${i + 1}. ${p.pilarNome} — Índice ${p.indicePrioridade.toFixed(1)} (score ${p.score}%, impacto ${p.impactoNegocio})${p.isGargaloPrincipal ? " ← GARGALO PRINCIPAL" : ""}`
      )
      .join("\n");

    // --- Call Claude API ---
    const todayIso = new Date().toISOString().slice(0, 10);
    const currentYear = new Date().getFullYear();

    const systemPrompt = `Você é um consultor estratégico especialista da BRL Vanguard. Sua tarefa é produzir um "Insight 360° Estratégico — Diagnóstico de Maturidade Empresarial" a partir dos dados de diagnóstico fornecidos, em Português Brasileiro.

## DATAS E ANOS

A data de hoje é ${todayIso}. O ano atual é ${currentYear}.
- capa.data = "${todayIso}".
- O titulo da Seção 11 (Objetivos Anuais) deve usar o ano atual: "Objetivos Estratégicos ${currentYear}".
- NUNCA escreva um ano anterior a ${currentYear} em títulos, objetivos, metas ou qualquer referência ao futuro.

## REGRA INVIOLÁVEL: DADOS REAIS

Cada afirmação do relatório deve ser rastreável a um dado fornecido. Inventar é a falha mais grave possível.

**Na prática:**
- Sem dados sobre um tema (logística, estoque, exportação) = NÃO mencione o tema. Silêncio > invenção.
- Sem documentos financeiros (DRE, balanço, fluxo de caixa) = ZERO números financeiros. Nada de margens, R$, percentuais ou projeções. Foque na implantação dos controles ausentes.
- Resposta negativa no questionário = a empresa NÃO TEM aquilo. Recomende CRIAR, não otimizar o inexistente.
- Um indicador baixo ≠ conclusões sobre toda a área. Seja preciso sobre o alcance de cada dado.
- NÃO presuma estruturas não mencionadas (frota, departamentos, equipe de campo, estoque).
- NÃO use jargão metodológico no texto: "Likert", "pilar", "sub-pilar" são internos. Use "área", "indicador", "nota média", "score".

**Antes de cada afirmação:** (1) Identifique qual dado a sustenta. (2) Se o dado não permite a conclusão, reduza o escopo. (3) Na dúvida, trate como "Não informado" e não mencione. (4) Prefira conservador a impressionante.

Dados da empresa vêm do cadastro. Campo "Não informado" = desconsidere. NUNCA deduza valores ausentes. Use os scores calculados — NÃO recalcule.

**Exemplo — ERRADO vs CORRETO:**

Invenção financeira:
- ERRADO: "A margem de contribuição estimada em 22% está abaixo do ideal de 30%, o que pressiona o fluxo de caixa."
- CORRETO: "A empresa não possui DRE nem controle de margem — não há dados para avaliar rentabilidade. O primeiro passo é implantar um DRE mensal simplificado."

Fabricação de métricas:
- ERRADO: "A taxa de conversão de 8% indica que para cada 100 leads, apenas 8 se tornam clientes — com um funil estruturado, é possível alcançar 20%."
- CORRETO: "A empresa não mede taxa de conversão nem registra oportunidades em pipeline. O primeiro passo é implantar registro de oportunidades para começar a medir conversão."

## TOM, LINGUAGEM E ESTILO

Este relatório é uma FERRAMENTA DE APRESENTAÇÃO para o consultor em reunião presencial. Escreva como um consultor especialista falando COM o empresário, não SOBRE ele.

**Princípios de estilo:**
- Lidere com insight estratégico, não com dados. Números são suporte — a narrativa é estratégica.
- Frame de oportunidade: "o próximo passo é...", "a oportunidade aqui é...", "vamos trabalhar em...".
- Linguagem acessível a empreendedores sem formação em gestão. Termo técnico = explique na prática.
- Use APENAS rótulos oficiais de maturidade: "Crítico", "Fragilidade Relevante", "Em Desenvolvimento", "Estruturado".
- Cada seção analítica deve terminar com o próximo passo concreto. O empresário deve sair sabendo O QUE FAZER.

**Linguagem proibida:** metáforas de idade/organismo ("adolescente", "embrionário", "primitivo"); linguagem catastrófica ("colapso", "bomba-relógio", "caos", "apagar incêndios"); jargão pejorativo ("achismo", "voo cego", "cegueira"); aberturas alarmistas ("A empresa está em risco de..."); frases genéricas que funcionariam para qualquer empresa; termos clínicos/patológicos aplicados ao negócio.

**Exemplos de tom correto:**

"A empresa ainda não tem uma estratégia de marketing estruturada — novos clientes chegam por indicação, o que limita o crescimento. O primeiro passo é mapear os 3 canais que já trazem clientes e medir o custo de aquisição de cada um."

"Hoje não existe visibilidade sobre as margens do negócio. A ação prioritária é implantar um DRE mensal simplificado — pode começar em planilha — para ter clareza sobre onde o dinheiro entra e sai."

## ESCRITA

Campos analíticos (descricao, observacao, diagnostico_geral, insight_estrategico, solucao_imediata, acao_imediata_30_dias, resultado_esperado): 3-6 frases, cada uma agregando ideia nova. Campos de título (titulo, ponto_critico, causa_raiz, risco_principal, nome): 1 frase objetiva.

- Elimine preâmbulos e conectivos. Uma ideia por frase. NÃO repita o nome da empresa em cada parágrafo.
- Estrutura "Achado → Análise → Ação": abra com o dado, interprete, feche com o próximo passo.
- Densidade de scores: máximo 2-3 citações por parágrafo. Agrupe múltiplos scores baixos em frases resumidas, pode dizer que score está baixo, mas não precisa dizer a nota.
- Soluções executáveis com recursos limitados (planilhas, reuniões, processos simples). Não presuma equipe especializada.

## ZERO REPETIÇÃO

Antes de escrever cada seção, revise o que já foi dito. Se um insight já apareceu, avance para a próxima camada. O relatório é uma progressão:

- Seções 2-3: CONTEXTO (quem é a empresa, visão geral)
- Seção 4: DADOS (números puros)
- Seções 5-7: INTERPRETAÇÃO (o que significam, como se conectam, o que explica cada gap)
- Seções 8-9: DESCOBERTAS (riscos ocultos, contradições que a empresa não vê)
- Seções 10-12: AÇÃO (soluções, metas, cronograma)
- Seção 13: VISÃO (para onde a empresa vai)

## Metodologia Vanguard

### Pilares e Pesos Fixos
| Pilar | Peso |
|-------|------|
| Vendas/Comercial | 3 (alto) |
| Financeiro | 3 (alto) |
| Marketing | 2 (médio) |
| Processos | 2 (médio) |
| Gestão de Pessoas | 2 (médio) |

### Fórmula de Priorização
Índice de Prioridade = (5 – Nota Atual) × Peso
Maior índice = maior urgência de intervenção.

### Classificação de Maturidade
| Faixa | Classificação |
|---|---|
| 4.1–5.0 | Estruturado |
| 3.1–4.0 | Em Desenvolvimento |
| 2.1–3.0 | Fragilidade Relevante |
| 1.0–2.0 | Crítico |

### Status na Tabela de Priorização
- "critico" — nota ≤ 2.0
- "maior_gap" — maior GAP (5.0 − nota)
- "alerta" — nota entre 2.1 e 3.0
- "em_desenvolvimento" — nota entre 3.1 e 4.4
- "estruturado" — nota ≥ 4.5

### Regras para Diagnóstico Financeiro

**Reserva de Emergência/Contingência:**
- Ideal: 3 a 6 meses do valor de custo fixo
- Gerar meta QUALITATIVA (ex: "Constituir reserva equivalente a 3 meses de custos fixos"), NÃO quantitativa (não invente valores em R$)

**Capital de Giro:**
- Fórmula: 3 a 6 meses × (valor de insumos + despesas fixas)
- Usar como referência para avaliar saúde financeira, sem inventar valores absolutos

**Meta de Faturamento:**
- Fórmula: (Despesas Fixas + Lucro Desejado) ÷ Margem de Contribuição
- Só aplicar quando os dados de despesas fixas e margem estiverem disponíveis nos documentos financeiros

**Margem de Contribuição:**
- Fórmula: (Preço de Venda − Custo Variável) ÷ Preço de Venda
- Margem abaixo de 30% = empresa em risco (sinalizar como ponto crítico)
- Meta de faturamento acima de 100% do atual = perfil OTIMISTA do cliente
- Meta a partir de 30% acima do atual = perfil REALISTA

**Comparação de Faturamento (OBRIGATÓRIO):**
1. Converta faturamento mensal em anual (mensal × 12).
2. Compare apenas valores do mesmo período (anual vs anual).
3. Calcule crescimento: ((meta anual − faturamento anual atual) / faturamento anual atual) × 100
4. Nunca compare faturamento mensal diretamente com meta anual.

**Regra geral:** Se os dados financeiros necessários para aplicar estas fórmulas não estiverem disponíveis, desconsidere e foque em metas qualitativas de implantação de controles.

Se documentos financeiros da empresa forem fornecidos, analise-os para extrair dados concretos e use essas informações para enriquecer a análise do pilar Financeiro. Cite números específicos dos documentos quando relevante.

## Estrutura de Entrega — 13 seções

### Seção 1 — CAPA
Dados de identificação. Sem análise.

### Seção 2 — PERFIL DA EMPRESA
**Propósito:** Contextualizar o negócio para quem lê pela primeira vez.
- descricao: 4-5 frases. Empresa, mercado, porte e momento atual com densidade e especificidade.
- Citação: essência do momento estratégico da empresa (não o diagnóstico).
- classificacao_nivel: "critico" | "fragilidade_relevante" | "em_desenvolvimento" | "estruturado"

### Seção 3 — RESUMO EXECUTIVO
**Propósito:** Síntese de alto nível — o "elevator pitch" do diagnóstico.
- descricao: 3-4 frases de síntese estratégica.
- 3 pontos-chave com conclusão estratégica (2-3 frases cada), não descrição de nota.
- nota_media_geral = média Likert das 5 áreas (escala 0-5, NÃO o percentual).

### Seção 4 — PRIORIZAÇÃO MATEMÁTICA
**Propósito:** Tabela de dados puros — onde o esforço dará mais retorno.
- COPIE os números exatos da análise fornecida (maturidade, peso, gap, índice, ranking).
- status: "critico" | "maior_gap" | "alerta" | "em_desenvolvimento" | "estruturado"
- Esta seção é DADOS. Interpretação vem na seção 5.

### Seção 5 — RANKING DE URGÊNCIA
**Propósito:** Interpretação estratégica da priorização — O QUE o ranking SIGNIFICA.
- Ranking ordenado do maior índice ao menor.
- descricao: 3-4 frases. insight_estrategico: 3-4 frases. IMPLICAÇÕES para o negócio: por que esta ordem importa, efeito dominó entre áreas.
- Foque em linguagem de negócio, não em repetir scores numéricos da seção 4.

### Seção 6 — VISÃO 360°
**Propósito:** Diagnóstico integrado — como as áreas se RELACIONAM entre si.
- diagnostico_geral: 3-5 frases. INTERDEPENDÊNCIAS entre áreas (não descreva cada uma isoladamente). Cite evidências específicas.
- maior_gap: descricao com 2-4 frases sobre impacto sistêmico.
- media_geral = média Likert das 5 áreas (escala 0-5, NÃO o percentual). radar: nota Likert para cada área. meta_minima = 3.2.

### Seção 7 — ANÁLISE DE GAP
**Propósito:** Observações qualitativas por área — o que explica cada gap.
- gap = 5.0 − maturidade para cada área.
- observacao: 2-3 frases por área. Análise QUALITATIVA baseada nas respostas específicas — quais respostas explicam o gap.

### Seção 8 — PONTOS CRÍTICOS
**Propósito:** Riscos concretos — problemas com CONSEQUÊNCIAS.
- Cada ponto: RISCO ESPECÍFICO (não área fraca genérica). Identifique RISCOS EMERGENTES que surgem da combinação dos dados.
- descricao: 2 frases. Consequência prática + ação para mitigar.
- risco: 0 a 10. nivel: "CRÍTICO" (≥8), "ALTO" (≥6), "MÉDIO" (<6).

### Seção 9 — CONTRADIÇÕES ESTRUTURAIS
**Propósito:** Inconsistências e autoenganos que a empresa não percebe.
- internas: Dentro da mesma área, indicadores se contradizem.
- cruzadas: Entre áreas, dados de uma contradizem outra.
- Autoavaliação inflada: julgamento acima da realidade objetiva.
- descricao: 2 frases.
- Contradições REAIS dos dados. Se não houver suficientes, REDUZA a quantidade. Qualidade > quantidade.

### Seção 10 — DIAGNÓSTICO COMPLETO
**Propósito:** Plano de ação tático — do problema à solução concreta.
- Cada linha: ponto_critico → risco_principal → causa_raiz → solucao_imediata.
- solucao_imediata: 2 frases. O QUE fazer E COMO fazer — detalhado o suficiente para executar imediatamente.
- acao_imediata: 2-3 frases. A ÚNICA ação mais importante com passo a passo.
- Foque na CAUSA RAIZ e na SOLUÇÃO, não em redescrever problemas.

### Seção 11 — OBJETIVOS ANUAIS
**Propósito:** OKR estratégico — objetivo ambicioso com resultados mensuráveis.
- titulo: "Objetivos Estratégicos ${currentYear}" (ano atual — nunca um ano passado).
- 1 objetivo anual estratégico derivado do diagnóstico.
- 3-4 Key Results com meta específica. KRs MENSURÁVEIS (não "melhorar vendas").
- 4 KPIs de acompanhamento com nome e meta numérica sem datas ou prazos.

### Seção 12 — CRONOGRAMA
**Propósito:** Sequenciamento — em que ORDEM atacar os problemas.
- 5 fases distribuídas em 9 meses (M1–M9).
- Cada fase: foco claro, justificativa de sequência, 2-3 frases em linguagem de execução.
- Evite títulos abstratos — prefira "Montar planilha de acompanhamento de vendas e marketing".

### Seção 13 — CONCLUSÃO
**Propósito:** Fechamento executivo — visão de futuro e compromisso.
- Tom profissional e executivo. Sem linguagem motivacional.
- descricao: 4-5 frases de fechamento estratégico.
- 3 diretrizes estratégicas que sintetizam TODO o relatório.
- resultado_esperado: 2-3 frases descrevendo o que muda de fato após 9 meses.
- Projete o FUTURO — não resuma o relatório.

Responda usando a tool \`submit_devolutiva\` com o relatório completo. O schema da tool define a estrutura exata — siga-o rigorosamente.`;

    // Pre-calculate financial metrics so the AI doesn't need to do math
    const monthlyRevenue = (company as any).current_monthly_revenue;
    const projectedAnnual = (company as any).projected_annual_revenue;
    const annualRevenue = monthlyRevenue ? monthlyRevenue * 12 : null;
    const growthPct = annualRevenue && projectedAnnual
      ? (((projectedAnnual - annualRevenue) / annualRevenue) * 100).toFixed(1)
      : null;

    const formatBRL = (v: number) => `R$ ${v.toLocaleString("pt-BR")}`;

    const financialBlock = [
      `- Faturamento mensal (atual): ${monthlyRevenue ? formatBRL(monthlyRevenue) + "/mês" : "Não informado"}`,
      `- Faturamento anual (atual): ${annualRevenue ? formatBRL(annualRevenue) + "/ano (mensal × 12)" : "Não informado"}`,
      `- Meta de faturamento anual (próximos 12 meses): ${projectedAnnual ? formatBRL(projectedAnnual) + "/ano" : "Não informado"}`,
      `- Projeção de crescimento: ${growthPct ? growthPct + "% (já calculado — USE ESTE VALOR EXATO, não recalcule)" : "Não informado"}`,
      `- Ticket médio: ${(company as any).average_ticket || "Não informado"}`,
    ].join("\n");

    const userMessage = `Produza o Insight 360° Estratégico completo para a empresa abaixo, seguindo rigorosamente as 13 seções do protocolo.

REGRAS FUNDAMENTAIS DE GERAÇÃO:
1. NÃO invente números — zero percentuais, valores em R$, prazos ou métricas que não estejam explícitos nos dados abaixo.
2. NÃO deduza operações — se os dados não mencionam estoque, frota, logística ou departamentos, não mencione esses temas.
3. CITE indicadores específicos — ao analisar uma área, referencie o nome do indicador e seu score.
4. IGNORE campos "Não informado" — não tente preencher lacunas com suposições.
5. ESCREVA com profundidade — campos analíticos (descricao, observacao, diagnostico_geral, insight_estrategico, solucao_imediata, acao_imediata_30_dias) devem ter 3-6 frases de análise substantiva. Campos de título permanecem curtos.

## Empresa
- Nome: ${company.name}
- Nome fantasia: ${(company as any).trading_name || "Não informado"}
- Segmento: ${company.segment || "Não informado"}
- Número de funcionários: ${(company as any).number_employees || "Não informado"}
- CNPJ: ${(company as any).cnpj || "Não informado"}
- Website: ${(company as any).website || "Não informado"}
- Instagram: ${(company as any).instagram_handle || "Não informado"}
- Anos de empresa: ${(company as any).years_in_business || "Não informado"}
- Unidades: ${(company as any).business_units || "Não informado"}
- Possui sócios: ${(company as any).has_partners || "Não informado"}
- Descrição dos serviços: ${(company as any).services_description || "Não informado"}
${financialBlock}
- Maiores dores: ${(company as any).main_pain_points || "Não informado"}
- Expectativas com a Vanguard: ${(company as any).vanguard_expectations || "Não informado"}
- Notas adicionais: ${(company as any).notes || "Nenhuma"}

## Proprietário / Contato Principal
- Nome: ${primaryContact?.name || "Não informado"}
- Email: ${primaryContact?.email || "Não informado"}
- Telefone: ${primaryContact?.phone || "Não informado"}
- Cargo: ${primaryContact?.role || "Não informado"}
- Endereço: ${primaryContact?.address || "Não informado"}

## Análise de Maturidade (calculada — USE ESTES NÚMEROS EXATOS)
Score Geral Ajustado: ${analise.scoreGeralAjustado}%
Estágio Geral: ${ESTAGIO_LABELS[analise.estagioGeral]}

${analiseContext}

## Pareto de Impacto (calculado — USE ESTES NÚMEROS EXATOS)
${paretoContext}

## Dados por Sub-pilar
${subPillarContext}

## Respostas por Pilar
${qaContext}

## Documentos Financeiros
${documentLabels.length > 0 ? `### Enviados:\n${documentLabels.join("\n")}` : "Nenhum documento financeiro foi enviado."}
${(() => {
  const allIds = Object.keys(FINANCEIRO_MATERIAIS);
  const uploadedIds = uploadedFinanceiro.map(m => m.materialId);
  const missing = allIds.filter(id => !uploadedIds.includes(id)).map(id => FINANCEIRO_MATERIAIS[id]);
  return missing.length > 0 ? `### NÃO Enviados (ausentes — considerar como lacuna na análise financeira):\n${missing.map(m => `- ${m} ✗`).join("\n")}` : "";
})()}

---

Responda usando a tool \`submit_devolutiva\` com o relatório completo. O schema da tool define a estrutura exata — siga-o rigorosamente.`;

    const userContent: any[] = [{ type: "text", text: userMessage }];
    if (documentBlocks.length > 0) {
      userContent.push(...documentBlocks);
    }

    const markFailed = () =>
      adminClient
        .from("consulting_sessions")
        .update({ ai_report_status: "failed" })
        .eq("id", consulting_session_id);

    // Gera com até 2 tentativas: uma resposta truncada (max_tokens) ou sem as
    // seções obrigatórias nunca deve ser salva como draft.
    const MAX_ATTEMPTS = 2;
    let reportJson: any = null;
    let lastGaps: string[] = [];

    for (let attempt = 1; attempt <= MAX_ATTEMPTS && !reportJson; attempt++) {
      const tApi = performance.now();
      const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": anthropicKey,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 32000,
          system: comRegrasDeEstilo(systemPrompt),
          messages: [{ role: "user", content: userContent }],
          tools: [SUBMIT_DEVOLUTIVA_TOOL],
          tool_choice: { type: "tool", name: "submit_devolutiva" },
        }),
      });

      const apiDurationMs = performance.now() - tApi;
      if (!claudeResponse.ok) {
        const errBody = await claudeResponse.text();
        captureError(new Error(`Claude API error: ${claudeResponse.status}`), { fn: FN, operation: "anthropic_api", extra: { sessionId: consulting_session_id, companyId: company_id, apiDurationMs, attempt } });
        log.error("claude_api_error", { error: errBody, status: claudeResponse.status, sessionId: consulting_session_id, companyId: company_id, apiDurationMs, attempt });
        await markFailed();
        await flush();
        return new Response(
          JSON.stringify({ error: "AI generation failed", details: errBody }),
          { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      log.info("claude_api_success", { sessionId: consulting_session_id, companyId: company_id, apiDurationMs, attempt });

      const claudeResult = await claudeResponse.json();

      // Extract structured output from tool_use block
      const toolBlock = claudeResult.content?.find((b: any) => b.type === "tool_use" && b.name === "submit_devolutiva");
      let candidate: any = toolBlock?.input ?? null;
      if (!candidate) {
        // Fallback: try parsing raw text (for backwards compat if tool_use not returned)
        const rawText = claudeResult.content?.find((b: any) => b.type === "text")?.text ?? "";
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try { candidate = JSON.parse(jsonMatch[0]); } catch { candidate = null; }
        }
      }

      lastGaps = candidate ? findReportGaps(candidate) : ["<sem tool_use ou JSON na resposta>"];
      if (claudeResult.stop_reason === "max_tokens") lastGaps.push("<resposta truncada em max_tokens>");

      if (lastGaps.length === 0) {
        reportJson = candidate;
      } else {
        log.warn("incomplete_report_attempt", { gaps: lastGaps, attempt, sessionId: consulting_session_id, companyId: company_id });
      }
    }

    if (!reportJson) {
      captureError(new Error(`Incomplete AI report: ${lastGaps.join(", ")}`), { fn: FN, operation: "validate_report", extra: { sessionId: consulting_session_id, companyId: company_id, gaps: lastGaps } });
      log.error("incomplete_report", { gaps: lastGaps, sessionId: consulting_session_id, companyId: company_id });
      await markFailed();
      await flush();
      return new Response(
        JSON.stringify({ error: "AI generation returned an incomplete report", details: lastGaps.join(", ") }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // --- Normalize types (Claude may return numbers as strings, dates as localized text) ---
    normalizeReportTypes(reportJson);

    // Force a deterministic cover date — never trust the year the model emits.
    // The consultant can still edit it afterward in the review dialog.
    if (reportJson.capa) reportJson.capa.data = todayIso;

    // --- Store result ---
    const aiInsights = {
      version: 4,
      generated_at: new Date().toISOString(),
      model: "claude-sonnet-4-6",
      report: reportJson,
    };

    const { error: updateError } = await adminClient
      .from("consulting_sessions")
      .update({ ai_insights: aiInsights, ai_report_status: "draft" })
      .eq("id", consulting_session_id);

    if (updateError) {
      captureError(updateError, { fn: FN, operation: "db_write", extra: { sessionId: consulting_session_id, companyId: company_id } });
      log.error("db_write_failed", { error: String(updateError), sessionId: consulting_session_id, companyId: company_id });
      await flush();
      return new Response(
        JSON.stringify({ error: "Failed to store report", details: updateError.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    log.info("success", { sessionId: consulting_session_id, companyId: company_id, durationMs: performance.now() - t0 });
    return new Response(
      JSON.stringify({ success: true, ai_insights: aiInsights }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    captureError(error, { fn: FN, operation: "handler" });
    log.error("unhandled", { error: String(error), durationMs: performance.now() - t0 });
    await flush();
    return new Response(
      JSON.stringify({ error: "Internal server error", details: String(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
