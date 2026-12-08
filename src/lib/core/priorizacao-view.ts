/**
 * View-model for the client-facing Priorização screen (Fase 3).
 *
 * The screen has three possible data sources and they don't always agree on
 * how far the cycle got:
 *
 *   1. the computed pipeline  — `core.matriz_decisao`, written by
 *      `core-compute-matriz` from signals the AI derived from the interviews;
 *   2. the consultant/AI artifacts — `mapa_decisao` (staff decision),
 *      `mapa_decisao_report` (AI narrative), `arvore_problema`, plus the
 *      pilar pair denormalised onto the cycle row;
 *   3. a hardcoded demo fallback, for reviewing the design on a cycle that
 *      has neither.
 *
 * `resolvePriorizacaoView` collapses all three into one flat object the view
 * can render without branching, and stamps every section with where it came
 * from so the UI can label demo data honestly.
 *
 * This module is pure — no React, no queries. That's deliberate: the mapping
 * rules (which pillar was excluded and why, which narrative wins, when a
 * number is trustworthy) are the part worth testing, and they test fast here.
 */

import {
  PILAR_DESCRICOES,
  PILAR_LABELS,
  PILARES,
  type Pilar,
} from "@/lib/core-methodology";
import type {
  CorteRegra,
  IndiceClassificacao,
  SustentacaoClass,
  ViabilidadeClass,
  ViabilidadeInput,
} from "@/lib/core-matriz";
import type {
  MatrizDecisaoRow,
  SubcriterioScoreRow,
} from "@/hooks/core/useMatrizDecisao";
import type { MapaDecisaoReport } from "@/types/core/ai-reports";
import type {
  MatrizJustificativa,
  SinteseEstrategicaVM,
} from "@/lib/core/matriz-justificativa";

// ───────────────────────────── Tones & labels ─────────────────────────────

export type ViewSource = "real" | "mock";

/**
 * Semantic tone shared by chips, numbers and meters. Resolved to Tailwind
 * classes in `@/components/core/ui/dense` — never here, so this module stays
 * renderer-agnostic and testable without JSX.
 */
export type Tone =
  | "yellow"
  | "green"
  | "blue"
  | "amber"
  | "orange"
  | "red"
  | "neutral";

/**
 * Classification → chip. Read from the *persisted* union rather than
 * re-derived from the total: the pipeline already classified, and re-deriving
 * is how the thresholds ended up duplicated across four files.
 *
 * The ramp is red → amber → blue → green, matching what already shipped in
 * `MatrizSecoesExtras` and `MatrizDecisaoCard`.
 */
export const VIABILIDADE_CHIP: Record<
  ViabilidadeClass,
  { label: string; tone: Tone }
> = {
  bloqueada: { label: "Bloqueada", tone: "red" },
  baixa: { label: "Baixa", tone: "amber" },
  viavel: { label: "Viável", tone: "blue" },
  alta: { label: "Alta", tone: "green" },
};

export const SUSTENTACAO_CHIP: Record<
  SustentacaoClass,
  { label: string; tone: Tone }
> = {
  critica: { label: "Crítica", tone: "red" },
  fragil: { label: "Frágil", tone: "amber" },
  funcional: { label: "Funcional", tone: "blue" },
  sustentavel: { label: "Sustentável", tone: "green" },
};

/**
 * Classificação do Índice CORE → rótulo legível.
 *
 * Vive aqui, junto dos outros chips, porque tela e PDF precisam do MESMO
 * rótulo: o `indice_classificacao` gravado é o enum cru (`instavel`), e cada
 * lugar que renderizasse por conta própria acabaria mostrando uma palavra
 * diferente para o mesmo valor.
 */
export const INDICE_CHIP: Record<
  IndiceClassificacao,
  { label: string; tone: Tone }
> = {
  travado: { label: "Travado", tone: "red" },
  instavel: { label: "Instável", tone: "amber" },
  estruturando: { label: "Estruturando", tone: "blue" },
  escalavel: { label: "Escalável", tone: "green" },
};

