import {
  assert,
  assertEquals,
  assertFalse,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import { buildMapaDecisaoSeed, isMapaAiSeed } from "./priorizacao-seed.ts";

const REPORT = {
  contexto: "Ciclo 1 encerra o diagnóstico; a decisão trava o foco.",
  decisao: {
    pilar_principal: "operacao",
    pilar_secundario: "gestao",
    justificativa: "Operação é o gargalo com maior efeito dominó.",
    riscos: ["Dependência do dono na execução", "Agenda dos líderes"],
    proximos_30_dias: ["Mapear processos críticos", "Ativar 3 KPIs"],
  },
};

Deno.test("mapeia o relatório completo", () => {
  const seed = buildMapaDecisaoSeed({
    report: REPORT,
    model: "claude-x",
    now: new Date("2026-09-04T12:00:00Z"),
  });
  assertEquals(seed.pilar_principal, "operacao");
  assertEquals(seed.pilar_secundario, "gestao");
  assert(seed.justificativa.startsWith("Ciclo 1 encerra"));
  assert(seed.justificativa.includes("Operação é o gargalo"));
  assertEquals(seed.riscos, "- Dependência do dono na execução\n- Agenda dos líderes");
  assertEquals(seed.proximos_passos, "- Mapear processos críticos\n- Ativar 3 KPIs");
  assertEquals(seed.ownership, []);
  assertEquals(seed.seeded_from, "mapa_decisao_report");
  assertEquals(seed.generated_at, "2026-09-04T12:00:00.000Z");
});

Deno.test("tolera relatório malformado (sem zod upstream)", () => {
  const seed = buildMapaDecisaoSeed({
    report: { decisao: { pilar_principal: "marketing", riscos: "não é lista" } },
    model: "m",
  });
  assertEquals(seed.pilar_principal, null); // pilar fora do conjunto → null
  assertEquals(seed.pilar_secundario, null);
  assertEquals(seed.justificativa, "");
  assertEquals(seed.riscos, "");
  const vazio = buildMapaDecisaoSeed({ report: null, model: "m" });
  assertEquals(vazio.proximos_passos, "");
});

Deno.test("isMapaAiSeed distingue seed de autoria humana", () => {
  const marca = { seeded_from: "mapa_decisao_report" };
  assert(isMapaAiSeed({ status: "approved", content: marca }));
  assertFalse(isMapaAiSeed({ status: "draft", content: marca }));
  assertFalse(isMapaAiSeed({ status: "signed", content: marca }));
  assertFalse(isMapaAiSeed({ status: "approved", content: {} }));
  assertFalse(isMapaAiSeed(null));
});
