/**
 * Pure compute layer for the CORE matriz de decisão.
 *
 * Implements CORE_Ref_Calculo §A2-A9 + §B1-B5. All functions are pure,
 * deterministic, and free of I/O — runnable in both the React app and
 * Deno edge functions (the edge function copies this file to its own
 * directory; keep both in sync).
 *
 * Inputs come from `core.subcriterio_scores` rows (Phase 4) plus a few
 * signals captured during the interview (impacto/viabilidade/sustentação
 * are scored 1-5 by the agent or by staff at decision time). The output
 * is the structure that lands on `core.matriz_decisao`.
 *
 * Receita is paused in the MVP: when `receitaPaused === true`, the
 * Índice CORE divides by 3 (Operação + Pessoas + Gestão), and impact
 * scoring for Receita is skipped from the principal/secundário decision.
 */

// Inline constants — mirror of src/lib/core-methodology.ts.
// Keep in sync when SUBCRITERIOS_BY_PILAR or PILARES_INDICE change.
export type Pilar = "gestao" | "pessoas" | "operacao" | "receita";
export type SubcriterioPilar = Pilar | "financeiro";

export const SUBCRITERIOS_BY_PILAR: Record<SubcriterioPilar, readonly string[]> = {
  receita: ["previsibilidade", "conversao", "canal", "ticket", "expansao"],
  operacao: ["padronizacao", "eficiencia", "qualidade", "capacidade", "gargalos"],
  pessoas: ["lideranca", "clareza", "cultura", "produtividade", "retencao"],
  gestao: ["kpis", "rotina", "decisao", "accountability", "estrategia"],
  financeiro: ["margem", "caixa", "precificacao", "separacao", "leitura"],
};
export const PILARES_INDICE: readonly Pilar[] = ["receita", "operacao", "pessoas", "gestao"];
export const PILAR_LABELS: Record<Pilar, string> = {
  gestao: "Gestão",
  pessoas: "Pessoas",
  operacao: "Operação",
  receita: "Receita",
};
export type Subcriterio = typeof SUBCRITERIOS_BY_PILAR[SubcriterioPilar][number];

// ───────────────────────────── Types ─────────────────────────────

export type ConfidenceFlag = "high" | "medium" | "low";

export interface SubcriterioInput {
  /** 1-5, or null when no respondent answered for this subcritério. */
  dono: number | null;
  /** 0..N leader scores (1-5 each), one per leader who answered. */
  leaders: number[];
  /** 0..N document-derived scores (1-5 each), one per analyzed file.
   * Per `docs/core/calculo.md` §B4, documents OUTRANK narrative
   * (dono+leader) when present. */
  documents?: number[];
  /** Pilar context for §B5 — Financeiro without docs flags low confidence. */
  pilar?: SubcriterioPilar;
}

export interface SubcriterioAggregate {
  /** Combined nota 1-5, or null when no source answered. */
  nota: number | null;
  confidence: ConfidenceFlag;
  /** Brief reason for the confidence flag — useful in the UI tooltip. */
  reason: string;
}

export type IndiceClassificacao = "travado" | "instavel" | "estruturando" | "escalavel";

export interface PilarSignal {
  /** §A5 impacto components (1-5 each). */
  impacto_receita?: number;
  impacto_entrega?: number;
  dependencia_dono?: number;
  efeito_dominio?: number;
  /** §A4 filtro financeiro answers. */
  filtro_financeiro?: {
    impacta_caixa: boolean;
    comprime_margem: boolean;
    libera_receita: boolean;
    /** §A4 em prosa: o impacto financeiro real que o pilar causa hoje —
     * gerado pelo derive-signals; ausente em matrizes antigas. */
    impacto_financeiro?: string;
  };
}

export interface ViabilidadeInput {
  clareza: number;
  acesso: number;
  decisao: number;
  execucao: number;
  aderencia: number;
}

export interface SustentacaoInput {
  /** Each block has 5 critérios scored 1-5 (sum = 5..25 per block). */
  centralizacao: number[];
  responsabilidade: number[];
  capacidade_crescimento: number[];
}

export type CorteRegra = "1pilar-3krs" | "2pilares-4krs" | "2pilares-5krs";

