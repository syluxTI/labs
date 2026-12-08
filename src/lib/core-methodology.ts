/**
 * Lógica e constantes da metodologia CORE.
 *
 * CORE é um produto independente do hub BRL Labs. Este módulo não compartilha
 * tipos nem utilitários com outros produtos. Mantenha-o standalone.
 *
 * Estrutura do módulo:
 *   - Pilares (4 sistemas canônicos)
 *   - Ciclos de Maturidade (3)
 *   - Fases Operacionais (7)
 *   - Maturidade (escala Likert 1–5 com validação por evidência)
 *   - Matriz de Priorização (impacto × viabilidade)
 *   - Decisão de Pilares (regra de no máximo 2 por ciclo)
 *   - Trilhas de decisão automática (sanity checks)
 *   - Constantes operacionais do ciclo
 */

// =========================================================================
// 4 PILARES — sistemas centrais do negócio
// =========================================================================

export type Pilar = 'gestao' | 'pessoas' | 'operacao' | 'receita';

export const PILARES: readonly Pilar[] = ['gestao', 'pessoas', 'operacao', 'receita'] as const;

export const PILAR_LABELS: Record<Pilar, string> = {
  gestao: 'Gestão',
  pessoas: 'Pessoas',
  operacao: 'Operação',
  receita: 'Receita',
};

export const PILAR_DESCRICOES: Record<Pilar, string> = {
  gestao: 'Como o negócio é controlado: indicadores, rotina de decisão, governança.',
  pessoas: 'Quem faz acontecer: estrutura, responsabilidades, cultura, capacidade.',
  operacao: 'Como a entrega é executada: processos, padrão, qualidade, eficiência.',
  receita: 'Como o dinheiro entra: aquisição, conversão, ticket, previsibilidade.',
};

// =========================================================================
// LeaderCargo — área (bucket) de um líder dentro do negócio
// =========================================================================
// É um conceito separado de `Pilar`: a metodologia de maturidade tem 4
// pilares canônicos (gestão / pessoas / operação / receita); um líder pode
// pertencer a um quinto bucket — Financeiro — que para a maturidade é uma
// sub-camada de "gestão", mas para a entrevista do CS é uma área própria
// com seu próprio bloco de perguntas. Não juntar com `Pilar` para não
// poluir as análises de diagnóstico/priorização que assumem 4 pilares.

export type LeaderCargo = 'receita' | 'operacao' | 'financeiro' | 'pessoas' | 'gestao';

export const LEADER_CARGOS: readonly LeaderCargo[] = [
  'receita', 'operacao', 'financeiro', 'pessoas', 'gestao',
] as const;

export const LEADER_CARGO_LABELS: Record<LeaderCargo, string> = {
  receita: 'Receita',
  operacao: 'Operação',
  financeiro: 'Financeiro',
  pessoas: 'Pessoas',
  gestao: 'Gestão',
};

export function isLeaderCargo(v: unknown): v is LeaderCargo {
  return typeof v === 'string' && (LEADER_CARGOS as readonly string[]).includes(v);
}

/**
 * Normaliza o campo `leader_contacts.cargo` (TEXT[] depois da migration
 * 20260524000000) lidando com formatos legados (string) e dados sujos.
 * Filtra valores inválidos. Retorna array (possivelmente vazio).
 */
export function coerceCargos(raw: unknown): LeaderCargo[] {
  if (Array.isArray(raw)) {
    return raw.filter(isLeaderCargo);
  }
  if (isLeaderCargo(raw)) return [raw];
  return [];
}

// =========================================================================
// SUBCRITÉRIOS — chave de agregação do questionário (CORE_Ref_Calculo §A2)
// =========================================================================
// Cada pilar tem exatamente 5 subcritérios. Uma resposta na entrevista
// alimenta UM ou MAIS subcritérios (a mesma pergunta pode cobrir, por
// exemplo, "Ticket" e "Previsibilidade" simultaneamente). A nota 1–5 é
// dada POR SUBCRITÉRIO, e o score do pilar é a média desses 5.
//
// Financeiro tem subcritérios próprios mas opera como validador
// transversal: fica FORA da média do Índice CORE (=mean(receita, operacao,
// pessoas, gestao)). Ver `RECEITA_AGENT_STATUS` para o caso especial.

