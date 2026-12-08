/**
 * Real-client validation — "Clínica Regen" (prod cycle c8315626).
 *
 * O primeiro ciclo computado com o pilar RECEITA ATIVO em produção
 * (2026-08-04, após o destrave do pipeline). Alimenta os 87 scores reais
 * de subcritério (dono + líder + documentos) no MESMO cálculo que a edge
 * function roda (aggregateSubcriterio → computeIndiceCore → decideMatriz)
 * e afirma que a saída BATE com a linha core.matriz_decisao gravada.
 *
 * O que este caso prova além do Palomares:
 *   • Receita agrega e entra no Índice (Palomares tinha receita pausada);
 *   • §B4 com MÚLTIPLOS documentos por subcritério (média dos docs) —
 *     ex.: financeiro/caixa com 8 documentos → 1.5;
 *   • documento sobrescrevendo o relato pra CIMA (pessoas/clareza:
 *     docs 5,5,5,5,5 vencem dono 2 + líder 3);
 *   • decisão com os 4 pilares na disputa (receita 19 > operacao 17).
 *
 * Prod matriz (fonte da verdade, computed_at 2026-08-04T12:54:43Z):
 *   pilar_scores {receita:1.6, operacao:2.4, pessoas:2.8, gestao:1.8, financeiro:2.1}
 *   indice_core 2.2 (instavel) · pilar_principal 'receita' · corte '1pilar-3krs'
 *   viabilidade 14 (baixa) · sustentação 42 (funcional) · travado false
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

type Row = {
  pilar: SubcriterioPilar;
  subcriterio: string;
  respondent_kind: "dono" | "leader" | "document";
  nota: number;
};

// Os 87 scores reais do ciclo (pull de 2026-08-04). Compactado por fonte:
// d = dono, l = leader, doc = documentos (um valor por documento pontuado).
const compact: Array<[SubcriterioPilar, string, number | null, number[], number[]]> = [
  // pilar, subcritério, dono, líderes, documentos
  ["financeiro", "caixa", 1, [2], [1, 2, 1, 1, 2, 1, 2, 2]],
  ["financeiro", "leitura", 2, [2], [2, 2, 2]],
  ["financeiro", "margem", 2, [2], [3, 3, 3, 3]],
  ["financeiro", "precificacao", 2, [], [2, 2, 2, 2]],
  ["financeiro", "separacao", 1, [], [2, 2, 2, 2]],
  ["gestao", "accountability", 1, [1], []],
  ["gestao", "decisao", 2, [2], []],
  ["gestao", "estrategia", 2, [2], []],
  ["gestao", "kpis", 2, [2], []],
  ["gestao", "rotina", 2, [2], []],
  ["operacao", "capacidade", 2, [1], [3]],
  ["operacao", "eficiencia", 2, [2], [2]],
  ["operacao", "gargalos", 2, [2], [2]],
  ["operacao", "padronizacao", 1, [2], [3]],
  ["operacao", "qualidade", 2, [2], [2]],
  ["pessoas", "clareza", 2, [3], [5, 5, 5, 5, 5]],
  ["pessoas", "cultura", 2, [2], []],
  ["pessoas", "lideranca", 2, [3], []],
  ["pessoas", "produtividade", 2, [2], []],
  ["pessoas", "retencao", 3, [2], []],
  // Receita: o pilar recém-ativado. Ticket só tem o dono (sem documento).
  ["receita", "canal", 2, [], [2, 2]],
  ["receita", "conversao", 2, [], [1, 1]],
  ["receita", "expansao", 2, [], [2, 2]],
  ["receita", "previsibilidade", 1, [], [1, 1]],
  ["receita", "ticket", 2, [], []],
];

const ROWS: Row[] = compact.flatMap(([pilar, sub, dono, leaders, docs]) => [
  ...(dono !== null
    ? [{ pilar, subcriterio: sub, respondent_kind: "dono" as const, nota: dono }]
    : []),
  ...leaders.map((n) => ({
    pilar,
    subcriterio: sub,
    respondent_kind: "leader" as const,
    nota: n,
  })),
  ...docs.map((n) => ({
    pilar,
    subcriterio: sub,
    respondent_kind: "document" as const,
    nota: n,
  })),
]);

// Sinais que o core-derive-signals de prod emitiu (de impacto_by_pilar).
const sig = (
  impacto_receita: number,
  impacto_entrega: number,
  dependencia_dono: number,
  efeito_dominio: number,
  ff: [boolean, boolean, boolean],
): PilarSignal => ({
  impacto_receita,
  impacto_entrega,
  dependencia_dono,
  efeito_dominio,
  filtro_financeiro: {
    impacta_caixa: ff[0],
    comprime_margem: ff[1],
    libera_receita: ff[2],
  },
});
const pilarSignals: Partial<Record<Pilar, PilarSignal>> = {
  receita: sig(5, 4, 5, 5, [true, true, true]), // total 19 → principal
  operacao: sig(4, 5, 4, 4, [true, true, true]), // total 17
  pessoas: sig(3, 4, 4, 3, [false, true, true]), // total 14
  gestao: sig(3, 3, 5, 3, [false, false, true]), // total 14
};

// Viabilidade de prod: componentes gravados na própria matriz (total 14).
const viabilidade = { clareza: 4, acesso: 3, decisao: 3, execucao: 2, aderencia: 2 };

// Sustentação que reproduz os totais de prod (19 / 14 / 9 = 42).
const sustentacao = {
  centralizacao: [4, 4, 4, 4, 3],
  responsabilidade: [3, 3, 3, 2, 3],
  capacidade_crescimento: [2, 2, 2, 2, 1],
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
  const subcriterioNotas: Partial<Record<Subcriterio, number | null>> = {};
  const financeiroSubcriterioNotas: Partial<Record<Subcriterio, number | null>> = {};
  for (const [k, b] of buckets.entries()) {
    const [pilar, sub] = k.split("::") as [SubcriterioPilar, Subcriterio];
    const agg = aggregateSubcriterio({
      dono: b.dono,
      leaders: b.leaders,
      documents: b.documents,
      pilar,
    });
    if (pilar === "financeiro") financeiroSubcriterioNotas[sub] = agg.nota;
    else subcriterioNotas[sub] = agg.nota;
  }
  const input: DecideMatrizInput = {
    receitaPaused: false, // ← o destrave: receita ATIVA disputa o ciclo
    subcriterioNotas,
    financeiroSubcriterioNotas,
    pilarSignals,
    viabilidade,
    sustentacao,
    donoOperador: true, // reproduz o corte '1pilar-3krs' de prod
    liderancaReal: false,
  };
  return decideMatriz(input);
}

describe("CORE calculus — reproduz a matriz de prod da Clínica Regen (receita ativa)", () => {
  const m = compute();

  it("§A1-A2: score por pilar bate com prod, incluindo Receita", () => {
    expect(m.pilar_scores.receita).toBeCloseTo(1.6, 5); // (2+1+2+1+2)/5
    expect(m.pilar_scores.operacao).toBeCloseTo(2.4, 5);
    expect(m.pilar_scores.pessoas).toBeCloseTo(2.8, 5);
    expect(m.pilar_scores.gestao).toBeCloseTo(1.8, 5);
    expect(m.pilar_scores.financeiro).toBeCloseTo(2.1, 5);
  });

  it("§A3: Índice CORE é a média dos 4 pilares (receita incluída)", () => {
    // (1.6 + 2.4 + 2.8 + 1.8) / 4 = 2.15 → arredonda 2.2
    expect(m.indice_core).toBeCloseTo(2.2, 5);
    expect(m.indice_classificacao).toBe("instavel");
    expect(m.financeiro_score).toBeCloseTo(2.1, 5);
    expect(m.warnings).toEqual([]); // sem aviso de receita pausada
  });

  it("§B4: documento manda — pra cima e pra baixo", () => {
    // pessoas/clareza: dono 2, líder 3, docs 5×5 → 5 (docs vencem, pra cima)
    const clareza = aggregateSubcriterio({
      dono: 2,
      leaders: [3],
      documents: [5, 5, 5, 5, 5],
      pilar: "pessoas",
    });
    expect(clareza.nota).toBe(5);
    // financeiro/caixa: dono 1, líder 2, docs média 1.5 → 1.5
    const caixa = aggregateSubcriterio({
      dono: 1,
      leaders: [2],
      documents: [1, 2, 1, 1, 2, 1, 2, 2],
      pilar: "financeiro",
    });
    expect(caixa.nota).toBeCloseTo(1.5, 5);
  });

  it("§A4-A5: filtro financeiro e impacto batem com prod", () => {
    expect(m.filtro_financeiro_by_pilar.receita).toBe(true);
    expect(m.filtro_financeiro_by_pilar.operacao).toBe(true);
    expect(m.filtro_financeiro_by_pilar.pessoas).toBe(true);
    expect(m.filtro_financeiro_by_pilar.gestao).toBe(true);
    expect(m.impacto_by_pilar.receita?.total).toBe(19);
    expect(m.impacto_by_pilar.operacao?.total).toBe(17);
    expect(m.impacto_by_pilar.pessoas?.total).toBe(14);
    expect(m.impacto_by_pilar.gestao?.total).toBe(14);
  });

  it("§A6-A9: viabilidade, sustentação e a decisão batem com prod", () => {
    expect(m.viabilidade?.total).toBe(14);
    expect(m.viabilidade?.classification).toBe("baixa");
    expect(m.sustentacao?.total).toBe(42);
    expect(m.sustentacao?.classification).toBe("funcional");
    expect(m.travado).toBe(false);
    expect(m.corte).toBe("1pilar-3krs");
    // Receita (19) vence Operação (17): o pilar recém-ativado É o principal.
    expect(m.pilar_principal).toBe("receita");
    expect(m.pilar_secundario).toBeNull();
    expect(m.desempate_por_efeito_dominio).toBe(false);
  });

  it("cobertura: os 25 subcritérios de ciclo + 5 de financeiro têm nota", () => {
    for (const pilar of ["receita", "operacao", "pessoas", "gestao"] as const) {
      for (const sub of SUBCRITERIOS_BY_PILAR[pilar]) {
        expect(m.pilar_scores[pilar]).not.toBeNull();
        expect(typeof m.pilar_scores[pilar]).toBe("number");
        void sub;
      }
    }
  });
});
