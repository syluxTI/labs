import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

/**
 * ADICIONAR LÍDER (Imersão) — termo de ciência do dono.
 *
 * Ao clicar em "Adicionar e enviar email", o dono vê o termo (o líder terá
 * acesso à Imersão para incluir documentos e à Execução Guiada). O líder só é
 * cadastrado, e o e-mail só sai, depois do "concordo". O consultor cadastra
 * direto, sem termo.
 */

const { papel, adicionar, convidar } = vi.hoisted(() => ({
  papel: { isStaff: false },
  adicionar: vi.fn(),
  convidar: vi.fn(),
}));

vi.mock("@/hooks/core/useCoreRole", () => ({
  useCoreRole: () => ({ isStaff: papel.isStaff, isOwner: !papel.isStaff }),
}));
vi.mock("@/hooks/core/useLeaderContacts", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useLeaderContacts: () => ({ data: [] }),
  useAddLeaderContact: () => ({ mutateAsync: adicionar, isPending: false }),
  useSendLeaderInvites: () => ({ mutate: convidar }),
}));

const { AddLeaderContactDialog } = await import("../ImersaoPage");

function preencherEEnviar() {
  renderWithProviders(<AddLeaderContactDialog engagementId="eng-1" />);
  fireEvent.click(screen.getByRole("button", { name: /Adicionar líder/ }));
  fireEvent.change(screen.getByLabelText("Nome completo"), {
    target: { value: "Maria Silva" },
  });
  fireEvent.change(screen.getByLabelText("Email"), {
    target: { value: "maria@empresa.com" },
  });
  fireEvent.click(screen.getByLabelText("Operação"));
  fireEvent.click(screen.getByRole("button", { name: /Adicionar e enviar email/ }));
}

const concordar = () => screen.getByLabelText(/Li e concordo/);
const confirmar = () =>
  screen.getByRole("button", { name: /Concordar e enviar email/ });

beforeEach(() => {
  papel.isStaff = false;
  adicionar.mockReset().mockResolvedValue({});
  convidar.mockReset();
});

describe("Adicionar líder — termo de ciência do dono", () => {
  it("abre o termo antes de cadastrar e de enviar o e-mail", () => {
    preencherEEnviar();
    expect(screen.getByText("Termo de ciência")).toBeInTheDocument();
    expect(screen.getByText(/incluir documentos da empresa/)).toBeInTheDocument();
    expect(screen.getByText("Execução Guiada")).toBeInTheDocument();
    expect(adicionar).not.toHaveBeenCalled();
    expect(convidar).not.toHaveBeenCalled();
  });

  it("só libera o envio com o concordo marcado", () => {
    preencherEEnviar();
    expect(confirmar()).toBeDisabled();
    fireEvent.click(concordar());
    expect(confirmar()).toBeEnabled();
  });

  it("depois do concordo, cadastra o líder e envia o e-mail", async () => {
    preencherEEnviar();
    fireEvent.click(concordar());
    fireEvent.click(confirmar());
    await waitFor(() => expect(convidar).toHaveBeenCalledWith({ engagement_id: "eng-1" }));
    expect(adicionar).toHaveBeenCalledWith({
      engagement_id: "eng-1",
      full_name: "Maria Silva",
      email: "maria@empresa.com",
      phone: null,
      cargo: ["operacao"],
    });
    await waitFor(() => expect(screen.queryByText("Termo de ciência")).toBeNull());
  });

  it("voltar do termo não cadastra nada e mantém o formulário preenchido", () => {
    preencherEEnviar();
    fireEvent.click(concordar());
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.queryByText("Termo de ciência")).toBeNull();
    expect(adicionar).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Nome completo")).toHaveValue("Maria Silva");
  });

  it("reabrir o termo exige o concordo de novo", () => {
    preencherEEnviar();
    fireEvent.click(concordar());
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    fireEvent.click(screen.getByRole("button", { name: /Adicionar e enviar email/ }));
    expect(confirmar()).toBeDisabled();
  });

  it("se o cadastro falhar, fecha o termo e mostra o erro no formulário", async () => {
    adicionar.mockRejectedValue(new Error("Já existe um contato ativo com esse e-mail"));
    preencherEEnviar();
    fireEvent.click(concordar());
    fireEvent.click(confirmar());
    expect(
      await screen.findByText("Esse e-mail já foi adicionado para essa entrevista."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Termo de ciência")).toBeNull();
    expect(convidar).not.toHaveBeenCalled();
  });
});

describe("Adicionar líder — consultor", () => {
  it("cadastra direto, sem termo", async () => {
    papel.isStaff = true;
    preencherEEnviar();
    await waitFor(() => expect(adicionar).toHaveBeenCalled());
    expect(convidar).toHaveBeenCalled();
    expect(screen.queryByText("Termo de ciência")).toBeNull();
  });
});