export const SUBCRITERIOS_BY_PILAR = {
  receita: ['previsibilidade', 'conversao', 'canal', 'ticket', 'expansao'],
  operacao: ['padronizacao', 'eficiencia', 'qualidade', 'capacidade', 'gargalos'],
  pessoas: ['lideranca', 'clareza', 'cultura', 'produtividade', 'retencao'],
  gestao: ['kpis', 'rotina', 'decisao', 'accountability', 'estrategia'],
  financeiro: ['margem', 'caixa', 'precificacao', 'separacao', 'leitura'],
} as const satisfies Record<Pilar | 'financeiro', readonly string[]>;

export type SubcriterioPilar = keyof typeof SUBCRITERIOS_BY_PILAR;

export type SubcriterioReceita = typeof SUBCRITERIOS_BY_PILAR['receita'][number];
export type SubcriterioOperacao = typeof SUBCRITERIOS_BY_PILAR['operacao'][number];
export type SubcriterioPessoas = typeof SUBCRITERIOS_BY_PILAR['pessoas'][number];
export type SubcriterioGestao = typeof SUBCRITERIOS_BY_PILAR['gestao'][number];
export type SubcriterioFinanceiro = typeof SUBCRITERIOS_BY_PILAR['financeiro'][number];

export type Subcriterio =
  | SubcriterioReceita
  | SubcriterioOperacao
  | SubcriterioPessoas
  | SubcriterioGestao
  | SubcriterioFinanceiro;

export const SUBCRITERIO_LABELS: Record<Subcriterio, string> = {
  // Receita
  previsibilidade: 'Previsibilidade',
  conversao: 'Conversão',
  canal: 'Canal',
  ticket: 'Ticket',
  expansao: 'Expansão',
  // Operação
  padronizacao: 'Padronização',
  eficiencia: 'Eficiência',
  qualidade: 'Qualidade',
  capacidade: 'Capacidade',
  gargalos: 'Gargalos',
  // Pessoas
  lideranca: 'Liderança',
  clareza: 'Clareza',
  cultura: 'Cultura',
  produtividade: 'Produtividade',
  retencao: 'Retenção',
  // Gestão
  kpis: 'KPIs',
  rotina: 'Rotina',
  decisao: 'Decisão',
  accountability: 'Accountability',
  estrategia: 'Estratégia',
  // Financeiro
  margem: 'Margem',
  caixa: 'Caixa',
  precificacao: 'Precificação',
  separacao: 'Separação',
  leitura: 'Leitura',
};

/**
 * O que cada subcritério avalia (1 linha). Guia o consultor na hora de dar a
 * nota 1-5 a um documento: o que "maduro" significa naquele subcritério.
 * Fonte: §A2 do CORE_Ref_Calculo + docs/core/consultores/*.md.
 */
