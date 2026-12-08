import {
  assert,
  assertEquals,
  assertFalse,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  buildKpisSeed,
  buildOkrSeed,
  buildPlanoSeed,
  buildRaciSeed,
  isArquiteturaSeed,
  PLANO_SEED_WEEKS,
} from "./arquitetura-seed.ts";

const OKR_REPORT = {
  objetivo: { declaracao: "Padronizar a operação até o fim do ciclo." },
  key_results: [
    {
      numero: 1,
      declaracao: "Reduzir retrabalho de 40% para 10%",
      baseline: "40%",
      alvo: "10%",
      prazo: "Semana 12",
      kpi: "Taxa de retrabalho",
    },
    { numero: 2, declaracao: "Documentar 3 processos críticos", baseline: "0", alvo: "3", prazo: "Semana 8" },
  ],
};

Deno.test("OKR: mapeia objetivo e KRs com ids determinísticos", () => {
  const seed = buildOkrSeed({ report: OKR_REPORT, pilar: "operacao", model: "m" });
  assertEquals(seed.objetivo, "Padronizar a operação até o fim do ciclo.");
  assertEquals(seed.krs.length, 2);
  assertEquals(seed.krs[0], {
    id: "seed-kr-1",
    text: "Reduzir retrabalho de 40% para 10%",
    baseline: "40%",
    target: "10%",
    deadline: "Semana 12",
  });
  assertEquals(seed.seeded_from, "okr_report");
});

Deno.test("KPIs: vêm do deck do Diagnóstico e casam baseline/meta com o OKR", () => {
  const seed = buildKpisSeed({
    diagnosticoReport: {
      okr: {
        objetivos: [
          {
            pilar: "operacao",
            objetivo: "Operação padronizada",
            kpis: [
              { nome: "Taxa de retrabalho", valor_atual: "38%", meta: "12%" },
              { nome: "Prazo de entrega", valor_atual: "62%", meta: "90%" },
            ],
          },
          { pilar: "gestao", kpis: [{ nome: "KPIs ativos", valor_atual: "0", meta: "5" }] },
        ],
      },
    },
    okrReport: OKR_REPORT,
    pilar: "operacao",
    model: "m",
  });
  assertEquals(seed.kpis.length, 2);
  const retrabalho = seed.kpis[0];
  assertEquals(retrabalho.name, "Taxa de retrabalho");
  // O KR que aponta o KPI vence o deck (baseline/meta mais frescos).
  assertEquals(retrabalho.baseline, "40%");
  assertEquals(retrabalho.target, "10%");
  const prazo = seed.kpis[1];
  assertEquals(prazo.baseline, "62%");
  assertEquals(prazo.target, "90%");
  assertEquals(prazo.frequency, "quinzenal");
});

Deno.test("RACI: uma atividade por KR, sem pessoas (decisão do consultor)", () => {
  const seed = buildRaciSeed({ okrReport: OKR_REPORT, pilar: "operacao", model: "m" });
  assertEquals(seed.rows.length, 2);
  assertEquals(seed.rows[0].id, "seed-raci-1");
  assertEquals(seed.rows[0].activity, "Reduzir retrabalho de 40% para 10%");
  assertEquals(seed.rows[0].assignments, {});
});

Deno.test("Plano: SEMPRE 16 semanas, dono resolvido por nome, entregável no texto", () => {
  const seed = buildPlanoSeed({
    report: {
      fases: [
        {
          semanas: [
            {
              numero: 1,
              acoes: [
                { texto: "Mapear fluxo real", dono: "Maria Líder", entregavel: "Fluxo desenhado" },
                { texto: "Medir baseline", dono: "Desconhecido" },
              ],
            },
            { numero: 99, acoes: [{ texto: "fora do range" }] },
          ],
        },
        { semanas: [{ numero: 16, acoes: [{ texto: "Score revisado" }] }] },
      ],
    },
    pilar: "operacao",
    ownersPorNome: { "maria líder": "uid-maria" },
    model: "m",
  });
  assertEquals(seed.weeks.length, PLANO_SEED_WEEKS);
  assertEquals(seed.weeks[0].actions.length, 2);
  assertEquals(seed.weeks[0].actions[0].text, "Mapear fluxo real — entregável: Fluxo desenhado");
  assertEquals(seed.weeks[0].actions[0].owner, "uid-maria");
  assertEquals(seed.weeks[0].actions[1].owner, ""); // sem match → consultor decide
  assertEquals(seed.weeks[15].actions.length, 1);
  assertEquals(seed.weeks[4].actions, []); // semanas sem ação existem vazias
  assert(seed.weeks.every((w, i) => w.week === i + 1));
});

Deno.test("malformado não explode e produz seeds vazios coerentes", () => {
  assertEquals(buildOkrSeed({ report: null, pilar: "gestao", model: "m" }).krs, []);
  assertEquals(
    buildKpisSeed({ diagnosticoReport: "x", okrReport: null, pilar: "gestao", model: "m" }).kpis,
    [],
  );
  assertEquals(buildPlanoSeed({ report: {}, pilar: "gestao", ownersPorNome: {}, model: "m" }).weeks.length, 16);
});

Deno.test("isArquiteturaSeed: só approved com marca de seed", () => {
  assert(isArquiteturaSeed({ status: "approved", content: { seeded_from: "okr_report" } }));
  assertFalse(isArquiteturaSeed({ status: "draft", content: { seeded_from: "okr_report" } }));
  assertFalse(isArquiteturaSeed({ status: "signed", content: { seeded_from: "okr_report" } }));
  assertFalse(isArquiteturaSeed({ status: "approved", content: {} }));
  assertFalse(isArquiteturaSeed(null));
});
