// Aba Hub › Excluir módulos — a tela.
//
// Cobre o caminho que o admin percorre: busca (empresa / nome / e-mail), pílula
// com a contagem de atividades REALIZADAS pelo cliente, lista só dessas
// atividades no dropdown, confirmação, e a atualização do contador SEM reload
// (cache otimista + invalidação).
//
// O roteamento das RPCs (Dia 2 dos eventos) é testado à parte, em
// excluir-modulos/__tests__/modulos.test.ts.
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { ExcluirModulosTab } from "../ExcluirModulosTab";
import { MODULOS } from "../excluir-modulos/modulos";

/* eslint-disable @typescript-eslint/no-explicit-any */

const rpcCalls: Array<[string, string, any]> = [];

/** Relativo a "agora" pra o teste não vencer com o tempo. */
const diasAtras = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();

const PROFILES = [
  {
    id: "u-1",
    full_name: "Ana Souza",
    email: "ana@acme.com",
    company_id: "c-1",
    created_at: diasAtras(2),
  },
  {
    id: "u-2",
    full_name: "Bruno Lima",
    email: "bruno@beta.com",
    company_id: "c-2",
    created_at: diasAtras(120),
  },
];

const publicTables: Record<string, unknown[]> = {
  profiles: PROFILES,
  companies: [
    { id: "c-1", name: "Acme Ltda" },
    { id: "c-2", name: "Beta SA" },
  ],
};

const schemaTables: Record<string, Record<string, unknown[]>> = {
  shared: { user_roles_v2: [{ user_id: "u-1", role: "client" }] },
  atlas: {
    activity_definitions: [
      { activity_key: "atlas-a", title: "Mapa de Tempo", day: 1, bloco_id: 1, order_in_block: 1 },
      { activity_key: "atlas-b", title: "Diagnóstico 360", day: 1, bloco_id: 2, order_in_block: 1 },
    ],
    // Ana respondeu 2x a primeira; a segunda ela não fez.
    activity_submissions: [
      { user_id: "u-1", activity_key: "atlas-a" },
      { user_id: "u-1", activity_key: "atlas-a" },
    ],
    event_enrollments: [],
  },
  maestro: { activity_submissions: [] },
  vanguard: {},
  salus: {},
};

function query(schema: string, table: string) {
  const q: Record<string, unknown> = {
    select: () => q,
    eq: () => q,
    in: () => q,
    limit: () => q,
    order: () => q,
    then: (res: (v: unknown) => unknown, rej?: (e: unknown) => unknown) => {
      const rows =
        schema === "public" ? publicTables[table] ?? [] : schemaTables[schema]?.[table] ?? [];
      return Promise.resolve({ data: rows, error: null }).then(res, rej);
    },
  };
  return q;
}

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => query("public", table),
    schema: (schema: string) => ({
      from: (table: string) => query(schema, table),
      rpc: (fn: string, args: unknown) => {
        rpcCalls.push([schema, fn, args]);
        return Promise.resolve({ data: 2, error: null });
      },
    }),
  },
}));

vi.mock("@/integrations/supabase/maestro-client", () => ({
  maestroClient: {
    from: (table: string) => query("maestro", table),
    rpc: (fn: string, args: unknown) => {
      rpcCalls.push(["maestro", fn, args]);
      return Promise.resolve({ data: 0, error: null });
    },
  },
}));

vi.mock("@/lib/effective-access", () => ({
  fetchEffectiveAccess: async () => [{ user_id: "u-1", product: "atlas" }],
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ isAdmin: true }),
}));

vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}));

const FOCUS = MODULOS.find((m) => m.id === "focus")!;

/** A pílula é única por módulo na linha: o `title` começa com o nome completo. */
const pilulaFocus = () =>
  screen.getByTitle((titulo) => titulo.startsWith(FOCUS.nomeCompleto));

/** Abre o dropdown de um módulo na linha do cliente. */
function abrirPilula(nome: string) {
  const pilula = screen.getByRole("button", { name: new RegExp(nome) });
  // Radix abre o menu no pointerdown, não no click.
  fireEvent.pointerDown(pilula, { button: 0, ctrlKey: false });
}

beforeEach(() => {
  rpcCalls.length = 0;
});