export const SUBCRITERIO_DESCRICOES: Record<Subcriterio, string> = {
  // Receita
  previsibilidade: 'Quão previsível é a entrada de receita — recorrência, pipeline, sazonalidade sob controle.',
  conversao: 'Eficiência do funil — taxa de conversão de lead a cliente por etapa.',
  canal: 'Canais de aquisição ativos, diversificados e com custo/retorno mensurável.',
  ticket: 'Ticket médio, política de preço de venda e mix de receita.',
  expansao: 'Retenção, recompra e expansão de valor na base atual (LTV).',
  // Operação
  padronizacao: 'Processos documentados e seguidos (POPs, fluxos) — padrão vs. dependência de pessoas.',
  eficiencia: 'Eficiência da execução — tempo, custo e retrabalho por entrega.',
  qualidade: 'Consistência da qualidade da entrega e controle de defeitos/reclamações.',
  capacidade: 'Capacidade de absorver mais demanda sem quebrar a entrega.',
  gargalos: 'Gargalos e pontos de falha mapeados no fluxo operacional.',
  // Pessoas
  lideranca: 'Camada de liderança real — o dono delega e existem líderes autônomos?',
  clareza: 'Clareza de funções, responsabilidades e organograma (quem faz o quê).',
  cultura: 'Cultura, engajamento e alinhamento do time aos objetivos.',
  produtividade: 'Produtividade e metas por colaborador — entrega medida.',
  retencao: 'Retenção de talentos — turnover, desligamentos e integração.',
  // Gestão
  kpis: 'Indicadores estratégicos e operacionais definidos e acompanhados.',
  rotina: 'Rotina de gestão — reuniões, cadência e acompanhamento de resultados.',
  decisao: 'Velocidade e base das decisões — dado vs. intuição.',
  accountability: 'Metas com responsáveis claros e cobrança de resultado.',
  estrategia: 'Direção estratégica clara, desdobrada em planos de ação.',
  // Financeiro
  margem: 'Margem (bruta/contribuição/operacional) — o resultado reflete o faturamento?',
  caixa: 'Gestão de caixa — previsibilidade, descasamento e dependência de capital de giro.',
  precificacao: 'Precificação sobre o custo real — o preço cobre o custo e gera margem?',
  separacao: 'Separação PJ/PF — pró-labore definido, contas e retiradas controladas.',
  leitura: 'Leitura financeira — DRE/fluxo usados para decidir, não só registrar.',
};

/** Reverse lookup: which pilar owns a given subcritério. */
export const PILAR_BY_SUBCRITERIO: Record<Subcriterio, SubcriterioPilar> =
  (Object.entries(SUBCRITERIOS_BY_PILAR) as Array<[SubcriterioPilar, readonly string[]]>)
    .reduce((acc, [pilar, subs]) => {
      for (const s of subs) acc[s as Subcriterio] = pilar;
      return acc;
    }, {} as Record<Subcriterio, SubcriterioPilar>);

// =========================================================================
// SUSTENTAÇÃO — 3 blocos de 5 critérios cada (CORE_Ref_Calculo §A7)
// =========================================================================
// Score 15–75. Alimentado principalmente pelas respostas universais
// dos líderes (B1, B8, B9) cruzadas com sinais de centralização do dono.

export const SUSTENTACAO_BLOCKS = {
  centralizacao: [
    'dependencia_decisoria',
    'dependencia_operacional',
    'dependencia_comercial',
    'autonomia_equipe',
    'continuidade_operacional',
  ],
  responsabilidade: [
    'ownership',
    'clareza_funcao',
    'capacidade_gestao',
    'ritmo_operacional',
    'resolucao_problemas',
  ],
  capacidade_crescimento: [
    'capacidade_entrega',
    'padronizacao_estrutural',
    'eficiencia_estrutural',
    'capacidade_financeira',
    'estabilidade_operacional',
  ],
} as const;

export type SustentacaoBlock = keyof typeof SUSTENTACAO_BLOCKS;

// =========================================================================
// Status dos agentes consultores — todos ativos
// =========================================================================
// Receita (Marketing/Comercial) foi ativado após a cobertura completa dos 5
// subcritérios (incl. Expansão). Com `active`, o pilar entra na média do
// Índice CORE: ÍNDICE = (Receita+Operação+Pessoas+Gestão)/4. Quando `paused`,
// um pilar fica de fora e o divisor cai (ex.: ÷3 sem Receita).
//
// TODO: mover para tabela de config (`core.config_flags` ou similar)
// para permitir ativação/pausa sem deploy. Por enquanto vive como constante.

export type AgentStatus = 'active' | 'paused';

export const AGENT_STATUS: Record<SubcriterioPilar, AgentStatus> = {
  receita: 'active',
  operacao: 'active',
  pessoas: 'active',
  gestao: 'active',
  financeiro: 'active',
};

/** Pilares que contam no Índice CORE — Financeiro é validador, não entra na média. */
export const PILARES_INDICE: readonly Pilar[] = ['receita', 'operacao', 'pessoas', 'gestao'] as const;

// =========================================================================
// 3 CICLOS DE MATURIDADE — trajetória do cliente no programa
// =========================================================================