export interface MatrizDecisao {
  pilar_scores: Record<SubcriterioPilar, number | null>;
  indice_core: number | null;
  indice_classificacao: IndiceClassificacao | null;
  financeiro_score: number | null;
  filtro_financeiro_by_pilar: Record<Pilar, boolean>;
  impacto_by_pilar: Record<Pilar, { total: number; components: PilarSignal } | null>;
  /** `components` is absent on rows computed before it was persisted. */
  viabilidade:
    | { total: number; classification: ViabilidadeClass; components?: ViabilidadeInput }
    | null;
  sustentacao: { total: number; classification: SustentacaoClass; centralizacao: number; responsabilidade: number; capacidade_crescimento: number } | null;
  travado: boolean;
  corte: CorteRegra | null;
  pilar_principal: Pilar | null;
  pilar_secundario: Pilar | null;
  desempate_por_efeito_dominio: boolean;
  /** Soft warnings the UI can surface (e.g. "Receita paused, Índice = mean(3)"). */
  warnings: string[];
}

export type ViabilidadeClass = "bloqueada" | "baixa" | "viavel" | "alta";
export type SustentacaoClass = "critica" | "fragil" | "funcional" | "sustentavel";

// ───────────────────────────── Aggregation ─────────────────────────────

/**
 * Combines respondents' scores for one subcritério into a single nota.
 *
 * Implements `docs/core/calculo.md` §B4-B5 verbatim:
 *
 *   §B4: "Dono e líder têm peso igual. O que tem peso maior são os DADOS.
 *         Quando os dados contradizem a narrativa do dono ou do líder,
 *         o DADO MANDA (regra inviolável dos agentes)."
 *
 *   §B5: "Financeiro: nota robusta depende dos documentos obrigatórios
 *         — DRE, fluxo de caixa, balanço."
 *
 * Rule:
 *  1. If `documents.length > 0` → docs OUTRANK narrative. Aggregate is
 *     the mean of document notas, confidence='high'. Dono+leader scores
 *     stay on `core.subcriterio_scores` for traceability but are ignored.
 *  2. Else → dono+leader equal weight (today's logic, unchanged).
 *  3. If `pilar === 'financeiro'` AND `documents.length === 0` →
 *     confidence forced to 'low' with the §B5 reason; the dono+leader
 *     mean is still returned (better than null) but flagged as not robust.
 */
export function aggregateSubcriterio(input: SubcriterioInput): SubcriterioAggregate {
  const docs = input.documents ?? [];

  // §B4: dado manda. When documents exist, narrative is ignored.
  if (docs.length > 0) {
    const sum = docs.reduce((a, b) => a + b, 0);
    const nota = Math.round((sum / docs.length) * 10) / 10;
    return {
      nota,
      confidence: "high",
      reason: docs.length === 1
        ? "Evidência documental (§B4: dado manda)"
        : `Média de ${docs.length} documentos (§B4: dado manda)`,
    };
  }

  // No documents — fall back to dono+leader equal weight (§B4 first clause).
  const sources: number[] = [];
  if (typeof input.dono === "number") sources.push(input.dono);
  for (const v of input.leaders) {
    if (typeof v === "number") sources.push(v);
  }

  if (sources.length === 0) {
    return { nota: null, confidence: "low", reason: "Sem resposta de dono ou líderes" };
  }

  const sum = sources.reduce((a, b) => a + b, 0);
  const nota = Math.round((sum / sources.length) * 10) / 10; // 1 decimal

  const hasDono = typeof input.dono === "number";
  const hasLeader = input.leaders.length > 0;

  let confidence: ConfidenceFlag;
  let reason: string;
  if (hasDono && hasLeader) {
    confidence = "high";
    reason = `Dono + ${input.leaders.length} líder${input.leaders.length === 1 ? "" : "es"}`;
  } else if (hasDono) {
    confidence = "medium";
    reason = "Sem líder no setor — só nota do dono (§B5)";
  } else {
    confidence = "low";
    reason = "Sem nota do dono — só perspectiva dos líderes";
  }

  // §B5: Financeiro precisa de documentos obrigatórios para nota robusta.
  if (input.pilar === "financeiro") {
    confidence = "low";
    reason =
      "§B5: Financeiro precisa de DRE / fluxo de caixa / balanço para nota robusta — só temos narrativa";
  }

  return { nota, confidence, reason };
}

// ───────────────────────────── Pilar score ─────────────────────────────

/**
 * Pilar score per §A2: mean of the pilar's 5 subcritérios. Returns null
 * if any required subcritério has no nota (cleaner than averaging a
 * partial set).
 */
