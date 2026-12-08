/**
 * PDF do Relatório de Inteligência embutido na página.
 *
 * Mesma porta do card de download: nada aparece antes da aprovação. Depois
 * dela o deck é renderizado uma vez e o MESMO Blob serve o <iframe> e o
 * "Baixar PDF" — baixar não pode gerar o documento de novo.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, waitFor, fireEvent } from "@testing-library/react";

import { renderWithProviders } from "@/test/utils";

type ArtifactStub = {
  id: string;
  cycle_id: string;
  status: string;
  updated_at: string;
  content: Record<string, unknown>;
} | null;

let artifact: ArtifactStub = null;
const renderPdfBlob = vi.fn();
const savePdfBlob = vi.fn();

vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifactByType: () => ({ data: artifact, isLoading: false }),
  useUpsertArtifact: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));
vi.mock("@/components/core/pdf/pdf-base", () => ({
  renderPdfBlob: (...args: unknown[]) => renderPdfBlob(...args),
  savePdfBlob: (...args: unknown[]) => savePdfBlob(...args),
  downloadPdf: vi.fn(),
}));
vi.mock("@/components/core/pdf/DiagnosticoEstruturalPdf", () => ({
  DiagnosticoEstruturalPdf: () => null,
}));
vi.mock("../DiagnosticoReviewDialog", () => ({
  DiagnosticoReviewDialog: () => null,
}));

import { DiagnosticoPdfEmbedCard } from "../DiagnosticoPdfEmbedCard";

function makeArtifact(status: string): ArtifactStub {
  return {
    id: "art-1",
    cycle_id: "cycle-1",
    status,
    updated_at: "2026-09-01T12:00:00.000Z",
    content: { report: { titulo: "Diagnóstico" } },
  };
}

function renderCard() {
  return renderWithProviders(
    <DiagnosticoPdfEmbedCard
      cycleId="cycle-1"
      empresa="Alfa Logística"
      documento={null}
    />,
  );
}

describe("DiagnosticoPdfEmbedCard", () => {
  const blob = new Blob(["%PDF"], { type: "application/pdf" });

  beforeEach(() => {
    renderPdfBlob.mockReset().mockResolvedValue(blob);
    savePdfBlob.mockReset();
    // jsdom não implementa object URLs.
    URL.createObjectURL = vi.fn(() => "blob:relatorio");
    URL.revokeObjectURL = vi.fn();
  });

  afterEach(() => {
    artifact = null;
  });

  it("não renderiza nada enquanto o relatório não foi aprovado", () => {
    artifact = makeArtifact("draft");
    const { container } = renderCard();
    expect(container).toBeEmptyDOMElement();
    expect(renderPdfBlob).not.toHaveBeenCalled();
  });

  it("embute o PDF aprovado e baixa o mesmo Blob, sem renderizar de novo", async () => {
    artifact = makeArtifact("approved");
    renderCard();

    const iframe = await waitFor(() => {
      const el = screen.getByTitle("Relatório de Inteligência (PDF)");
      expect(el).toHaveAttribute("src", "blob:relatorio#view=FitH");
      return el;
    });
    expect(iframe).toBeInTheDocument();
    expect(renderPdfBlob).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: /Baixar PDF/i }));
    expect(savePdfBlob).toHaveBeenCalledWith(
      blob,
      "diagnostico-estrutural-alfa-logística",
    );
    expect(renderPdfBlob).toHaveBeenCalledTimes(1);
  });

  it("mostra aviso quando a renderização falha", async () => {
    artifact = makeArtifact("approved");
    renderPdfBlob.mockRejectedValue(new Error("boom"));
    renderCard();
    expect(
      await screen.findByText(/Não foi possível montar a pré-visualização/i),
    ).toBeInTheDocument();
  });
});
