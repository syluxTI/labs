/**
 * Real-client validation — "Palomares Advogados" (prod cycle 46396cb5).
 *
 * Feeds the 38 real subcritério scores (20 owner + 18 leader, zero documents)
 * pulled from prod through the SAME calculus code the edge function runs
 * (aggregateSubcriterio → computeIndiceCore → decideMatriz), plus the signals
 * prod's core-derive-signals produced, and asserts the output MATCHES prod's
 * stored core.matriz_decisao row exactly. If this passes, the calculus is
 * validated end-to-end against a live client.
 *
 * Prod matriz (source of truth):
 *   pilar_scores {gestao:2.3, pessoas:2.2, operacao:2.4, financeiro:2.2, receita:null}
 *   indice_core 2.3 (instavel) · financeiro 2.2 · pilar_principal 'pessoas'
 *   corte '1pilar-3krs' · travado false
 */
import { describe, it, expect } from "vitest";
import {
  aggregateSubcriterio,
  decideMatriz,
  type DecideMatrizInput,
  type PilarSignal,
} from "@/lib/core-matriz";
import {
  SUBCRITERIOS_BY_PILAR,
  type Pilar,
  type Subcriterio,
  type SubcriterioPilar,
} from "@/lib/core-methodology";

type Row = { pilar: SubcriterioPilar; subcriterio: string; respondent_kind: "dono" | "leader" | "document"; nota: number };

// The 38 real scores pulled from prod (cycle 46396cb5).
const ROWS: Row[] = [
  { pilar: "financeiro", subcriterio: "caixa", respondent_kind: "dono", nota: 3 },
  { pilar: "financeiro", subcriterio: "leitura", respondent_kind: "dono", nota: 3 },
  { pilar: "financeiro", subcriterio: "margem", respondent_kind: "dono", nota: 3 },
  { pilar: "financeiro", subcriterio: "precificacao", respondent_kind: "dono", nota: 2 },
  { pilar: "financeiro", subcriterio: "separacao", respondent_kind: "dono", nota: 3 },
  { pilar: "financeiro", subcriterio: "caixa", respondent_kind: "leader", nota: 1 },
  { pilar: "financeiro", subcriterio: "leitura", respondent_kind: "leader", nota: 1 },
  { pilar: "financeiro", subcriterio: "margem", respondent_kind: "leader", nota: 1 },
  { pilar: "gestao", subcriterio: "accountability", respondent_kind: "dono", nota: 2 },
  { pilar: "gestao", subcriterio: "decisao", respondent_kind: "dono", nota: 2 },
  { pilar: "gestao", subcriterio: "estrategia", respondent_kind: "dono", nota: 2 },
  { pilar: "gestao", subcriterio: "kpis", respondent_kind: "dono", nota: 2 },
  { pilar: "gestao", subcriterio: "rotina", respondent_kind: "dono", nota: 2 },
  { pilar: "gestao", subcriterio: "accountability", respondent_kind: "leader", nota: 3 },
  { pilar: "gestao", subcriterio: "decisao", respondent_kind: "leader", nota: 3 },
  { pilar: "gestao", subcriterio: "estrategia", respondent_kind: "leader", nota: 2 },
  { pilar: "gestao", subcriterio: "kpis", respondent_kind: "leader", nota: 2 },
  { pilar: "gestao", subcriterio: "rotina", respondent_kind: "leader", nota: 3 },
  { pilar: "operacao", subcriterio: "capacidade", respondent_kind: "dono", nota: 3 },
  { pilar: "operacao", subcriterio: "eficiencia", respondent_kind: "dono", nota: 2 },
  { pilar: "operacao", subcriterio: "gargalos", respondent_kind: "dono", nota: 2 },
  { pilar: "operacao", subcriterio: "padronizacao", respondent_kind: "dono", nota: 2 },
  { pilar: "operacao", subcriterio: "qualidade", respondent_kind: "dono", nota: 2 },
  { pilar: "operacao", subcriterio: "capacidade", respondent_kind: "leader", nota: 2 },
  { pilar: "operacao", subcriterio: "eficiencia", respondent_kind: "leader", nota: 3 },
  { pilar: "operacao", subcriterio: "gargalos", respondent_kind: "leader", nota: 2 },
  { pilar: "operacao", subcriterio: "padronizacao", respondent_kind: "leader", nota: 3 },
  { pilar: "operacao", subcriterio: "qualidade", respondent_kind: "leader", nota: 3 },
  { pilar: "pessoas", subcriterio: "clareza", respondent_kind: "dono", nota: 2 },
  { pilar: "pessoas", subcriterio: "cultura", respondent_kind: "dono", nota: 2 },
  { pilar: "pessoas", subcriterio: "lideranca", respondent_kind: "dono", nota: 2 },
  { pilar: "pessoas", subcriterio: "produtividade", respondent_kind: "dono", nota: 1 },
  { pilar: "pessoas", subcriterio: "retencao", respondent_kind: "dono", nota: 3 },
  { pilar: "pessoas", subcriterio: "clareza", respondent_kind: "leader", nota: 2 },
  { pilar: "pessoas", subcriterio: "cultura", respondent_kind: "leader", nota: 3 },
  { pilar: "pessoas", subcriterio: "lideranca", respondent_kind: "leader", nota: 3 },
  { pilar: "pessoas", subcriterio: "produtividade", respondent_kind: "leader", nota: 2 },
  { pilar: "pessoas", subcriterio: "retencao", respondent_kind: "leader", nota: 2 },
];