export type CicloMaturidade =
  | 'organizacao_controle'
  | 'performance_eficiencia'
  | 'escala_sustentacao';

export const CICLOS_MATURIDADE: readonly CicloMaturidade[] = [
  'organizacao_controle',
  'performance_eficiencia',
  'escala_sustentacao',
] as const;

export const CICLO_LABELS: Record<CicloMaturidade, string> = {
  organizacao_controle: 'Organização e Controle',
  performance_eficiencia: 'Performance e Eficiência',
  escala_sustentacao: 'Escala e Sustentação',
};

export const CICLO_FOCO: Record<CicloMaturidade, string> = {
  organizacao_controle: 'Estruturação das bases do negócio: processos mínimos, controle financeiro e indicadores primários.',
  performance_eficiencia: 'Otimização: redução de custo, aumento de produtividade, resultado mensurável.',
  escala_sustentacao: 'Consolidação: autonomia operacional, governança e preparação para descentralização.',
};

// =========================================================================
// 6 FASES OPERACIONAIS — sequência dentro de um ciclo
// (o Controle não é fase própria: é sub-fase da Execução Guiada)
// =========================================================================

export type Fase =
  | 'imersao'
  | 'diagnostico'
  | 'priorizacao'
  | 'arquitetura'
  | 'execucao_guiada'
  | 'consolidacao';

export const FASES_ORDEM: readonly Fase[] = [
  'imersao',
  'diagnostico',
  'priorizacao',
  'arquitetura',
  'execucao_guiada',
  'consolidacao',
] as const;

export const FASE_LABELS: Record<Fase, string> = {
  imersao: 'Imersão',
  diagnostico: 'Diagnóstico',
  priorizacao: 'Priorização',
  arquitetura: 'Arquitetura',
  execucao_guiada: 'Execução Guiada',
  consolidacao: 'Consolidação',
};

// Bg colors usados nas badges de fase (texto branco). Paleta progressiva
// — começa frio (azul) na Imersão, esquenta pra amber/primary na Execução
// e fecha com verde na Consolidação. Mantém leitura clara em fundo escuro.
export const FASE_BG_COLORS: Record<Fase, string> = {
  imersao: 'bg-sky-500',
  diagnostico: 'bg-indigo-500',
  priorizacao: 'bg-violet-500',
  arquitetura: 'bg-fuchsia-500',
  execucao_guiada: 'bg-amber-500',
  consolidacao: 'bg-emerald-500',
};

// Border-left colors p/ cards no estilo do Vanguard (border-l-4).
export const FASE_BORDER_COLORS: Record<Fase, string> = {
  imersao: 'border-l-sky-500',
  diagnostico: 'border-l-indigo-500',
  priorizacao: 'border-l-violet-500',
  arquitetura: 'border-l-fuchsia-500',
  execucao_guiada: 'border-l-amber-500',
  consolidacao: 'border-l-emerald-500',
};

export function getNextFase(fase: Fase): Fase | null {
  const idx = FASES_ORDEM.indexOf(fase);
  if (idx < 0 || idx === FASES_ORDEM.length - 1) return null;
  return FASES_ORDEM[idx + 1];
}

export function getPreviousFase(fase: Fase): Fase | null {
  const idx = FASES_ORDEM.indexOf(fase);
  if (idx <= 0) return null;
  return FASES_ORDEM[idx - 1];
}

// =========================================================================
// MATURIDADE — escala Likert 1–5 com validação por evidência
// =========================================================================

export type MaturityScore = 1 | 2 | 3 | 4 | 5;

export interface PilarMaturity {
  pilar: Pilar;
  score: MaturityScore;
  hasEvidence: boolean;
  justification?: string;
}

/**
 * Se o dono declarou score >= 4 mas não há evidência documental cruzada,
 * o score é rebaixado para 3. Replica o princípio "percepção vs dado".
 */
export function adjustMaturityForEvidence(
  score: MaturityScore,
  hasEvidence: boolean,
): MaturityScore {
  if (!hasEvidence && score >= 4) return 3;
  return score;
}

