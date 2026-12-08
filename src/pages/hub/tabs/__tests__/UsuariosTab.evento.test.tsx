// Aba Usuários > Evento do Hub (/hub#usuarios): filtro por DIA de inscrição no
// cabeçalho "Inscrito" e a REVOGAÇÃO DE ACESSO em massa do recorte filtrado. O
// supabase é mockado — o alvo aqui é o comportamento da tela: o dropdown só
// oferece dias que existem na listagem, o botão só aparece com um dia escolhido
// e a revogação derruba os DOIS gates (entitlement via revoke_product_access +
// papel de produto em shared.user_roles_v2) sem apagar ninguém do banco.

import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { UsuariosTab } from "../UsuariosTab";

const invokeMock = vi.fn();
const rpcMock = vi.fn();
/** Chamadas de DELETE em shared.user_roles_v2: { user_ids, products, neq }. */
const roleDeletes: Array<{ user_ids: string[]; products: string[]; neq: [string, string] }> = [];

/** Datas escolhidas ao meio do dia UTC → o dia local não vira em fusos BR/UE. */
const DIA_09 = "2026-09-09";
const DIA_10 = "2026-09-10";
const DIA_11 = "2026-09-11";

const PROFILES = [
  { id: "u-1", full_name: "Ana Souza", email: "ana@acme.com", company_id: "c-1", created_at: `${DIA_10}T13:00:00Z` },
  { id: "u-2", full_name: "Bruno Lima", email: "bruno@acme.com", company_id: "c-2", created_at: `${DIA_10}T15:00:00Z` },
  { id: "u-3", full_name: "Carla Dias", email: "carla@beta.com", company_id: "c-3", created_at: `${DIA_11}T12:00:00Z` },
  // Já revogado: sem entitlement e com papel só em vanguard (que não é gate).
  { id: "u-4", full_name: "Dino Reis", email: "dino@beta.com", company_id: "c-4", created_at: `${DIA_09}T12:00:00Z` },
];

const ENROLLMENTS = [
  { user_id: "u-1", event_id: "ev-1", enrolled_at: `${DIA_10}T13:00:00Z` },
  { user_id: "u-2", event_id: "ev-1", enrolled_at: `${DIA_10}T15:00:00Z` },
  { user_id: "u-3", event_id: "ev-1", enrolled_at: `${DIA_11}T12:00:00Z` },
  { user_id: "u-4", event_id: "ev-1", enrolled_at: `${DIA_09}T12:00:00Z` },
];

/**
 * Thenable que responde a qualquer encadeamento do postgrest-js usado na aba.
 * Um DELETE em shared.user_roles_v2 é gravado em `roleDeletes` em vez de mexer
 * nas linhas — o teste afirma sobre o filtro que foi enviado.
 */
function query(table: string, rows: unknown[]) {
  const result = { data: rows, error: null };
  const captured = { user_ids: [] as string[], products: [] as string[], neq: ["", ""] as [string, string] };
  let isDelete = false;
  const q: Record<string, unknown> = {
    select: () => q,
    order: () => q,
    eq: () => q,
    limit: () => q,
    delete: () => {
      isDelete = true;
      if (table === "user_roles_v2") roleDeletes.push(captured);
      return q;
    },
    in: (column: string, values: string[]) => {
      if (isDelete && column === "user_id") captured.user_ids = values;
      if (isDelete && column === "product") captured.products = values;
      return q;
    },
    neq: (column: string, value: string) => {
      if (isDelete) captured.neq = [column, value];
      return q;
    },
    then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) =>
      Promise.resolve(isDelete ? { data: null, error: null } : result).then(res, rej),
  };
  return q;
}

const publicTables: Record<string, unknown[]> = {
  companies: [],
  profiles: PROFILES,
};

