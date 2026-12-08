import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";

const mocks = vi.hoisted(() => ({ mutate: vi.fn() }));

vi.mock("@/hooks/core/useCycles", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/core/useCycles")>()),
  useConcluirExecucao: () => ({ mutate: mocks.mutate, isPending: false }),
}));
// O relatório tem query/IA próprias — fora do escopo do gate.
vi.mock("@/components/core/ReportActions", () => ({
  ReportActions: () => <div data-testid="report-actions" />,
}));

import { ConsoleControleAcoes } from "../ConsoleFaseAcoes";

const engagement = {
  id: "eng-1",
  company_id: "comp-1",
  company_name: "Aromas do Rei",
} as unknown as EngagementWithRelations;

const cycle = (patch: Partial<Cycle> = {}) =>
  ({
    id: "cyc-1",
    current_fase: "execucao_guiada",
    execucao_concluida_at: null,
    ...patch,
  }) as unknown as Cycle;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ConsoleControleAcoes — conclusão da Execução Guiada", () => {
  it("o consultor conclui pela confirmação, não num clique só", async () => {
    renderWithProviders(
      <ConsoleControleAcoes engagement={engagement} cycle={cycle()} canEdit />,
    );
    fireEvent.click(
      screen.getByRole("button", { name: /Concluir Execução Guiada/ }),
    );
    expect(mocks.mutate).not.toHaveBeenCalled();

    fireEvent.click(
      await screen.findByRole("button", { name: "Concluir e avançar" }),
    );
    expect(mocks.mutate).toHaveBeenCalledWith({ cycleId: "cyc-1" });
  });

  it("sem permissão de edição (CS) não há botão", () => {
    renderWithProviders(
      <ConsoleControleAcoes
        engagement={engagement}
        cycle={cycle()}
        canEdit={false}
      />,
    );
    expect(
      screen.queryByRole("button", { name: /Concluir Execução Guiada/ }),
    ).toBeNull();
  });

  it("já concluída mostra a data no lugar do botão", () => {
    renderWithProviders(
      <ConsoleControleAcoes
        engagement={engagement}
        cycle={cycle({
          current_fase: "consolidacao",
          execucao_concluida_at: "2026-10-09T15:00:00Z",
        })}
        canEdit
      />,
    );
    expect(screen.getByText(/Concluída em 09\/10\/2026/)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Concluir Execução Guiada/ }),
    ).toBeNull();
  });

  it("ciclo que já está na Consolidação sem data (legado) aparece concluído", () => {
    renderWithProviders(
      <ConsoleControleAcoes
        engagement={engagement}
        cycle={cycle({ current_fase: "consolidacao" })}
        canEdit
      />,
    );
    expect(screen.getByText("Concluída")).toBeInTheDocument();
  });
});
