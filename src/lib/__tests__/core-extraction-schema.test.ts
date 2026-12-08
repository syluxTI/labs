/**
 * Tests for `src/lib/core-extraction-schema.ts` — the schema builder
 * is what guarantees Anthropic can't return invented IDs / subcritérios,
 * so the regression risk is high.
 *
 * Anchored against the real roteiros in:
 *   - src/data/core/entrevista-dono-roteiro.ts
 *   - src/data/core/entrevista-lider-roteiro.ts
 */
import { describe, expect, it } from "vitest";
import {
  buildExtractionSchema,
  filterBlocksForCargo,
  type RoteiroBlockLike,
  type RoteiroDefLike,
} from "@/lib/core-extraction-schema";

// Small synthetic roteiro — easier to assert against than the real ones.
const TEST_ROTEIRO: RoteiroDefLike = {
  intent: "test",
  summaryKeys: ["findings", "maturity_level", "free_text"],
  summaryGuide: "test",
  blocks: [
    {
      id: "universal_block",
      number: 1,
      title: "Universal",
      universal: true,
      questions: [
        { id: "q1", text: "Q1", subcriterios: ["clareza", "lideranca"] },
        { id: "q2", text: "Q2", subcriterios: ["clareza"] },
        { id: "q3", text: "Q3" }, // no subcritérios
      ],
    },
    {
      id: "receita_block",
      number: 2,
      title: "Receita",
      pilares: ["receita"],
      questions: [
        { id: "qr1", text: "QR1", subcriterios: ["canal", "conversao"] },
      ],
    },
    {
      id: "operacao_block",
      number: 3,
      title: "Operação",
      pilares: ["operacao"],
      questions: [
        { id: "qo1", text: "QO1", subcriterios: ["padronizacao"] },
      ],
    },
  ],
};

describe("filterBlocksForCargo", () => {
  it("includes universal blocks regardless of cargo", () => {
    const result = filterBlocksForCargo(TEST_ROTEIRO.blocks);
    expect(result.map((b) => b.id)).toContain("universal_block");
  });

  it("with cargo=receita, includes universal + receita block only", () => {
    const result = filterBlocksForCargo(TEST_ROTEIRO.blocks, "receita");
    expect(result.map((b) => b.id)).toEqual(["universal_block", "receita_block"]);
  });

  it("with cargo=operacao, includes universal + operacao block only", () => {
    const result = filterBlocksForCargo(TEST_ROTEIRO.blocks, "operacao");
    expect(result.map((b) => b.id)).toEqual(["universal_block", "operacao_block"]);
  });

  it("with no cargo, drops all area-specific blocks", () => {
    const result = filterBlocksForCargo(TEST_ROTEIRO.blocks);
    expect(result.map((b) => b.id)).toEqual(["universal_block"]);
  });
});

describe("buildExtractionSchema — accepts the shape contract", () => {
  const schema = buildExtractionSchema(TEST_ROTEIRO, { cargo: "receita" });

  it("accepts a minimal valid extraction", () => {
    const parsed = schema.parse({
      blocks: {
        universal_block: {
          answers: { q1: "answer" },
        },
      },
    });
    expect(parsed.blocks.universal_block?.answers?.q1).toBe("answer");
  });

  it("accepts subcriterio_assignments restricted to question's allowed set", () => {
    const parsed = schema.parse({
      blocks: {
        universal_block: {
          answers: { q1: "answer" },
          subcriterio_assignments: {
            q1: { clareza: "evidence here" },
          },
        },
      },
    });
    expect(parsed.blocks.universal_block?.subcriterio_assignments?.q1?.clareza).toBe(
      "evidence here",
    );
  });

  it("accepts empty blocks (transcript may cover nothing)", () => {
    const parsed = schema.parse({ blocks: {} });
    expect(parsed.blocks).toEqual({});
  });

  it("accepts the per-cargo block (receita_block) when cargo=receita", () => {
    const parsed = schema.parse({
      blocks: {
        receita_block: { answers: { qr1: "ok" } },
      },
    });
    expect(parsed.blocks.receita_block?.answers?.qr1).toBe("ok");
  });

  it("accepts summary with valid keys + types", () => {
    const parsed = schema.parse({
      blocks: {},
      summary: { findings: ["a", "b"], maturity_level: 3, free_text: "x" },
    });
    expect(parsed.summary?.findings).toEqual(["a", "b"]);
    expect(parsed.summary?.maturity_level).toBe(3);
  });
});

describe("buildExtractionSchema — rejects invented keys", () => {
  const schema = buildExtractionSchema(TEST_ROTEIRO, { cargo: "receita" });

  it("rejects an invented block_id", () => {
    expect(() =>
      schema.parse({
        blocks: { totally_fake_block: { answers: {} } },
      }),
    ).toThrow();
  });

  it("rejects an invented question_id inside answers", () => {
    expect(() =>
      schema.parse({
        blocks: {
          universal_block: {
            answers: { invented_question: "nope" },
          },
        },
      }),
    ).toThrow();
  });

  it("rejects a subcritério that's not allowed for this question", () => {
    expect(() =>
      schema.parse({
        blocks: {
          universal_block: {
            answers: { q1: "a" },
            subcriterio_assignments: {
              q1: { padronizacao: "wrong pilar's subcritério" },
            },
          },
        },
      }),
    ).toThrow();
  });

  it("rejects subcriterio_assignments for a question with no annotated subcritérios", () => {
    expect(() =>
      schema.parse({
        blocks: {
          universal_block: {
            answers: { q3: "a" },
            subcriterio_assignments: {
              q3: { clareza: "nope, q3 has no subcritérios" },
            },
          },
        },
      }),
    ).toThrow();
  });

  it("rejects a block from a different cargo", () => {
    expect(() =>
      schema.parse({
        blocks: {
          operacao_block: { answers: { qo1: "this is receita's schema" } },
        },
      }),
    ).toThrow();
  });

  it("rejects an invented summary key", () => {
    expect(() =>
      schema.parse({
        blocks: {},
        summary: { findings: ["a"], invented_summary_key: "nope" },
      }),
    ).toThrow();
  });

  it("rejects a maturity_level out of 0-5", () => {
    expect(() =>
      schema.parse({ blocks: {}, summary: { maturity_level: 7 } }),
    ).toThrow();
  });
});