const schemaTables: Record<string, Record<string, unknown[]>> = {
  shared: {
    // Papel de produto: atlas/maestro são gates de entrada; vanguard não é
    // (lá o gate é só o entitlement) — por isso u-4 conta como "sem acesso".
    user_roles_v2: [
      { user_id: "u-1", role: "client", product: "atlas" },
      { user_id: "u-2", role: "client", product: "atlas" },
      { user_id: "u-3", role: "client", product: "maestro" },
      { user_id: "u-4", role: "client", product: "vanguard" },
    ],
  },
  atlas: {
    event_enrollments: ENROLLMENTS,
    enrollment_events: [{ id: "ev-1", name: "Turbo SP" }],
  },
  salus: { event_enrollments: [], enrollment_events: [] },
  maestro: { event_enrollments: [], enrollment_events: [] },
};

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => query(table, publicTables[table] ?? []),
    schema: (schema: string) => ({
      from: (table: string) => query(table, schemaTables[schema]?.[table] ?? []),
    }),
    rpc: (...args: unknown[]) => rpcMock(...args),
    functions: { invoke: (...args: unknown[]) => invokeMock(...args) },
  },
}));

// Entitlements ativos: nenhum deles é produto de PLANO (vanguard/core/match),
// então os três continuam na aba Evento — e há o que revogar.
vi.mock("@/lib/effective-access", () => ({
  fetchEffectiveAccess: async () => [
    { user_id: "u-1", product: "atlas", granted_at: "2026-09-10T13:00:00Z" },
    { user_id: "u-2", product: "atlas", granted_at: "2026-09-10T15:00:00Z" },
    { user_id: "u-2", product: "academia", granted_at: "2026-09-10T15:00:00Z" },
    { user_id: "u-3", product: "maestro", granted_at: "2026-09-11T12:00:00Z" },
  ],
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuthContext: () => ({ role: "admin" }) }));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

// Componentes pesados que só existem atrás de gavetas/diálogos fechados.
vi.mock("@/components/admin/AdminCarteiraClientePanel", () => ({
  AdminCarteiraClientePanel: () => null,
}));
vi.mock("@/components/admin/cliente360/ImpersonateClientButton", () => ({
  ImpersonateClientButton: () => null,
}));
vi.mock("@/components/admin/ImpersonateUserDialog", () => ({
  ImpersonateUserDialog: () => null,
}));
vi.mock("@/components/admin/EditUsuarioDialog", () => ({ default: () => null }));
vi.mock("@/components/admin/CreateUserDialog", () => ({ CreateUserDialog: () => null }));

/** Abre a aba Evento e espera a listagem carregar. */
async function renderEvento() {
  const view = renderWithProviders(<UsuariosTab />);
  // Radix Tabs troca de aba no mousedown, não no click.
  fireEvent.mouseDown(await screen.findByRole("tab", { name: /Evento \(4\)/ }), { button: 0 });
  await screen.findByText("Ana Souza");
  return view;
}

const openDayDropdown = () =>
  fireEvent.click(screen.getByRole("button", { name: /Inscrito/ }));

beforeEach(() => {
  invokeMock.mockReset();
  rpcMock.mockReset();
  rpcMock.mockResolvedValue({ data: null, error: null });
  roleDeletes.length = 0;
});

