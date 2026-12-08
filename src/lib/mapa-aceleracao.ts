/**
 * Mapa de Aceleração de Receita (`/mapa-aceleracao-de-receita`) — leitura
 * dos questionários preenchidos pelos leads, para a tela do admin.
 *
 * Os dados vivem no schema `leads`, gravados pelas edge functions
 * `submit-mini-quiz` e `track-mini-quiz-progress`:
 *   leads.leads                  contato (1 por e-mail + produto)
 *   leads.mini_quiz_profile      perfil da empresa (1 por lead)
 *   leads.mini_quiz_progress     andamento — existe também para quem não terminou
 *   leads.mini_quiz_submissions  resultado final (pode haver mais de 1; vale o mais recente)
 */
import { miniQuizPilares } from "@/data/mini-quiz-perguntas";

export const MAPA_ACELERACAO_SLUG = "mapa-aceleracao-de-receita";

/** Em que ponto do quiz o lead parou (`MiniQuizPhase` do useMiniQuiz). */
export const ETAPA_LABELS: Record<string, string> = {
  "lead-form": "Cadastro",
  "how-it-works": "Introdução",
  "pillar-intro": "Abertura de pilar",
  questions: "Respondendo perguntas",
  "pillar-complete": "Fim de pilar",
  results: "Resultado",
};

/** Campos do perfil da empresa, na ordem em que a tela mostra. */
export const PERFIL_CAMPOS = [
  ["empresa", "Empresa"],
  ["cnpj", "CNPJ"],
  ["segmento", "Segmento"],
  ["numero_funcionarios", "Nº de funcionários"],
  ["faturamento_medio", "Faturamento médio"],
  ["ticket_medio", "Ticket médio"],
  ["quantos_vendedores", "Vendedores"],
  ["possui_crm", "Possui CRM"],
  ["utiliza_ia", "Utiliza IA"],
  ["gestor_projetos", "Gestor de projetos"],
  ["area_governanca", "Área de governança"],
  ["area_sucesso_cliente", "Área de sucesso do cliente"],
  ["trafego_pago", "Tráfego pago"],
  ["melhor_canal_aquisicao", "Melhor canal de aquisição"],
  ["diferencial_empresa", "Diferencial da empresa"],
] as const;

export type PerfilCampo = (typeof PERFIL_CAMPOS)[number][0];
export type MiniQuizPerfil = { lead_id: string } & Partial<Record<PerfilCampo, string | null>>;

export interface MiniQuizResultado {
  id: string;
  created_at: string;
  score_geral: number;
  estagio_geral: string;
  gargalo_principal: string;
  scores?: Record<string, number> | null;
  respostas?: Record<string, number> | null;
}

export interface MiniQuizProgresso {
  phase: string;
  updated_at: string;
  completed_at: string | null;
  answers?: Record<string, number> | null;
}

/** Linha como vem da API (lead + recursos embutidos). */
export interface LeadMapaRow {
  id: string;
  created_at: string;
  email: string;
  full_name: string | null;
  telefone: string | null;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  utm_content: string | null;
  // PostgREST devolve objeto para relação 1:1 (lead_id é PK) — mas aceita
  // array também, para não quebrar se a detecção mudar.
  mini_quiz_profile: MiniQuizPerfil | MiniQuizPerfil[] | null;
  mini_quiz_progress: MiniQuizProgresso | MiniQuizProgresso[] | null;
  mini_quiz_submissions: MiniQuizResultado[] | null;
}

export type Situacao = "concluido" | "incompleto";

export interface LeadMapa {
  id: string;
  cadastradoEm: string;
  nome: string;
  email: string;
  telefone: string | null;
  empresa: string | null;
  segmento: string | null;
  faturamento: string | null;
  situacao: Situacao;
  etapa: string | null;
  ultimaAtividade: string;
  resultado: MiniQuizResultado | null;
  utm: { source: string | null; medium: string | null; campaign: string | null; content: string | null };
}

function umOuNenhum<T>(v: T | T[] | null | undefined): T | null {
  if (Array.isArray(v)) return v[0] ?? null;
  return v ?? null;
}

/** Resultado mais recente — um lead pode refazer o quiz. */
export function resultadoMaisRecente(
  submissions: MiniQuizResultado[] | null | undefined,
): MiniQuizResultado | null {
  if (!submissions || submissions.length === 0) return null;
  return [...submissions].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
}

