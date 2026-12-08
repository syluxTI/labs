// Aba Usuários > Equipe do Hub: marcar/desmarcar gestor(a) da consultoria.
// Daqui o admin alcança qualquer conta da equipe — inclusive admin, que não
// aparece nas carteiras (ex.: consultoria@brleducacao.com.br). Confirma antes,
// porque a edge function mexe em todas as reuniões futuras no Google.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

const { state, invokeMock, toastMock } = vi.hoisted(() => ({
  state: { gestores: [] as Array<{ user_id: string }> },
  invokeMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const PROFILES = [
  { id: "u-consultoria", full_name: "Consultoria BRL", email: "consultoria@brl.com.br", company_id: null, created_at: "2026-08-01T12:00:00Z" },
  { id: "u-rafael", full_name: "Rafael Pereira", email: "rafael@brl.com.br", company_id: null, created_at: "2026-08-02T12:00:00Z" },
];

function query(rows: () => unknown[]) {
  const q: Record<string, unknown> = {
    select: () => q,
    order: () => q,
    eq: () => q,
    in: () => q,
    neq: () => q,
    limit: () => q,
    then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
      Promise.resolve({ data: rows(), error: null }).then(res, rej),
  };
  return q;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => query(() => (table === "profiles" ? PROFILES : [])),
    schema: (schema: string) => ({
      from: (table: string) =>
        query(() => {
          if (schema !== "shared") return [];
          if (table === "user_roles_v2") {
            return [
              { user_id: "u-consultoria", role: "admin", product: "vanguard" },
              { user_id: "u-rafael", role: "consultant", product: "vanguard" },
            ];
          }
          if (table === "consultoria_gestores") return state.gestores;
          return [];
        }),
    }),
    rpc: () => Promise.resolve({ data: null, error: null }),
    functions: { invoke: vi.fn() },
  },
}));

vi.mock("@/integrations/supabase/invoke", () => ({
  invokeEdgeFunction: (...args: unknown[]) => invokeMock(...args),
}));

vi.mock("@/lib/effective-access", () => ({ fetchEffectiveAccess: async () => [] }));
vi.mock("@/contexts/AuthContext", () => ({ useAuthContext: () => ({ role: "admin" }) }));
vi.mock("sonner", () => ({ toast: toastMock }));

vi.mock("@/components/admin/AdminCarteiraClientePanel", () => ({ AdminCarteiraClientePanel: () => null }));
vi.mock("@/components/admin/cliente360/ImpersonateClientButton", () => ({ ImpersonateClientButton: () => null }));
vi.mock("@/components/admin/ImpersonateUserDialog", () => ({ ImpersonateUserDialog: () => null }));
vi.mock("@/components/admin/EditUsuarioDialog", () => ({ default: () => null }));
vi.mock("@/components/admin/CreateUserDialog", () => ({ CreateUserDialog: () => null }));

import { UsuariosTab } from "../UsuariosTab";

async function renderEquipe() {
  renderWithProviders(<UsuariosTab />);
  // Radix Tabs troca de aba no mousedown, não no click.
  fireEvent.mouseDown(await screen.findByRole("tab", { name: /Equipe/ }), { button: 0 });
  await screen.findByText("Consultoria BRL");
}

beforeEach(() => {
  state.gestores = [];
  invokeMock.mockReset();
  toastMock.success.mockReset();
  toastMock.warning.mockReset();
});

describe("UsuariosTab · aba Equipe · gestor(a) da consultoria", () => {
  it("marca uma conta admin depois de confirmar, chamando a edge function", async () => {
    invokeMock.mockResolvedValue({
      data: { success: true, gestor: true, reunioes: { total: 3, atualizadas: 3, sem_mudanca: 0, sem_evento: 0, falhas: 0 } },
      error: null,
    });
    await renderEquipe();

    fireEvent.click(screen.getByRole("button", { name: "Marcar Consultoria BRL como gestor(a) da consultoria" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/todas as reuniões do Vanguard e do CORE/)).toBeInTheDocument();
    expect(invokeMock).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Marcar como gestor(a)" }));
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("consultoria-gestores", { user_id: "u-consultoria", gestor: true }),
    );
    await waitFor(() =>
      expect(toastMock.success).toHaveBeenCalledWith(
        "Consultoria BRL agora é gestor(a) da consultoria — entrou em 3 reunião(ões) já marcada(s)",
      ),
    );
  });

  it("quem já é gestor(a) aparece marcado e o botão tira", async () => {
    state.gestores = [{ user_id: "u-consultoria" }];
    await renderEquipe();

    expect(await screen.findByText("Gestor(a) da consultoria")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Tirar Consultoria BRL de gestor(a) da consultoria" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Marcar Rafael Pereira como gestor(a) da consultoria" }),
    ).toBeInTheDocument();
  });

  it("cancelar não chama nada", async () => {
    await renderEquipe();
    fireEvent.click(screen.getByRole("button", { name: "Marcar Consultoria BRL como gestor(a) da consultoria" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(invokeMock).not.toHaveBeenCalled();
  });
});
