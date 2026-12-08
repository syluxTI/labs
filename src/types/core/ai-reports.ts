/**
 * Base types shared by every AI-generated CORE report.
 *
 * Each report is produced by a dedicated Edge Function (agent). The Edge
 * Function reads domain data from the DB, calls Claude, and persists the
 * result in `core.artifacts.content.ai_report` using the wrapper below.
 *
 * The PDF renderer reads `ai_report.report` to produce the final document.
 */

import type { Pilar } from "@/lib/core-methodology";

/** Common envelope for any generated report. */
export interface ReportWrapper<TReport> {
  version: 1;
  generated_at: string; // ISO
  model: string;
  report: TReport;
}

/** Cover page data common to every document. */
export interface ReportCapa {
  empresa: string;
  data: string; // dd/mm/yyyy
  consultor: string | null;
  subtitulo: string;
}

/** Metadata available to every agent. Included in the user message. */
export interface AgentContext {
  empresa: string;
  segmento: string | null;
  ciclo_maturidade: string;
  fase_atual: string;
  consultor: string | null;
  dono: string | null;
}

// ─────────────────────────────────────────────────────────────────────
// 1. Diagnóstico Estrutural — AI (deck de 15 slides, wrapper version 2)
// ─────────────────────────────────────────────────────────────────────

/**
 * Conteúdo do RELATÓRIO DE INTELIGÊNCIA — Diagnóstico Estrutural CORE.
 *
 * Cada campo alimenta um slide do deck 16:9 (modelo: Tech Distribuidora).
 * A regra de sempre: **nenhum score vive aqui.** Índice CORE, nota por pilar,
 * papel no ciclo, corte e impacto entram no PDF via `DiagnosticoDocumentoVM`
 * (banco), nunca pela IA. O que a IA escreve são leituras, sínteses e
 * estimativas analíticas — e as estimativas (perdas em R$) são números
 * NOVOS, ancorados nas evidências, que não existem no banco.
 *
 * Relatórios com wrapper `version: 1` (formato A4 antigo) não são renderizáveis
 * por este deck — o PDF detecta e pede regeração.
 */
export interface DiagnosticoEstruturalReport {
  capa: ReportCapa;
  /** Slide 2 — Sumário executivo: a jornada da empresa em 3 tempos. */
  sumario: {
    quem_somos: { titulo: string; texto: string };
    onde_estamos: { titulo: string; texto: string };
    onde_queremos_chegar: { titulo: string; texto: string };
    /**
     * 3 destaques qualitativos da faixa inferior (ex.: "MOTOR COMERCIAL" /
     * "Improvisado (8% Conv.)"). O 4º chip — SCORE CORE — é injetado pelo PDF
     * a partir da matriz.
     */
    destaques: Array<{ label: string; valor: string }>;
  };
  /** Slide 3 — Visão estrutural: o fluxo do sistema. */
  fluxo_sistema: {
    /** Os 4 pilares na ordem causal da cascata, cada um com sua etiqueta
     * (ex.: gestao → "PONTO DE FALHA"). O box PERDA é fixo no fim. */
    cadeia: Array<{ pilar: Pilar; tag: string }>;
    /** Parágrafo "Interdependência sistêmica e efeito cascata". */
    efeito_cascata: string;
  };
  /** Slide 4 — Análise de coerência: matriz de contradições (1 linha/pilar). */
  matriz_contradicoes: Array<{
    pilar: Pilar;
    percepcao_interna: string;
    realidade_operacional: string;
    evidencia_tecnica: string;
    leitura_core: string;
  }>;
  /** Slides 5-8 — Força de atuação, um slide por pilar. Score vem do VM. */
  forca_por_pilar: Array<{
    pilar: Pilar;
    contradicao: { titulo: string; texto: string };
    sintomas: { titulo: string; texto: string };
    causa_raiz: { titulo: string; texto: string };
  }>;
  /** Slide 9 — Mapa de perdas. Valores em R$/mês são ESTIMATIVAS da IA
   * ancoradas nas evidências; o PDF calcula real e total por aritmética
   * (real = potencial − Σ perdas), nunca pede o total pronto. */
  mapa_perdas: {
    potencial_mensal_brl: number;
    perdas: Array<{ titulo: string; valor_brl: number; descricao: string }>;
  };
  /** Slide 10 — Árvore de causa raiz (análise textual). */
  arvore_causa_raiz: {
    sintomas_visiveis: string;
    causas_imediatas: string;
    causas_subjacentes: string;
    /** Frase curta do banner amarelo (ex.: "AUSÊNCIA DE SISTEMA"). */
    causa_raiz_fundamental: string;
  };
  /**
   * Slide 11 — Prioridade e foco do ciclo.
   *
   * O "por que este pilar entrou/ficou de fora" NÃO vive aqui: sai do
   * artifact `matriz_justificativa` (o mesmo texto da tela de Score de
   * Maturidade), e o quadrante sai do VM. Sobra o único conteúdo que não
   * existe em nenhum dos dois: o que o ciclo deliberadamente NÃO fará.
   */
  prioridade_foco: {
    exclusoes_texto: string;
  };
  /** Slide 12 — O sistema em movimento (cards da direita; o resto é fixo). */
  sistema_em_movimento: {
    prioridades: Array<{ titulo: string; metrica: string; nota: string }>;
    /** Linhas do card amarelo "Sistema alinhado". */
    resultado: string[];
  };
  /**
   * Slides de OKR — um slide por objetivo.
   *
   * Quantidade de objetivos vem da regra de corte da matriz: 1 pilar no ciclo
   * → 3 objetivos; 2 pilares → 2 objetivos por pilar (4 no total). Cada
   * objetivo carrega seus KRs (3 a 5) e seus KPIs de acompanhamento (2 a 4).
   */
  okr: {
    objetivos: Array<{
      pilar: Pilar;
      objetivo: string;
      krs: Array<{ descricao: string; meta: string }>;
      kpis: Array<{ nome: string; valor_atual: string; meta: string }>;
    }>;
  };
  /** Slide 14 — Cronograma de implementação (16 semanas). */
  cronograma: Array<{
    nome: string;
    semana_inicio: number;
    semana_fim: number;
    foco: string;
  }>;
  /** Slide 15 — Fecho. `destaque` é o trecho da frase pintado de amarelo;
   * precisa ocorrer literalmente dentro de `frase`. */
  fecho: { frase: string; destaque: string };
}

