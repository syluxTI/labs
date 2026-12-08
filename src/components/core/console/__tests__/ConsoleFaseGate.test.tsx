import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { ConsoleFaseGate } from "../ConsoleFaseGate";
import { FASES_ORDEM, type Fase } from "@/lib/core-methodology";
import type { PhaseQuest } from "@/hooks/core/usePhaseQuests";

const mockUsePhaseQuests = vi.fn();
vi.mock("@/hooks/core/usePhaseQuests", () => ({
  usePhaseQuests: (id: string) => mockUsePhaseQuests(id),
}));

const emptyQuests = () =>
  FASES_ORDEM.reduce(
    (acc, f) => {
      acc[f] = [];
      return acc;
    },
    {} as Record<Fase, PhaseQuest[]>,
  );

/** Estado real da Palomares: só a validação dos documentos pendente. */
function palomaresQuests(): Record<Fase, PhaseQuest[]> {
  const quests = emptyQuests();
  quests.imersao = [
    {
      id: "termo",
      label: "Termo de Alinhamento",
      route: "/termo",
      criterion: { type: "artifact_signed", artifact_type: "termo_alinhamento" },
      done: true,
    },
    {
      id: "entrevista",
      label: "Entrevista do dono",
      route: "/imersao?view=interview",
      criterion: { type: "entrevista_dono" },
      done: true,
    },
    {
      id: "entrevista_lideres",
      label: "Entrevista com Líderes",
      route: "/imersao?view=leaders",
      criterion: { type: "entrevista_lideres" },
      displayOnly: true,
      done: false,
    },
    {
      id: "documentos_validados",
      label: "Validação dos documentos",
      route: "/imersao?view=documents",
      criterion: { type: "docs_validated" },
      done: false,
      progress: { done: 0, total: 6 },
    },
  ];
  return quests;
}

const renderGate = (props: Partial<Parameters<typeof ConsoleFaseGate>[0]> = {}) =>
  renderWithProviders(
    <ConsoleFaseGate
      engagementId="eng-1"
      targetFase="diagnostico"
      currentFase="imersao"
      onSelectFase={vi.fn()}
      {...props}
    />,
  );

beforeEach(() => {
  mockUsePhaseQuests.mockReturnValue({
    quests: palomaresQuests(),
    isLoading: false,
  });
});

describe("ConsoleFaseGate", () => {
  it("explica qual fase precisa ser concluída", () => {
    renderGate();
    expect(screen.getByText("Fase ainda não liberada")).toBeInTheDocument();
    expect(
      screen.getByText("Conclua a fase Imersão para liberar o Diagnóstico."),
    ).toBeInTheDocument();
  });

  it("mostra a pendência real com o contador de slots", () => {
    renderGate();
    const link = screen.getByRole("link", { name: /Validação dos documentos/ });
    expect(link).toHaveAttribute(
      "href",
      "/core/engagements/eng-1/imersao?view=documents",
    );
    expect(screen.getByText("0/6")).toBeInTheDocument();
  });

  it("não lista as quests já concluídas como pendência", () => {
    renderGate();
    expect(
      screen.queryByRole("link", { name: /Termo de Alinhamento/ }),
    ).not.toBeInTheDocument();
  });

  it("separa a quest display-only do que trava o avanço", () => {
    renderGate();
    expect(
      screen.getByText("Acompanhamento (não trava o avanço)"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Entrevista com Líderes/ }),
    ).toBeInTheDocument();
  });

  it("o CTA leva de volta para a fase bloqueadora", () => {
    const onSelectFase = vi.fn();
    renderGate({ onSelectFase });
    fireEvent.click(screen.getByRole("button", { name: "Abrir Imersão" }));
    expect(onSelectFase).toHaveBeenCalledWith("imersao");
  });

  it("com onNavigate, quest com superfície no console vira botão in-place", () => {
    const onNavigate = vi.fn();
    renderGate({ onNavigate });
    // documentos_validados tem view no ImersaoPanel → botão, não link
    const botao = screen.getByRole("button", {
      name: /Validação dos documentos/,
    });
    fireEvent.click(botao);
    expect(onNavigate).toHaveBeenCalledWith({
      fase: "imersao",
      view: "documents",
    });
  });

  it("com onNavigate, quest sem superfície (termo) mantém o link do portal", () => {
    const quests = palomaresQuests();
    quests.imersao = quests.imersao.map((q) =>
      q.id === "termo" ? { ...q, done: false } : q,
    );
    mockUsePhaseQuests.mockReturnValue({ quests, isLoading: false });
    renderGate({ onNavigate: vi.fn() });
    expect(
      screen.getByRole("link", { name: /Termo de Alinhamento/ }),
    ).toHaveAttribute("href", "/core/engagements/eng-1/termo");
  });

  it("não afirma bloqueio quando o ciclo já alcançou a fase", () => {
    renderGate({ targetFase: "imersao", currentFase: "imersao" });
    expect(
      screen.queryByText(/Conclua a fase/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Abrir/ }),
    ).not.toBeInTheDocument();
  });
});