export function averageMaturity(scores: PilarMaturity[]): number {
  if (scores.length === 0) return 0;
  const adjusted = scores.map((s) => adjustMaturityForEvidence(s.score, s.hasEvidence));
  return adjusted.reduce((sum, s) => sum + s, 0) / adjusted.length;
}

/**
 * Sugere o ciclo de maturidade apto para o cliente com base no score médio
 * ajustado por evidência.
 */
export function suggestCicloMaturidade(averageScore: number): CicloMaturidade {
  if (averageScore < 3) return 'organizacao_controle';
  if (averageScore < 4) return 'performance_eficiencia';
  return 'escala_sustentacao';
}

// =========================================================================
// MATRIZ DE PRIORIZAÇÃO CORE
// =========================================================================
// SCORE_IMPACTO   = Impacto_Receita + Impacto_Entrega + Dependência_Dono + Efeito_Dominó
//                   (cada critério 1–5, total 4–20)
// VIABILIDADE     = Clareza_Problema + Acesso_Dados + Capacidade_Execução
//                   (cada critério 1–3, total 3–9)
// PRIORIDADE_REAL = SCORE_IMPACTO × VIABILIDADE  (valor entre 12 e 180)

export type ImpactLevel = 1 | 2 | 3 | 4 | 5;
export type ViabilityLevel = 1 | 2 | 3;

export interface ImpactCriteria {
  impactoReceita: ImpactLevel;
  impactoEntrega: ImpactLevel;
  dependenciaDono: ImpactLevel;
  efeitoDomino: ImpactLevel;
}

export interface ViabilityCriteria {
  clarezaProblema: ViabilityLevel;
  acessoDados: ViabilityLevel;
  capacidadeExecucao: ViabilityLevel;
}

export interface PriorityHypothesis {
  pilar: Pilar;
  titulo: string;
  impact: ImpactCriteria;
  viability: ViabilityCriteria;
}

export interface PriorityResult {
  pilar: Pilar;
  titulo: string;
  impactScore: number;
  viabilityScore: number;
  realPriority: number;
}

export const IMPACT_SCORE_MIN = 4;
export const IMPACT_SCORE_MAX = 20;
export const VIABILITY_SCORE_MIN = 3;
export const VIABILITY_SCORE_MAX = 9;
export const REAL_PRIORITY_MAX = IMPACT_SCORE_MAX * VIABILITY_SCORE_MAX; // 180

export function calculateImpactScore(c: ImpactCriteria): number {
  return c.impactoReceita + c.impactoEntrega + c.dependenciaDono + c.efeitoDomino;
}

export function calculateViabilityScore(c: ViabilityCriteria): number {
  return c.clarezaProblema + c.acessoDados + c.capacidadeExecucao;
}

export function calculateRealPriority(
  impact: ImpactCriteria,
  viability: ViabilityCriteria,
): number {
  return calculateImpactScore(impact) * calculateViabilityScore(viability);
}

export function evaluateHypothesis(h: PriorityHypothesis): PriorityResult {
  const impactScore = calculateImpactScore(h.impact);
  const viabilityScore = calculateViabilityScore(h.viability);
  return {
    pilar: h.pilar,
    titulo: h.titulo,
    impactScore,
    viabilityScore,
    realPriority: impactScore * viabilityScore,
  };
}

// =========================================================================
// DECISÃO DE PILARES — regra de no máximo 2 por ciclo
// =========================================================================
// Pilar Principal: maior PRIORIDADE_REAL.
// Pilar Secundário: só entra se sua PRIORIDADE_REAL >= 60% da do Principal.
//                   Caso contrário, atua-se em pilar único.

export const MAX_PILARES_POR_CICLO = 2;
export const SECONDARY_THRESHOLD_PCT = 0.6;

export interface PrioritizationDecision {
  primary: PriorityResult;
  secondary: PriorityResult | null;
  descartados: PriorityResult[];
}

