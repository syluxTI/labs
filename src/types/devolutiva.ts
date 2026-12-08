// =============================================
// INSIGHT 360° ESTRATÉGICO v4 — 13-section structure
// =============================================

// --- Section 1: CAPA ---
export interface CapaSection {
  empresa: string;
  subtitulo: string; // e.g. "Insight 360° Estratégico — Diagnóstico de Maturidade Empresarial"
  marca: string;
  data: string;
}

// --- Section 2: PERFIL DA EMPRESA ---
export interface PerfilEmpresaSection {
  descricao: string;
  proprietario: string;
  faturamento_medio: string;
  segmento: string;
  momento_estrategico: string;
  localizacao: string;
  classificacao_geral: string; // e.g. "Fragilidade Relevante (2,87)"
  classificacao_nivel: 'critico' | 'fragilidade_relevante' | 'em_desenvolvimento' | 'estruturado';
  citacao: string; // italic quote
}

// --- Section 3: RESUMO EXECUTIVO ---
export interface ResumoExecutivoSection {
  titulo: string;
  descricao: string;
  pontos_chave: string[]; // 3 numbered key findings
  nota_media_geral: number;
}

// --- Section 4: PRIORIZAÇÃO MATEMÁTICA ---
export type StatusMaturidade = 'critico' | 'maior_gap' | 'fragilidade_relevante' | 'alerta' | 'em_desenvolvimento' | 'estruturado';

export interface PriorizacaoLinha {
  area: string;
  maturidade: number;
  status: StatusMaturidade;
  peso: number;
  gap: number;
  indice: number;
  ranking: number;
}

export interface PriorizacaoSection {
  titulo: string; // e.g. "Onde Investir Primeiro? A Matemática Responde"
  tabela: PriorizacaoLinha[];
  foco_estrategico: string;
  foco_estrategico_indice: number;
}

// --- Section 5: RANKING DE URGÊNCIA ---
export interface RankingUrgenciaSection {
  titulo: string; // e.g. "Ranking de Urgência de Intervenção"
  descricao: string;
  ranking: Array<{ area: string; indice: number }>;
  insight_estrategico: string;
}

// --- Section 6: VISÃO 360° ---
export interface Visao360Section {
  titulo: string;
  diagnostico_geral: string;
  maior_gap: { area: string; nota: number; descricao: string };
  media_geral: number;
  meta_minima: number;
  radar: Array<{ area: string; nota: number }>;
}

// --- Section 7: ANÁLISE DE GAP ---
export interface GapLinha {
  area: string;
  maturidade: number;
  gap: number;
  observacao: string;
}

export interface AnaliseGapSection {
  titulo: string;
  tabela: GapLinha[];
}

// --- Section 8: PONTOS CRÍTICOS ---
export interface PontoCritico {
  titulo: string;
  descricao: string;
  risco: number; // 0-10
  nivel: string; // "CRÍTICO" | "ALTO" | "MÉDIO"
}

export interface PontosCriticosSection {
  titulo: string;
  pontos: PontoCritico[];
}

// --- Section 9: CONTRADIÇÕES ESTRUTURAIS ---
export interface ContradicaoInterna {
  area: string;
  evidencia: string;
  interpretacao: string;
}

export interface ContradicaoCruzada {
  area_a: string;
  area_b: string;
  evidencia: string;
  risco: string;
}

export interface PercepcaoInflada {
  area: string;
  pontos_criticos: string;
  impacto: string;
}

export interface ContradicoesSection {
  titulo: string; // e.g. "Contradições que Travam o Crescimento"
  internas: ContradicaoInterna[];
  cruzadas: ContradicaoCruzada[];
  percepcao_inflada: PercepcaoInflada[];
}

// --- Section 10: DIAGNÓSTICO COMPLETO ---
export interface DiagnosticoCompletoLinha {
  ponto_critico: string;
  risco_principal: string;
  causa_raiz: string;
  solucao_imediata: string;
}

export interface DiagnosticoCompletoSection {
  titulo: string; // e.g. "Diagnóstico Completo: Risco → Causa → Solução"
  tabela: DiagnosticoCompletoLinha[];
  acao_imediata_30_dias: string;
}

// --- Section 11: OBJETIVOS ANUAIS ---
export interface KeyResult {
  id: string;
  descricao: string;
  meta: string;
  prazo: string;
}

export interface KpiCard {
  nome: string;
  meta: string;
}

export interface ObjetivosAnuaisSection {
  titulo: string; // creative page title e.g. "Blindar a Saúde Financeira"
  objetivo_anual: string;
  key_results: KeyResult[];
  kpis: KpiCard[];
}

// --- Section 12: CRONOGRAMA ---
export interface FaseCronograma {
  fase: number;
  nome: string;
  periodo: string;
  foco: string;
}

export interface CronogramaSection {
  titulo: string; // e.g. "Plano de Ação em 5 Ondas Sequenciais"
  fases: FaseCronograma[];
}

// --- Section 13: CONCLUSÃO ---
export interface ConclusaoSection {
  titulo: string;
  descricao: string;
  diretrizes: Array<{ titulo: string; descricao: string }>; // 3 items
  resultado_esperado: string;
}

// --- Top-level Report (13 sections) ---
export interface Insight360Report {
  capa: CapaSection;
  perfil_empresa: PerfilEmpresaSection;
  resumo_executivo: ResumoExecutivoSection;
  priorizacao_matematica: PriorizacaoSection;
  ranking_urgencia: RankingUrgenciaSection;
  visao_360: Visao360Section;
  analise_gap: AnaliseGapSection;
  pontos_criticos: PontosCriticosSection;
  contradicoes: ContradicoesSection;
  diagnostico_completo: DiagnosticoCompletoSection;
  objetivos_anuais: ObjetivosAnuaisSection;
  cronograma: CronogramaSection;
  conclusao: ConclusaoSection;
}

export interface AiInsightsReport {
  version: number;
  generated_at: string;
  model: string;
  report: Insight360Report;
}
