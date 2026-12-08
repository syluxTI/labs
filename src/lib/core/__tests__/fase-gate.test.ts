import { describe, expect, it } from "vitest";
import { computeFaseGate } from "../fase-gate";
import type { PhaseQuest } from "@/hooks/core/usePhaseQuests";
import { FASES_ORDEM, type Fase } from "@/lib/core-methodology";

const quest = (
  id: string,
  done: boolean,
  extra: Partial<PhaseQuest> = {},
): PhaseQuest => ({
  id,
  label: id,
  route: `/${id}`,
  criterion: { type: "artifact_signed", artifact_type: id },
  done,
  ...extra,
});

/** Todas as fases sem quests, exceto as informadas. */
const questMap = (
  overrides: Partial<Record<Fase, PhaseQuest[]>>,
): Record<Fase, PhaseQuest[]> =>
  FASES_ORDEM.reduce(
    (acc, f) => {
      acc[f] = overrides[f] ?? [];
      return acc;
    },
    {} as Record<Fase, PhaseQuest[]>,
  );

describe("computeFaseGate — fase já alcançada", () => {
  const quests = questMap({ imersao: [quest("termo", false)] });

  it("não trava a própria fase atual", () => {
    expect(computeFaseGate("imersao", "imersao", quests).locked).toBe(false);
  });

  it("não trava uma fase já concluída", () => {
    expect(computeFaseGate("imersao", "priorizacao", quests).locked).toBe(false);
  });

  it("não trava quando o ciclo não tem fase", () => {
    expect(computeFaseGate("diagnostico", null, quests).locked).toBe(false);
  });
});

describe("computeFaseGate — uma fase à frente", () => {
  const quests = questMap({
    imersao: [
      quest("termo", true),
      quest("entrevista", true),
      quest("documentos_validados", false, {
        progress: { done: 0, total: 6 },
      }),
    ],
  });
  const gate = computeFaseGate("diagnostico", "imersao", quests);

  it("trava e aponta a fase bloqueadora", () => {
    expect(gate.locked).toBe(true);
    expect(gate.blockingFase).toBe("imersao");
  });

  it("lista só as quests pendentes, preservando o progresso", () => {
    expect(gate.blocks).toHaveLength(1);
    expect(gate.blocks[0].fase).toBe("imersao");
    expect(gate.blocks[0].quests.map((q) => q.id)).toEqual([
      "documentos_validados",
    ]);
    expect(gate.blocks[0].quests[0].progress).toEqual({ done: 0, total: 6 });
  });
});

describe("computeFaseGate — várias fases à frente", () => {
  const quests = questMap({
    imersao: [quest("termo", false)],
    diagnostico: [quest("checklist", true), quest("estrutural", false)],
    priorizacao: [quest("mapa_decisao", false)],
  });
  const gate = computeFaseGate("arquitetura", "imersao", quests);

  it("agrupa por fase, na ordem da metodologia, sem incluir a fase alvo", () => {
    expect(gate.blocks.map((b) => b.fase)).toEqual([
      "imersao",
      "diagnostico",
      "priorizacao",
    ]);
    expect(gate.blocks[1].quests.map((q) => q.id)).toEqual(["estrutural"]);
  });

  it("omite fases sem pendências", () => {
    const semPendencia = questMap({
      imersao: [quest("termo", false)],
      diagnostico: [quest("checklist", true)],
    });
    const g = computeFaseGate("priorizacao", "imersao", semPendencia);
    expect(g.blocks.map((b) => b.fase)).toEqual(["imersao"]);
  });
});

describe("computeFaseGate — quests displayOnly", () => {
  const quests = questMap({
    imersao: [
      quest("documentos_validados", false),
      quest("entrevista_lideres", false, { displayOnly: true }),
    ],
  });
  const gate = computeFaseGate("diagnostico", "imersao", quests);

  it("não conta como bloqueio o que não trava o avanço no DB", () => {
    expect(gate.blocks[0].quests.map((q) => q.id)).toEqual([
      "documentos_validados",
    ]);
  });

  it("separa em informational", () => {
    expect(gate.informational.map((q) => q.id)).toEqual(["entrevista_lideres"]);
  });

  it("não trava a fase quando só resta uma quest displayOnly", () => {
    const soDisplay = questMap({
      imersao: [quest("entrevista_lideres", false, { displayOnly: true })],
    });
    const g = computeFaseGate("diagnostico", "imersao", soDisplay);
    expect(g.locked).toBe(true); // o ciclo segue em imersao — o DB é quem avança
    expect(g.blocks).toHaveLength(0);
    expect(g.informational).toHaveLength(1);
  });
});
