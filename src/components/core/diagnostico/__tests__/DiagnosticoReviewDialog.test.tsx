/**
 * A tranca atrás da porta: o card já esconde "Revisar texto" com o relatório
 * aprovado, mas o salvamento deste diálogo PRESERVA o status do artifact — se
 * ele fosse alcançado num aprovado, escreveria por cima calado, e o cliente
 * ficaria com um PDF diferente do que baixou. Aqui garantimos que ele recusa.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent } from "@testing-library/react";

import { renderWithProviders } from "@/test/utils";

const mutateAsync = vi.fn(() => Promise.resolve({}));
const toast = vi.fn();

vi.mock("@/hooks/core/useArtifacts", () => ({
  useUpsertArtifact: () => ({ mutateAsync, isPending: false }),
}));

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

// Validação do layout do deck: fora de escopo aqui. Sem isto o botão Salvar
// nasce desabilitado com um report-stub e o teste não exerceria a trava.
vi.mock("@/lib/core/diagnostico-report-edicao", () => ({
  objetivosDoCorte: () => [],
  validarRelatorio: () => [],
}));

vi.mock("@/components/core/pdf/pdf-base", () => ({ downloadPdf: vi.fn() }));
vi.mock("@/components/core/pdf/DiagnosticoEstruturalPdf", () => ({
  DiagnosticoEstruturalPdf: () => null,
}));

// Editor de mentira: só precisa de um jeito de sujar o formulário, que é o
// que habilita o botão Salvar.
vi.mock("../DiagnosticoReportEditor", () => ({
  DiagnosticoReportEditor: ({
    report,
    onChange,
  }: {
    report: Record<string, unknown>;
    onChange: (r: Record<string, unknown>) => void;
  }) => (
    <button onClick={() => onChange({ ...report, titulo: "editado" })}>
      sujar
    </button>
  ),
}));

import { DiagnosticoReviewDialog } from "../DiagnosticoReviewDialog";

function renderDialog(status: string) {
  return renderWithProviders(
    <DiagnosticoReviewDialog
      open
      onOpenChange={() => {}}
      artifact={{
        id: "art-1",
        cycle_id: "cycle-1",
        title: "Relatório",
        status,
        content: {
          version: 1,
          generated_at: "2026-08-01T12:00:00.000Z",
          report: { titulo: "Diagnóstico" },
        },
      }}
      empresa="Alfa Logística"
      filenameBase="diagnostico-alfa"
      documento={null}
    />,
  );
}

describe("DiagnosticoReviewDialog — salvar", () => {
  beforeEach(() => {
    mutateAsync.mockClear();
    toast.mockClear();
  });

  it("recusa salvar sobre um relatório aprovado", () => {
    renderDialog("approved");

    fireEvent.click(screen.getByRole("button", { name: /sujar/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Salvar$/i }));

    expect(mutateAsync).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(
      expect.objectContaining({ variant: "destructive" }),
    );
  });

  it("salva normalmente enquanto é rascunho", () => {
    renderDialog("draft");

    fireEvent.click(screen.getByRole("button", { name: /sujar/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Salvar$/i }));

    expect(mutateAsync).toHaveBeenCalledTimes(1);
  });
});
