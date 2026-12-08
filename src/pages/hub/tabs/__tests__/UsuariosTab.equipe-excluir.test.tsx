// Aba Usuários > Equipe do Hub: lixeira que exclui COMPLETAMENTE um membro da
// equipe interna. O modal mostra o que está com a pessoa (empresas, CORE,
// tarefas, reuniões futuras) e pede quem herda — gestor(a) da consultoria
// como padrão. As reuniões futuras vão antes pelo transfer-agendas; depois
// `delete-user` (scope staff) com o `successorId`. A própria conta do admin
// não ganha lixeira.

import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

const { invokeMock, rpcMock, toastMock, estado } = vi.hoisted(() => ({
  invokeMock: vi.fn(),
  rpcMock: vi.fn(),
  toastMock: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
  estado: { gestores: [] as string[] },
}));

const PROFILES = [
  { id: "u-admin", full_name: "Admin BRL", email: "admin@brl.com.br", company_id: null, created_at: "2026-08-01T12:00:00Z", is_active: true },
  { id: "u-rafael", full_name: "Rafael Pereira", email: "rafael@brl.com.br", company_id: null, created_at: "2026-08-02T12:00:00Z", is_active: true },
  { id: "u-ana", full_name: "Ana Gestora", email: "ana@brl.com.br", company_id: null, created_at: "2026-08-03T12:00:00Z", is_active: true },
  { id: "u-cs", full_name: "Carla CS", email: "carla@brl.com.br", company_id: null, created_at: "2026-08-04T12:00:00Z", is_active: true },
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
              { user_id: "u-admin", role: "admin", product: "vanguard" },
              { user_id: "u-rafael", role: "consultant", product: "vanguard" },
              { user_id: "u-ana", role: "consultant", product: "vanguard" },
              { user_id: "u-cs", role: "cs", product: "vanguard" },
            ];
          }
          if (table === "consultoria_gestores") return estado.gestores.map((user_id) => ({ user_id }));
          return [];
        }),
    }),
    rpc: (...args: unknown[]) => rpcMock(...args),
    functions: { invoke: vi.fn() },
  },
}));

vi.mock("@/integrations/supabase/invoke", () => ({
  invokeEdgeFunction: (...args: unknown[]) => invokeMock(...args),
}));

vi.mock("@/lib/effective-access", () => ({ fetchEffectiveAccess: async () => [] }));
vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ role: "admin", user: { id: "u-admin" } }),
}));
vi.mock("sonner", () => ({ toast: toastMock }));

vi.mock("@/components/admin/AdminCarteiraClientePanel", () => ({ AdminCarteiraClientePanel: () => null }));
vi.mock("@/components/admin/cliente360/ImpersonateClientButton", () => ({ ImpersonateClientButton: () => null }));
vi.mock("@/components/admin/ImpersonateUserDialog", () => ({ ImpersonateUserDialog: () => null }));
vi.mock("@/components/admin/EditUsuarioDialog", () => ({ default: () => null }));
vi.mock("@/components/admin/CreateUserDialog", () => ({ CreateUserDialog: () => null }));

import { UsuariosTab } from "../UsuariosTab";
import { descreverExclusaoEquipe } from "../exclusao-equipe";

const RESP_RAFAEL = {
  papel: "consultant",
  empresas: [
    { id: "c1", nome: "Termax", papeis: ["consultant"], principal: true, reunioes: 0 },
    { id: "c2", nome: "Sarkis", papeis: [], principal: false, reunioes: 4 },
  ],
  chat_empresas: 1,
  core_engajamentos: 0,
  core_ciclos: 2,
  academia_matriculas: 0,
  tarefas: 3,
  reunioes_futuras: 0,
  tem_responsabilidades: true,
};

const SEM_NADA = {
  ...RESP_RAFAEL,
  empresas: [],
  chat_empresas: 0,
  core_ciclos: 0,
  tarefas: 0,
  tem_responsabilidades: false,
};

function respondeRpc(resp: unknown) {
  rpcMock.mockImplementation((fn: string) =>
    Promise.resolve(fn === "staff_responsabilidades" ? { data: resp, error: null } : { data: null, error: null }),
  );
}

function deleteUserOk(resumo: Record<string, unknown>) {
  return { data: { results: [{ id: "u-rafael", success: true, resumo }] }, error: null };
}

