import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, fireEvent, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import ConfirmarEmail from "@/pages/ConfirmarEmail";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: mocks.invoke } },
}));

const VALID_TOKEN = "a".repeat(64);

function renderPage(query: string) {
  return renderWithProviders(<ConfirmarEmail />, {
    initialEntries: [`/conta/confirmar-email${query}`],
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ConfirmarEmail", () => {
  it("sem token na URL, mostra link inválido e não oferece o botão", () => {
    renderPage("");
    expect(screen.getByText(/o endereço está incompleto/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /confirmar troca de email/i }),
    ).not.toBeInTheDocument();
  });

  it("não confirma automaticamente no carregamento — exige o clique (proteção contra scanners de link)", () => {
    renderPage(`?token=${VALID_TOKEN}`);
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /confirmar troca de email/i }),
    ).toBeInTheDocument();
  });

  it("clique confirma via confirm-email-change e mostra o novo email", async () => {
    mocks.invoke.mockResolvedValue({
      data: { success: true, new_email: "novo@email.com" },
      error: null,
    });
    renderPage(`?token=${VALID_TOKEN}`);

    fireEvent.click(screen.getByRole("button", { name: /confirmar troca de email/i }));

    await waitFor(() => {
      expect(screen.getByText(/novo@email.com/)).toBeInTheDocument();
    });
    expect(mocks.invoke).toHaveBeenCalledWith("confirm-email-change", {
      body: { token: VALID_TOKEN },
    });
    expect(screen.getByRole("link", { name: /ir para o login/i })).toBeInTheDocument();
  });

  it("erro da function aparece com a mensagem do backend", async () => {
    mocks.invoke.mockResolvedValue({
      data: null,
      error: {
        context: new Response(
          JSON.stringify({ error: "Este link expirou. Peça a troca novamente." }),
          { status: 410, headers: { "Content-Type": "application/json" } },
        ),
      },
    });
    renderPage(`?token=${VALID_TOKEN}`);

    fireEvent.click(screen.getByRole("button", { name: /confirmar troca de email/i }));

    await waitFor(() => {
      expect(screen.getByText("Este link expirou. Peça a troca novamente.")).toBeInTheDocument();
    });
  });

  it("erro de rede (context não-Response) cai na mensagem padrão", async () => {
    mocks.invoke.mockResolvedValue({
      data: null,
      error: { context: new TypeError("Failed to fetch") },
    });
    renderPage(`?token=${VALID_TOKEN}`);

    fireEvent.click(screen.getByRole("button", { name: /confirmar troca de email/i }));

    await waitFor(() => {
      expect(screen.getByText("Não foi possível confirmar a troca.")).toBeInTheDocument();
    });
  });
});
