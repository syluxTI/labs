import { describe, it, expect } from "vitest";
import {
  aceitaGabarito,
  configPadrao,
  validarQuestaoConfig,
  type InputType,
} from "@/lib/academia/questao-config";

/**
 * O banco guarda `academia.questoes.config` como jsonb livre. Esta validação é
 * o que impede o admin de publicar uma questão que só quebraria na hora da
 * prova — quando o aluno já está fazendo.
 */
describe("validarQuestaoConfig", () => {
  it("rejeita tipo desconhecido", () => {
    expect(validarQuestaoConfig("carrossel", {}).ok).toBe(false);
  });

  describe("radio", () => {
    const options = [
      { id: "a", label: "Primeira" },
      { id: "b", label: "Segunda" },
    ];

    it("aceita com gabarito válido", () => {
      expect(validarQuestaoConfig("radio", { options, answer: "a" }).ok).toBe(true);
    });

    it("aceita sem gabarito (cai na correção manual)", () => {
      expect(validarQuestaoConfig("radio", { options }).ok).toBe(true);
    });

    // O gabarito é resolvido no servidor comparando com config.answer: um id
    // que não existe faria toda tentativa ser reprovada sem explicação.
    it("rejeita gabarito que não é uma das opções", () => {
      const r = validarQuestaoConfig("radio", { options, answer: "z" });
      expect(r.ok).toBe(false);
      expect(r.erro).toMatch(/uma das opções/i);
    });

    it("rejeita menos de duas opções", () => {
      expect(validarQuestaoConfig("radio", { options: [options[0]] }).ok).toBe(false);
    });

    it("rejeita opção sem texto", () => {
      const r = validarQuestaoConfig("radio", {
        options: [{ id: "a", label: "" }, options[1]],
      });
      expect(r.ok).toBe(false);
    });

    // Dois ids iguais fazem o gabarito virar ambíguo.
    it("rejeita ids duplicados", () => {
      const r = validarQuestaoConfig("radio", {
        options: [
          { id: "a", label: "Uma" },
          { id: "a", label: "Outra" },
        ],
      });
      expect(r.ok).toBe(false);
      expect(r.erro).toMatch(/mesmo id/i);
    });
  });

  describe("checkbox", () => {
    const options = [
      { id: "a", label: "A" },
      { id: "b", label: "B" },
      { id: "c", label: "C" },
    ];

    it("aceita gabarito com várias corretas", () => {
      expect(
        validarQuestaoConfig("checkbox", { options, answer: ["a", "c"], partial_credit: true }).ok,
      ).toBe(true);
    });

    it("rejeita gabarito com opção inexistente", () => {
      expect(validarQuestaoConfig("checkbox", { options, answer: ["a", "z"] }).ok).toBe(false);
    });

    it("rejeita gabarito vazio (ambíguo com 'sem gabarito')", () => {
      const r = validarQuestaoConfig("checkbox", { options, answer: [] });
      expect(r.ok).toBe(false);
    });
  });

  describe("ordenar", () => {
    const options = [
      { id: "a", label: "Primeiro" },
      { id: "b", label: "Segundo" },
    ];

    it("aceita ordem completa", () => {
      expect(validarQuestaoConfig("ordenar", { options, answer: ["a", "b"] }).ok).toBe(true);
    });

    // Ordem parcial reprovaria sempre: a comparação no servidor é do array todo.
    it("rejeita ordem que não inclui todas as opções", () => {
      const r = validarQuestaoConfig("ordenar", { options, answer: ["a"] });
      expect(r.ok).toBe(false);
      expect(r.erro).toMatch(/todas as opções/i);
    });
  });

  describe("textarea_multi", () => {
    it("aceita com pelo menos uma parte", () => {
      expect(
        validarQuestaoConfig("textarea_multi", {
          parts: [{ key: "p1", label: "Pontos fortes" }],
        }).ok,
      ).toBe(true);
    });

    it("rejeita sem partes", () => {
      expect(validarQuestaoConfig("textarea_multi", { parts: [] }).ok).toBe(false);
    });
  });

  it("numero aceita resposta com tolerância", () => {
    expect(validarQuestaoConfig("numero", { answer: 100, tolerance: 5 }).ok).toBe(true);
  });

  it("numero rejeita tolerância negativa", () => {
    expect(validarQuestaoConfig("numero", { answer: 100, tolerance: -1 }).ok).toBe(false);
  });
});

describe("configPadrao", () => {
  // O formulário abre com este config; se ele já nascesse inválido, o admin
  // veria erro antes de digitar qualquer coisa nos tipos sem campo obrigatório.
  it.each<InputType>(["rating", "escala", "numero", "textarea"])(
    "produz config válido para %s",
    (tipo) => {
      expect(validarQuestaoConfig(tipo, configPadrao(tipo)).ok).toBe(true);
    },
  );

  // Os de opções nascem com labels vazios de propósito (o admin preenche), então
  // só verificamos a forma.
  it.each<InputType>(["radio", "checkbox", "ordenar"])(
    "produz duas opções para %s",
    (tipo) => {
      const c = configPadrao(tipo) as { options: unknown[] };
      expect(c.options).toHaveLength(2);
    },
  );

  it("checkbox nasce com crédito parcial ligado", () => {
    expect(configPadrao("checkbox")).toMatchObject({ partial_credit: true });
  });
});

describe("aceitaGabarito", () => {
  it("dissertativas nunca aceitam gabarito", () => {
    expect(aceitaGabarito("textarea")).toBe(false);
    expect(aceitaGabarito("textarea_multi")).toBe(false);
  });

  // Nota de satisfação não tem certo nem errado.
  it("rating não aceita gabarito", () => {
    expect(aceitaGabarito("rating")).toBe(false);
  });

  it("objetivas aceitam", () => {
    expect(aceitaGabarito("radio")).toBe(true);
    expect(aceitaGabarito("checkbox")).toBe(true);
    expect(aceitaGabarito("numero")).toBe(true);
    expect(aceitaGabarito("ordenar")).toBe(true);
  });
});