export const CORTE_LABEL: Record<CorteRegra, string> = {
  "1pilar-3krs": "1 pilar · 3 KRs",
  "2pilares-4krs": "2 pilares · 4 KRs",
  "2pilares-5krs": "2 pilares · 5 KRs",
};

/**
 * Impacto is the one number → label map that survives, because the pipeline
 * persists the total without a classification. Thresholds match
 * `impactoLeitura` as it shipped in `MatrizSecoesExtras`.
 */
const IMPACTO_STEPS: ReadonlyArray<{ min: number; label: string; tone: Tone }> =
  [
    { min: 17, label: "Crítico", tone: "red" },
    { min: 13, label: "Alto", tone: "amber" },
    { min: 8, label: "Moderado", tone: "blue" },
    { min: 0, label: "Baixo", tone: "neutral" },
  ];

export function impactoChip(total: number): { label: string; tone: Tone } {
  const step = IMPACTO_STEPS.find((s) => total >= s.min) ?? IMPACTO_STEPS[3];
  return { label: step.label, tone: step.tone };
}

/** Order the pillars are shown in, mirroring `PILARES_INDICE`. */
const PILAR_ORDER: readonly Pilar[] = [
  "receita",
  "operacao",
  "pessoas",
  "gestao",
];

export const VIABILIDADE_CRITERIOS: ReadonlyArray<{
  key: keyof ViabilidadeInput;
  label: string;
}> = [
  { key: "clareza", label: "Clareza" },
  { key: "acesso", label: "Acesso" },
  { key: "decisao", label: "Decisão" },
  { key: "execucao", label: "Execução" },
  { key: "aderencia", label: "Aderência" },
];

// ───────────────────────────── View-model ─────────────────────────────

export interface ScoreHeadlineVM {
  total: number;
  min: number;
  max: number;
  /** Raw persisted union — kept for keys and tests, not for display. */
  classification: string;
  chipLabel: string;
  tone: Tone;
  caption: string;
}

export interface PillVM {
  key: string;
  label: string;
  /** `null` on rows computed before the §A6 components were persisted. */
  value: number | null;
  max: number;
}

export interface BarVM {
  key: string;
  label: string;
  value: number;
  max: number;
  tone: Tone;
}

export interface PilarEscolhidoVM {
  pilar: Pilar;
  label: string;
  role: "principal" | "secundario";
  cicloLabel: string;
  impactoTotal: number | null;
  impactoLabel: string | null;
  impactoTone: Tone | null;
  viabilidadeTotal: number | null;
  motivo: string;
}

export interface PilarExcluidoVM {
  pilar: Pilar;
  label: string;
  badgeLabel: string;
  motivo: string;
}

/**
 * Um nível da árvore. `titulo` é a manchete curta do card e `texto` a linha de
 * evidência abaixo dela. Nós escritos à mão antes da manchete existir chegam
 * com `titulo: null` e renderizam só o texto.
 */
export interface ArvoreNivelVM {
  titulo: string | null;
  texto: string;
}

export interface ArvoreNodeVM {
  id: string;
  pilar: Pilar | null;
  pilarLabel: string | null;
  sintoma: ArvoreNivelVM;
  estrutura: ArvoreNivelVM;
  causaRaiz: ArvoreNivelVM;
}

export interface ConfiancaVM {
  level: "alta" | "media" | "baixa";
  computedAt: string | null;
  computedByModel: string | null;
  reportGeneratedAt: string | null;
  reportModel: string | null;
  warnings: string[];
  desempatePorEfeitoDominio: boolean;
  travado: boolean;
  corte: CorteRegra | null;
  corteLabel: string | null;
  subcriterios: { high: number; medium: number; low: number; total: number } | null;
}

