import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { PriorizacaoPanel } from "../PriorizacaoPanel";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";

// Bodies são lazy da page inteira (puxariam @react-pdf no jsdom) — mockar o
// módulo da page é o que mantém o teste no nível do painel.
vi.mock("@/pages/core/engagements/fase3/PriorizacaoPage", () => ({
  PriorizacaoViewBody: ({ allowMock }: { allowMock: boolean }) => (
    <div data-testid="view-body">view allowMock={String(allowMock)}</div>
  ),
  PriorizacaoEditorBody: ({ tab }: { tab: string }) => (
    <div data-testid="editor-body">editor tab={tab}</div>
  ),
}));

// ConsoleFaseAcoes real puxa dezenas de hooks — o painel só precisa saber que
// repassa onOpenDoc.
const mockFaseAcoes = vi.fn();
vi.mock("../../ConsoleFaseAcoes", () => ({
  ConsoleFaseAcoes: (props: {
    onOpenDoc?: (t: { tab?: string }) => void;
  }) => {
    mockFaseAcoes(props);
    return (
      <button onClick={() => props.onOpenDoc?.({ tab: "decisao" })}>
        abrir-mapa-decisao
      </button>
    );
  },
}));

const engagement = {
  id: "eng-1",
  company_id: "comp-1",
} as unknown as EngagementWithRelations;
const cycle = { id: "cyc-1" } as unknown as Cycle;

const renderPanel = (props: Partial<Parameters<typeof PriorizacaoPanel>[0]> = {}) =>
  renderWithProviders(
    <PriorizacaoPanel
      engagement={engagement}
      cycle={cycle}
      participants={[]}
      profiles={new Map()}
      leaderContacts={[]}
      canEdit
      {...props}
    />,
  );

describe("PriorizacaoPanel", () => {
  it("abre na visão do cliente, sempre sem dados de exemplo", async () => {
    renderPanel();
    expect(await screen.findByTestId("view-body")).toHaveTextContent(
      "allowMock=false",
    );
  });

  it("clicar num documento abre a aba Editor na sub-aba certa, sem navegar", async () => {
    renderPanel();
    // Radix TabsTrigger ativa no mouseDown (padrão do repo em ConsolidacaoView.test)
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Documentos" }));
    fireEvent.click(await screen.findByText("abrir-mapa-decisao"));
    expect(await screen.findByTestId("editor-body")).toHaveTextContent(
      "tab=decisao",
    );
  });

  it("navTarget dirigido abre editor/sub-aba; nonce novo re-aplica", async () => {
    const { rerender } = renderPanel({
      navTarget: { fase: "priorizacao", tab: "editor", subTab: "matriz", nonce: 1 },
    });
    expect(await screen.findByTestId("editor-body")).toHaveTextContent(
      "tab=matriz",
    );
    rerender(
      <PriorizacaoPanel
        engagement={engagement}
        cycle={cycle}
        participants={[]}
        profiles={new Map()}
        leaderContacts={[]}
        canEdit
        navTarget={{ fase: "priorizacao", subTab: "decisao", nonce: 2 }}
      />,
    );
    expect(await screen.findByTestId("editor-body")).toHaveTextContent(
      "tab=decisao",
    );
  });

  it("sem canEdit não existe aba Editor e onOpenDoc não é repassado", () => {
    renderPanel({ canEdit: false });
    expect(screen.queryByRole("tab", { name: "Editor" })).not.toBeInTheDocument();
    // Radix TabsTrigger ativa no mouseDown (padrão do repo em ConsolidacaoView.test)
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Documentos" }));
    expect(mockFaseAcoes).toHaveBeenLastCalledWith(
      expect.objectContaining({ onOpenDoc: undefined }),
    );
  });
});
