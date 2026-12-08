import { describe, it, expect } from "vitest";
import { calcularAvaliacao, listarPilaresReprovados } from "../pilares";
import { FAMILIAS_PADRAO } from "@/data/talentos/metodologia";

const COMERCIAL = FAMILIAS_PADRAO.find((f) => f.slug === "comercial")!;
const TECNICA = FAMILIAS_PADRAO.find((f) => f.slug === "tecnica_especialista")!;

describe("calcularAvaliacao", () => {
  it("reproduz o exemplo do manual: SDR comercial com 4, 3 e 4", () => {
    const resultado = calcularAvaliacao(
      { comportamental: 4, fit_cultural: 3, tecnica: 4 },
      COMERCIAL,
    );
    expect(resultado.completa).toBe(true);
    expect(resultado.aprovado).toBe(true);
    expect(resultado.notaFinal).toBeCloseTo(3.7, 10);
    expect(resultado.aderencia).toBeCloseTo(0.74, 10);
    expect(resultado.recomendacao).toBe("recomendado");
  });

  it("não apresenta quem fica abaixo de 3 em qualquer pilar, mesmo com média alta", () => {
    const resultado = calcularAvaliacao(
      { comportamental: 5, fit_cultural: 2, tecnica: 5 },
      COMERCIAL,
    );
    expect(resultado.aprovado).toBe(false);
    expect(resultado.pilaresReprovados).toEqual(["fit_cultural"]);
    expect(resultado.recomendacao).toBe("nao_apresentar");
    expect(resultado.notaFinal).toBeCloseTo(4.1, 10);
  });

  it("classifica 4,2 ou mais como forte recomendação", () => {
    const resultado = calcularAvaliacao(
      { comportamental: 5, fit_cultural: 4, tecnica: 4 },
      COMERCIAL,
    );
    expect(resultado.notaFinal).toBeCloseTo(4.4, 10);
    expect(resultado.recomendacao).toBe("forte");
  });

  it("classifica de 3,0 a 3,4 como recomendado com ressalvas", () => {
    const resultado = calcularAvaliacao(
      { comportamental: 3, fit_cultural: 3, tecnica: 3 },
      COMERCIAL,
    );
    expect(resultado.notaFinal).toBeCloseTo(3, 10);
    expect(resultado.recomendacao).toBe("com_ressalvas");
    expect(resultado.aprovado).toBe(true);
  });

  it("usa os pesos da família: a mesma trinca muda de nota entre famílias", () => {
    const notas = { comportamental: 5, fit_cultural: 5, tecnica: 3 };
    const comercial = calcularAvaliacao(notas, COMERCIAL);
    const tecnica = calcularAvaliacao(notas, TECNICA);
    expect(comercial.notaFinal).toBeCloseTo(4.4, 10);
    expect(tecnica.notaFinal).toBeCloseTo(4, 10);
  });

  it("eliminatório não atendido encerra a avaliação antes das notas", () => {
    const resultado = calcularAvaliacao(
      { comportamental: 5, fit_cultural: 5, tecnica: 5 },
      COMERCIAL,
      { eliminatorioReprovado: true },
    );
    expect(resultado.aprovado).toBe(false);
    expect(resultado.recomendacao).toBe("eliminado");
  });

  it("marca a avaliação como incompleta enquanto falta uma nota", () => {
    const resultado = calcularAvaliacao(
      { comportamental: 4, fit_cultural: null, tecnica: 4 },
      COMERCIAL,
    );
    expect(resultado.completa).toBe(false);
    expect(resultado.notaFinal).toBeNull();
    expect(resultado.recomendacao).toBeNull();
  });

  it("recusa nota fora da escala de 1 a 5", () => {
    expect(
      calcularAvaliacao({ comportamental: 0, fit_cultural: 3, tecnica: 3 }, COMERCIAL).completa,
    ).toBe(false);
    expect(
      calcularAvaliacao({ comportamental: 6, fit_cultural: 3, tecnica: 3 }, COMERCIAL).completa,
    ).toBe(false);
  });

  it("divide pela soma dos pesos, então pesos fora de 100 não estouram a escala", () => {
    const resultado = calcularAvaliacao(
      { comportamental: 4, fit_cultural: 4, tecnica: 4 },
      { peso_comportamental: 40, peso_fit_cultural: 40, peso_tecnica: 40 },
    );
    expect(resultado.notaFinal).toBeCloseTo(4, 10);
  });

  it("lista os pilares reprovados em português", () => {
    expect(listarPilaresReprovados(["fit_cultural", "tecnica"])).toBe("fit cultural e técnica");
  });

  it("guarda a memória de cálculo do parecer", () => {
    const resultado = calcularAvaliacao(
      { comportamental: 4, fit_cultural: 3, tecnica: 4 },
      COMERCIAL,
    );
    expect(resultado.memoriaDeCalculo).toBe("(4 × 40 + 3 × 30 + 4 × 30) ÷ 100");
  });
});