export interface PriorizacaoViewModel {
  /** `"mock"` when the whole page is the demo fallback. */
  source: ViewSource;
  header: {
    faseLabel: string;
    subtitulo: string;
    statusLabel: string;
    statusTone: Tone;
  };
  viabilidade:
    | { headline: ScoreHeadlineVM; pills: PillVM[] | null; source: ViewSource }
    | null;
  sustentacao:
    | { headline: ScoreHeadlineVM; bars: BarVM[]; source: ViewSource }
    | null;
  pilares: {
    principal: PilarEscolhidoVM | null;
    secundario: PilarEscolhidoVM | null;
    excluidos: PilarExcluidoVM[];
    source: ViewSource;
  };
  arvore: { nodes: ArvoreNodeVM[]; notas: string | null; source: ViewSource };
  narrativa:
    | {
        paragrafos: string[];
        riscos: string[];
        proximosPassos: string[];
        source: ViewSource;
      }
    | null;
  /** Síntese Estratégica do Diagnóstico — três blocos, escritos pela IA. */
  sintese: SinteseEstrategicaVM | null;
  confianca: ConfiancaVM;
}

// ───────────────────────────── Inputs ─────────────────────────────

/**
 * `arvore_problema` artifact content — escrito pela IA (`core-derive-signals`,
 * etapa 4) ou à mão no `ArvoreProblemaPage`.
 *
 * Os `*_titulo` são aditivos: nós antigos não têm e continuam válidos.
 */
export interface ArvoreContent {
  nodes: Array<{
    id: string;
    pilar: Pilar;
    sintoma_titulo?: string;
    sintoma: string;
    estrutura_titulo?: string;
    estrutura: string;
    causa_raiz_titulo?: string;
    causa_raiz: string;
  }>;
  notas?: string;
}

/** `mapa_decisao` artifact content — the staff decision. */
export interface MapaDecisaoContent {
  pilar_principal: Pilar | null;
  pilar_secundario: Pilar | null;
  justificativa?: string;
  riscos?: string;
  proximos_passos?: string;
}

export interface PriorizacaoCycleInput {
  cycle_number: number;
  pilar_principal: string | null;
  pilar_secundario: string | null;
}

export interface ResolvePriorizacaoInput {
  cycle: PriorizacaoCycleInput;
  matriz: MatrizDecisaoRow | null;
  arvore: ArvoreContent | null;
  mapa: MapaDecisaoContent | null;
  report: MapaDecisaoReport | null;
  reportMeta: { generated_at: string; model: string } | null;
  scores: SubcriterioScoreRow[];
  /**
   * Whether the demo fallback may be used at all. The page passes
   * `isStaff || ?demo=1` — a paying client must never be shown fabricated
   * numbers as their own diagnosis.
   */
  allowMock: boolean;
  /** Supplies every section when the page resolves to demo mode. */
  mock: PriorizacaoViewModel;
  /**
   * Texto da IA (`matriz_justificativa`) escrito pelo `core-derive-signals`.
   * Quando presente, substitui os `motivo` templatados — quem deu a nota
   * explica a nota. Ausente, os templates seguem valendo.
   */
  justificativa?: MatrizJustificativa | null;
}

// ───────────────────────────── Helpers ─────────────────────────────

function asPilar(value: string | null | undefined): Pilar | null {
  return value && (PILARES as readonly string[]).includes(value)
    ? (value as Pilar)
    : null;
}

/** Um nível da árvore. Manchete em branco vira `null`, não string vazia. */
function nivel(titulo: string | undefined, texto: string): ArvoreNivelVM {
  return { titulo: titulo?.trim() || null, texto: texto.trim() };
}

/** Splits AI/consultant prose into paragraphs. Blank input → no paragraphs. */
export function toParagrafos(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(/\n{2,}/)
    .map((p) => p.trim().replace(/\s*\n\s*/g, " "))
    .filter(Boolean);
}

/** Free-text `riscos` / `proximos_passos` are one-per-line in the editor. */
function toLista(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .split(/\n+/)
    .map((l) => l.trim().replace(/^[-•*]\s*/, ""))
    .filter(Boolean);
}

