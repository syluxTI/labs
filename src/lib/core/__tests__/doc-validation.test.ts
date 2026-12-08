import { describe, expect, it } from "vitest";
import {
  clienteAindaEnviaDocs,
  isEvaluated,
  isNotAvailableMarker,
  summarizeClientDocGap,
  tallyDocValidation,
  type DocValidationRow,
} from "../doc-validation";

/** Arquivo real de um slot. Marker é o `marker()` abaixo — sem `file_path`. */
const file = (
  slot: string,
  analysis_status = "pending",
): DocValidationRow => ({
  slot,
  file_path: `${slot}/${analysis_status}.pdf`,
  analysis_status,
});

/** Linha "não possui": sem arquivo, só a declaração do cliente. */
const marker = (slot: string): DocValidationRow => ({
  slot,
  file_path: null,
  analysis_status: "not_available",
});

describe("isEvaluated", () => {
  it("reprovar é avaliar — o consultor decidiu, o cliente não reenvia", () => {
    expect(isEvaluated({ analysis_status: "rejected" })).toBe(true);
  });

  it("aprovado é avaliado", () => {
    expect(isEvaluated({ analysis_status: "approved" })).toBe(true);
  });

  it.each(["pending", "analyzing", "analyzed", "failed", "skipped"])(
    "%s ainda espera a decisão do consultor",
    (status) => {
      expect(isEvaluated({ analysis_status: status })).toBe(false);
    },
  );
});

describe("isNotAvailableMarker", () => {
  it("só a linha not_available é marker", () => {
    expect(isNotAvailableMarker(marker("dre"))).toBe(true);
    expect(isNotAvailableMarker(file("dre", "approved"))).toBe(false);
  });
});

describe("tallyDocValidation", () => {
  it("sem documento nenhum não há o que validar", () => {
    expect(tallyDocValidation([])).toEqual({
      total: 0,
      resolved: 0,
      pendingSlots: [],
    });
  });

  it("slot com arquivo aprovado está resolvido", () => {
    expect(tallyDocValidation([file("dre", "approved")])).toEqual({
      total: 1,
      resolved: 1,
      pendingSlots: [],
    });
  });

  // A regra que esta mudança inverteu: antes um slot só com reprovados travava
  // esperando um reenvio que era decisão do cliente. Reprovar já é o desfecho.
  it("slot só com reprovados está resolvido — reprovar é avaliar", () => {
    const tally = tallyDocValidation([
      file("dashboards_indicadores", "rejected"),
      file("dashboards_indicadores", "rejected"),
      file("dashboards_indicadores", "rejected"),
    ]);
    expect(tally).toEqual({ total: 1, resolved: 1, pendingSlots: [] });
  });

  it("aprovado + reprovado no mesmo slot: resolvido", () => {
    expect(
      tallyDocValidation([file("dre", "rejected"), file("dre", "approved")]),
    ).toEqual({ total: 1, resolved: 1, pendingSlots: [] });
  });

  it("slot com arquivo pendente trava — falta o consultor decidir", () => {
    expect(tallyDocValidation([file("dre", "pending")])).toEqual({
      total: 1,
      resolved: 0,
      pendingSlots: ["dre"],
    });
  });

  it("um pendente trava o slot mesmo com outro já aprovado", () => {
    // Por arquivo, não por slot: aprovar uma versão não dispensa o consultor
    // de decidir sobre a outra que está na fila.
    const tally = tallyDocValidation([
      file("dre", "approved"),
      file("dre", "pending"),
    ]);
    expect(tally).toEqual({ total: 1, resolved: 0, pendingSlots: ["dre"] });
  });

  it("marker sozinho não entra na conta: não há arquivo a avaliar", () => {
    expect(tallyDocValidation([marker("dre")])).toEqual({
      total: 0,
      resolved: 0,
      pendingSlots: [],
    });
  });

  it("marker não silencia um arquivo pendente no mesmo slot", () => {
    const tally = tallyDocValidation([file("dre", "pending"), marker("dre")]);
    expect(tally).toEqual({ total: 1, resolved: 0, pendingSlots: ["dre"] });
  });

  it("linha sem arquivo e sem ser marker é ignorada", () => {
    expect(
      tallyDocValidation([
        { slot: "dre", file_path: null, analysis_status: "failed" },
      ]),
    ).toEqual({ total: 0, resolved: 0, pendingSlots: [] });
  });

  it("conta slots, não arquivos", () => {
    const tally = tallyDocValidation([
      file("dre", "approved"),
      file("dre", "rejected"),
      file("balanco", "pending"),
      file("balanco", "rejected"),
    ]);
    expect(tally).toEqual({ total: 2, resolved: 1, pendingSlots: ["balanco"] });
  });
});

