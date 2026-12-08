import {
  assertEquals,
} from "https://deno.land/std@0.224.0/assert/mod.ts";
import {
  contarAcoes,
  mesReferencia,
  montarKpisDoPilar,
  periodoDoRelatorio,
  semanaDoCiclo,
  tendenciaDaSerie,
} from "./evolucao-fontes.ts";

const med = (
  kpi_name: string,
  value: number,
  measured_at: string,
  target: number | null = 10,
  pilar = "operacao",
) => ({ pilar, kpi_name, value, target_value: target, unit: null, measured_at });

Deno.test("tendenciaDaSerie: aproximar do alvo é positiva, cobre KPI de descer", () => {
  // alvo 4 (horas de resposta): de 10 para 6 = melhorou
  assertEquals(
    tendenciaDaSerie([
      { value: 10, target_value: 4, measured_at: "2026-08-01" },
      { value: 6, target_value: 4, measured_at: "2026-09-01" },
    ]),
    "positiva",
  );
  // alvo 10 (vendas): de 8 para 5 = afastou
  assertEquals(
    tendenciaDaSerie([
      { value: 8, target_value: 10, measured_at: "2026-08-01" },
      { value: 5, target_value: 10, measured_at: "2026-09-01" },
    ]),
    "negativa",
  );
});

Deno.test("tendenciaDaSerie: 1 medição ou sem alvo é estavel", () => {
  assertEquals(
    tendenciaDaSerie([{ value: 5, target_value: 10, measured_at: "2026-09-01" }]),
    "estavel",
  );
  assertEquals(
    tendenciaDaSerie([
      { value: 5, target_value: null, measured_at: "2026-08-01" },
      { value: 9, target_value: null, measured_at: "2026-09-01" },
    ]),
    "estavel",
  );
});

Deno.test("montarKpisDoPilar: ficha + última medição, match por nome lower/trim", () => {
  const linhas = montarKpisDoPilar(
    [
      { name: "Tempo de resposta", baseline: "2 dias", target: "4 horas", unit: "h" },
      { name: "POPs ativos", baseline: "0", target: "5" },
      { name: "" },
    ],
    [
      med("tempo de resposta ", 48, "2026-08-01", 4),
      med("Tempo de Resposta", 6, "2026-09-01", 4),
      med("outro kpi", 1, "2026-09-01"),
    ],
    "operacao",
  );
  assertEquals(linhas.length, 2);
  assertEquals(linhas[0], {
    nome: "Tempo de resposta",
    baseline: "2 dias",
    valor_atual: "6 h",
    alvo: "4 horas",
    tendencia: "positiva",
  });
  assertEquals(linhas[1].valor_atual, "sem medição");
  assertEquals(linhas[1].tendencia, "estavel");
});

Deno.test("contarAcoes: atrasada é derivada da semana, cancelada fica fora", () => {
  const acoes = [
    { pilar: "operacao", week_number: 1, status: "done" },
    { pilar: "operacao", week_number: 2, status: "in_progress" }, // atrasada
    { pilar: "operacao", week_number: 8, status: "pending" }, // futura = pendente
    { pilar: "operacao", week_number: 1, status: "cancelled" }, // fora
    { pilar: "gestao", week_number: 1, status: "pending" }, // outro pilar
  ];
  assertEquals(contarAcoes(acoes, "operacao", 5), {
    concluidas: 1,
    pendentes: 1,
    atrasadas: 1,
  });
});

Deno.test("semanaDoCiclo: clamp 1..16", () => {
  const hoje = new Date("2026-09-08T12:00:00Z");
  assertEquals(semanaDoCiclo(null, hoje), 1);
  assertEquals(semanaDoCiclo("2026-09-01T00:00:00Z", hoje), 2);
  assertEquals(semanaDoCiclo("2025-01-01T00:00:00Z", hoje), 16);
});

Deno.test("mesReferencia e periodoDoRelatorio", () => {
  const hoje = new Date(2026, 8, 8); // 08/09/2026 local
  assertEquals(mesReferencia(hoje), "Setembro/2026");
  const semAnterior = periodoDoRelatorio(null, hoje);
  assertEquals(semAnterior.inicio.endsWith("-01"), true);
  const comAnterior = periodoDoRelatorio("2026-08-15T10:00:00Z", hoje);
  assertEquals(comAnterior.inicio, "2026-08-15");
});
