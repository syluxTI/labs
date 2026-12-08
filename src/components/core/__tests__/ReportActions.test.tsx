/**
 * `assinavel`: os relatórios-gate das fases 6 e 7 aprovam (assinam) e
 * reabrem direto no card. Assinado é somente leitura: gerar e revisar
 * somem, sobra baixar e reabrir — o mesmo raciocínio do Diagnóstico, mas
 * aqui a assinatura é desejada (é o gate que avança a fase via trigger).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fireEvent, screen } from "@testing-library/react";

import { renderWithProviders } from "@/test/utils";

type ArtifactStub = {
  id: string;
  status: string;
  content: Record<string, unknown>;
} | null;

let artifact: ArtifactStub = null;
const signMutate = vi.fn();
const reopenMutate = vi.fn();
const generateMutate = vi.fn();

vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifactByType: () => ({ data: artifact, isLoading: false }),
  useSignArtifact: () => ({ mutate: signMutate, isPending: false }),
  useReopenArtifact: () => ({ mutate: reopenMutate, isPending: false }),
}));
vi.mock("@/hooks/core/useGenerateReport", () => ({
  useGenerateReport: () => ({ mutate: generateMutate, isPending: false }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/components/core/pdf/pdf-base", () => ({ downloadPdf: vi.fn() }));
vi.mock("@/components/core/ReportTextoDialog", () => ({
  ReportTextoDialog: () => null,
}));

import { ReportActions } from "../ReportActions";

const pronto = (status: string): ArtifactStub => ({
  id: "art-1",
  status,
  content: {
    version: 1,
    generated_at: "2026-09-08T12:00:00Z",
    model: "claude",
    report: { resumo: "ok" },
  },
});

const renderCard = (props: Record<string, unknown> = {}) =>
  renderWithProviders(
    <ReportActions
      title="Relatório de Evolução"
      description="desc"
      functionName="generate-core-relatorio-evolucao"
      artifactType="relatorio_evolucao_report"
      cycleId="cyc-1"
      filenameBase="teste"
      renderPdf={() => <div />}
      editavel
      {...props}
    />,
  );

beforeEach(() => {
  artifact = null;
  signMutate.mockReset();
  reopenMutate.mockReset();
  generateMutate.mockReset();
});

describe("ReportActions assinavel", () => {
  it("relatório pronto e não assinado oferece 'Aprovar e fechar a fase', que assina", () => {
    artifact = pronto("approved");
    renderCard({ assinavel: true });
    const aprovar = screen.getByRole("button", {
      name: "Aprovar e fechar a fase",
    });
    fireEvent.click(aprovar);
    expect(signMutate).toHaveBeenCalledWith("art-1");
    // ainda editável antes de assinar
    expect(
      screen.getByRole("button", { name: "Revisar texto" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Regerar relatório/ }),
    ).toBeInTheDocument();
  });

  it("assinado vira somente leitura: some gerar/revisar, sobra baixar e reabrir", () => {
    artifact = pronto("signed");
    renderCard({ assinavel: true });
    expect(screen.getByText("Assinado")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /erar relatório/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Revisar texto" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Baixar PDF" }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Reabrir para edição" }),
    );
    expect(reopenMutate).toHaveBeenCalledWith("art-1");
  });

  it("sem assinavel, artifact assinado não muda nada (nem badge, nem botões)", () => {
    artifact = pronto("signed");
    renderCard();
    expect(screen.queryByText("Assinado")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Aprovar e fechar a fase" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Revisar texto" }),
    ).toBeInTheDocument();
  });

  it("sem relatório gerado, aprovar fica desabilitado", () => {
    artifact = { id: "art-1", status: "draft", content: {} };
    renderCard({ assinavel: true });
    expect(
      screen.getByRole("button", { name: "Aprovar e fechar a fase" }),
    ).toBeDisabled();
  });
});

describe("ReportActions publicarAoGerar (card do cliente no Controle)", () => {
  it("vira 'Atualizar relatório' e pede a geração já publicada", () => {
    artifact = pronto("signed");
    renderCard({ publicarAoGerar: true, editavel: false });
    fireEvent.click(screen.getByRole("button", { name: /Atualizar relatório/ }));
    expect(generateMutate).toHaveBeenCalledWith(
      { cycle_id: "cyc-1", pilar: undefined, publicar: true },
      expect.anything(),
    );
  });

  it("sem a prop, o botão segue 'Regerar relatório' e não publica", () => {
    artifact = pronto("approved");
    renderCard();
    fireEvent.click(screen.getByRole("button", { name: /Regerar relatório/ }));
    expect(generateMutate.mock.calls[0][0]).not.toHaveProperty("publicar");
  });

  it("canGenerate=false (cliente e CS) não mostra o botão de atualizar", () => {
    artifact = pronto("signed");
    renderCard({ publicarAoGerar: true, canGenerate: false });
    expect(screen.queryByRole("button", { name: /Atualizar relatório/ })).toBeNull();
    expect(screen.getByRole("button", { name: /Baixar PDF/ })).toBeInTheDocument();
  });
});
