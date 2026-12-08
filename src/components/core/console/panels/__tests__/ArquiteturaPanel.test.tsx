import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { ArquiteturaPanel } from "../ArquiteturaPanel";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";

vi.mock("@/pages/core/engagements/fase4/ArquiteturaPage", () => ({
  ArquiteturaEditorBody: ({
    pilar,
    tab,
  }: {
    pilar: string | null;
    tab: string;
  }) => (
    <div data-testid="editor-body">
      editor pilar={pilar ?? "null"} tab={tab}
    </div>
  ),
}));

vi.mock("../../ConsoleFaseAcoes", () => ({
  ConsoleFaseAcoes: (props: {
    onOpenDoc?: (t: { tab?: string; pilar?: string }) => void;
  }) => (
    <button
      onClick={() => props.onOpenDoc?.({ pilar: "operacao", tab: "plano" })}
    >
      abrir-plano-operacao
    </button>
  ),
}));

// A visão do cliente (aba default) monta a VM real — atalho: vazio.
vi.mock("@/hooks/core/useArquiteturaView", () => ({
  useArquiteturaView: () => ({ vm: null, isLoading: true }),
}));

const engagement = {
  id: "eng-1",
  company_id: "comp-1",
} as unknown as EngagementWithRelations;
const cycle = { id: "cyc-1" } as unknown as Cycle;

const renderPanel = (props: Partial<Parameters<typeof ArquiteturaPanel>[0]> = {}) =>
  renderWithProviders(
    <ArquiteturaPanel
      engagement={engagement}
      cycle={cycle}
      participants={[]}
      profiles={new Map()}
      leaderContacts={[]}
      canEdit
      {...props}
    />,
  );

describe("ArquiteturaPanel", () => {
  it("clicar num documento abre o Editor no pilar+aba certos, sem navegar", async () => {
    renderPanel();
    // Radix TabsTrigger ativa no mouseDown (padrão do repo em ConsolidacaoView.test)
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Documentos" }));
    fireEvent.click(await screen.findByText("abrir-plano-operacao"));
    expect(await screen.findByTestId("editor-body")).toHaveTextContent(
      "pilar=operacao tab=plano",
    );
  });

  it("navTarget dirigido aplica pilar e sub-aba do editor", async () => {
    renderPanel({
      navTarget: {
        fase: "arquitetura",
        tab: "editor",
        pilar: "receita",
        subTab: "okr",
        nonce: 1,
      },
    });
    expect(await screen.findByTestId("editor-body")).toHaveTextContent(
      "pilar=receita tab=okr",
    );
  });

  it("sem canEdit não existe aba Editor", () => {
    renderPanel({ canEdit: false });
    expect(screen.queryByRole("tab", { name: "Editor" })).not.toBeInTheDocument();
  });
});