export function computePilarScore(
  notasBySubcriterio: Partial<Record<Subcriterio, number | null>>,
  pilar: SubcriterioPilar,
): number | null {
  const subs = SUBCRITERIOS_BY_PILAR[pilar];
  const values: number[] = [];
  for (const s of subs) {
    const v = notasBySubcriterio[s as Subcriterio];
    if (typeof v !== "number") return null;
    values.push(v);
  }
  if (values.length === 0) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

// ───────────────────────────── Índice CORE ─────────────────────────────

/**
 * Piso de pilares para o Índice existir. O §B5 já aceita uma média de 3
 * (Receita pausado), então 3 é o menor recorte que a metodologia trata como
 * Índice válido. Com 2 ou menos a média não é comparável entre ciclos.
 */
export const MIN_PILARES_INDICE = 3;

/**
 * Warnings que descrevem a COMPOSIÇÃO do Índice, derivados só dos scores.
 *
 * Ficam identificáveis por prefixo estável porque o recompute parcial
 * (`core-compute-matriz` sem inputs de decisão) precisa reescrever estes e
 * preservar os outros — os que dependem de julgamento do consultor, como o
 * de Sustentação ≤ 25, que o modo parcial não tem como recalcular.
 */
export const RECEITA_PAUSADA_WARNING =
  "Receita pausado: Índice CORE = média de Operação + Pessoas + Gestão (÷3)";
export const INDICE_WARNING_PREFIX = "Índice CORE: ";

export function isIndiceWarning(w: string): boolean {
  return w === RECEITA_PAUSADA_WARNING || w.startsWith(INDICE_WARNING_PREFIX);
}

/**
 * Índice CORE per §A3 — mean of Receita + Operação + Pessoas + Gestão.
 * When `receitaPaused` is true, divides by 3 (drops Receita), per
 * CORE_Ref_Calculo §B5: "Receita pausado → não entra no Índice CORE até ativação."
 * Financeiro is the validator and never enters the mean.
 *
 * Pilares sem score nenhum também saem da média (ver comentário no corpo),
 * desde que sobrem ao menos `MIN_PILARES_INDICE`.
 */
export function computeIndiceCore(
  pilarScores: Partial<Record<Pilar, number | null>>,
  opts: { receitaPaused: boolean },
): number | null {
  const values: number[] = [];
  for (const p of pilaresDoIndice(opts)) {
    const v = pilarScores[p];
    if (typeof v === "number") values.push(v);
  }
  // Um pilar SEM NENHUM score sai da média em vez de zerar o Índice — é o
  // mesmo tratamento que o §B5 já dava a Receita pausado, agora aplicado a
  // qualquer pilar sem evidência. Sem isso, ativar o agente de Receita
  // (AGENT_STATUS.receita: paused → active) derruba pra null o Índice de
  // todo ciclo cuja entrevista foi extraída ANTES da ativação, e o gerador
  // do Diagnóstico Estrutural passa a recusar o ciclo inteiro.
  //
  // Abaixo do piso a média deixa de ser comparável entre ciclos, e aí null
  // continua sendo a resposta certa: é ausência de diagnóstico, não um
  // Índice baixo.
  if (values.length < MIN_PILARES_INDICE) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.round((sum / values.length) * 10) / 10;
}

/** Pilares que entram na média do Índice, dado o status de Receita. */
export function pilaresDoIndice(opts: { receitaPaused: boolean }): Pilar[] {
  return opts.receitaPaused
    ? PILARES_INDICE.filter((p) => p !== "receita")
    : [...PILARES_INDICE];
}

/**
 * Pilares que ficaram DE FORA da média por não terem score nenhum no ciclo.
 * Alimenta o warning que o documento imprime — um Índice de 3 pilares não
 * pode ser lido como um de 4 sem aviso.
 */
export function pilaresForaDoIndice(
  pilarScores: Partial<Record<Pilar, number | null>>,
  opts: { receitaPaused: boolean },
): Pilar[] {
  return pilaresDoIndice(opts).filter(
    (p) => typeof pilarScores[p] !== "number",
  );
}

export function classifyIndiceCore(score: number): IndiceClassificacao {
  if (score < 2.0) return "travado";
  if (score < 3.0) return "instavel";
  if (score < 4.0) return "estruturando";
  return "escalavel";
}

// ───────────────────────────── Filtro financeiro ─────────────────────────────

/**
 * §A4: a pilar qualifies for the ciclo if AT LEAST ONE of the three
 * questions is true. Zero "sim" → backlog.
 */
export function applyFiltroFinanceiro(
  answers: NonNullable<PilarSignal["filtro_financeiro"]>,
): boolean {
  return answers.impacta_caixa || answers.comprime_margem || answers.libera_receita;
}

// ───────────────────────────── Score impacto / viabilidade / sustentação ─────────────────────────────

/** §A5: impacto = sum of 4 components (each 1-5), range 4-20. */
export function computeImpacto(signal: PilarSignal): number | null {
  const r = signal.impacto_receita;
  const e = signal.impacto_entrega;
  const d = signal.dependencia_dono;
  const f = signal.efeito_dominio;
  if (
    typeof r !== "number" ||
    typeof e !== "number" ||
    typeof d !== "number" ||
    typeof f !== "number"
  ) {
    return null;
  }
  return r + e + d + f;
}

/**
 * §A6: viabilidade = sum of 5 critérios (1-5 each), range 5-25.
 *
 * `components` echoes the five input notas back so the UI can break the total
 * down. `core-derive-signals` already derives them from the interviews; before
 * this they were summed and discarded, which is why rows computed by older
 * builds carry only `{ total, classification }` — treat `components` as
 * optional when reading the persisted matriz.
 */
export function computeViabilidade(v: ViabilidadeInput): {
  total: number;
  classification: ViabilidadeClass;
  components: ViabilidadeInput;
} {
  const total = v.clareza + v.acesso + v.decisao + v.execucao + v.aderencia;
  let classification: ViabilidadeClass;
  if (total <= 9) classification = "bloqueada";
  else if (total <= 14) classification = "baixa";
  else if (total <= 19) classification = "viavel";
  else classification = "alta";
  return { total, classification, components: { ...v } };
}

/** §A7: sustentação = sum of 3 blocks × 5 critérios each = 15..75. */
export function computeSustentacao(s: SustentacaoInput): {
  total: number;
  classification: SustentacaoClass;
  centralizacao: number;
  responsabilidade: number;
  capacidade_crescimento: number;
} {
  const sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);
  const centralizacao = sum(s.centralizacao);
  const responsabilidade = sum(s.responsabilidade);
  const capacidade_crescimento = sum(s.capacidade_crescimento);
  const total = centralizacao + responsabilidade + capacidade_crescimento;
  let classification: SustentacaoClass;
  if (total <= 25) classification = "critica";
  else if (total <= 40) classification = "fragil";
  else if (total <= 55) classification = "funcional";
  else classification = "sustentavel";
  return { total, classification, centralizacao, responsabilidade, capacidade_crescimento };
}

