import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import type { ExternalDocument } from "@/hooks/core/useExternalDocuments";

/**
 * Aba "Documentos externos" da empresa (visão da equipe): atas de reuniões
 * feitas fora da plataforma — listar, baixar, excluir e adicionar.
 */

const { estado, adicionar, remover, abrir } = vi.hoisted(() => ({
  estado: { docs: [] as unknown[], isLoading: false },
  adicionar: vi.fn(),
  remover: vi.fn(),
  abrir: vi.fn(),
}));

vi.mock("@/hooks/core/useExternalDocuments", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/hooks/core/useExternalDocuments")>()),
  useExternalDocuments: () => ({ data: estado.docs, isLoading: estado.isLoading }),
  useAddExternalDocument: () => ({ mutateAsync: adicionar, isPending: false }),
  useDeleteExternalDocument: () => ({ mutate: remover, isPending: false }),
  abrirDocumentoExterno: abrir,
}));

const { EmpresaDocumentosExternosTab } = await import("../EmpresaDocumentosExternosTab");

const doc: ExternalDocument = {
  id: "d1",
  company_id: "c1",
  engagement_id: "e1",
  cycle_id: "y1",
  title: "Ata — reunião presencial",
  meeting_date: "2026-10-20",
  notes: "Diretoria toda presente",
  file_path: "u1/externos/c1/1-ata.pdf",
  file_name: "ata.pdf",
  mime_type: "application/pdf",
  size_bytes: 2 * 1024 * 1024,
  uploaded_by: "u1",
  created_at: "2026-10-21T12:00:00Z",
  uploaded_by_name: "Carlos André",
};

const montar = () =>
  renderWithProviders(<EmpresaDocumentosExternosTab companyId="c1" engagementId="e1" cycleId="y1" />);

beforeEach(() => {
  estado.docs = [];
  estado.isLoading = false;
  adicionar.mockReset().mockResolvedValue(undefined);
  remover.mockReset();
  abrir.mockReset();
});

describe("Documentos externos — lista", () => {
  it("sem documentos, explica para que serve a aba", () => {
    montar();
    expect(screen.getByText("Nenhum documento externo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Adicionar documento/ })).toBeInTheDocument();
  });

  it("mostra título, data da reunião, arquivo, observação e quem enviou", () => {
    estado.docs = [doc];
    montar();
    const item = within(screen.getByRole("list", { name: "Documentos externos" })).getByRole("listitem");
    expect(within(item).getByText("Ata — reunião presencial")).toBeInTheDocument();
    expect(within(item).getByText(/Reunião em 20\/10\/2026 · ata\.pdf · 2,0 MB/)).toBeInTheDocument();
    expect(within(item).getByText("Diretoria toda presente")).toBeInTheDocument();
    expect(within(item).getByText(/por Carlos André/)).toBeInTheDocument();
  });

  it("Baixar abre o arquivo do documento", () => {
    estado.docs = [doc];
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Baixar/ }));
    expect(abrir).toHaveBeenCalledWith("u1/externos/c1/1-ata.pdf");
  });

  it("Excluir pede confirmação antes de apagar", () => {
    estado.docs = [doc];
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Excluir Ata — reunião presencial" }));
    expect(remover).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Excluir" }));
    expect(remover).toHaveBeenCalledWith(doc);
  });
});

describe("Documentos externos — adicionar", () => {
  const arquivo = (nome: string, bytes: number, tipo = "application/pdf") => {
    const f = new File(["x"], nome, { type: tipo });
    Object.defineProperty(f, "size", { value: bytes });
    return f;
  };

  function abrirFormulario() {
    montar();
    fireEvent.click(screen.getByRole("button", { name: /Adicionar documento/ }));
    return screen.getByRole("dialog", { name: "Adicionar documento externo" });
  }

  it("exige título e arquivo", () => {
    const dialogo = abrirFormulario();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Adicionar" }));
    expect(within(dialogo).getByRole("alert")).toHaveTextContent(/título/);
    fireEvent.change(within(dialogo).getByLabelText("Título"), { target: { value: "Ata de outubro" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Adicionar" }));
    expect(within(dialogo).getByRole("alert")).toHaveTextContent(/arquivo/);
    expect(adicionar).not.toHaveBeenCalled();
  });

  it("recusa arquivo acima de 25 MB", () => {
    const dialogo = abrirFormulario();
    fireEvent.change(within(dialogo).getByLabelText("Título"), { target: { value: "Ata de outubro" } });
    fireEvent.change(within(dialogo).getByLabelText("Arquivo"), {
      target: { files: [arquivo("grande.pdf", 26 * 1024 * 1024)] },
    });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Adicionar" }));
    expect(within(dialogo).getByRole("alert")).toHaveTextContent(/25 MB/);
    expect(adicionar).not.toHaveBeenCalled();
  });

  it("envia o documento com a empresa, o ciclo e os dados do formulário", async () => {
    const dialogo = abrirFormulario();
    const pdf = arquivo("ata-outubro.pdf", 1024);
    fireEvent.change(within(dialogo).getByLabelText("Título"), { target: { value: "Ata de outubro" } });
    fireEvent.change(within(dialogo).getByLabelText("Data da reunião"), { target: { value: "2026-10-15" } });
    fireEvent.change(within(dialogo).getByLabelText("Arquivo"), { target: { files: [pdf] } });
    fireEvent.change(within(dialogo).getByLabelText(/Observação/), { target: { value: "Reunião presencial" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Adicionar" }));

    await vi.waitFor(() =>
      expect(adicionar).toHaveBeenCalledWith({
        companyId: "c1",
        engagementId: "e1",
        cycleId: "y1",
        title: "Ata de outubro",
        meetingDate: "2026-10-15",
        notes: "Reunião presencial",
        file: pdf,
      }),
    );
    await vi.waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});

describe("nome do arquivo no bucket", () => {
  it("tira acento, espaço e caracteres que o Storage recusa", async () => {
    const { nomeSeguroDoArquivo } = await import("@/hooks/core/useExternalDocuments");
    expect(nomeSeguroDoArquivo("Ata Reunião #3 (versão final).pdf")).toBe("Ata-Reuniao-3-versao-final.pdf");
    expect(nomeSeguroDoArquivo("????")).toBe("documento");
  });
});
