import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { PriorizacaoView, PriorizacaoEmRevisao } from "../PriorizacaoView";
import { PRIORIZACAO_MOCK } from "@/data/core/priorizacao-mock";
import type { PriorizacaoViewModel } from "@/lib/core/priorizacao-view";

/**
 * The view is a pure function of its props, so these render without any
 * provider — no router, no query client, no auth context.
 */
function realVM(over: Partial<PriorizacaoViewModel> = {}): PriorizacaoViewModel {
  return {
    ...PRIORIZACAO_MOCK,
    source: "real",
    header: {
      faseLabel: "Fase 3 — Priorização",
      subtitulo: "Ciclo 1 · Pilares definidos e validados com o dono",
      statusLabel: "Concluída",
      statusTone: "green",
    },
    viabilidade: { ...PRIORIZACAO_MOCK.viabilidade!, source: "real" },
    sustentacao: { ...PRIORIZACAO_MOCK.sustentacao!, source: "real" },
    pilares: { ...PRIORIZACAO_MOCK.pilares, source: "real" },
    arvore: { ...PRIORIZACAO_MOCK.arvore, source: "real" },
    narrativa: { ...PRIORIZACAO_MOCK.narrativa!, source: "real" },
    ...over,
  };
}

describe("PriorizacaoView — real data", () => {
  it("renders the scores and árvore", () => {
    render(<PriorizacaoView vm={realVM()} />);

    expect(screen.getByRole("heading", { level: 1, name: "Priorização" })).toBeInTheDocument();
    expect(screen.getByText("16")).toBeInTheDocument();
    expect(screen.getByText("Viável")).toBeInTheDocument();
    expect(screen.getByText("46")).toBeInTheDocument();
    expect(screen.getByText("Funcional")).toBeInTheDocument();

    expect(screen.getByText("Sintoma")).toBeInTheDocument();
    expect(screen.getByText("Estrutura comprometida")).toBeInTheDocument();
    expect(screen.getByText("Causa raiz")).toBeInTheDocument();
    // Manchete e evidência são linhas distintas dentro do mesmo card.
    expect(
      screen.getByText("Entrega inconsistente · Dependência do dono"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Retrabalho ~40% · Prazo estourado ~38% · Qualidade varia por quem executa",
      ),
    ).toBeInTheDocument();
  });

  it("renders the five viabilidade criteria", () => {
    render(<PriorizacaoView vm={realVM()} />);

    for (const label of [
      "Clareza",
      "Acesso",
      "Decisão",
      "Execução",
      "Aderência",
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText("4")).toBeInTheDocument();
  });

  it("never mentions sample data", () => {
    render(<PriorizacaoView vm={realVM()} />);
    expect(screen.queryByText(/exemplo/i)).not.toBeInTheDocument();
  });

  it("exposes the sustentação bars as progressbars", () => {
    render(<PriorizacaoView vm={realVM()} />);

    const bars = screen.getAllByRole("progressbar");
    expect(bars).toHaveLength(3);
    expect(bars[0]).toHaveAttribute("aria-valuenow", "19");
    expect(bars[0]).toHaveAttribute("aria-valuemax", "25");
    expect(bars[1]).toHaveAttribute("aria-valuenow", "15");
    expect(bars[2]).toHaveAttribute("aria-valuenow", "12");
  });

  it("não mostra os pilares definidos nem a narrativa da decisão", () => {
    // Os dois blocos saíram da tela do cliente — mesmo com o view-model
    // trazendo pilares e narrativa, nada deles é renderizado.
    render(<PriorizacaoView vm={realVM()} />);

    expect(
      screen.queryByRole("heading", { name: "Pilares definidos" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("article", { name: /^Pilar (principal|secundário|excluído)/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Por que esses pilares e não outros/i),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("Riscos desta escolha")).not.toBeInTheDocument();
  });
});

describe("PriorizacaoView — degraded and demo states", () => {
  it("shows placeholders when the §A6 breakdown was never persisted", () => {
    const vm = realVM({
      viabilidade: {
        ...PRIORIZACAO_MOCK.viabilidade!,
        pills: null,
        source: "real",
      },
    });
    render(<PriorizacaoView vm={vm} />);

    // Headline survives; only the breakdown degrades.
    expect(screen.getByText("16")).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(5);
    expect(screen.getByText(/próximo recálculo/i)).toBeInTheDocument();
  });

  it("labels demo data as an example in the banner and per section", () => {
    render(<PriorizacaoView vm={PRIORIZACAO_MOCK} />);

    expect(screen.getByText("Prévia com dados de exemplo")).toBeInTheDocument();
    expect(screen.getAllByText("Exemplo").length).toBeGreaterThanOrEqual(1);
  });

  it("renders the actions and footer slots", () => {
    render(
      <PriorizacaoView
        vm={realVM()}
        actions={<button>Baixar PDF</button>}
        footer={<div>rodapé</div>}
      />,
    );

    expect(screen.getByRole("button", { name: "Baixar PDF" })).toBeInTheDocument();
    expect(screen.getByText("rodapé")).toBeInTheDocument();
  });
});

describe("PriorizacaoEmRevisao", () => {
  it("explains the phase is not published yet, with no numbers", () => {
    render(<PriorizacaoEmRevisao />);

    expect(screen.getByText("Em revisão")).toBeInTheDocument();
    expect(
      screen.getByText(/finalizando o Mapa de Decisão/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole("progressbar")).not.toBeInTheDocument();
  });
});