describe("Hub › Excluir módulos", () => {
  it("busca por empresa, nome ou e-mail e mostra uma pílula por módulo", async () => {
    renderWithProviders(<ExcluirModulosTab />);
    await screen.findByText("Ana Souza");

    const busca = screen.getByPlaceholderText(/Buscar por empresa/);

    // Por empresa.
    fireEvent.change(busca, { target: { value: "acme" } });
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
    expect(screen.queryByText("Bruno Lima")).toBeNull();

    // Por e-mail.
    fireEvent.change(busca, { target: { value: "bruno@" } });
    expect(screen.getByText("Bruno Lima")).toBeInTheDocument();
    expect(screen.queryByText("Ana Souza")).toBeNull();

    // Por nome.
    fireEvent.change(busca, { target: { value: "ana s" } });
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();

    // Core ficou de fora de propósito (não tem exclusão por usuário).
    for (const modulo of ["Vanguard", "Maestro", "Focus", "Pulso"]) {
      expect(screen.getByRole("button", { name: new RegExp(modulo) })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: /Core/ })).toBeNull();

    // A pílula traz quantas atividades a Ana REALIZOU no módulo, sem abrir o
    // dropdown: ela respondeu 1 das 2 atividades cadastradas no Focus.
    await waitFor(() => expect(pilulaFocus().textContent).toContain("· 1"), {
      timeout: 3000,
    });
  });

  it("o dropdown lista só as atividades realizadas, com a exclusão do módulo no topo", async () => {
    renderWithProviders(<ExcluirModulosTab />);
    await screen.findByText("Ana Souza");
    fireEvent.change(screen.getByPlaceholderText(/Buscar por empresa/), {
      target: { value: "acme" },
    });

    abrirPilula("Focus");

    expect(await screen.findByText("Excluir o conteúdo do módulo todo")).toBeInTheDocument();

    // Só a atividade que a Ana fez entra na lista — a outra existe no catálogo
    // do módulo, mas ela não respondeu, então não há o que excluir ali.
    expect(await screen.findByText("Mapa de Tempo")).toBeInTheDocument();
    expect(screen.queryByText("Diagnóstico 360")).toBeNull();

    // Cabeçalho do menu: atividades realizadas · registros.
    expect(await screen.findByText("1 atividade · 2 registros")).toBeInTheDocument();
  });

  it("exclui o módulo todo e atualiza o contador sem recarregar a página", async () => {
    renderWithProviders(<ExcluirModulosTab />);
    await screen.findByText("Ana Souza");
    fireEvent.change(screen.getByPlaceholderText(/Buscar por empresa/), {
      target: { value: "acme" },
    });

    abrirPilula("Focus");
    const excluirTudo = await screen.findByText("Excluir o conteúdo do módulo todo", undefined, {
      timeout: 3000,
    });

    // A pílula mostra 1 atividade realizada.
    await waitFor(() => expect(pilulaFocus().textContent).toContain("· 1"), {
      timeout: 3000,
    });

    fireEvent.click(excluirTudo);

    // Diálogo de confirmação: vive FORA do dropdown, que fecha ao escolher o item.
    fireEvent.click(await screen.findByText("Excluir conteúdo"));

    await waitFor(() => expect(rpcCalls).toHaveLength(1));
    expect(rpcCalls[0][0]).toBe("atlas");
    expect(rpcCalls[0][1]).toBe("admin_reset_submissions");
    expect(rpcCalls[0][2].p_activity_key).toBeNull();

    // Sem reload: o contador da pílula cai na hora, pelo cache otimista.
    await waitFor(() => expect(pilulaFocus().textContent).toContain("· 0"), {
      timeout: 3000,
    });
  });

  it("filtra por data de cadastro no dropdown ao lado da busca", async () => {
    renderWithProviders(<ExcluirModulosTab />);
    await screen.findByText("Ana Souza");
    expect(screen.getByText("Bruno Lima")).toBeInTheDocument();

    // O gatilho começa em "Qualquer data".
    const gatilho = screen.getByRole("button", { name: /Qualquer data/ });
    fireEvent.pointerDown(gatilho, { button: 0, ctrlKey: false });

    // A contagem de cada faixa sai do recorte atual: Ana cadastrou há 2 dias,
    // Bruno há 120 — então "últimos 7 dias" tem 1.
    const opcao = await screen.findByRole("menuitem", { name: /Últimos 7 dias/ });
    expect(opcao.textContent).toContain("1");

    fireEvent.click(opcao);

    // Só a Ana sobra, e o gatilho passa a mostrar o recorte ativo.
    await waitFor(() => expect(screen.queryByText("Bruno Lima")).toBeNull());
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Últimos 7 dias/ })).toBeInTheDocument();

    // E volta ao normal escolhendo "Qualquer data".
    fireEvent.pointerDown(screen.getByRole("button", { name: /Últimos 7 dias/ }), {
      button: 0,
      ctrlKey: false,
    });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Qualquer data/ }));
    await waitFor(() => expect(screen.getByText("Bruno Lima")).toBeInTheDocument());
  });
});