async function renderEquipe() {
  renderWithProviders(<UsuariosTab />);
  // Radix Tabs troca de aba no mousedown, não no click.
  fireEvent.mouseDown(await screen.findByRole("tab", { name: /Equipe/ }), { button: 0 });
  await screen.findByText("Rafael Pereira");
}

async function abrirExclusao() {
  await renderEquipe();
  fireEvent.click(screen.getByRole("button", { name: "Excluir Rafael Pereira" }));
  return screen.findByRole("alertdialog");
}

beforeEach(() => {
  invokeMock.mockReset();
  rpcMock.mockReset();
  toastMock.success.mockReset();
  toastMock.error.mockReset();
  estado.gestores = ["u-ana"];
  respondeRpc(RESP_RAFAEL);
});

describe("UsuariosTab · aba Equipe · excluir membro", () => {
  it("mostra a lixeira para os outros membros, nunca para a própria conta", async () => {
    await renderEquipe();
    const lixeira = screen.getByRole("button", { name: "Excluir Rafael Pereira" });
    expect(lixeira).toHaveAttribute("title", "Excluir membro da equipe");
    expect(screen.queryByRole("button", { name: "Excluir Admin BRL" })).not.toBeInTheDocument();
  });

  it("mostra o que está com a pessoa e passa tudo para o(a) gestor(a) por padrão", async () => {
    invokeMock.mockResolvedValue(
      deleteUserOk({ herdeiro: "Ana Gestora", empresas: 2, core_ciclos: 2, tarefas: 3, papeis: 1 }),
    );
    const dialog = await abrirExclusao();
    expect(within(dialog).getByText(/Excluir "Rafael Pereira" da equipe\?/)).toBeInTheDocument();
    const empresas = await within(dialog).findByRole("list", { name: "Empresas" });
    expect(within(empresas).getByText("Termax")).toBeInTheDocument();
    expect(within(empresas).getByText(/consultor\(a\) principal/)).toBeInTheDocument();
    expect(within(empresas).getByText(/4 reuniões/)).toBeInTheDocument();
    expect(within(dialog).getByText(/3 tarefa\(s\) em aberto/)).toBeInTheDocument();
    await waitFor(() =>
      expect(within(dialog).getByRole("combobox")).toHaveTextContent("Ana Gestora · gestor(a) da consultoria"),
    );
    expect(invokeMock).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: "Excluir membro" }));
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("delete-user", {
        userIds: ["u-rafael"],
        scope: "staff",
        successorId: "u-ana",
      }),
    );
    await waitFor(() =>
      expect(toastMock.success).toHaveBeenCalledWith(
        "Rafael Pereira foi excluído(a) da equipe. Ana Gestora ficou com 2 empresas, 2 ciclos do CORE e 3 tarefas.",
      ),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });

  it("sem gestor(a) cadastrado(a), não deixa excluir até escolher quem herda", async () => {
    estado.gestores = [];
    const dialog = await abrirExclusao();
    await within(dialog).findByRole("list", { name: "Empresas" });
    expect(within(dialog).getByRole("combobox")).toHaveTextContent("Escolha alguém da equipe");
    expect(within(dialog).getByRole("button", { name: "Excluir membro" })).toBeDisabled();
  });

  it("sem nada com a pessoa, exclui sem pedir quem herda", async () => {
    respondeRpc(SEM_NADA);
    invokeMock.mockResolvedValue(deleteUserOk({ papeis: 1 }));
    const dialog = await abrirExclusao();
    await within(dialog).findByText(/Nenhuma empresa, ciclo ou tarefa/);
    expect(within(dialog).queryByRole("combobox")).not.toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole("button", { name: "Excluir membro" }));
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("delete-user", { userIds: ["u-rafael"], scope: "staff" }),
    );
    await waitFor(() => expect(toastMock.success).toHaveBeenCalledWith("Rafael Pereira foi excluído(a) da equipe"));
  });

  it("quando a função barra, mostra o motivo e mantém o diálogo", async () => {
    invokeMock.mockResolvedValue({
      data: { results: [{ id: "u-rafael", success: false, error: "A conta é dona de um engajamento CORE — troque o(a) dono(a) antes." }] },
      error: null,
    });
    const dialog = await abrirExclusao();
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Excluir membro" })).toBeEnabled());
    fireEvent.click(within(dialog).getByRole("button", { name: "Excluir membro" }));

    await waitFor(() =>
      expect(toastMock.error).toHaveBeenCalledWith("A conta é dona de um engajamento CORE — troque o(a) dono(a) antes."),
    );
    expect(within(screen.getByRole("alertdialog")).getByRole("alert")).toHaveTextContent(/dona de um engajamento/);
    expect(toastMock.success).not.toHaveBeenCalled();
  });

  it("reuniões futuras passam para quem herda antes de excluir", async () => {
    respondeRpc({ ...RESP_RAFAEL, reunioes_futuras: 2 });
    const reunioes = [
      { produto: "vanguard", id: "s1", data: "2026-11-05", inicio: "10:00", fim: "11:00", titulo: "Acompanhamento", empresa: "Termax", conflito: null },
      { produto: "core", id: "m1", data: "2026-11-06", inicio: "14:00", fim: "15:00", titulo: "Quinzenal", empresa: "Sarkis", conflito: null },
    ];
    invokeMock.mockImplementation((fn: string, body: Record<string, unknown>) => {
      if (fn === "transfer-agendas" && body.dry_run) return Promise.resolve({ data: { reunioes }, error: null });
      if (fn === "transfer-agendas") {
        return Promise.resolve({
          data: { resumo: { transferidas: 2, mantidas: 0, erros: 0 }, reunioes },
          error: null,
        });
      }
      return Promise.resolve(deleteUserOk({ herdeiro: "Ana Gestora", empresas: 2 }));
    });
    const dialog = await abrirExclusao();
    await within(dialog).findByText(/As 2 reunião\(ões\) futura\(s\) passam para Ana Gestora/);

    fireEvent.click(within(dialog).getByRole("button", { name: "Excluir membro" }));
    await waitFor(() =>
      expect(invokeMock).toHaveBeenCalledWith("delete-user", {
        userIds: ["u-rafael"],
        scope: "staff",
        successorId: "u-ana",
      }),
    );
    // Prévia primeiro; depois a transferência e só então a exclusão. (A
    // invalidação geral do transfer-agendas refaz a prévia no meio — leitura.)
    const chamadas = invokeMock.mock.calls.map(([fn, body]) => [fn, (body as { dry_run?: boolean }).dry_run]);
    expect(chamadas[0]).toEqual(["transfer-agendas", true]);
    expect(chamadas.filter(([, dry]) => dry !== true)).toEqual([
      ["transfer-agendas", false],
      ["delete-user", undefined],
    ]);
    expect(invokeMock.mock.calls[1][1]).toMatchObject({ from_user_id: "u-rafael", to_user_id: "u-ana", ids: ["s1", "m1"] });
  });

  it("reunião futura com conflito na agenda de quem herda trava a exclusão", async () => {
    respondeRpc({ ...RESP_RAFAEL, reunioes_futuras: 1 });
    invokeMock.mockImplementation((fn: string) =>
      Promise.resolve(
        fn === "transfer-agendas"
          ? {
              data: {
                reunioes: [
                  { produto: "vanguard", id: "s1", data: "2026-11-05", inicio: "10:00", fim: "11:00", titulo: "Acompanhamento", empresa: "Termax", conflito: "Reunião com Sarkis às 10:00" },
                ],
              },
              error: null,
            }
          : deleteUserOk({}),
      ),
    );
    const dialog = await abrirExclusao();
    const aviso = await within(dialog).findByText(/já tem compromisso no horário de 1 reunião/);
    expect(aviso.closest("[role=alert]")).toHaveTextContent("05/11/2026 10:00 — Termax: Reunião com Sarkis às 10:00");
    expect(within(dialog).getByRole("button", { name: "Excluir membro" })).toBeDisabled();
  });

  it("cancelar não chama nada", async () => {
    const dialog = await abrirExclusao();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(invokeMock).not.toHaveBeenCalled();
  });
});

describe("descreverExclusaoEquipe", () => {
  it("diz quem ficou com o quê, no singular/plural certo", () => {
    expect(
      descreverExclusaoEquipe("Ana", { herdeiro: "Bruno", empresas: 1, tarefas: 2, pools: 3 }),
    ).toBe("Ana foi excluído(a) da equipe. Bruno ficou com 1 empresa e 2 tarefas.");
  });

  it("sem herança, fica só a frase base", () => {
    expect(descreverExclusaoEquipe("Ana", { pools: 2 })).toBe("Ana foi excluído(a) da equipe");
  });
});