function impactoTotal(matriz: MatrizDecisaoRow | null, pilar: Pilar): number | null {
  return matriz?.impacto_by_pilar?.[pilar]?.total ?? null;
}

/**
 * Why a pillar didn't make this cycle. Every branch is derived from a real
 * signal — we never invent a rationale, because this text reads to the client
 * as the consultancy's reasoning.
 */
function motivoExclusao(
  pilar: Pilar,
  matriz: MatrizDecisaoRow | null,
  principal: Pilar | null,
  proximoCiclo: number,
  justificativa?: MatrizJustificativa | null,
): string {
  // A IA leu as mesmas notas e escreveu o argumento inteiro — prefere-se ele ao
  // template, que é só o resumo numérico.
  const daIA = justificativa?.porPilar?.[pilar];
  if (daIA) {
    return daIA.candidatoProximoCiclo
      ? `${daIA.texto} Candidato ao Ciclo ${proximoCiclo}.`
      : daIA.texto;
  }

  const qualificou = matriz?.filtro_financeiro_by_pilar?.[pilar];
  if (matriz && qualificou === false) {
    return "Não qualificou no filtro financeiro (§A4): hoje não impacta caixa, não comprime margem e não libera receita.";
  }

  const meu = impactoTotal(matriz, pilar);
  const dele = principal ? impactoTotal(matriz, principal) : null;
  if (meu !== null && dele !== null) {
    return `Impacto ${meu}/20 contra ${dele}/20 do pilar principal. Candidato ao Ciclo ${proximoCiclo}.`;
  }

  if (matriz?.corte === "1pilar-3krs") {
    return `O corte deste ciclo permite 1 pilar (3 KRs). Revisão no Ciclo ${proximoCiclo}.`;
  }

  return `${PILAR_DESCRICOES[pilar]} Revisão no Ciclo ${proximoCiclo}.`;
}

/**
 * Why the chosen pillars were chosen. Short, factual — the long-form argument
 * lives in the narrative box below, written by the AI or the consultant.
 */
function motivoEscolha(
  pilar: Pilar,
  role: "principal" | "secundario",
  matriz: MatrizDecisaoRow | null,
  justificativa?: MatrizJustificativa | null,
): string {
  const daIA = justificativa?.porPilar?.[pilar];
  if (daIA) return daIA.texto;

  if (matriz?.desempate_por_efeito_dominio && role === "principal") {
    return "Desempate por efeito dominó — destrava mais pilares do que os concorrentes.";
  }
  return role === "principal"
    ? PILAR_DESCRICOES[pilar]
    : `Interdependência direta com o pilar principal. ${PILAR_DESCRICOES[pilar]}`;
}

function buildPilar(
  pilar: Pilar,
  role: "principal" | "secundario",
  matriz: MatrizDecisaoRow | null,
  cicloLabel: string,
  justificativa?: MatrizJustificativa | null,
): PilarEscolhidoVM {
  const total = impactoTotal(matriz, pilar);
  const chip = total !== null ? impactoChip(total) : null;
  return {
    pilar,
    label: PILAR_LABELS[pilar],
    role,
    cicloLabel,
    impactoTotal: total,
    impactoLabel: chip?.label ?? null,
    impactoTone: chip?.tone ?? null,
    viabilidadeTotal: matriz?.viabilidade?.total ?? null,
    motivo: motivoEscolha(pilar, role, matriz, justificativa),
  };
}

function tallyConfidence(
  scores: SubcriterioScoreRow[],
): ConfiancaVM["subcriterios"] {
  if (scores.length === 0) return null;
  const tally = { high: 0, medium: 0, low: 0, total: scores.length };
  for (const s of scores) {
    if (s.confidence === "high") tally.high += 1;
    else if (s.confidence === "medium") tally.medium += 1;
    else if (s.confidence === "low") tally.low += 1;
  }
  return tally;
}

