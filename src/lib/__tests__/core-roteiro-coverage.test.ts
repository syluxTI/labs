/**
 * Cobertura dos subcritérios pelo roteiro de entrevistas.
 *
 * Regra do cálculo (CORE_Ref_Calculo §A2): o score de um pilar é a média
 * dos seus 5 subcritérios, e `computePilarScore` retorna null se QUALQUER
 * subcritério ficar sem nota. Como a nota só existe se alguma pergunta
 * alimentar aquele subcritério, um subcritério que NENHUMA pergunta
 * etiqueta deixa o pilar inteiro — e, por consequência, o Índice CORE —
 * permanentemente null.
 *
 * Este teste trava essa invariante: todo subcritério canônico precisa ser
 * alimentado por ≥1 pergunta na união dono ∪ líder. Nasceu do bug em que
 * `expansao` (Receita) nunca era perguntado.
 */
import { describe, it, expect } from "vitest";
import { SUBCRITERIOS_BY_PILAR } from "@/lib/core-methodology";
import { ENTREVISTA_DONO_ROTEIRO } from "@/data/core/entrevista-dono-roteiro";
import { ENTREVISTA_LIDER_ROTEIRO } from "@/data/core/entrevista-lider-roteiro";

type MinBlock = { questions: ReadonlyArray<{ subcriterios?: readonly string[] }> };

function collectFrom(roteiro: readonly MinBlock[], into: Set<string>): void {
  for (const block of roteiro) {
    for (const q of block.questions) {
      for (const s of q.subcriterios ?? []) into.add(s);
    }
  }
}

const ALL_SUBCRITERIOS = Object.values(SUBCRITERIOS_BY_PILAR).flat();

const tagged = new Set<string>();
collectFrom(ENTREVISTA_DONO_ROTEIRO, tagged);
collectFrom(ENTREVISTA_LIDER_ROTEIRO, tagged);

describe("cobertura dos subcritérios pelo roteiro (dono ∪ líder)", () => {
  it("todo subcritério canônico é alimentado por ≥1 pergunta", () => {
    const uncovered = ALL_SUBCRITERIOS.filter((s) => !tagged.has(s));
    expect(uncovered).toEqual([]);
  });

  it("Receita.Expansão tem cobertura (regressão do bug do Índice null)", () => {
    expect(tagged.has("expansao")).toBe(true);
  });

  it("nenhuma etiqueta aponta para um subcritério inexistente", () => {
    const canon = new Set<string>(ALL_SUBCRITERIOS);
    const invalid = [...tagged].filter((s) => !canon.has(s));
    expect(invalid).toEqual([]);
  });
});