describe("UsuariosTab · aba Evento", () => {
  it("dropdown do cabeçalho lista só os dias presentes, com a contagem de cada um", async () => {
    await renderEvento();
    openDayDropdown();

    const todos = await screen.findByRole("button", { name: /Todos os dias/ });
    expect(within(todos).getByText("4")).toBeInTheDocument();

    // 3 dias distintos entre os 4 inscritos: 10/set tem 2, 11/set e 09/set têm 1.
    const dia10 = screen.getByRole("button", { name: /10 de set/i });
    expect(within(dia10).getByText("2")).toBeInTheDocument();
    const dia11 = screen.getByRole("button", { name: /11 de set/i });
    expect(within(dia11).getByText("1")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /09 de set/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /12 de set/i })).toBeNull();
  });

  it("filtra a tabela pelo dia escolhido e revela o botão de revogação em massa", async () => {
    await renderEvento();

    // Sem filtro não há botão de revogação em massa.
    expect(screen.queryByRole("button", { name: /Revogar acesso de .* deste dia/ })).toBeNull();

    openDayDropdown();
    fireEvent.click(screen.getByRole("button", { name: /11 de set/i }));

    await waitFor(() => expect(screen.queryByText("Ana Souza")).toBeNull());
    expect(screen.getByText("Carla Dias")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Revogar acesso de 1 usuário deste dia/ }),
    ).toBeInTheDocument();
  });

  it("confirma no modal e revoga os dois gates dos usuários listados, sem excluir nada", async () => {
    await renderEvento();

    openDayDropdown();
    fireEvent.click(screen.getByRole("button", { name: /10 de set/i }));
    await waitFor(() => expect(screen.queryByText("Carla Dias")).toBeNull());

    fireEvent.click(screen.getByRole("button", { name: /Revogar acesso de 2 usuários deste dia/ }));

    // O modal alerta antes de qualquer chamada.
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/Nada é apagado/i)).toBeInTheDocument();
    expect(within(dialog).getByText(/ana@acme.com/)).toBeInTheDocument();
    expect(rpcMock).not.toHaveBeenCalled();

    fireEvent.click(within(dialog).getByRole("button", { name: /Revogar acesso de 2 usuários$/ }));

    // (1) Entitlement por produto que o usuário tem — e só dos dois listados.
    await waitFor(() => expect(rpcMock).toHaveBeenCalledTimes(3));
    const chamadas = rpcMock.mock.calls.map((c) => c[1]);
    expect(chamadas).toHaveLength(3);
    expect(chamadas).toEqual(
      expect.arrayContaining([
        { p_user_id: "u-1", p_product: "atlas", p_company_id: "c-1" },
        { p_user_id: "u-2", p_product: "atlas", p_company_id: "c-2" },
        { p_user_id: "u-2", p_product: "academia", p_company_id: "c-2" },
      ]),
    );
    expect(rpcMock.mock.calls.every((c) => c[0] === "revoke_product_access")).toBe(true);

    // (2) Papel dos produtos com gate por papel, preservando admins.
    expect(roleDeletes).toHaveLength(1);
    expect([...roleDeletes[0].user_ids].sort()).toEqual(["u-1", "u-2"]);
    expect(roleDeletes[0].products).toEqual(["maestro", "atlas", "salus"]);
    expect(roleDeletes[0].neq).toEqual(["role", "admin"]);

    // Ninguém foi excluído: a edge function de exclusão não é chamada.
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("cancelar no modal não revoga ninguém", async () => {
    await renderEvento();

    openDayDropdown();
    fireEvent.click(screen.getByRole("button", { name: /10 de set/i }));
    fireEvent.click(
      await screen.findByRole("button", { name: /Revogar acesso de 2 usuários deste dia/ }),
    );

    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Cancelar/ }));

    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(rpcMock).not.toHaveBeenCalled();
    expect(roleDeletes).toHaveLength(0);
  });

  it("marca 'Sem acesso' só quem ficou sem entitlement e sem papel de produto", async () => {
    await renderEvento();

    // u-4 não tem entitlement e o papel dele é de vanguard, que não abre nada
    // sozinho — é o estado em que a revogação deixa o usuário.
    expect(screen.getAllByText("Sem acesso")).toHaveLength(1);
    const dino = screen.getByText("Dino Reis").closest("tr")!;
    expect(within(dino).getByText("Sem acesso")).toBeInTheDocument();

    // Quem ainda tem entitlement + papel de produto não recebe o selo.
    const ana = screen.getByText("Ana Souza").closest("tr")!;
    expect(within(ana).queryByText("Sem acesso")).toBeNull();
  });
});