function confidenceLevel(
  matriz: MatrizDecisaoRow | null,
  tally: ConfiancaVM["subcriterios"],
): ConfiancaVM["level"] {
  const warnings = matriz?.warnings?.length ?? 0;
  const lowShare = tally && tally.total > 0 ? tally.low / tally.total : 0;
  const highShare = tally && tally.total > 0 ? tally.high / tally.total : 0;

  if (matriz?.travado || warnings > 0 || lowShare > 0.25) return "baixa";
  if (tally && lowShare === 0 && highShare >= 0.6) return "alta";
  return "media";
}

// ───────────────────────────── Selector ─────────────────────────────

/**
 * Collapses pipeline + artifacts + demo fallback into one renderable object.
 *
 * Demo mode is **all-or-nothing across the page**: a page that mixes real and
 * fabricated cards is the failure mode where fake numbers become impossible
 * to spot. Each section still carries its own `source`, so switching to
 * per-section fallback later is a one-line change per section.
 *
 * Callers must not invoke this before the cycle is published — the "em
 * revisão" state is the page's concern, not the view-model's.
 */
export function resolvePriorizacaoView(
  input: ResolvePriorizacaoInput,
): PriorizacaoViewModel {
  const {
    cycle, matriz, arvore, mapa, report, reportMeta, scores, allowMock, mock,
    justificativa,
  } = input;

  const cicloLabel = `Ciclo ${cycle.cycle_number}`;
  const proximoCiclo = cycle.cycle_number + 1;

  // The pilar pair can be real even with no computed matriz — a consultant may
  // have signed the Mapa de Decisão without the pipeline ever running.
  const principal =
    asPilar(cycle.pilar_principal) ??
    asPilar(mapa?.pilar_principal) ??
    asPilar(report?.decisao?.pilar_principal) ??
    matriz?.pilar_principal ??
    null;
  const secundario =
    asPilar(cycle.pilar_secundario) ??
    asPilar(mapa?.pilar_secundario) ??
    asPilar(report?.decisao?.pilar_secundario) ??
    matriz?.pilar_secundario ??
    null;

  if (allowMock && !matriz && !principal) {
    return mock;
  }

  // ── §A6 Viabilidade ──
  const viabilidade = matriz?.viabilidade
    ? (() => {
        const klass = matriz.viabilidade!.classification as ViabilidadeClass;
        const chip = VIABILIDADE_CHIP[klass] ?? {
          label: klass,
          tone: "neutral" as Tone,
        };
        const components = matriz.viabilidade!.components ?? null;
        return {
          headline: {
            total: matriz.viabilidade!.total,
            min: 5,
            max: 25,
            classification: klass,
            chipLabel: chip.label,
            tone: chip.tone,
            caption: "Clareza + Acesso + Decisão + Execução + Aderência",
          },
          pills: components
            ? VIABILIDADE_CRITERIOS.map((c) => ({
                key: c.key,
                label: c.label,
                value: components[c.key] ?? null,
                max: 5,
              }))
            : null,
          source: "real" as ViewSource,
        };
      })()
    : null;

  // ── §A7 Sustentação ──
  const sustentacao = matriz?.sustentacao
    ? (() => {
        const klass = matriz.sustentacao!.classification as SustentacaoClass;
        const chip = SUSTENTACAO_CHIP[klass] ?? {
          label: klass,
          tone: "neutral" as Tone,
        };
        return {
          headline: {
            total: matriz.sustentacao!.total,
            min: 15,
            max: 75,
            classification: klass,
            chipLabel: chip.label,
            tone: chip.tone,
            caption: "Centralização + Responsabilidade + Cap. crescimento",
          },
          bars: [
            {
              key: "centralizacao",
              label: "Centralização",
              value: matriz.sustentacao!.centralizacao,
              max: 25,
              tone: chip.tone,
            },
            {
              key: "responsabilidade",
              label: "Responsabilidade",
              value: matriz.sustentacao!.responsabilidade,
              max: 25,
              tone: chip.tone,
            },
            {
              key: "capacidade_crescimento",
              label: "Cap. crescimento",
              value: matriz.sustentacao!.capacidade_crescimento,
              max: 25,
              tone: chip.tone,
            },
          ],
          source: "real" as ViewSource,
        };
      })()
    : null;

  // ── Pilares ──
  const escolhidos = new Set<Pilar>(
    [principal, secundario].filter((p): p is Pilar => !!p),
  );
  const excluidos: PilarExcluidoVM[] = PILAR_ORDER.filter(
    (p) => !escolhidos.has(p),
  ).map((p) => ({
    pilar: p,
    label: PILAR_LABELS[p],
    badgeLabel:
      justificativa?.porPilar?.[p]?.papel === "pausado"
        ? `Pausado — ${cicloLabel}`
        : `Excluído — ${cicloLabel} · Revisão no Ciclo ${proximoCiclo}`,
    motivo: motivoExclusao(p, matriz, principal, proximoCiclo, justificativa),
  }));

  // ── Narrativa: AI report wins, then the consultant's Mapa de Decisão ──
  const narrativa = (() => {
    if (report?.decisao?.justificativa || report?.contexto) {
      return {
        paragrafos: [
          ...toParagrafos(report.contexto),
          ...toParagrafos(report.decisao?.justificativa),
        ],
        riscos: report.decisao?.riscos ?? [],
        proximosPassos: report.decisao?.proximos_30_dias ?? [],
        source: "real" as ViewSource,
      };
    }
    if (mapa?.justificativa) {
      return {
        paragrafos: toParagrafos(mapa.justificativa),
        riscos: toLista(mapa.riscos),
        proximosPassos: toLista(mapa.proximos_passos),
        source: "real" as ViewSource,
      };
    }
    return null;
  })();

  // ── Árvore: only fully-filled nodes, mirroring the editor's own check ──
  // O critério é o texto dos três níveis; a manchete é opcional por design.
  const nodes: ArvoreNodeVM[] = (arvore?.nodes ?? [])
    .filter((n) => n.sintoma?.trim() && n.estrutura?.trim() && n.causa_raiz?.trim())
    .map((n) => ({
      id: n.id,
      pilar: asPilar(n.pilar),
      pilarLabel: asPilar(n.pilar) ? PILAR_LABELS[asPilar(n.pilar)!] : null,
      sintoma: nivel(n.sintoma_titulo, n.sintoma),
      estrutura: nivel(n.estrutura_titulo, n.estrutura),
      causaRaiz: nivel(n.causa_raiz_titulo, n.causa_raiz),
    }));

  const subcriterios = tallyConfidence(scores);

  return {
    source: "real",
    header: {
      faseLabel: "Fase 3 — Priorização",
      subtitulo: principal
        ? `${cicloLabel} · Pilares definidos e validados com o dono`
        : `${cicloLabel} · Decisão em aberto`,
      statusLabel: principal ? "Concluída" : "Em aberto",
      statusTone: principal ? "green" : "neutral",
    },
    viabilidade,
    sustentacao,
    pilares: {
      principal: principal
        ? buildPilar(principal, "principal", matriz, cicloLabel, justificativa)
        : null,
      secundario: secundario
        ? buildPilar(secundario, "secundario", matriz, cicloLabel, justificativa)
        : null,
      excluidos,
      source: "real",
    },
    arvore: {
      nodes,
      notas: arvore?.notas?.trim() || null,
      source: "real",
    },
    narrativa,
    sintese: justificativa?.sintese ?? null,
    confianca: {
      level: confidenceLevel(matriz, subcriterios),
      computedAt: matriz?.computed_at ?? null,
      computedByModel: matriz?.computed_by_model ?? null,
      reportGeneratedAt: reportMeta?.generated_at ?? null,
      reportModel: reportMeta?.model ?? null,
      warnings: matriz?.warnings ?? [],
      desempatePorEfeitoDominio: !!matriz?.desempate_por_efeito_dominio,
      travado: !!matriz?.travado,
      corte: matriz?.corte ?? null,
      corteLabel: matriz?.corte ? CORTE_LABEL[matriz.corte] : null,
      subcriterios,
    },
  };
}
