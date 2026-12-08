/**
 * End-to-end CALCULUS scenario — mirrors `core-compute-matriz`'s exact bucket
 * → aggregate (§B4/§B5) → decide pipeline, but runs it in-process over hand-built
 * rows (owner transcript + leader transcript + validated documents), so we can
 * see the maturity calculus produce numbers WITHOUT the edge runtime.
 *
 * Demonstrates the point of the document-scoring feature: with the DRE/fluxo
 * notas, the Financeiro validator becomes a robust score; without them it can't
 * be computed (§B5).
 */
import { describe, it, expect } from "vitest";
import { aggregateSubcriterio, decideMatriz, type DecideMatrizInput } from "@/lib/core-matriz";
import {
  SUBCRITERIOS_BY_PILAR,
  type Subcriterio,
  type SubcriterioPilar,
} from "@/lib/core-methodology";

type Row = {
  pilar: SubcriterioPilar;
  subcriterio: string;
  respondent_kind: "dono" | "leader" | "document";
  nota: number;
};

/** Faithful copy of core-compute-matriz's bucketing + aggregation + decide. */
function computeMatrizFromRows(rows: Row[], receitaPaused: boolean) {
  type Bucket = { dono: number | null; leaders: number[]; documents: number[] };
  const key = (p: string, s: string) => `${p}::${s}`;
  const buckets = new Map<string, Bucket>();
  for (const r of rows) {
    const k = key(r.pilar, r.subcriterio);
    const cur = buckets.get(k) ?? { dono: null, leaders: [], documents: [] };
    if (r.respondent_kind === "dono") cur.dono = r.nota;
    else if (r.respondent_kind === "leader") cur.leaders.push(r.nota);
    else cur.documents.push(r.nota);
    buckets.set(k, cur);
  }
  // §B5: seed empty Financeiro buckets so the "no docs" flag still fires.
  for (const sub of SUBCRITERIOS_BY_PILAR.financeiro) {
    const k = key("financeiro", sub);
    if (!buckets.has(k)) buckets.set(k, { dono: null, leaders: [], documents: [] });
  }
  const subcriterioNotas: Partial<Record<Subcriterio, number | null>> = {};
  const financeiroSubcriterioNotas: Partial<Record<Subcriterio, number | null>> = {};
  for (const [k, b] of buckets.entries()) {
    const [pilar, sub] = k.split("::") as [SubcriterioPilar, Subcriterio];
    const agg = aggregateSubcriterio({ dono: b.dono, leaders: b.leaders, documents: b.documents, pilar });
    if (pilar === "financeiro") financeiroSubcriterioNotas[sub] = agg.nota;
    else subcriterioNotas[sub] = agg.nota;
  }
  const input: DecideMatrizInput = {
    receitaPaused,
    subcriterioNotas,
    financeiroSubcriterioNotas,
    pilarSignals: {},
  };
  return decideMatriz(input);
}