// ───────────────────────────── Corte (pilares por ciclo) ─────────────────────────────

/**
 * §A8 corte. Hierarchy from most restrictive to least:
 * 1) Sustentação ≤ 25 → travado, 0 pilares (caller treats as null)
 * 2) Dono operador / sustentação < 40 → 1 pilar, 3 KRs
 * 3) Liderança parcial + sustentação ≥ 40 → 2 pilares, 4 KRs
 * 4) Liderança real + sustentação ≥ 55 → 2 pilares, 5 KRs
 *
 * `donoOperador` and `liderancaReal` are signals captured by the agent
 * (or staff) at decision time. They're independent of sustentação score.
 */
export function decideCorte(
  sustentacaoTotal: number,
  signals: { donoOperador: boolean; liderancaReal: boolean },
): CorteRegra | null {
  if (sustentacaoTotal <= 25) return null; // travado
  if (signals.donoOperador || sustentacaoTotal < 40) return "1pilar-3krs";
  if (signals.liderancaReal && sustentacaoTotal >= 55) return "2pilares-5krs";
  return "2pilares-4krs";
}

// ───────────────────────────── Decisão final ─────────────────────────────

export interface DecideMatrizInput {
  receitaPaused: boolean;
  subcriterioNotas: Partial<Record<Subcriterio, number | null>>;
  pilarSignals: Partial<Record<Pilar, PilarSignal>>;
  viabilidade?: ViabilidadeInput;
  sustentacao?: SustentacaoInput;
  donoOperador?: boolean;
  liderancaReal?: boolean;
  /** Financeiro também é pilar de scoring mas fica fora do Índice. Se NÃO houver scores, deixe vazio. */
  financeiroSubcriterioNotas?: Partial<Record<Subcriterio, number | null>>;
}

/**
 * §A9 + travamento rule §A7: glues everything together. Returns the
 * structure the UI + persistence layer will consume.
 */
