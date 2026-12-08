import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { ExecucaoPanel } from "../ExecucaoPanel";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";

vi.mock("@/pages/core/engagements/fase5/KanbanPage", () => ({
  KanbanBody: ({
    engagementId,
    showHeader,
    readOnly,
  }: {
    engagementId: string;
    showHeader?: boolean;
    readOnly?: boolean;
  }) => (
    <div data-testid="kanban-body">
      kanban eng={engagementId} header={String(showHeader)} readOnly=
      {String(readOnly)}
    </div>
  ),
}));

vi.mock("../../ConsoleFaseAcoes", () => ({
  ConsoleFaseAcoes: ({ fase }: { fase?: string }) => (
    <div data-testid="fase-acoes">acoes {fase}</div>
  ),
  ConsoleControleAcoes: () => <div data-testid="controle-acoes">controle</div>,
}));

const engagement = {
  id: "eng-1",
  company_id: "comp-1",
} as unknown as EngagementWithRelations;
const cycle = { id: "cyc-1" } as unknown as Cycle;

const renderPanel = (props: Partial<Parameters<typeof ExecucaoPanel>[0]> = {}) =>
  renderWithProviders(
    <ExecucaoPanel
      engagement={engagement}
      cycle={cycle}
      participants={[]}
      profiles={new Map()}
      leaderContacts={[]}
      canEdit
      {...props}
    />,
  );

describe("ExecucaoPanel", () => {
  it("abre no Kanban do cliente, embutido sem o header da página", () => {
    renderPanel();
    expect(screen.getByTestId("kanban-body")).toHaveTextContent(
      "kanban eng=eng-1 header=false readOnly=false",
    );
  });

  it("sem canEdit o board fica somente-leitura", () => {
    renderPanel({ canEdit: false });
    expect(screen.getByTestId("kanban-body")).toHaveTextContent("readOnly=true");
  });

  it("a aba Reuniões mostra as ações da Execução Guiada", async () => {
    renderPanel();
    // Radix TabsTrigger ativa no mouseDown (padrão do repo em ConsolidacaoView.test)
    fireEvent.mouseDown(
      screen.getByRole("tab", { name: "Reuniões" }),
    );
    expect(await screen.findByTestId("fase-acoes")).toHaveTextContent(
      "acoes execucao_guiada",
    );
  });

  it("a aba Controle mostra as ações do Controle (Relatório de Evolução)", async () => {
    renderPanel();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Controle" }));
    expect(await screen.findByTestId("controle-acoes")).toBeInTheDocument();
  });

  it("navTarget com tab=controle abre direto o Controle", async () => {
    renderPanel({
      navTarget: { fase: "execucao_guiada", tab: "controle", nonce: 1 },
    });
    expect(await screen.findByTestId("controle-acoes")).toBeInTheDocument();
  });

  it("navTarget dirigido aplica a aba do painel", async () => {
    renderPanel({
      navTarget: { fase: "execucao_guiada", tab: "reunioes", nonce: 1 },
    });
    expect(await screen.findByTestId("fase-acoes")).toBeInTheDocument();
  });
});
