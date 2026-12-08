import { describe, it, expect } from "vitest";
import {
  calcularScorecard,
  faixaDaNota,
  ENTRADA_VAZIA,
  ITENS_DO_SCORECARD,
  type EntradaDoScorecard,
} from "../scorecard";

const EXEMPLO_DO_MANUAL: EntradaDoScorecard = {
  fechadas: 3,
  sla: 100,
  prospectadas: 3,
  shortlist: 90,
  rodadas: 1,
  garantia: 0,
  gestor: 4.3,
  satisfacao: 9.5,
  feedback: 70,
  nps: 15,
  processo: 93,
};

describe("calcularScorecard", () => {
  it("reproduz a nota 87,4 do simulador do manual", () => {
    const resultado = calcularScorecard(EXEMPLO_DO_MANUAL);
    expect(resultado.pesoAplicavel).toBe(100);
    expect(resultado.notaFinal).toBeCloseTo(87.4, 10);
    expect(resultado.faixa).toBe("referencia");
  });

  it("pontua cada indicador pela régua do método", () => {
    const resultado = calcularScorecard(EXEMPLO_DO_MANUAL);
    const porChave = Object.fromEntries(resultado.pontos.map((p) => [p.chave, p.pontos]));
    expect(porChave.fechadas).toBeCloseTo(75, 10);
    expect(porChave.sla).toBe(100);
    expect(porChave.prospectadas).toBeCloseTo(75, 10);
    expect(porChave.shortlist).toBe(100);
    expect(porChave.rodadas).toBe(100);
    expect(porChave.garantia).toBe(100);
    expect(porChave.gestor).toBeCloseTo(86, 10);
    expect(porChave.satisfacao).toBeCloseTo(95, 10);
    expect(porChave.feedback_nps).toBeCloseTo(50, 10);
    expect(porChave.processo).toBe(93);
  });

  it("indicador sem dado sai da conta e encolhe o peso aplicável", () => {
    const resultado = calcularScorecard({ ...EXEMPLO_DO_MANUAL, processo: null, nps: null, feedback: null });
    expect(resultado.pesoAplicavel).toBe(80);
    expect(resultado.notaFinal).toBeCloseTo(91.375, 4);
  });

  it("devolve nota nula quando nenhum indicador tem dado", () => {
    const resultado = calcularScorecard(ENTRADA_VAZIA);
    expect(resultado.notaFinal).toBeNull();
    expect(resultado.pesoAplicavel).toBe(0);
    expect(resultado.faixa).toBeNull();
  });

  it("limita a 100 quem passa da meta de entrega", () => {
    const resultado = calcularScorecard({ ...ENTRADA_VAZIA, fechadas: 9, prospectadas: 12 });
    const porChave = Object.fromEntries(resultado.pontos.map((p) => [p.chave, p.pontos]));
    expect(porChave.fechadas).toBe(100);
    expect(porChave.prospectadas).toBe(100);
  });

  it("aplica as faixas do SLA em degraus", () => {
    const degrau = (sla: number) =>
      calcularScorecard({ ...ENTRADA_VAZIA, sla }).pontos.find((p) => p.chave === "sla")?.pontos;
    expect(degrau(90)).toBe(100);
    expect(degrau(89)).toBe(70);
    expect(degrau(75)).toBe(70);
    expect(degrau(74)).toBe(40);
    expect(degrau(60)).toBe(40);
    expect(degrau(59)).toBe(0);
  });

  it("trata NPS negativo como zero, nunca como desconto", () => {
    const resultado = calcularScorecard({ ...ENTRADA_VAZIA, feedback: 100, nps: -40 });
    const pontos = resultado.pontos.find((p) => p.chave === "feedback_nps")?.pontos;
    expect(pontos).toBe(50);
  });

  it("dá os 100 pontos de feedback e NPS quando os dois batem a meta", () => {
    const resultado = calcularScorecard({ ...ENTRADA_VAZIA, feedback: 100, nps: 60 });
    const pontos = resultado.pontos.find((p) => p.chave === "feedback_nps")?.pontos;
    expect(pontos).toBe(100);
  });

  it("penaliza rodada extra em degraus", () => {
    const degrau = (rodadas: number) =>
      calcularScorecard({ ...ENTRADA_VAZIA, rodadas }).pontos.find((p) => p.chave === "rodadas")
        ?.pontos;
    expect(degrau(1)).toBe(100);
    expect(degrau(1.5)).toBe(60);
    expect(degrau(2)).toBe(60);
    expect(degrau(2.1)).toBe(20);
  });

  it("zera a garantia acionada acima de 20%", () => {
    const degrau = (garantia: number) =>
      calcularScorecard({ ...ENTRADA_VAZIA, garantia }).pontos.find((p) => p.chave === "garantia")
        ?.pontos;
    expect(degrau(0)).toBe(100);
    expect(degrau(10)).toBe(70);
    expect(degrau(20)).toBe(30);
    expect(degrau(21)).toBe(0);
  });

  it("mantém os pesos do método somando 100", () => {
    const soma = ITENS_DO_SCORECARD.reduce((s, i) => s + i.peso, 0);
    expect(soma).toBe(100);
  });
});

describe("faixaDaNota", () => {
  it("usa os pisos 85, 70 e 55", () => {
    expect(faixaDaNota(85)).toBe("referencia");
    expect(faixaDaNota(84.9)).toBe("esperado");
    expect(faixaDaNota(70)).toBe("esperado");
    expect(faixaDaNota(69.9)).toBe("atencao");
    expect(faixaDaNota(55)).toBe("atencao");
    expect(faixaDaNota(54.9)).toBe("critico");
  });
});
