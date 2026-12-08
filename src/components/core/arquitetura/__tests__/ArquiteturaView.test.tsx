import { describe, it, expect } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { ArquiteturaView } from "../ArquiteturaView";
import { ARQUITETURA_FIXTURE } from "./fixtures/arquitetura-vm";
import type { ArquiteturaViewModel } from "@/lib/core/arquitetura-view";

/** A view é função pura das props — renderiza sem provider algum. */
function realVM(over: Partial<ArquiteturaViewModel> = {}): ArquiteturaViewModel {
  return {
    ...ARQUITETURA_FIXTURE,
    source: "real",
    header: {
      faseLabel: "Fase 4 — Arquitetura",
      subtitulo: "Ciclo 1 · OKRs, KPIs e RACI validados com o dono",
      statusLabel: "Concluída",
      statusTone: "green",
      chips: ["Ciclo 1 · Semana 9", "Fase 4 — Arquitetura"],
    },
    ...over,
  };
}

describe("ArquiteturaView — dados reais", () => {
  it("renderiza header, hero e os pilares com o score de impacto", () => {
    render(<ArquiteturaView vm={realVM()} />);

    expect(screen.getByRole("heading", { level: 1, name: "Arquitetura" })).toBeInTheDocument();
    expect(screen.getByText("Ciclo 1 · Semana 9")).toBeInTheDocument();
    expect(screen.getByText("Sistema de Entrega e Gestão — Palomares Advogados")).toBeInTheDocument();
    expect(screen.getByText("Score 17 · Crítico")).toBeInTheDocument();
    expect(screen.getByText("Score 15 · Alto")).toBeInTheDocument();
    expect(
      screen.getByText("Validado com Caroline em 02 jul · 3 entregáveis · 16 semanas de execução"),
    ).toBeInTheDocument();
  });

  it("mostra os 3 entregáveis com status e fatos", () => {
    render(<ArquiteturaView vm={realVM()} />);

    const bp = screen.getByRole("article", { name: "Entregável — Blueprint da Área" });
    expect(within(bp).getByText("Validado")).toBeInTheDocument();
    expect(
      within(bp).getByText("9 nós mapeados em 3 camadas: Entrada, Execução e Controle, Saída e Feedback"),
    ).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Entregável — OKRs + KPIs" })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Entregável — Matriz RACI" })).toBeInTheDocument();
  });

  it("OKRs: um card por pilar, KR com barra de progresso real", () => {
    render(<ArquiteturaView vm={realVM()} />);

    const okr1 = screen.getByRole("article", { name: "OKR 1 — Operação · Pilar principal" });
    expect(within(okr1).getByText("52% concluído")).toBeInTheDocument();
    const barra = within(okr1).getByRole("progressbar", { name: "KR 2: 53% da meta" });
    expect(barra).toHaveAttribute("aria-valuenow", "53");
    expect(within(okr1).getByText("Atual: 24%")).toBeInTheDocument();
    expect(within(okr1).getByText("Meta: ≤ 10% · Prazo: sem 12")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "OKR 2 — Gestão · Pilar secundário" })).toBeInTheDocument();
  });

  it("KR sem medição não ganha barra", () => {
    const vm = realVM();
    vm.okrs = [
      {
        ...vm.okrs[0],
        progressoPct: null,
        progressoTone: "neutral",
        krs: [{ numero: 1, texto: "KR sem KPI", alvoLabel: "Meta: 10", atualLabel: "Sem medição", progressoPct: null, tone: "neutral" }],
      },
    ];
    render(<ArquiteturaView vm={vm} />);
    const okr = screen.getByRole("article", { name: vm.okrs[0].meta });
    expect(within(okr).queryByRole("progressbar")).not.toBeInTheDocument();
    expect(within(okr).getAllByText("Sem medição").length).toBeGreaterThan(0);
  });

  it("tabela de KPIs com as 8 colunas e os valores", () => {
    render(<ArquiteturaView vm={realVM()} />);

    for (const h of ["KPI", "Pilar", "Fórmula", "Meta", "Baseline", "Atual", "Frequência", "Responsável"]) {
      expect(screen.getByRole("columnheader", { name: h })).toBeInTheDocument();
    }
    expect(screen.getByText("Taxa de retrabalho")).toBeInTheDocument();
    expect(screen.getByText("Casos reabertos ÷ Total concluídos")).toBeInTheDocument();
    expect(screen.getByText("≤ 10%")).toBeInTheDocument();
  });

  it("RACI: legenda, alerta do dono, letras e regras", () => {
    render(<ArquiteturaView vm={realVM()} />);

    expect(screen.getByText("Matriz RACI — 12 Atividades Críticas")).toBeInTheDocument();
    const legenda = screen.getByRole("list", { name: "Legenda" });
    expect(within(legenda).getByText("Executa")).toBeInTheDocument();
    expect(screen.getByText("Caroline como A em 5/12 atividades (início: 7) · Meta sem 16: ≤ 3")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: /Dono \/ Caroline/ })).toBeInTheDocument();
    expect(screen.getByText("Triagem de demanda")).toBeInTheDocument();
    expect(screen.getByText("Regras inegociáveis:")).toBeInTheDocument();
    // Linha sem A único é sinalizada.
    expect(screen.getByText("sem aprovador único")).toBeInTheDocument();
  });

  it("nunca menciona dados de exemplo", () => {
    render(<ArquiteturaView vm={realVM()} />);
    expect(screen.queryByText(/exemplo/i)).not.toBeInTheDocument();
  });
});

describe("ArquiteturaView — vazio", () => {
  it("sem RACI a seção some", () => {
    render(<ArquiteturaView vm={realVM({ raci: null })} />);
    expect(screen.queryByText(/Matriz RACI —/)).not.toBeInTheDocument();
  });

});
