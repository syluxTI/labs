import {
  assert,
  assertEquals,
  assertFalse,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildDiagnosticoSeed,
  isAiSeed,
  type ArvoreNodeSubset,
  type DeckReportSubset,
} from "./diagnostico-seed.ts";

function deck(): DeckReportSubset {
  return {
    sumario: {
      quem_somos: { titulo: "Quem somos", texto: "Distribuidora familiar." },
      onde_estamos: { titulo: "Onde estamos", texto: "Operação travada." },
      onde_queremos_chegar: { titulo: "Onde queremos chegar", texto: "Escala." },
    },
    matriz_contradicoes: [
      { pilar: "operacao", leitura_core: "Processo depende de pessoas." },
      { pilar: "gestao", leitura_core: "Decisão sem dado." },
    ],
    forca_por_pilar: [
      {
        pilar: "operacao",
        contradicao: { titulo: "Contradição", texto: "Diz que flui, mas trava." },
        sintomas: { titulo: "Sintomas", texto: "Retrabalho constante." },
        causa_raiz: { titulo: "Causa raiz", texto: "Sem processo documentado." },
      },
      {
        pilar: "gestao",
        contradicao: { titulo: "Contradição", texto: "Diz que mede, não mede." },
        sintomas: { titulo: "Sintomas", texto: "Sem KPIs ativos." },
        causa_raiz: { titulo: "Causa raiz", texto: "Rotina de gestão ausente." },
      },
    ],
    mapa_perdas: {
      perdas: [
        { titulo: "Retrabalho", valor_brl: 12000, descricao: "Pedidos refeitos." },
        { titulo: "Prazo estourado", valor_brl: 8000, descricao: "Multas e churn." },
      ],
    },
    arvore_causa_raiz: {
      sintomas_visiveis: "Atrasos e retrabalho.",
      causas_imediatas: "Fluxo informal.",
      causas_subjacentes: "Ninguém é dono do processo.",
      causa_raiz_fundamental: "AUSÊNCIA DE SISTEMA",
    },
  };
}

const NODES: ArvoreNodeSubset[] = [
  {
    id: "ai-operacao",
    pilar: "operacao",
    sintoma_titulo: "Retrabalho",
    sintoma: "Pedidos voltam para correção.",
    estrutura: "Fluxo sem etapas definidas.",
    causa_raiz: "Processo nunca foi documentado.",
  },
];

Deno.test("mapeia deck completo com nós da árvore", () => {
  const seed = buildDiagnosticoSeed({
    report: deck(),
    arvoreNodes: NODES,
    pilarPrincipal: "operacao",
    model: "claude-x",
    now: new Date("2026-09-03T12:00:00Z"),
  });

  assert(seed.executiveSummary.includes("Quem somos: Distribuidora familiar."));
  assert(seed.executiveSummary.includes("Onde queremos chegar: Escala."));

  assert(seed.pilarAssessment.operacao!.includes("Retrabalho constante."));
  assert(seed.pilarAssessment.operacao!.includes("Leitura CORE: Processo depende de pessoas."));
  assert(seed.pilarAssessment.gestao!.includes("Rotina de gestão ausente."));

  assertEquals(seed.losses.length, 2);
  assertEquals(seed.losses[0], {
    id: "seed-loss-0",
    pilar: "operacao",
    title: "Retrabalho",
    description: "Pedidos refeitos.",
    monthly_loss_brl: "12000",
    monthly_loss_hours: "",
    frequency: "recorrente",
  });

  assertEquals(seed.problemTree.length, 1);
  assertEquals(seed.problemTree[0].id, "seed-tree-ai-operacao");
  assertEquals(seed.problemTree[0].pilar, "operacao");
  assert(seed.problemTree[0].problem.includes("Retrabalho · Pedidos voltam"));
  assertEquals(seed.problemTree[0].why1, "Fluxo sem etapas definidas.");
  assertEquals(seed.problemTree[0].root_cause, "Processo nunca foi documentado.");

  assertEquals(seed.pestel.length, 6);
  assertEquals(seed.pestel[0].summary, "");

  assertEquals(seed.generated_at, "2026-09-03T12:00:00.000Z");
  assertEquals(seed.seeded_from, "diagnostico_estrutural_report");
  assertEquals(seed.model, "claude-x");
});

Deno.test("fallback sem árvore usa o arvore_causa_raiz do deck", () => {
  const seed = buildDiagnosticoSeed({
    report: deck(),
    arvoreNodes: null,
    pilarPrincipal: "gestao",
    model: "m",
  });
  assertEquals(seed.problemTree.length, 1);
  assertEquals(seed.problemTree[0].id, "seed-tree-deck");
  assertEquals(seed.problemTree[0].pilar, "gestao");
  assertEquals(seed.problemTree[0].problem, "Atrasos e retrabalho.");
  assertEquals(seed.problemTree[0].why1, "Fluxo informal.");
  assert(seed.problemTree[0].root_cause.startsWith("AUSÊNCIA DE SISTEMA"));
});

Deno.test("pilar inválido/nulo cai no default receita", () => {
  const seed = buildDiagnosticoSeed({
    report: deck(),
    arvoreNodes: null,
    pilarPrincipal: null,
    model: "m",
  });
  assertEquals(seed.losses[0].pilar, "receita");
  assertEquals(seed.problemTree[0].pilar, "receita");
});

Deno.test("isAiSeed distingue seed de autoria humana", () => {
  const marca = { seeded_from: "diagnostico_estrutural_report" };
  assert(isAiSeed({ status: "approved", content: marca }));
  assertFalse(isAiSeed({ status: "draft", content: marca }));
  assertFalse(isAiSeed({ status: "signed", content: marca }));
  assertFalse(isAiSeed({ status: "approved", content: {} }));
  assertFalse(isAiSeed(null));
});
