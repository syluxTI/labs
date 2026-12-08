import { describe, it, expect } from "vitest";
import {
  diasEmAberto,
  diasEntre,
  indiceDeQualidade,
  mediana,
  percentil,
  pipelinePonderado,
  podeMostrarPercentual,
  pontosDaCarteira,
  prazoDeReferencia,
  semaforo,
  slaCumprido,
  PRAZO_ATE_FINALISTAS,
  META_TIME_TO_FILL,
} from "../prazos";

describe("prazos e semáforo", () => {
  it("usa 15 dias em vaga simples e 30 nas demais", () => {
    expect(PRAZO_ATE_FINALISTAS.simples).toBe(15);
    expect(PRAZO_ATE_FINALISTAS.complexa).toBe(30);
    expect(PRAZO_ATE_FINALISTAS.estrategica).toBe(30);
  });

  it("troca o prazo de referência pela meta de time-to-fill depois do 1º envio", () => {
    expect(prazoDeReferencia("simples", false)).toBe(15);
    expect(prazoDeReferencia("simples", true)).toBe(META_TIME_TO_FILL.simples);
    expect(prazoDeReferencia("complexa", true)).toBe(45);
  });

  it("respeita o prazo acordado da vaga quando ele existe", () => {
    expect(prazoDeReferencia("simples", false, 20)).toBe(20);
  });

  it("fica amarelo a 80% do prazo e vermelho acima dele", () => {
    expect(semaforo(11, 15)).toBe("verde");
    expect(semaforo(12, 15)).toBe("amarelo");
    expect(semaforo(15, 15)).toBe("amarelo");
    expect(semaforo(16, 15)).toBe("vermelho");
  });

  it("devolve nulo quando falta dia ou prazo", () => {
    expect(semaforo(null, 15)).toBeNull();
    expect(semaforo(10, null)).toBeNull();
    expect(semaforo(10, 0)).toBeNull();
  });

  it("conta dias entre datas ISO", () => {
    expect(diasEntre("2026-11-01", "2026-11-16")).toBe(15);
    expect(diasEntre(null, "2026-11-16")).toBeNull();
  });

  it("nunca devolve aging negativo", () => {
    expect(diasEmAberto("2026-11-30", "2026-11-01")).toBe(0);
  });

  it("cumpre o SLA quando o 1º envio cabe no prazo acordado", () => {
    expect(slaCumprido(15, 15)).toBe(true);
    expect(slaCumprido(16, 15)).toBe(false);
    expect(slaCumprido(null, 15)).toBeNull();
  });
});

describe("carteira e pipeline", () => {
  it("pondera a carteira por complexidade", () => {
    const pontos = pontosDaCarteira([
      { complexidade: "simples" },
      { complexidade: "complexa" },
      { complexidade: "estrategica" },
    ]);
    expect(pontos).toBeCloseTo(4.5, 10);
  });

  it("pondera o pipeline pela probabilidade do status", () => {
    const resultado = pipelinePonderado([
      { status: "em_proposta", ticket: 10000 },
      { status: "aberta", ticket: 5000 },
      { status: "fechada", ticket: 8000 },
    ]);
    expect(resultado.valor).toBeCloseTo(10000 * 0.9 + 5000 * 0.2, 10);
    expect(resultado.vagas).toBeCloseTo(1.1, 10);
  });
});

describe("estatística do método", () => {
  it("prefere a mediana, que não se move com uma vaga atípica", () => {
    expect(mediana([10, 12, 14, 90])).toBeCloseTo(13, 10);
    expect(mediana([13, 15, 21])).toBe(15);
    expect(mediana([null, undefined])).toBeNull();
  });

  it("calcula o percentil 80", () => {
    expect(percentil([10, 20, 30, 40, 50], 0.8)).toBeCloseTo(42, 10);
    expect(percentil([], 0.8)).toBeNull();
  });

  it("só libera percentual com 10 casos ou mais", () => {
    expect(podeMostrarPercentual(9)).toBe(false);
    expect(podeMostrarPercentual(10)).toBe(true);
  });
});

describe("indiceDeQualidade", () => {
  it("é a média das três parcelas do método", () => {
    const valor = indiceDeQualidade({
      ficouNaGarantia: true,
      avaliacaoDoGestor: 4,
      satisfacaoDoCliente: 9,
    });
    expect(valor).toBeCloseTo((100 + 80 + 90) / 3, 10);
  });

  it("ignora parcela sem dado em vez de contá-la como zero", () => {
    const valor = indiceDeQualidade({
      ficouNaGarantia: true,
      avaliacaoDoGestor: null,
      satisfacaoDoCliente: null,
    });
    expect(valor).toBe(100);
  });

  it("devolve nulo quando nada foi medido", () => {
    expect(
      indiceDeQualidade({
        ficouNaGarantia: null,
        avaliacaoDoGestor: null,
        satisfacaoDoCliente: null,
      }),
    ).toBeNull();
  });
});
