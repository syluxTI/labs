/**
 * Montador do documento do Diagnóstico — a memória de cálculo.
 *
 * Junta o que já existe e nunca chegou ao PDF: o cálculo §A1-A9 gravado em
 * `core.matriz_decisao`, as notas por subcritério de `core.subcriterio_scores`,
 * as contradições dos artifacts `matriz_coerencia`/`matriz_validacao` e a
 * justificativa por pilar do `matriz_justificativa`.
 *
 * REGRA QUE SUSTENTA O ARQUIVO: número é determinístico, prosa é da IA.
 *
 * Todo valor numérico daqui sai do banco. A IA entra só onde já entrou antes
 * (a justificativa por pilar, a síntese, o texto do report). Se a IA
 * reescrevesse os números, o documento poderia contradizer o app que ele serve
 * de memória — o pior defeito possível numa peça dessas.
 *
 * Espelha o padrão de `priorizacao-view.ts`: artifacts crus entram, view model
 * tipado sai, seção sem dado vira `null` (o PDF omite em vez de imprimir "—"
 * por toda parte).
 *
 * Público: interno (equipe BRL). Por isso expõe confiança baixa, cobertura de
 * evidência e onde o documento sobrescreveu a narrativa — coisas que não
 * entrariam num entregável de cliente. As contradições saem por ÁREA, sem
 * nomear líder: a divergência é informação, quem falou não precisa ser.
 */

import {
  PILARES,
  PILAR_LABELS,
  SUBCRITERIO_LABELS,
  SUBCRITERIOS_BY_PILAR,
  type Pilar,
  type Subcriterio,
  type SubcriterioPilar,
} from "@/lib/core-methodology";
import { aggregateSubcriterio, type ConfidenceFlag } from "@/lib/core-matriz";
import type {
  MatrizDecisaoRow,
  SubcriterioScoreRow,
} from "@/hooks/core/useMatrizDecisao";
import type {
  CoerenciaRow,
  ValidacaoRow,
} from "@/hooks/core/useImersaoAnalise";
import {
  CORTE_LABEL,
  impactoChip,
  INDICE_CHIP,
  SUSTENTACAO_CHIP,
  VIABILIDADE_CHIP,
  type Tone,
} from "@/lib/core/priorizacao-view";
import {
  type MatrizJustificativa,
  type PilarJustificativa,
  type SinteseEstrategicaVM,
} from "@/lib/core/matriz-justificativa";
import type { SustentacaoClass, ViabilidadeClass } from "@/lib/core-matriz";

// ───────────────────────────── View model ─────────────────────────────

export interface ScoreVM {
  total: number;
  min: number;
  max: number;
  label: string;
  tone: Tone;
}

/** §A4 — leitura combinada Índice CORE × Financeiro. */
export interface LeituraCombinadaVM {
  key: "saudavel" | "sangra" | "colapso" | "folego";
  label: string;
  detail: string;
  tone: Tone;
}

/**
 * As quatro leituras do cruzamento Índice × Financeiro.
 *
 * Vive aqui, e não dentro do componente da tela, porque tela e PDF precisam
 * dizer a mesma coisa sobre o mesmo par de números. Enquanto a regra morava só
 * no `MatrizSecoesExtras`, o documento não tinha como reproduzi-la sem copiar.
 *
 * Os limiares vêm de `docs/core/calculo.md` §A4 ("Leitura combinada").
 */
const LEITURA_VARIANTS: ReadonlyArray<
  LeituraCombinadaVM & { test: (indice: number, financeiro: number) => boolean }