// Signals prod's core-derive-signals produced (from prod impacto_by_pilar + sustentação).
const sig = (impacto_receita: number, impacto_entrega: number, dependencia_dono: number, efeito_dominio: number, ff: [boolean, boolean, boolean]): PilarSignal => ({
  impacto_receita, impacto_entrega, dependencia_dono, efeito_dominio,
  filtro_financeiro: { impacta_caixa: ff[0], comprime_margem: ff[1], libera_receita: ff[2] },
});
const pilarSignals: Partial<Record<Pilar, PilarSignal>> = {
  gestao: sig(3, 3, 5, 3, [false, false, true]),   // total 14
  pessoas: sig(4, 4, 4, 4, [false, true, true]),   // total 16 → principal
  operacao: sig(3, 5, 3, 4, [false, true, true]),  // total 15
  receita: { filtro_financeiro: { impacta_caixa: false, comprime_margem: false, libera_receita: true } } as PilarSignal,
};
// Sustentação that reproduces prod totals (centralização 19 / responsabilidade 15 / crescimento 12 = 46).
const sustentacao = {
  centralizacao: [4, 4, 4, 4, 3],
  responsabilidade: [3, 3, 3, 3, 3],
  capacidade_crescimento: [3, 3, 2, 2, 2],
};

function compute(): ReturnType<typeof decideMatriz> {
  type Bucket = { dono: number | null; leaders: number[]; documents: number[] };
  const buckets = new Map<string, Bucket>();
  for (const r of ROWS) {
    const k = `${r.pilar}::${r.subcriterio}`;
    const cur = buckets.get(k) ?? { dono: null, leaders: [], documents: [] };
    if (r.respondent_kind === "dono") cur.dono = r.nota;
    else if (r.respondent_kind === "leader") cur.leaders.push(r.nota);
    else cur.documents.push(r.nota);
    buckets.set(k, cur);
  }
  for (const s of SUBCRITERIOS_BY_PILAR.financeiro) {
    const k = `financeiro::${s}`;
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
    receitaPaused: true, // prod computed this matriz with Receita paused
    subcriterioNotas,
    financeiroSubcriterioNotas,
    pilarSignals,
    sustentacao,
    donoOperador: true, // yields corte '1pilar-3krs' as in prod
    liderancaReal: false,
  };
  return decideMatriz(input);
}

describe("CORE calculus — reproduces prod matriz for Palomares Advogados", () => {
  const m = compute();

  it("maturity: per-pilar scores + Índice CORE match prod", () => {
    expect(m.pilar_scores.operacao).toBeCloseTo(2.4, 5);
    expect(m.pilar_scores.pessoas).toBeCloseTo(2.2, 5);
    expect(m.pilar_scores.gestao).toBeCloseTo(2.3, 5);
    expect(m.pilar_scores.financeiro).toBeCloseTo(2.2, 5);
    expect(m.pilar_scores.receita).toBeNull();
    expect(m.indice_core).toBeCloseTo(2.3, 5);
    expect(m.indice_classificacao).toBe("instavel");
    expect(m.financeiro_score).toBeCloseTo(2.2, 5);
  });

  it("decision: pilar_principal + corte + travado match prod", () => {
    expect(m.pilar_principal).toBe("pessoas");
    expect(m.pilar_secundario).toBeNull();
    expect(m.corte).toBe("1pilar-3krs");
    expect(m.travado).toBe(false);
    expect(m.filtro_financeiro_by_pilar.pessoas).toBe(true);
    expect(m.filtro_financeiro_by_pilar.operacao).toBe(true);
    expect(m.filtro_financeiro_by_pilar.gestao).toBe(true);
  });
});