/**
 * OKR normalizado para leitura.
 *
 * Relatórios gerados antes da estrutura de múltiplos objetivos trazem um
 * `okr` de objetivo único (`{objetivo, krs, kpis}`). Em vez de forçar
 * regeração, eles são lidos como uma lista de um item — o documento continua
 * saindo, só com um slide de OKR em vez de três.
 */
export function objetivosDoOkr(
  okr: DiagnosticoEstruturalReport["okr"] | undefined,
  pilarPadrao: Pilar,
): DiagnosticoEstruturalReport["okr"]["objetivos"] {
  if (!okr) return [];
  if (Array.isArray(okr.objetivos)) return okr.objetivos;
  const legado = okr as unknown as {
    objetivo?: string;
    krs?: Array<{ descricao: string; meta: string }>;
    kpis?: Array<{ nome: string; valor_atual: string; meta: string }>;
  };
  if (!legado.objetivo) return [];
  return [
    {
      pilar: pilarPadrao,
      objetivo: legado.objetivo,
      krs: legado.krs ?? [],
      kpis: legado.kpis ?? [],
    },
  ];
}

/** O deck só renderiza o formato novo — v1 (A4) pede regeração. */
export function isDiagnosticoDeckReport(
  r: unknown,
): r is DiagnosticoEstruturalReport {
  if (!r || typeof r !== "object") return false;
  const o = r as Record<string, unknown>;
  return (
    !!o.sumario &&
    !!o.fluxo_sistema &&
    Array.isArray(o.forca_por_pilar) &&
    !!o.mapa_perdas &&
    !!o.okr
  );
}

// ─────────────────────────────────────────────────────────────────────
// 2. Mapa de Decisão — AI
// ─────────────────────────────────────────────────────────────────────

export interface MapaDecisaoReport {
  capa: ReportCapa;
  contexto: string; // por que estamos decidindo agora
  hipoteses_priorizadas: Array<{
    ranking: number;
    pilar: Pilar;
    titulo: string;
    impact_score: number;
    viability_score: number;
    real_priority: number;
    comentario_consultor: string;
  }>;
  decisao: {
    pilar_principal: Pilar;
    pilar_secundario: Pilar | null;
    justificativa: string; // narrativa
    riscos: string[];
    proximos_30_dias: string[];
  };
  ownership: Array<{
    pilar: Pilar;
    responsavel_nome: string;
    cargo: string | null;
  }>;
  compromissos_das_partes: {
    core: string[];
    cliente: string[];
  };
}

// ─────────────────────────────────────────────────────────────────────
// 3. Blueprint da Área — AI (por pilar)
// ─────────────────────────────────────────────────────────────────────