// ── Scenario: "Gaby" — owner + 1 operação leader interviewed; Receita agent paused ──
const donoLeaderRows: Row[] = [
  // Operação — dono
  { pilar: "operacao", subcriterio: "padronizacao", respondent_kind: "dono", nota: 2 },
  { pilar: "operacao", subcriterio: "eficiencia",   respondent_kind: "dono", nota: 3 },
  { pilar: "operacao", subcriterio: "qualidade",    respondent_kind: "dono", nota: 2 },
  { pilar: "operacao", subcriterio: "capacidade",   respondent_kind: "dono", nota: 3 },
  { pilar: "operacao", subcriterio: "gargalos",     respondent_kind: "dono", nota: 2 },
  // Operação — líder
  { pilar: "operacao", subcriterio: "padronizacao", respondent_kind: "leader", nota: 3 },
  { pilar: "operacao", subcriterio: "eficiencia",   respondent_kind: "leader", nota: 3 },
  { pilar: "operacao", subcriterio: "qualidade",    respondent_kind: "leader", nota: 3 },
  { pilar: "operacao", subcriterio: "capacidade",   respondent_kind: "leader", nota: 2 },
  { pilar: "operacao", subcriterio: "gargalos",     respondent_kind: "leader", nota: 3 },
  // Pessoas — dono
  { pilar: "pessoas", subcriterio: "lideranca",     respondent_kind: "dono", nota: 2 },
  { pilar: "pessoas", subcriterio: "clareza",       respondent_kind: "dono", nota: 3 },
  { pilar: "pessoas", subcriterio: "cultura",       respondent_kind: "dono", nota: 3 },
  { pilar: "pessoas", subcriterio: "produtividade", respondent_kind: "dono", nota: 2 },
  { pilar: "pessoas", subcriterio: "retencao",      respondent_kind: "dono", nota: 3 },
  // Gestão — dono
  { pilar: "gestao", subcriterio: "kpis",           respondent_kind: "dono", nota: 2 },
  { pilar: "gestao", subcriterio: "rotina",         respondent_kind: "dono", nota: 2 },
  { pilar: "gestao", subcriterio: "decisao",        respondent_kind: "dono", nota: 3 },
  { pilar: "gestao", subcriterio: "accountability", respondent_kind: "dono", nota: 2 },
  { pilar: "gestao", subcriterio: "estrategia",     respondent_kind: "dono", nota: 2 },
];

// Financeiro — from validated documents (DRE + fluxo de caixa), scored by the consultant.
const documentRows: Row[] = [
  { pilar: "financeiro", subcriterio: "margem",       respondent_kind: "document", nota: 4 },
  { pilar: "financeiro", subcriterio: "caixa",        respondent_kind: "document", nota: 3 },
  { pilar: "financeiro", subcriterio: "precificacao", respondent_kind: "document", nota: 3 },
  { pilar: "financeiro", subcriterio: "separacao",    respondent_kind: "document", nota: 2 },
  { pilar: "financeiro", subcriterio: "leitura",      respondent_kind: "document", nota: 4 },
];

describe("CORE calculus — owner + leader + document pipeline", () => {
  it("computes Índice CORE, and documents make the Financeiro validator robust", () => {
    const withoutDocs = computeMatrizFromRows(donoLeaderRows, true);
    const withDocs = computeMatrizFromRows([...donoLeaderRows, ...documentRows], true);

    // eslint-disable-next-line no-console
    console.log("\n================ CORE CALCULUS SCENARIO (Gaby) ================");
    const show = (label: string, m: ReturnType<typeof decideMatriz>) => {
      // eslint-disable-next-line no-console
      console.log(
        `\n${label}\n` +
          `  Índice CORE      : ${m.indice_core}  (${m.indice_classificacao})\n` +
          `  Operação         : ${m.pilar_scores.operacao}\n` +
          `  Pessoas          : ${m.pilar_scores.pessoas}\n` +
          `  Gestão           : ${m.pilar_scores.gestao}\n` +
          `  Receita          : ${m.pilar_scores.receita}  (agente pausado)\n` +
          `  Financeiro (§A4) : ${m.financeiro_score}\n` +
          `  Pilar principal  : ${m.pilar_principal ?? "— (precisa dos sinais §A5/§A7 da Priorização)"}\n` +
          `  Avisos           : ${m.warnings.join(" | ") || "—"}`,
      );
    };
    show("SEM documentos (só entrevistas):", withoutDocs);
    show("COM documentos validados:", withDocs);
    // eslint-disable-next-line no-console
    console.log("\n===============================================================\n");

    // Índice CORE is driven by the interviews (Operação + Pessoas + Gestão / 3).
    expect(withDocs.indice_core).toBeCloseTo(2.47, 1);
    expect(withoutDocs.indice_core).toBeCloseTo(2.47, 1);

    // Documents make Financeiro computable & robust; without them it's null (§B5).
    expect(withoutDocs.financeiro_score).toBeNull();
    expect(withDocs.financeiro_score).toBeCloseTo(3.2, 1);

    // Maturity half is done; the attack-pillar (§A9) still needs the deferred
    // §A5/§A7 signals, so it stays null here — as designed.
    expect(withDocs.pilar_principal).toBeNull();
  });
});