> = [
  {
    key: "saudavel",
    label: "Saudável",
    detail: "Performance ou escala. Pode crescer.",
    tone: "green",
    test: (i, f) => i >= 3.5 && f >= 3.5,
  },
  {
    key: "sangra",
    label: "Opera bem, sangra",
    detail: "Prioridade financeira antes de qualquer pilar.",
    tone: "amber",
    test: (i, f) => i >= 3.5 && f < 2.0,
  },
  {
    key: "colapso",
    label: "Colapso estrutural",
    detail: "Somente estabilização. Sem crescimento.",
    tone: "red",
    test: (i, f) => i < 2.0 && f < 2.0,
  },
  {
    key: "folego",
    label: "Travada com fôlego",
    detail: "Janela de reorganização.",
    tone: "blue",
    test: (i, f) => i < 2.0 && f >= 3.5,
  },
];

/** `null` quando o par cai fora das quatro faixas nomeadas (o meio da tabela). */
export function leituraCombinada(
  indice: number | null,
  financeiro: number | null,
): LeituraCombinadaVM | null {
  if (indice === null || financeiro === null) return null;
  const v = LEITURA_VARIANTS.find((x) => x.test(indice, financeiro));
  return v
    ? { key: v.key, label: v.label, detail: v.detail, tone: v.tone }
    : null;
}

export interface ComponenteVM {
  label: string;
  value: number;
  max: number;
}

/** §A1 — uma nota de subcritério, com de onde ela veio. */
export interface SubcriterioVM {
  subcriterio: Subcriterio;
  label: string;
  nota: number | null;
  confidence: ConfidenceFlag;
  /** Por que a confiança é essa — vem do `aggregateSubcriterio`. */
  reason: string;
  respondentes: { dono: number; leader: number; document: number };
  /** §B4: documento existe e por isso dono/líder foram ignorados. */
  dadoMandou: boolean;
}

/** §A2 — um pilar com sua nota e o detalhe por subcritério. */
export interface PilarScoreVM {
  pilar: SubcriterioPilar;
  label: string;
  nota: number | null;
  subcriterios: SubcriterioVM[];
}

/** §A5 — impacto de um pilar. */
export interface ImpactoVM {
  pilar: Pilar;
  label: string;
  score: ScoreVM;
  componentes: ComponenteVM[];
  qualificouFiltroFinanceiro: boolean | null;
  papel: "principal" | "secundario" | "excluido" | "pausado";
  justificativa: PilarJustificativa | null;
}

/** §B4 — onde o documento sobrescreveu a narrativa. */
export interface OverrideVM {
  pilar: SubcriterioPilar;
  pilarLabel: string;
  subcriterio: string;
  notaDocumento: number;
  notaNarrativa: number | null;
  /** Diferença em módulo, quando há as duas pontas. */
  delta: number | null;
}

export interface DiagnosticoDocumentoVM {
  /** §A1-A2 — nota por pilar e por subcritério. */
  pilarScores: PilarScoreVM[];
  /** §A3 — Índice CORE. */
  indice: {
    valor: number | null;
    classificacao: string | null;
    financeiroScore: number | null;
    /** Avisos gravados no cálculo (ex.: Receita pausado muda o divisor). */
    warnings: string[];
    /** §A4 — leitura do cruzamento com o Financeiro. `null` fora das faixas. */
    leitura: LeituraCombinadaVM | null;
  } | null;
  /** §A4 — filtro financeiro por pilar. */
  filtroFinanceiro: Array<{
    pilar: Pilar;
    label: string;
    qualificou: boolean;
    /** §A4 em prosa (derive-signals): o que a falha deste pilar custa hoje.
     * Null em matrizes computadas antes do campo existir. */
    impactoFinanceiro: string | null;
  }> | null;
  /** §A5 — impacto por pilar, já com papel e justificativa. */
  impactos: ImpactoVM[];
  /** §A6 */
  viabilidade: { score: ScoreVM; componentes: ComponenteVM[] } | null;
  /** §A7 */
  sustentacao: {
    score: ScoreVM;
    blocos: ComponenteVM[];
    travado: boolean;
  } | null;
  /** §A8/A9 */
  decisao: {
    principal: string | null;
    secundario: string | null;
    corte: string | null;
    desempatePorEfeitoDominio: boolean;
    travado: boolean;
  } | null;
  /** Prosa da IA que fecha o cálculo. */
  sintese: SinteseEstrategicaVM | null;
  /** Contradições — por área, sem nome. */
  contradicoes: {
    coerencia: CoerenciaRow[];
    validacao: ValidacaoRow[];
    /** §B4 */
    overrides: OverrideVM[];
    /** §B5 */
    confianca: {
      high: number;
      medium: number;
      low: number;
      total: number;
      /** Só os `low`, pra listar o motivo. */
      baixos: SubcriterioVM[];
    } | null;
    /**
     * Notas cujo subcritério não está no mapa da metodologia — não entram no
     * cálculo. Some do documento se estiver vazio.
     *
     * Existe pra que a queda seja VISÍVEL: num documento de auditoria, deixar
     * uma nota cair calado faz a cobertura mentir. Hoje a produção não tem
     * nenhuma; o seed local tem (`rituais_de_gestao`).
     */
    foraDoMapa: Array<{ pilar: string; subcriterio: string; notas: number }>;
  } | null;
  meta: {
    computedAt: string | null;
    computedByModel: string | null;
    justificativaGeradaEm: string | null;
  };
}