describe("clienteAindaEnviaDocs", () => {
  it("engagement sem ciclo ainda deve tudo", () => {
    expect(clienteAindaEnviaDocs(null)).toBe(true);
    expect(clienteAindaEnviaDocs(undefined)).toBe(true);
  });

  it("na Imersão sem confirmar, o cliente ainda deve", () => {
    expect(
      clienteAindaEnviaDocs({
        current_fase: "imersao",
        imersao_docs_confirmed_at: null,
      }),
    ).toBe(true);
  });

  it("confirmar o envio encerra a cobrança", () => {
    expect(
      clienteAindaEnviaDocs({
        current_fase: "imersao",
        imersao_docs_confirmed_at: "2026-08-01T00:00:00Z",
      }),
    ).toBe(false);
  });

  // Os 8 ciclos antigos que foram pro Diagnóstico com menos de 38 slots: a
  // etapa fechou, cobrar o que falta seria ruído permanente.
  it("fase depois da Imersão não cobra mais documento", () => {
    expect(
      clienteAindaEnviaDocs({
        current_fase: "diagnostico",
        imersao_docs_confirmed_at: null,
      }),
    ).toBe(false);
  });
});

describe("summarizeClientDocGap", () => {
  const aberto = { current_fase: "imersao", imersao_docs_confirmed_at: null };

  it("sem nenhuma linha, tudo está com o cliente", () => {
    expect(
      summarizeClientDocGap({
        docs: [],
        engagements: [{ id: "eng-1", cycle: aberto }],
        slotsPorEngagement: 38,
      }),
    ).toEqual({ slotsFaltando: 38, slotsEsperados: 38, aguardandoCliente: true });
  });

  // A mesma regra de core-confirm-imersao-docs, que é quem libera o cliente:
  // qualquer linha resolve o slot, inclusive marker e reprovado.
  it("qualquer linha resolve o slot — arquivo, marker ou reprovado", () => {
    const gap = summarizeClientDocGap({
      docs: [
        { engagement_id: "eng-1", slot: "dre" },
        { engagement_id: "eng-1", slot: "balanco" },
        { engagement_id: "eng-1", slot: "balanco" },
      ],
      engagements: [{ id: "eng-1", cycle: aberto }],
      slotsPorEngagement: 38,
    });
    expect(gap).toEqual({
      slotsFaltando: 36,
      slotsEsperados: 38,
      aguardandoCliente: true,
    });
  });

  it("todos os slots resolvidos zera a espera mesmo sem o cliente confirmar", () => {
    const gap = summarizeClientDocGap({
      docs: [
        { engagement_id: "eng-1", slot: "dre" },
        { engagement_id: "eng-1", slot: "balanco" },
      ],
      engagements: [{ id: "eng-1", cycle: aberto }],
      slotsPorEngagement: 2,
    });
    expect(gap.aguardandoCliente).toBe(false);
    expect(gap.slotsFaltando).toBe(0);
  });

  it("engagement que já passou da Imersão sai da conta", () => {
    const gap = summarizeClientDocGap({
      docs: [],
      engagements: [
        { id: "eng-antigo", cycle: { current_fase: "diagnostico" } },
        { id: "eng-novo", cycle: aberto },
      ],
      slotsPorEngagement: 38,
    });
    expect(gap).toEqual({
      slotsFaltando: 38,
      slotsEsperados: 38,
      aguardandoCliente: true,
    });
  });

  it("sem engagement esperando, não há nada com o cliente", () => {
    expect(
      summarizeClientDocGap({
        docs: [],
        engagements: [
          {
            id: "eng-1",
            cycle: { current_fase: "imersao", imersao_docs_confirmed_at: "2026-01-01" },
          },
        ],
        slotsPorEngagement: 38,
      }),
    ).toEqual({ slotsFaltando: 0, slotsEsperados: 0, aguardandoCliente: false });
  });

  it("slot fora da lista atual não gera contagem negativa", () => {
    const gap = summarizeClientDocGap({
      docs: [
        { engagement_id: "eng-1", slot: "dre" },
        { engagement_id: "eng-1", slot: "slot_aposentado" },
      ],
      engagements: [{ id: "eng-1", cycle: aberto }],
      slotsPorEngagement: 1,
    });
    expect(gap.slotsFaltando).toBe(0);
  });
});