export function decideMatriz(input: DecideMatrizInput): MatrizDecisao {
  const warnings: string[] = [];
  if (input.receitaPaused) {
    warnings.push(RECEITA_PAUSADA_WARNING);
  }

  // 1. Pilar scores.
  const pilar_scores: Record<SubcriterioPilar, number | null> = {
    receita: input.receitaPaused
      ? null
      : computePilarScore(input.subcriterioNotas, "receita"),
    operacao: computePilarScore(input.subcriterioNotas, "operacao"),
    pessoas: computePilarScore(input.subcriterioNotas, "pessoas"),
    gestao: computePilarScore(input.subcriterioNotas, "gestao"),
    financeiro: input.financeiroSubcriterioNotas
      ? computePilarScore(input.financeiroSubcriterioNotas, "financeiro")
      : computePilarScore(input.subcriterioNotas, "financeiro"),
  };

  // 2. Índice CORE.
  const indice_core = computeIndiceCore(pilar_scores, { receitaPaused: input.receitaPaused });
  const indice_classificacao = indice_core !== null ? classifyIndiceCore(indice_core) : null;

  // Pilar ativo mas sem evidência nenhuma sai da média: o documento precisa
  // dizer isso, senão o consultor lê um Índice de 3 pilares como se fosse de 4.
  const foraDoIndice = pilaresForaDoIndice(pilar_scores, {
    receitaPaused: input.receitaPaused,
  });
  if (indice_core !== null && foraDoIndice.length > 0) {
    warnings.push(
      `${INDICE_WARNING_PREFIX}${foraDoIndice
        .map((p) => PILAR_LABELS[p])
        .join(", ")} sem scores neste ciclo, média dos ${
        pilaresDoIndice({ receitaPaused: input.receitaPaused }).length -
        foraDoIndice.length
      } pilares restantes`,
    );
  }

  // 3. Filtro financeiro per pilar.
  const filtro_financeiro_by_pilar: Record<Pilar, boolean> = {
    receita: false, operacao: false, pessoas: false, gestao: false,
  };
  for (const p of PILARES_INDICE) {
    const sig = input.pilarSignals[p];
    if (sig?.filtro_financeiro) {
      filtro_financeiro_by_pilar[p] = applyFiltroFinanceiro(sig.filtro_financeiro);
    }
  }

  // 4. Impacto per pilar.
  const impacto_by_pilar: MatrizDecisao["impacto_by_pilar"] = {
    receita: null, operacao: null, pessoas: null, gestao: null,
  };
  for (const p of PILARES_INDICE) {
    if (p === "receita" && input.receitaPaused) continue;
    const sig = input.pilarSignals[p];
    if (!sig) continue;
    const total = computeImpacto(sig);
    if (total !== null) impacto_by_pilar[p] = { total, components: sig };
  }

  // 5. Viabilidade.
  const viabilidade = input.viabilidade ? computeViabilidade(input.viabilidade) : null;

  // 6. Sustentação + travamento.
  const sustentacao = input.sustentacao ? computeSustentacao(input.sustentacao) : null;
  const travado = sustentacao !== null && sustentacao.total <= 25;
  if (travado) {
    warnings.push("Sustentação ≤ 25 — CORE NÃO recomenda crescimento em pilar nenhum (§A7).");
  }

  // 7. Corte (pilares por ciclo).
  const corte = sustentacao
    ? decideCorte(sustentacao.total, {
      donoOperador: input.donoOperador ?? false,
      liderancaReal: input.liderancaReal ?? false,
    })
    : null;

  // 8. Decisão final §A9.
  // PILAR_PRINCIPAL = maior SCORE_IMPACTO entre pilares com filtro financeiro positivo.
  // PILAR_SECUNDÁRIO = pilar que sustenta o principal (heurística: maior impacto entre os restantes).
  // EMPATE = desempata por efeito_dominio.
  let pilar_principal: Pilar | null = null;
  let pilar_secundario: Pilar | null = null;
  let desempate_por_efeito_dominio = false;

  if (!travado) {
    const candidates = PILARES_INDICE
      .filter((p) => filtro_financeiro_by_pilar[p])
      .map((p) => ({ pilar: p, score: impacto_by_pilar[p] }))
      .filter((c): c is { pilar: Pilar; score: { total: number; components: PilarSignal } } =>
        c.score !== null,
      );

    candidates.sort((a, b) => {
      if (b.score.total !== a.score.total) return b.score.total - a.score.total;
      // Empate por total → maior efeito_dominio
      const ad = a.score.components.efeito_dominio ?? 0;
      const bd = b.score.components.efeito_dominio ?? 0;
      if (bd !== ad) {
        desempate_por_efeito_dominio = true;
        return bd - ad;
      }
      return 0;
    });

    if (candidates.length > 0) {
      pilar_principal = candidates[0].pilar;
      if (corte !== "1pilar-3krs" && candidates.length > 1) {
        pilar_secundario = candidates[1].pilar;
      }
    }
  }

  return {
    pilar_scores,
    indice_core,
    indice_classificacao,
    financeiro_score: pilar_scores.financeiro,
    filtro_financeiro_by_pilar,
    impacto_by_pilar,
    viabilidade,
    sustentacao,
    travado,
    corte,
    pilar_principal,
    pilar_secundario,
    desempate_por_efeito_dominio,
    warnings,
  };
}