export function normalizarLead(row: LeadMapaRow): LeadMapa {
  const perfil = umOuNenhum(row.mini_quiz_profile);
  const progresso = umOuNenhum(row.mini_quiz_progress);
  const resultado = resultadoMaisRecente(row.mini_quiz_submissions);
  const datas = [row.created_at, progresso?.updated_at, resultado?.created_at].filter(
    (d): d is string => !!d,
  );
  return {
    id: row.id,
    cadastradoEm: row.created_at,
    nome: row.full_name?.trim() || row.email,
    email: row.email,
    telefone: row.telefone,
    empresa: perfil?.empresa ?? null,
    segmento: perfil?.segmento ?? null,
    faturamento: perfil?.faturamento_medio ?? null,
    situacao: resultado ? "concluido" : "incompleto",
    etapa: progresso?.phase ?? null,
    ultimaAtividade: datas.sort().at(-1) ?? row.created_at,
    resultado,
    utm: {
      source: row.utm_source,
      medium: row.utm_medium,
      campaign: row.utm_campaign,
      content: row.utm_content,
    },
  };
}

export type FiltroSituacao = "todos" | Situacao;

export function filtrarLeads(
  leads: LeadMapa[],
  busca: string,
  situacao: FiltroSituacao,
): LeadMapa[] {
  const termo = busca.trim().toLowerCase();
  return leads.filter((l) => {
    if (situacao !== "todos" && l.situacao !== situacao) return false;
    if (!termo) return true;
    return [l.nome, l.email, l.empresa, l.telefone]
      .filter(Boolean)
      .some((v) => (v as string).toLowerCase().includes(termo));
  });
}

export interface ResumoMapa {
  total: number;
  concluidos: number;
  incompletos: number;
  /** Média do score geral (1 a 5) de quem concluiu; null sem concluídos. */
  scoreMedio: number | null;
}

export function resumirLeads(leads: LeadMapa[]): ResumoMapa {
  const notas = leads
    .map((l) => l.resultado?.score_geral)
    .filter((n): n is number => typeof n === "number");
  return {
    total: leads.length,
    concluidos: leads.filter((l) => l.situacao === "concluido").length,
    incompletos: leads.filter((l) => l.situacao === "incompleto").length,
    scoreMedio:
      notas.length > 0
        ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10
        : null,
  };
}

export interface PerguntaRespondida {
  id: string;
  texto: string;
  nota: number | null;
}

export interface PilarRespostas {
  pilarId: string;
  pilar: string;
  perguntas: PerguntaRespondida[];
  respondidas: number;
  /** Média das notas respondidas (1 a 5); null se nenhuma. */
  media: number | null;
}

/**
 * Cruza as respostas gravadas (`{ "mq-vend-1": 4, ... }`) com as perguntas
 * do quiz, na ordem do quiz. Perguntas sem resposta vêm com `nota: null`
 * (lead que parou no meio). Códigos que não existem mais no quiz atual vão
 * para `foraDoQuiz`, para não sumirem da tela.
 */
export function agruparRespostas(respostas: Record<string, unknown> | null | undefined): {
  pilares: PilarRespostas[];
  foraDoQuiz: Array<{ id: string; nota: number | null }>;
} {
  const mapa = respostas && typeof respostas === "object" ? respostas : {};
  const nota = (v: unknown) => (typeof v === "number" ? v : null);
  const conhecidas = new Set<string>();

  const pilares = miniQuizPilares.map((p) => {
    const perguntas = p.perguntas.map((q) => {
      conhecidas.add(q.id);
      return { id: q.id, texto: q.texto, nota: nota(mapa[q.id]) };
    });
    const notas = perguntas.map((q) => q.nota).filter((n): n is number => n !== null);
    return {
      pilarId: p.id,
      pilar: p.nome,
      perguntas,
      respondidas: notas.length,
      media:
        notas.length > 0
          ? Math.round((notas.reduce((a, b) => a + b, 0) / notas.length) * 10) / 10
          : null,
    };
  });

  const foraDoQuiz = Object.entries(mapa)
    .filter(([id]) => !conhecidas.has(id))
    .map(([id, v]) => ({ id, nota: nota(v) }));

  return { pilares, foraDoQuiz };
}

/** Nome do pilar a partir do id gravado em `scores` (ex.: "vendas" → "Vendas"). */
export function nomeDoPilar(pilarId: string): string {
  return miniQuizPilares.find((p) => p.id === pilarId)?.nome ?? pilarId;
}

export const TOTAL_PERGUNTAS = miniQuizPilares.reduce((n, p) => n + p.perguntas.length, 0);