export interface BlueprintReport {
  capa: ReportCapa;
  pilar: Pilar;
  proposito_no_negocio: string; // 1-2 parágrafos
  conexao_outros_pilares: string; // 1-2 parágrafos
  estrutura_funcional: {
    papeis: Array<{ nome: string; responsabilidades: string[] }>;
    atividades_criticas: string[];
  };
  processos_criticos: Array<{
    nome: string;
    descricao: string;
    dono: string;
  }>;
  indicadores_gerenciais: Array<{
    nome: string;
    o_que_mede: string;
    uso_na_gestao: string;
  }>;
  estado_atual: string; // narrativa
  estado_alvo_fim_ciclo: string; // narrativa
  gap_analysis: Array<{ dimensao: string; gap: string }>;
  diretrizes_execucao: string[];
  /**
   * Fluxo estrutural da área — o desenho que a tela de Arquitetura renderiza
   * como camadas (Entrada → Execução e Controle → Saída e Feedback), cada uma
   * com seus nós (R/A + critérios), a régua de etapas e o trio
   * gargalo → intervenção → meta. Opcional: relatórios gerados antes deste
   * campo existir caem no fallback por `processos_criticos`.
   */
  fluxo_estrutural?: BlueprintFluxoEstrutural;
}

export interface BlueprintFluxoNo {
  titulo: string;
  /** Quem executa (R). Nome de papel ou pessoa. */
  responsavel: string;
  /** Quem aprova (A). `null` quando o nó não tem aprovação formal. */
  aprovador: string | null;
  /** 3-4 critérios/regras do nó, uma frase cada. */
  itens: string[];
}

export interface BlueprintFluxoCamada {
  /** Ex.: "Entrada do sistema", "Execução e controle", "Saída e feedback". */
  nome: string;
  nos: BlueprintFluxoNo[];
}

export interface BlueprintFluxoEstrutural {
  camadas: BlueprintFluxoCamada[];
  /** Fluxo resumido em etapas sequenciais (5-8 palavras curtas). */
  etapas: string[];
  gargalo_original: { titulo: string; texto: string };
  intervencao_core: { titulo: string; texto: string };
  meta_fim_ciclo: { titulo: string; texto: string };
}

// ─────────────────────────────────────────────────────────────────────
// 4. OKR — AI (por pilar)
// ─────────────────────────────────────────────────────────────────────

export interface OKRReport {
  capa: ReportCapa;
  pilar: Pilar;
  contexto: string; // por que esse OKR faz sentido agora
  objetivo: {
    declaracao: string;
    por_que_importa: string;
  };
  key_results: Array<{
    numero: number;
    declaracao: string;
    baseline: string;
    alvo: string;
    prazo: string;
    como_medir: string;
    risco_principal: string;
    /**
     * Nome EXATO do KPI (ficha de KPIs do pilar) que mede este KR — é por
     * ele que a tela de Arquitetura liga o KR à última medição e desenha o
     * progresso. `null` quando o KR não tem KPI correspondente.
     */
    kpi?: string | null;
  }>;
  dependencias: string[]; // o que precisa estar em pé para atingir
  sugestoes_checkpoint: string[]; // quando e como revisar
}

// ─────────────────────────────────────────────────────────────────────
// 5. Plano de 16 Semanas — AI (por pilar)
// ─────────────────────────────────────────────────────────────────────

export interface Plano16SemanasReport {
  capa: ReportCapa;
  pilar: Pilar;
  visao_geral: string;
  fases: Array<{
    nome: string; // "Estruturação base", "Disciplina", "Otimização", "Consolidação"
    semanas_range: string; // "1-4"
    foco: string; // narrativa
    semanas: Array<{
      numero: number;
      acoes: Array<{
        texto: string;
        dono: string;
        entregavel: string;
      }>;
    }>;
    criterio_avanco: string;
  }>;
  riscos_principais: Array<{ fase: string; risco: string; mitigacao: string }>;
  dicas_de_execucao: string[];
}

// ─────────────────────────────────────────────────────────────────────
// AI report artifact types map
// ─────────────────────────────────────────────────────────────────────

/** Artifact types used for AI-generated reports (stored in core.artifacts). */
export type AIReportArtifactType =
  | "diagnostico_estrutural_report"
  | "mapa_decisao_report"
  | "blueprint_report"
  | "okr_report"
  | "plano_16_semanas_report"
  | "relatorio_evolucao_report"
  | "relatorio_final_report"
  | "pestel_completo_report";

// ─────────────────────────────────────────────────────────────────────
// 6. Relatório de Evolução Mensal — AI (Execução Guiada · Controle)
// ─────────────────────────────────────────────────────────────────────

export interface RelatorioEvolucaoReport {
  capa: ReportCapa;
  mes_referencia: string; // "Maio/2026" etc.
  periodo: { inicio: string; fim: string }; // ISO dates
  resumo_executivo: string;
  progresso_por_pilar: Array<{
    pilar: Pilar;
    resumo: string;
    kpis: Array<{
      nome: string;
      baseline: string;
      valor_atual: string;
      alvo: string;
      tendencia: "positiva" | "estavel" | "negativa";
    }>;
    acoes_concluidas: number;
    acoes_pendentes: number;
    acoes_atrasadas: number;
  }>;
  pontos_de_atencao: string[];
  decisoes_do_periodo: string[];
  agenda_proximas_semanas: string[];
}

