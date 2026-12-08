import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { screen, waitFor, fireEvent } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import ResetPassword from "../ResetPassword";
import { LEAKED_PASSWORD_MESSAGE, PASSWORD_MIN_LENGTH } from "@/lib/password";

const mocks = vi.hoisted(() => ({
  getSession: vi.fn(),
  verifyOtp: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  setSession: vi.fn(),
  signOut: vi.fn(),
  onAuthStateChange: vi.fn(),
  stopAutoRefresh: vi.fn(),
  startAutoRefresh: vi.fn(),
  toast: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: {
      getSession: mocks.getSession,
      verifyOtp: mocks.verifyOtp,
      exchangeCodeForSession: mocks.exchangeCodeForSession,
      setSession: mocks.setSession,
      signOut: mocks.signOut,
      onAuthStateChange: mocks.onAuthStateChange,
      stopAutoRefresh: mocks.stopAutoRefresh,
      startAutoRefresh: mocks.startAutoRefresh,
    },
  },
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

const SESSION = { access_token: "test-access-token", refresh_token: "test-refresh-token" };

// ResetPassword reads window.location.href directly (recovery params arrive in
// the hash, which react-router's MemoryRouter doesn't model).
function setLocation(pathAndHash: string) {
  window.history.replaceState({}, "", pathAndHash);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.onAuthStateChange.mockReturnValue({
    data: { subscription: { unsubscribe: vi.fn() } },
  });
  mocks.getSession.mockResolvedValue({ data: { session: null } });
  mocks.signOut.mockResolvedValue({ error: null });
});

afterEach(() => {
  setLocation("/");
});

describe("ResetPassword — recovery URL handling", () => {
  it("shows the expired state immediately when GoTrue redirected with otp_expired", async () => {
    setLocation(
      "/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired",
    );
    renderWithProviders(<ResetPassword />, { initialEntries: ["/reset-password"] });

    // Must NOT sit on the 8s "Verificando..." spinner — the error is conclusive.
    expect(
      await screen.findByText("Link de recuperação expirado ou inválido."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /solicitar novo link/i })).toBeInTheDocument();
    // No verification attempt should be made for an error redirect.
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
    expect(mocks.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it("verifies a ?token_hash= link and shows the password form", async () => {
    setLocation("/reset-password?token_hash=tok-form-ok&type=recovery");
    mocks.verifyOtp.mockResolvedValue({ error: null });
    mocks.getSession
      .mockResolvedValueOnce({ data: { session: null } })
      .mockResolvedValue({ data: { session: SESSION } });

    renderWithProviders(<ResetPassword />, { initialEntries: ["/reset-password"] });

    expect(await screen.findByLabelText("Nova senha")).toBeInTheDocument();
    expect(mocks.verifyOtp).toHaveBeenCalledWith({
      token_hash: "tok-form-ok",
      type: "recovery",
    });
  });

  it("shows expired with a translated reason when verifyOtp rejects the token", async () => {
    setLocation("/reset-password?token_hash=tok-rejected&type=recovery");
    mocks.verifyOtp.mockResolvedValue({
      error: { message: "Email link is invalid or has expired" },
    });

    renderWithProviders(<ResetPassword />, { initialEntries: ["/reset-password"] });

    expect(
      await screen.findByText("Link de recuperação expirado ou inválido."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Link de recuperação expirado\. Solicite um novo\./),
    ).toBeInTheDocument();
  });

  it("uses an existing session without consuming the URL (SDK fast path)", async () => {
    setLocation("/reset-password");
    mocks.getSession.mockResolvedValue({ data: { session: SESSION } });

    renderWithProviders(<ResetPassword />, { initialEntries: ["/reset-password"] });

    expect(await screen.findByLabelText("Nova senha")).toBeInTheDocument();
    expect(mocks.verifyOtp).not.toHaveBeenCalled();
  });

  it("establishes the session from an implicit #access_token link", async () => {
    setLocation("/reset-password#access_token=at-1&refresh_token=rt-1&type=recovery");
    mocks.setSession.mockResolvedValue({ error: null });
    mocks.getSession
      .mockResolvedValueOnce({ data: { session: null } })
      .mockResolvedValue({ data: { session: SESSION } });

    renderWithProviders(<ResetPassword />, { initialEntries: ["/reset-password"] });

    expect(await screen.findByLabelText("Nova senha")).toBeInTheDocument();
    expect(mocks.setSession).toHaveBeenCalledWith({
      access_token: "at-1",
      refresh_token: "rt-1",
    });
  });
});

describe("ResetPassword — submit", () => {
  /** Cumpre a política de senha (BRL-183): 10+ chars, maiúscula, minúscula, dígito. */
  const VALID = "Trilha9Vento";

  /**
   * A página faz DUAS chamadas de rede: a consulta de vazamento ao HIBP e o PUT
   * no GoTrue. O mock roteia por URL para que os testes possam afirmar sobre o
   * PUT sem contar a consulta ao HIBP.
   */
  function mockFetch({ leaked = false, put }: { leaked?: boolean; put?: Partial<Response> } = {}) {
    return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("pwnedpasswords.com")) {
        // O sufixo só precisa bater quando o teste quer simular vazamento.
        const body = leaked ? `${await sha1Suffix(VALID)}:4821` : "FFFF:1";
        return { ok: true, text: async () => body } as Response;
      }
      return { ok: true, json: async () => ({}), ...put } as Response;
    });
  }

  async function sha1Suffix(value: string) {
    const digest = await crypto.subtle.digest("SHA-1", new TextEncoder().encode(value));
    return [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
      .slice(5);
  }

  function putCalls(spy: ReturnType<typeof mockFetch>) {
    return spy.mock.calls.filter(([url]) => String(url).includes("/auth/v1/user"));
  }

  async function renderReady() {
    setLocation("/reset-password");
    mocks.getSession.mockResolvedValue({ data: { session: SESSION } });
    const utils = renderWithProviders(<ResetPassword />, {
      initialEntries: ["/reset-password"],
    });
    await screen.findByLabelText("Nova senha");
    return utils;
  }

  function fill(password: string, confirm = password) {
    fireEvent.change(screen.getByLabelText("Nova senha"), { target: { value: password } });
    fireEvent.change(screen.getByLabelText("Confirmar nova senha"), { target: { value: confirm } });
  }

  const submitButton = () => screen.getByRole("button", { name: /definir senha e entrar/i });

  it("keeps submit disabled while the password fails the policy", async () => {
    const fetchSpy = mockFetch();
    await renderReady();

    fill("curta");

    // O gate é síncrono (política estrutural), então o botão trava sem esperar rede.
    expect(submitButton()).toBeDisabled();
    expect(putCalls(fetchSpy)).toHaveLength(0);
    fetchSpy.mockRestore();
  });

  it("shows why the password was rejected", async () => {
    const fetchSpy = mockFetch();
    await renderReady();

    fill("curta");

    expect(await screen.findByText(`Pelo menos ${PASSWORD_MIN_LENGTH} caracteres`)).toBeInTheDocument();
    fetchSpy.mockRestore();
  });

  it("rejects mismatched passwords without calling the API", async () => {
    const fetchSpy = mockFetch();
    await renderReady();

    fill(VALID, "Outra9Senha");
    fireEvent.click(submitButton());

    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ description: "As senhas não coincidem." }),
    );
    expect(putCalls(fetchSpy)).toHaveLength(0);
    fetchSpy.mockRestore();
  });

  it("refuses a password found in a public breach", async () => {
    const fetchSpy = mockFetch({ leaked: true });
    await renderReady();

    fill(VALID);
    fireEvent.click(submitButton());

    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({ description: LEAKED_PASSWORD_MESSAGE }),
      ),
    );
    expect(putCalls(fetchSpy)).toHaveLength(0);
    fetchSpy.mockRestore();
  });

  it("still saves when the breach API is unavailable (fails open)", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input).includes("pwnedpasswords.com")) throw new Error("network down");
      return { ok: true, json: async () => ({}) } as Response;
    });
    await renderReady();

    fill(VALID);
    fireEvent.click(submitButton());

    // Indisponibilidade do HIBP não pode impedir o usuário de recuperar a conta.
    await waitFor(() => expect(putCalls(fetchSpy)).toHaveLength(1));
    fetchSpy.mockRestore();
  });

  it("PUTs the new password with the recovery session's access token", async () => {
    const fetchSpy = mockFetch();
    await renderReady();

    fill(VALID);
    fireEvent.click(submitButton());

    await waitFor(() => expect(putCalls(fetchSpy)).toHaveLength(1));
    const [url, init] = putCalls(fetchSpy)[0];
    expect(String(url)).toMatch(/\/auth\/v1\/user$/);
    expect(init?.method).toBe("PUT");
    expect((init?.headers as Record<string, string>).Authorization).toBe(
      `Bearer ${SESSION.access_token}`,
    );
    expect(JSON.parse(String(init?.body))).toEqual({ password: VALID });
    expect(mocks.toast).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Senha redefinida!" }),
    );
    expect(mocks.signOut).toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("surfaces a translated API error when the PUT fails", async () => {
    const fetchSpy = mockFetch({
      put: {
        ok: false,
        status: 422,
        json: async () => ({ msg: "New password should be different from the old password." }),
      } as Partial<Response>,
    });
    await renderReady();

    fill(VALID);
    fireEvent.click(submitButton());

    await waitFor(() =>
      expect(mocks.toast).toHaveBeenCalledWith(
        expect.objectContaining({
          description: "A nova senha deve ser diferente da senha atual.",
        }),
      ),
    );
    fetchSpy.mockRestore();
  });
});