export function decidePilares(hypotheses: PriorityHypothesis[]): PrioritizationDecision {
  if (hypotheses.length === 0) {
    throw new Error('Nenhuma hipótese para priorizar.');
  }
  const evaluated = hypotheses
    .map(evaluateHypothesis)
    .sort((a, b) => b.realPriority - a.realPriority);

  const primary = evaluated[0];
  const runnerUp = evaluated[1] ?? null;
  const threshold = primary.realPriority * SECONDARY_THRESHOLD_PCT;
  const secondary = runnerUp && runnerUp.realPriority >= threshold ? runnerUp : null;
  const descartados = secondary ? evaluated.slice(2) : evaluated.slice(1);

  return { primary, secondary, descartados };
}

// =========================================================================
// TRILHAS DE DECISÃO AUTOMÁTICA — sanity check contra a Matriz
// =========================================================================
// Se o sintoma dominante aponta um pilar diferente da Matriz, o consultor
// investiga o desalinhamento antes de decidir.

export type SintomaDominante =
  | 'receita_baixa_instavel'
  | 'vende_mas_nao_entrega'
  | 'funciona_mas_caotico'
  | 'tudo_depende_do_dono';

export const TRILHAS_DECISAO: Record<
  SintomaDominante,
  { pilarEsperado: Pilar; subFrentes: string[]; descricao: string }
> = {
  receita_baixa_instavel: {
    pilarEsperado: 'receita',
    subFrentes: ['aquisicao', 'conversao', 'previsibilidade'],
    descricao: 'Receita baixa ou instável — ataque em aquisição, conversão e previsibilidade.',
  },
  vende_mas_nao_entrega: {
    pilarEsperado: 'operacao',
    subFrentes: ['capacidade', 'processos', 'qualidade'],
    descricao: 'Vende bem mas entrega mal — ataque em capacidade, processos e qualidade.',
  },
  funciona_mas_caotico: {
    pilarEsperado: 'gestao',
    subFrentes: ['indicadores', 'rotina', 'tomada_decisao'],
    descricao: 'Tudo funciona mas é caótico — ataque em indicadores, rotina e tomada de decisão.',
  },
  tudo_depende_do_dono: {
    pilarEsperado: 'pessoas',
    subFrentes: ['estrutura', 'responsabilidades', 'autonomia'],
    descricao: 'Tudo depende do dono — ataque em estrutura, responsabilidades e autonomia.',
  },
};

// =========================================================================
// CONSTANTES OPERACIONAIS DO CICLO
// =========================================================================

export const CICLO_DURATION_MONTHS = 6;
export const REUNIAO_QUINZENAL_HOURS = 2;
export const PLANO_EXECUCAO_WEEKS = 16;

// Régua da taxa de execução do Plano de 16 Semanas (tom verde/âmbar/vermelho
// do progresso por pilar): abaixo do piso é alerta, a partir da meta está em dia.
export const EXECUCAO_PISO = 0.5; // 50%
export const EXECUCAO_META = 0.7; // 70%

// Gates de progressão entre ciclos de maturidade.
// Cliente avança para o próximo ciclo se o pilar trabalhado atingiu score 4+
// e se a taxa de execução no ciclo foi >= 80%.
export const GATE_PROGRESSAO_SCORE_MIN: MaturityScore = 4;
export const GATE_PROGRESSAO_EXECUCAO_PCT = 0.8;

export interface ProgressionCheck {
  readyToAdvance: boolean;
  reasons: string[];
}

export function canAdvanceToNextCiclo(params: {
  pilarScore: MaturityScore;
  executionRate: number;
}): ProgressionCheck {
  const reasons: string[] = [];
  if (params.pilarScore < GATE_PROGRESSAO_SCORE_MIN) {
    reasons.push(
      `Score do pilar trabalhado é ${params.pilarScore}; mínimo para avançar é ${GATE_PROGRESSAO_SCORE_MIN}.`,
    );
  }
  if (params.executionRate < GATE_PROGRESSAO_EXECUCAO_PCT) {
    reasons.push(
      `Taxa de execução é ${(params.executionRate * 100).toFixed(0)}%; mínimo para avançar é ${(GATE_PROGRESSAO_EXECUCAO_PCT * 100).toFixed(0)}%.`,
    );
  }
  return { readyToAdvance: reasons.length === 0, reasons };
}