// ───────────────────────────── Inputs ─────────────────────────────

export interface ResolveDiagnosticoDocumentoInput {
  matriz: MatrizDecisaoRow | null;
  scores: SubcriterioScoreRow[];
  coerencia: CoerenciaRow[];
  validacao: ValidacaoRow[];
  justificativa: MatrizJustificativa | null;
}

// ───────────────────────────── Helpers ─────────────────────────────

const IMPACTO_COMPONENTES: Array<{ key: string; label: string }> = [
  { key: "impacto_receita", label: "Impacto em receita" },
  { key: "impacto_entrega", label: "Capacidade de entrega" },
  { key: "dependencia_dono", label: "Dependência do dono" },
  { key: "efeito_dominio", label: "Efeito dominó" },
];

const VIABILIDADE_COMPONENTES: Array<{ key: string; label: string }> = [
  { key: "clareza", label: "Clareza" },
  { key: "acesso", label: "Acesso" },
  { key: "decisao", label: "Decisão" },
  { key: "execucao", label: "Execução" },
  { key: "aderencia", label: "Aderência" },
];

const PILAR_SCORE_ORDER: SubcriterioPilar[] = [
  "receita",
  "operacao",
  "pessoas",
  "gestao",
  "financeiro",
];

/**
 * Rótulos de pilar incluindo Financeiro, que é validador e não pilar de ciclo —
 * por isso não está no `PILAR_LABELS`. Exportado porque o deck monta slides por
 * pilar e cairia no cru ("financeiro") usando só o mapa da metodologia.
 */
export const SUBCRITERIO_PILAR_LABELS: Record<SubcriterioPilar, string> = {
  ...(PILAR_LABELS as Record<string, string>),
  financeiro: "Financeiro",
} as Record<SubcriterioPilar, string>;

/**
 * Coage para número, aceitando string.
 *
 * `numeric` do Postgres chega como string em vários caminhos (o próprio
 * `indice_core` sai como "2.30" numa consulta crua). Tipar como `number` não
 * impede isso em runtime, e um `typeof v === "number"` puro faria a seção do
 * Índice desaparecer do PDF sem erro nenhum — falha silenciosa, a pior.
 */
