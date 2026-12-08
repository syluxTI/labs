import { describe, it, expect } from "vitest";
import {
  mapInputType,
  rawScoreDe,
  respondida,
  toPergunta,
} from "@/lib/academia/diagnostico-input";

describe("mapInputType", () => {
  it("mantém os tipos canônicos", () => {
    expect(mapInputType("escala")).toBe("escala");
    expect(mapInputType("escolha_unica")).toBe("escolha_unica");
  });

  // O banco do Vanguard usa likert/text/number; conteúdo migrado de lá não
  // pode cair no default e virar "tipo não suportado" na tela.
  it("traduz os apelidos em inglês do Vanguard", () => {
    expect(mapInputType("likert")).toBe("escala");
    expect(mapInputType("scale")).toBe("escala");
    expect(mapInputType("text")).toBe("texto");
    expect(mapInputType("number")).toBe("numero");
    expect(mapInputType("currency")).toBe("moeda");
    expect(mapInputType("percentage")).toBe("percentual");
    expect(mapInputType("single_choice")).toBe("escolha_unica");
    expect(mapInputType("choice")).toBe("escolha_unica");
    expect(mapInputType("multiple_choice")).toBe("escolha_multipla");
    expect(mapInputType("yes_no")).toBe("sim_nao");
    expect(mapInputType("area_mapping")).toBe("mapeamento_areas");
  });

  // QuestionCard aceita os dois vocabulários nestes três; normalizamos para um
  // só, senão o builder ofereceria duas entradas que fazem a mesma coisa.
  it("normaliza os tipos de vocabulário duplo", () => {
    expect(mapInputType("journey_stages")).toBe("jornada");
    expect(mapInputType("tools_by_area")).toBe("ferramentas_area");
    expect(mapInputType("yes_no_explain")).toBe("sim_nao_explicar");
  });

  it("passa adiante o que não conhece", () => {
    expect(mapInputType("funnel")).toBe("funnel");
    expect(mapInputType("tipo_novo")).toBe("tipo_novo");
  });
});

describe("toPergunta", () => {
  const base = {
    id: "q1",
    text: "Você acompanha o caixa?",
    description: null,
    input_type: "likert",
    config: null,
    is_required: true,
  };

  it("adapta a linha do banco para o formato do QuestionCard", () => {
    expect(toPergunta(base)).toMatchObject({
      id: "q1",
      texto: "Você acompanha o caixa?",
      tipo: "escala",
      obrigatoria: true,
    });
  });

  it("usa description como texto de ajuda", () => {
    expect(toPergunta({ ...base, description: "Considere os últimos 3 meses" }).ajuda).toBe(
      "Considere os últimos 3 meses",
    );
  });

  it("description vazia não vira string vazia", () => {
    expect(toPergunta({ ...base, description: "" }).ajuda).toBeUndefined();
  });

  // O builder grava `opcoes`/`sufixo`; material importado do Vanguard vem com
  // `options`/`suffix`. Ler só um dos dois deixaria metade do conteúdo sem
  // opções na tela.
  it("aceita config em português e em inglês", () => {
    expect(
      toPergunta({ ...base, config: { opcoes: ["A", "B"], sufixo: "%" } }),
    ).toMatchObject({ opcoes: ["A", "B"], sufixo: "%" });

    expect(
      toPergunta({ ...base, config: { options: ["A", "B"], suffix: "%" } }),
    ).toMatchObject({ opcoes: ["A", "B"], sufixo: "%" });
  });
});

describe("rawScoreDe", () => {
  it("pontua escala e seus apelidos", () => {
    expect(rawScoreDe("escala", 4)).toBe(4);
    expect(rawScoreDe("likert", 3)).toBe(3);
    expect(rawScoreDe("scale", 1)).toBe(1);
  });

  // Só escala entra na nota. Se texto ou moeda pontuassem, a média do bloco
  // misturaria "R$ 30.000" com "nota 4".
  it("não pontua tipos não-escalares", () => {
    expect(rawScoreDe("texto", "algo")).toBeNull();
    expect(rawScoreDe("moeda", 50000)).toBeNull();
    expect(rawScoreDe("numero", 7)).toBeNull();
    expect(rawScoreDe("escolha_unica", "a")).toBeNull();
  });

  it("aceita número em string", () => {
    expect(rawScoreDe("escala", "5")).toBe(5);
  });

  it("limita ao intervalo 1–5", () => {
    expect(rawScoreDe("escala", 9)).toBe(5);
    expect(rawScoreDe("escala", 0)).toBe(1);
  });

  it("devolve null para valor não numérico", () => {
    expect(rawScoreDe("escala", "abc")).toBeNull();
    expect(rawScoreDe("escala", null)).toBeNull();
  });
});

describe("respondida", () => {
  it("rejeita vazios", () => {
    expect(respondida(null)).toBe(false);
    expect(respondida(undefined)).toBe(false);
    expect(respondida("")).toBe(false);
    expect(respondida("   ")).toBe(false);
    expect(respondida([])).toBe(false);
  });

  it("aceita valores preenchidos", () => {
    expect(respondida("texto")).toBe(true);
    expect(respondida(["a"])).toBe(true);
    expect(respondida(3)).toBe(true);
  });

  // Zero e false são respostas legítimas: "0 colaboradores", "não tenho".
  it("aceita zero e false", () => {
    expect(respondida(0)).toBe(true);
    expect(respondida(false)).toBe(true);
  });

  // sim_nao_explicar: responder "não" sem explicação continua sendo resposta.
  it("aceita sim_nao_explicar respondido com não", () => {
    expect(respondida({ yes: false, explanation: "" })).toBe(true);
    expect(respondida({ yes: true, explanation: "porque sim" })).toBe(true);
  });

  it("rejeita sim_nao_explicar sem escolha", () => {
    expect(respondida({ yes: null, explanation: "" })).toBe(false);
  });
});
