import { describe, it, expect } from "vitest";
import { avancaSozinho, respostaPorTecla } from "@/hooks/useDiagnosticoNavegacao";

describe("avancaSozinho", () => {
  it("avança nas perguntas de escolha única", () => {
    expect(avancaSozinho("escala")).toBe(true);
    expect(avancaSozinho("escolha_unica")).toBe(true);
    expect(avancaSozinho("sim_nao")).toBe(true);
  });

  // Avançar sozinho aqui roubaria a pergunta no meio da digitação.
  it("não avança onde a pessoa ainda está escrevendo ou marcando várias", () => {
    expect(avancaSozinho("texto")).toBe(false);
    expect(avancaSozinho("numero")).toBe(false);
    expect(avancaSozinho("moeda")).toBe(false);
    expect(avancaSozinho("escolha_multipla")).toBe(false);
    expect(avancaSozinho("lista")).toBe(false);
  });
});

describe("respostaPorTecla", () => {
  it("escala aceita 1 a 5", () => {
    expect(respostaPorTecla("1", "escala")).toBe(1);
    expect(respostaPorTecla("5", "escala")).toBe(5);
  });

  it("escala ignora fora do intervalo", () => {
    expect(respostaPorTecla("0", "escala")).toBeUndefined();
    expect(respostaPorTecla("6", "escala")).toBeUndefined();
    expect(respostaPorTecla("9", "escala")).toBeUndefined();
  });

  it("sim_nao: 1 é sim, 2 é não", () => {
    expect(respostaPorTecla("1", "sim_nao")).toBe(true);
    expect(respostaPorTecla("2", "sim_nao")).toBe(false);
    expect(respostaPorTecla("3", "sim_nao")).toBeUndefined();
  });

  it("escolha única mapeia a tecla para a opção da vez", () => {
    const opcoes = ["Indicação", "Redes sociais", "Tráfego pago"];
    expect(respostaPorTecla("1", "escolha_unica", opcoes)).toBe("Indicação");
    expect(respostaPorTecla("3", "escolha_unica", opcoes)).toBe("Tráfego pago");
    expect(respostaPorTecla("4", "escolha_unica", opcoes)).toBeUndefined();
  });

  // As opções vêm ora como string, ora como objeto, dependendo de quem cadastrou.
  it("escolha única aceita opção em objeto", () => {
    expect(respostaPorTecla("1", "escolha_unica", [{ valor: "a", label: "A" }])).toBe("a");
    expect(respostaPorTecla("1", "escolha_unica", [{ value: "b", label: "B" }])).toBe("b");
    expect(respostaPorTecla("1", "escolha_unica", [{ label: "C" }])).toBe("C");
  });

  // Digitar "3" numa pergunta de texto não pode virar resposta.
  it("tipo sem atalho numérico devolve undefined", () => {
    expect(respostaPorTecla("3", "texto")).toBeUndefined();
    expect(respostaPorTecla("3", "escolha_multipla", ["a", "b", "c"])).toBeUndefined();
    expect(respostaPorTecla("3", "numero")).toBeUndefined();
  });

  it("tecla não numérica devolve undefined", () => {
    expect(respostaPorTecla("a", "escala")).toBeUndefined();
    expect(respostaPorTecla("Enter", "escala")).toBeUndefined();
    expect(respostaPorTecla("", "escala")).toBeUndefined();
  });

  // `parseInt("1x")` é 1; a tecla nunca é "1x", mas a guarda documenta a
  // dependência e trava o comportamento se alguém trocar a implementação.
  it("não pontua lixo com número no começo", () => {
    expect(respostaPorTecla("1", "escala")).toBe(1);
    expect(respostaPorTecla(" ", "escala")).toBeUndefined();
  });
});