function num(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Agrupa as notas cruas por (pilar, subcritério) e reaplica o
 * `aggregateSubcriterio` — a MESMA função que o `core-compute-matriz` usa.
 *
 * Reaplicar em vez de só ler a nota agregada é o que dá o `reason` da confiança
 * e o flag §B4 ("documento existe, então narrativa foi ignorada"), que não são
 * persistidos em lugar nenhum.
 */
function buildPilarScores(
  matriz: MatrizDecisaoRow | null,
  scores: SubcriterioScoreRow[],
): PilarScoreVM[] {
  const buckets = new Map<
    string,
    { dono: number | null; leaders: number[]; documents: number[] }
  >();
  for (const row of scores) {
    const key = `${row.pilar}::${row.subcriterio}`;
    const cur = buckets.get(key) ?? { dono: null, leaders: [], documents: [] };
    if (row.respondent_kind === "dono") cur.dono = row.nota;
    else if (row.respondent_kind === "leader") cur.leaders.push(row.nota);
    else if (row.respondent_kind === "document") cur.documents.push(row.nota);
    buckets.set(key, cur);
  }

  const out: PilarScoreVM[] = [];
  for (const pilar of PILAR_SCORE_ORDER) {
    const subs = SUBCRITERIOS_BY_PILAR[pilar] as readonly Subcriterio[];
    const subcriterios: SubcriterioVM[] = [];
    for (const sub of subs) {
      const b = buckets.get(`${pilar}::${sub}`);
      if (!b) continue;
      const agg = aggregateSubcriterio({
        dono: b.dono,
        leaders: b.leaders,
        documents: b.documents,
        pilar,
      });
      subcriterios.push({
        subcriterio: sub,
        label: SUBCRITERIO_LABELS[sub] ?? sub,
        nota: agg.nota,
        confidence: agg.confidence,
        reason: agg.reason,
        respondentes: {
          dono: b.dono === null ? 0 : 1,
          leader: b.leaders.length,
          document: b.documents.length,
        },
        dadoMandou:
          b.documents.length > 0 && (b.dono !== null || b.leaders.length > 0),
      });
    }
    // Pilar sem nenhuma nota não entra: não há o que auditar.
    if (subcriterios.length === 0) continue;
    out.push({
      pilar,
      label: SUBCRITERIO_PILAR_LABELS[pilar],
      nota: num(matriz?.pilar_scores?.[pilar]),
      subcriterios,
    });
  }
  return out;
}

/** §B4 — documento contra narrativa, com o delta. */
function buildOverrides(scores: SubcriterioScoreRow[]): OverrideVM[] {
  const buckets = new Map<
    string,
    { narrativa: number[]; documents: number[] }
  >();
  for (const row of scores) {
    const key = `${row.pilar}::${row.subcriterio}`;
    const cur = buckets.get(key) ?? { narrativa: [], documents: [] };
    if (row.respondent_kind === "document") cur.documents.push(row.nota);
    else cur.narrativa.push(row.nota);
    buckets.set(key, cur);
  }

  const out: OverrideVM[] = [];
  for (const [key, b] of buckets.entries()) {
    if (b.documents.length === 0 || b.narrativa.length === 0) continue;
    const [pilar, sub] = key.split("::") as [SubcriterioPilar, Subcriterio];
    const mean = (xs: number[]) =>
      Math.round((xs.reduce((a, c) => a + c, 0) / xs.length) * 10) / 10;
    const notaDocumento = mean(b.documents);
    const notaNarrativa = mean(b.narrativa);
    out.push({
      pilar,
      pilarLabel: SUBCRITERIO_PILAR_LABELS[pilar],
      subcriterio: SUBCRITERIO_LABELS[sub] ?? sub,
      notaDocumento,
      notaNarrativa,
      delta: Math.round(Math.abs(notaDocumento - notaNarrativa) * 10) / 10,
    });
  }
  // Maior divergência primeiro — é onde o consultor precisa olhar.
  return out.sort((a, b) => (b.delta ?? 0) - (a.delta ?? 0));
}

function papelDoPilar(
  pilar: Pilar,
  matriz: MatrizDecisaoRow,
): ImpactoVM["papel"] {
  if (matriz.pilar_principal === pilar) return "principal";
  if (matriz.pilar_secundario === pilar) return "secundario";
  if (matriz.impacto_by_pilar?.[pilar] == null) return "pausado";
  return "excluido";
}

// ───────────────────────────── Resolver ─────────────────────────────

export function resolveDiagnosticoDocumento(
  input: ResolveDiagnosticoDocumentoInput,
): DiagnosticoDocumentoVM {
  const { matriz, scores, coerencia, validacao, justificativa } = input;

  const pilarScores = buildPilarScores(matriz, scores);

  const indice =
    matriz && (matriz.indice_core !== null || matriz.warnings?.length)
      ? {
          valor: num(matriz.indice_core),
          // Rótulo, não o enum cru: o PDF mostrava "INSTAVEL" enquanto a tela
          // mostrava "Instável" — mesma linha do banco, duas palavras.
          classificacao: matriz.indice_classificacao
            ? INDICE_CHIP[matriz.indice_classificacao]?.label ??
              matriz.indice_classificacao
            : null,
          financeiroScore: num(matriz.financeiro_score),
          warnings: matriz.warnings ?? [],
          leitura: leituraCombinada(
            num(matriz.indice_core),
            num(matriz.financeiro_score),
          ),
        }
      : null;

  const filtroFinanceiro =
    matriz?.filtro_financeiro_by_pilar &&
    Object.keys(matriz.filtro_financeiro_by_pilar).length > 0
      ? PILARES.map((p) => {
          const comps = matriz.impacto_by_pilar?.[p]?.components as
            | { filtro_financeiro?: { impacto_financeiro?: string } }
            | undefined;
          const frase = comps?.filtro_financeiro?.impacto_financeiro;
          return {
            pilar: p,
            label: PILAR_LABELS[p],
            qualificou: matriz.filtro_financeiro_by_pilar[p] === true,
            impactoFinanceiro:
              typeof frase === "string" && frase.trim() ? frase.trim() : null,
          };
        })
      : null;

  const impactos: ImpactoVM[] = [];
  if (matriz) {
    for (const pilar of PILARES) {
      const data = matriz.impacto_by_pilar?.[pilar];
      const papel = papelDoPilar(pilar, matriz);
      const just = justificativa?.porPilar?.[pilar] ?? null;
      // Pilar pausado só entra se houver texto explicando — sem número e sem
      // prosa não há seção, só ruído.
      if (!data && !just) continue;
      const chip = data ? impactoChip(data.total) : null;
      const comps = (data?.components ?? {}) as Record<string, unknown>;
      impactos.push({
        pilar,
        label: PILAR_LABELS[pilar],
        score: data
          ? {
              total: data.total,
              min: 4,
              max: 20,
              label: chip!.label,
              tone: chip!.tone,
            }
          : { total: 0, min: 4, max: 20, label: "Pausado", tone: "neutral" },
        componentes: data
          ? IMPACTO_COMPONENTES.flatMap(({ key, label }) => {
              const v = num(comps[key]);
              return v === null ? [] : [{ label, value: v, max: 5 }];
            })
          : [],
        qualificouFiltroFinanceiro:
          matriz.filtro_financeiro_by_pilar?.[pilar] ?? null,
        papel,
        justificativa: just,
      });
    }
  }

  const viabilidade = matriz?.viabilidade
    ? (() => {
        const klass = matriz.viabilidade!.classification as ViabilidadeClass;
        const chip = VIABILIDADE_CHIP[klass];
        const comps = (matriz.viabilidade!.components ?? {}) as Record<
          string,
          unknown
        >;
        return {
          score: {
            total: matriz.viabilidade!.total,
            min: 5,
            max: 25,
            label: chip?.label ?? klass,
            tone: chip?.tone ?? ("neutral" as Tone),
          },
          componentes: VIABILIDADE_COMPONENTES.flatMap(({ key, label }) => {
            const v = num(comps[key]);
            return v === null ? [] : [{ label, value: v, max: 5 }];
          }),
        };
      })()
    : null;

  const sustentacao = matriz?.sustentacao
    ? (() => {
        const klass = matriz.sustentacao!.classification as SustentacaoClass;
        const chip = SUSTENTACAO_CHIP[klass];
        return {
          score: {
            total: matriz.sustentacao!.total,
            min: 15,
            max: 75,
            label: chip?.label ?? klass,
            tone: chip?.tone ?? ("neutral" as Tone),
          },
          blocos: [
            {
              label: "Centralização",
              value: matriz.sustentacao!.centralizacao,
              max: 25,
            },
            {
              label: "Responsabilidade",
              value: matriz.sustentacao!.responsabilidade,
              max: 25,
            },
            {
              label: "Capacidade de crescimento",
              value: matriz.sustentacao!.capacidade_crescimento,
              max: 25,
            },
          ],
          travado: matriz.sustentacao!.total <= 25,
        };
      })()
    : null;

  const decisao =
    matriz && (matriz.pilar_principal || matriz.travado || matriz.corte)
      ? {
          principal: matriz.pilar_principal
            ? PILAR_LABELS[matriz.pilar_principal]
            : null,
          secundario: matriz.pilar_secundario
            ? PILAR_LABELS[matriz.pilar_secundario]
            : null,
          corte: matriz.corte ? CORTE_LABEL[matriz.corte] ?? matriz.corte : null,
          desempatePorEfeitoDominio:
            matriz.desempate_por_efeito_dominio === true,
          travado: matriz.travado === true,
        }
      : null;

  // §B5 — cobertura da evidência.
  const todosSubs = pilarScores.flatMap((p) => p.subcriterios);
  const confianca =
    todosSubs.length > 0
      ? {
          high: todosSubs.filter((s) => s.confidence === "high").length,
          medium: todosSubs.filter((s) => s.confidence === "medium").length,
          low: todosSubs.filter((s) => s.confidence === "low").length,
          total: todosSubs.length,
          baixos: todosSubs.filter((s) => s.confidence === "low"),
        }
      : null;

  const overrides = buildOverrides(scores);

  // Notas que o mapa canônico não reconhece. O `buildPilarScores` as ignora
  // (não há onde encaixá-las); aqui elas ficam contadas pra a cobertura não
  // mentir no documento.
  const foraDoMapa = (() => {
    const counts = new Map<string, number>();
    for (const row of scores) {
      const subs = SUBCRITERIOS_BY_PILAR[row.pilar] as
        | readonly string[]
        | undefined;
      if (subs?.includes(row.subcriterio)) continue;
      const key = `${row.pilar}::${row.subcriterio}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()].map(([key, notas]) => {
      const [pilar, subcriterio] = key.split("::");
      return { pilar, subcriterio, notas };
    });
  })();

  const temContradicao =
    coerencia.length > 0 ||
    validacao.length > 0 ||
    overrides.length > 0 ||
    foraDoMapa.length > 0 ||
    !!confianca;

  return {
    pilarScores,
    indice,
    filtroFinanceiro,
    impactos,
    viabilidade,
    sustentacao,
    decisao,
    sintese: justificativa?.sintese ?? null,
    contradicoes: temContradicao
      ? { coerencia, validacao, overrides, confianca, foraDoMapa }
      : null,
    meta: {
      computedAt: matriz?.computed_at ?? null,
      computedByModel: matriz?.computed_by_model ?? null,
      justificativaGeradaEm: justificativa?.geradoEm ?? null,
    },
  };
}

/** Nada calculado, nada extraído, nada escrito — não há documento. */
export function isDocumentoVazio(vm: DiagnosticoDocumentoVM): boolean {
  return (
    vm.pilarScores.length === 0 &&
    !vm.indice &&
    vm.impactos.length === 0 &&
    !vm.viabilidade &&
    !vm.sustentacao &&
    !vm.decisao &&
    !vm.contradicoes
  );
}

/** Nome do arquivo do deck — o mesmo no "Baixar PDF" e no PDF embutido. */
export function diagnosticoPdfFilename(empresa: string): string {
  return `diagnostico-estrutural-${empresa.replace(/\s+/g, "-").toLowerCase()}`;
}