// ─────────────────────────────────────────────────────────────────────
// 7. Relatório Final CORE — AI (Fase 6)
// ─────────────────────────────────────────────────────────────────────

export interface RelatorioFinalReport {
  capa: ReportCapa;
  sumario_executivo: string;
  jornada_do_ciclo: string; // narrativa do que foi feito
  estado_inicial: {
    resumo: string;
    scores_por_pilar: Array<{ pilar: Pilar; score: number }>;
    principais_gargalos: string[];
  };
  estado_final: {
    resumo: string;
    scores_por_pilar: Array<{ pilar: Pilar; score: number }>;
    conquistas: string[];
  };
  comparativo_por_pilar: Array<{
    pilar: Pilar;
    score_inicial: number;
    score_final: number;
    delta: number;
    comentario: string;
  }>;
  resultados_dos_kr: Array<{
    pilar: Pilar;
    kr: string;
    baseline: string;
    alvo: string;
    resultado: string;
    status: "atingido" | "parcial" | "nao_atingido";
  }>;
  aprendizados: string[];
  recomendacoes_proximo_ciclo: string[];
  conclusao: string;
  /**
   * Seções do Parecer Executivo (tela de Consolidação). Opcionais: relatórios
   * antigos não as têm e a tela cai nos campos acima.
   */
  /** O que ficou pendente — entrada para o próximo ciclo. */
  pendencias?: string[];
  /** Leitura qualitativa do consultor, em parágrafos. */
  leitura_do_consultor?: string[];
  recomendacao_proximo_ciclo?: {
    pilares_candidatos: { titulo: string; texto: string };
    criterios_entrada: string[];
    fora_do_escopo: string[];
  };
  /** Condição de risco — o que pode comprometer o próximo ciclo. */
  condicao_de_risco?: string;
  /** Posicionamento do consultor ao encerrar o ciclo (citação curta). */
  posicionamento_final?: string;
}

// ─────────────────────────────────────────────────────────────────────
// 8. PESTEL Completo — AI (Fase 6)
// ─────────────────────────────────────────────────────────────────────

export interface PestelCompletoReport {
  capa: ReportCapa;
  introducao: string; // por que PESTEL agora, depois de 6 meses dentro do cliente
  dimensoes: Array<{
    id:
      | "politico"
      | "economico"
      | "social"
      | "tecnologico"
      | "ambiental"
      | "legal";
    label: string;
    panorama: string; // 1-2 parágrafos
    fatores_relevantes: string[];
    riscos: string[];
    oportunidades: string[];
    impacto_no_negocio: "baixo" | "medio" | "alto";
    /**
     * Metadados da dimensão (tela de Consolidação · aba PESTEL). Opcionais:
     * relatórios antigos não os têm e a tela deriva o que dá dos campos acima.
     */
    /** Manchete da dimensão (1 frase). */
    titulo?: string;
    tipo_impacto?: PestelTipoImpacto;
    horizonte?: PestelHorizonte;
    controle?: PestelControle;
    /** Relevância para o negócio, 1 (baixa) a 5 (crítica). */
    relevancia?: 1 | 2 | 3 | 4 | 5;
    /** O fator crítico da dimensão, em 1 frase — vai na tabela-síntese. */
    fator_critico?: string;
  }>;
  sintese_estrategica: string;
  recomendacoes_pela_leitura_externa: string[];
  /** Fontes citadas (ex.: "CNJ 2024", "Serasa jun/2025"). */
  fontes?: string[];
}

export type PestelTipoImpacto = "ameaca" | "oportunidade" | "duplo";
export type PestelHorizonte = "imediato" | "medio_prazo" | "estrutural";
export type PestelControle = "baixo" | "medio" | "alto";

// ─────────────────────────────────────────────────────────────────────
// Avaliação de Maturidade de Liderança (não usa IA — estrutura do form)
// ─────────────────────────────────────────────────────────────────────

export interface AvaliacaoLiderancaContent {
  /** Líder avaliado. */
  participant_id: string;
  participant_name: string;
  pilar: Pilar | null;
  /** Map { affirmationId → score 1-5 }. */
  scores: Record<string, 1 | 2 | 3 | 4 | 5>;
  /** Notas qualitativas do consultor por bloco. */
  observacoes_por_bloco: Partial<Record<string, string>>;
  /** Classificação calculada. */
  computed: {
    total: number; // 0-100
    by_block: Record<string, number>;
    faixa:
      | "alto"
      | "medio"
      | "baixo"
      | "critico";
    recomendacao: string;
  };
}

/** Status columns for generation lifecycle. */
export type ReportGenerationStatus =
  | "idle"
  | "generating"
  | "ready"
  | "failed";
