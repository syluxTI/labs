import { describe, expect, it } from "vitest";
import type { KpiMeasurement } from "@/hooks/core/useKpiMeasurements";
import {
  alertasDoPlano,
  indicadoresDoCiclo,
  semanaDoCiclo,
  terminoDoCiclo,
} from "@/lib/core/execucao-do-ciclo";

const inicio = new Date("2026-03-02T12:00:00Z");
const dias = (n: number) => new Date(inicio.getTime() + n * 24 * 3600 * 1000);

describe("semana do plano", () => {
  it("conta da semana 1 e trava nas pontas", () => {
    expect(semanaDoCiclo(inicio, dias(0))).toBe(1);
    expect(semanaDoCiclo(inicio, dias(15))).toBe(3);
    expect(semanaDoCiclo(inicio, dias(-10))).toBe(1);
    expect(semanaDoCiclo(inicio, dias(400))).toBe(16);
  });

  it("sem início não há semana nem término", () => {
    expect(semanaDoCiclo(null)).toBeNull();
    expect(terminoDoCiclo(null)).toBeNull();
    expect(terminoDoCiclo(inicio)).toEqual(dias(16 * 7));
  });
});

describe("o que pede atenção", () => {
  it("atrasada é a tarefa de semana passada que não saiu do caminho", () => {
    const alertas = alertasDoPlano({
      semanaAtual: 5,
      medicoes: [],
      linhas: [
        { status: "in_review", week_number: 2 },
        { status: "in_progress", week_number: 4 },
        { status: "done", week_number: 1 },
        { status: "cancelled", week_number: 1 },
        { status: "refused", week_number: 3 },
        { status: "in_review", week_number: 5 },
      ],
    });
    expect(alertas).toEqual([
      { tipo: "atrasadas", severidade: "atencao", quantidade: 2 },
    ]);
  });

  it("bloqueadas vêm primeiro; KPIs críticos contam por nome", () => {
    const alertas = alertasDoPlano({
      semanaAtual: null,
      linhas: [{ status: "blocked", week_number: 1 }],
      medicoes: [
        { kpi_name: "Churn", status: "critical" },
        { kpi_name: "Churn", status: "critical" },
        { kpi_name: "NPS", status: "on_track" },
      ],
    });
    expect(alertas.map((a) => [a.tipo, a.quantidade])).toEqual([
      ["bloqueadas", 1],
      ["kpis_criticos", 1],
    ]);
  });

  it("nada fora do lugar, nenhum alerta", () => {
    expect(alertasDoPlano({ semanaAtual: 3, linhas: [], medicoes: [] })).toEqual([]);
  });
});

describe("indicadores do ciclo", () => {
  const medicao = (p: Partial<KpiMeasurement>) =>
    ({
      kpi_name: "X",
      value: 0,
      measured_at: "2026-03-01",
      unit: "%",
      target_value: null,
      status: "on_track",
      pilar: "pessoas",
      ...p,
    }) as KpiMeasurement;

  it("valor atual, variação desde a 1ª medição e série em ordem de data", () => {
    const [kpi] = indicadoresDoCiclo([
      medicao({ kpi_name: "Turnover", value: 12, measured_at: "2026-04-01" }),
      medicao({ kpi_name: "Turnover", value: 20, measured_at: "2026-03-01" }),
    ]);
    expect(kpi.current).toBe(12);
    expect(kpi.baseline).toBe(20);
    expect(kpi.delta).toBe(-8);
    expect(kpi.direction).toBe("down");
    expect(kpi.series.map((p) => p.y)).toEqual([20, 12]);
  });

  it("os ligados a um KR vêm antes, e o limite corta o resto", () => {
    const lista = indicadoresDoCiclo(
      [
        medicao({ kpi_name: "Muitas", measured_at: "2026-03-01" }),
        medicao({ kpi_name: "Muitas", measured_at: "2026-03-08" }),
        medicao({ kpi_name: "Do KR" }),
      ],
      [{ pilar: "pessoas", content: { krs: [{ text: "do kr" }] } }],
      1,
    );
    expect(lista.map((k) => k.name)).toEqual(["Do KR"]);
  });
});
