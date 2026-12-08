import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { MoveDocumentDialog } from "../DocumentosFriosPage";
import type { OnboardingDocument } from "@/hooks/core/useOnboardingDocuments";
import { SLOT_LABEL } from "@/data/core/onboarding-documents";

const doc = (over: Partial<OnboardingDocument> = {}): OnboardingDocument =>
  ({
    id: "doc-1",
    engagement_id: "eng-1",
    cycle_id: "cycle-1",
    slot: "lista_equipe_cargos_salarios",
    file_path: "p/pop.pdf",
    file_name: "IMOV - POP.pdf",
    analysis_status: "pending",
    uploaded_at: "2026-07-29T12:00:00Z",
    ...over,
  }) as OnboardingDocument;

const render = (over: Partial<Parameters<typeof MoveDocumentDialog>[0]> = {}) =>
  renderWithProviders(
    <MoveDocumentDialog
      open
      onOpenChange={vi.fn()}
      doc={doc()}
      isLastFileInSlot={false}
      isPending={false}
      onConfirm={vi.fn()}
      {...over}
    />,
  );

describe("MoveDocumentDialog", () => {
  // A regressão que motivou o teste: com Popover dentro do Dialog a lista
  // ficava atrás do overlay e sem rolagem de mouse. Inline, ela tem que estar
  // no documento sem nenhum clique de abertura.
  it("mostra a lista de categorias sem precisar abrir nada", () => {
    render();
    expect(
      screen.getByPlaceholderText("Buscar categoria…"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(SLOT_LABEL.pops_fluxogramas_internos),
    ).toBeInTheDocument();
    // Cabeçalhos de seção continuam agrupando.
    expect(screen.getByText("Operação")).toBeInTheDocument();
  });

  it("exclui a categoria atual do destino", () => {
    render();
    expect(
      screen.queryByText(SLOT_LABEL.lista_equipe_cargos_salarios, {
        selector: "[cmdk-item] *",
      }),
    ).not.toBeInTheDocument();
  });

  it("escolher uma categoria habilita o botão e mostra o destino", () => {
    render();
    const confirmar = screen.getByRole("button", { name: /Mover documento/ });
    expect(confirmar).toBeDisabled();

    fireEvent.click(screen.getByText(SLOT_LABEL.pops_fluxogramas_internos));

    expect(
      screen.getByText(SLOT_LABEL.pops_fluxogramas_internos, {
        selector: "span.font-medium",
      }),
    ).toBeInTheDocument();
    expect(confirmar).toBeEnabled();
  });

  it("confirma com o slot escolhido", () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render({ onConfirm });
    fireEvent.click(screen.getByText(SLOT_LABEL.pops_fluxogramas_internos));
    fireEvent.click(screen.getByRole("button", { name: /Mover documento/ }));
    expect(onConfirm).toHaveBeenCalledWith("pops_fluxogramas_internos");
  });

  it("avisa sobre perder as notas só quando o documento está aprovado", () => {
    const aviso = /remove as notas/;
    render();
    expect(screen.queryByText(aviso)).not.toBeInTheDocument();

    render({ doc: doc({ analysis_status: "approved" }) });
    expect(screen.getAllByText(aviso).length).toBeGreaterThan(0);
  });

  it("avisa quando é o último arquivo da categoria", () => {
    render({ isLastFileInSlot: true });
    expect(
      screen.getByText(/a categoria ficará sem arquivo/i),
    ).toBeInTheDocument();
  });
});
