/**
 * Relatório aprovado é somente leitura.
 *
 * Aprovar libera o PDF pro cliente. Se gerar ou revisar continuassem ali, um
 * clique trocaria o documento que ele já baixou por um texto que ninguém
 * revisou — sem aviso e sem histórico. O único caminho de volta é "Reabrir
 * para edição", que devolve o artifact a rascunho antes de qualquer escrita.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";

import { renderWithProviders } from "@/test/utils";

type ArtifactStub = {
  id: string;
  cycle_id: string;
  title: string | null;
  status: string;
  content: Record<string, unknown>;
} | null;

let artifact: ArtifactStub = null;
const generateMutate = vi.fn();

vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifactByType: () => ({ data: artifact, isLoading: false }),
  useUpsertArtifact: () => ({ mutateAsync: vi.fn(), isPending: false }),
  // ReportActions (assinavel) importa os dois — aqui nunca são acionados.
  useSignArtifact: () => ({ mutate: vi.fn(), isPending: false }),
  useReopenArtifact: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/core/useGenerateReport", () => ({
  useGenerateReport: () => ({ mutate: generateMutate, isPending: false }),
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));

// PDF e diálogo de revisão não interessam aqui e custam caro pra montar.
vi.mock("@/components/core/pdf/pdf-base", () => ({ downloadPdf: vi.fn() }));
vi.mock("@/components/core/pdf/DiagnosticoEstruturalPdf", () => ({
  DiagnosticoEstruturalPdf: () => null,
}));
vi.mock("../DiagnosticoReviewDialog", () => ({
  DiagnosticoReviewDialog: () => null,
}));

import { DiagnosticoReportCard } from "../DiagnosticoReportCard";

function makeArtifact(status: string): ArtifactStub {
  return {
    id: "art-1",
    cycle_id: "cycle-1",
    title: "Relatório",
    status,
    content: {
      generated_at: "2026-08-01T12:00:00.000Z",
      report: { titulo: "Diagnóstico" },
    },
  };
}

function renderCard() {
  return renderWithProviders(
    <DiagnosticoReportCard
      cycleId="cycle-1"
      empresa="Alfa Logística"
      documento={null}
      modo="consultor"
    />,
  );
}

const generateButton = () =>
  screen.queryByRole("button", { name: /(Re)?gerar relatório/i });

describe("DiagnosticoReportCard — consultor", () => {
  beforeEach(() => {
    generateMutate.mockClear();
  });

  it("oferece regerar e revisar enquanto o relatório é rascunho", () => {
    artifact = makeArtifact("draft");
    renderCard();

    expect(generateButton()).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Revisar texto/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Aprovar e liberar ao cliente/i }),
    ).toBeInTheDocument();
  });

  it("esconde o botão de gerar depois de aprovado", () => {
    artifact = makeArtifact("approved");
    renderCard();

    expect(generateButton()).not.toBeInTheDocument();
  });

  it("esconde o botão de revisar texto depois de aprovado", () => {
    artifact = makeArtifact("approved");
    renderCard();

    expect(
      screen.queryByRole("button", { name: /Revisar texto/i }),
    ).not.toBeInTheDocument();
  });

  it("aprovado mantém baixar e oferece reabrir como único caminho de volta", () => {
    artifact = makeArtifact("approved");
    renderCard();

    expect(
      screen.getByRole("button", { name: /Baixar PDF/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Reabrir para edição/i }),
    ).toBeInTheDocument();
  });
});
