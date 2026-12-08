import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { makeQueryClient } from "@/test/utils";
import { getMatchDisplayName } from "@/components/match/display-name";
import { useMatchProfiles } from "../useMatchProfiles";

// TI-429: o catálogo de /match/empresas tem que chegar em ordem alfabética.
// O Postgrest não consegue ordenar (o nome exibido é fallback entre duas
// tabelas), então a ordenação é feita em memória no fetch — é isso que este
// teste trava.

const rows = vi.hoisted(() => ({
  profiles: [] as any[],
  companies: [] as any[],
  rpc: vi.fn(),
}));

vi.mock("@/integrations/supabase/match-client", () => ({
  matchClient: {
    rpc: rows.rpc,
    from: () => ({
      select: () => {
        const result = Promise.resolve({ data: rows.profiles, error: null });
        return Object.assign(result, {
          eq: () => Promise.resolve({ data: rows.profiles, error: null }),
        });
      },
    }),
  },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({
      select: () => ({
        in: () => Promise.resolve({ data: rows.companies, error: null }),
      }),
    }),
  },
}));

vi.mock("../match-helpers", async () => {
  const actual = await vi.importActual<typeof import("../match-helpers")>(
    "../match-helpers",
  );
  return {
    ...actual,
    // Relações não interessam pra ordenação; devolve a lista intacta.
    attachRelationsToProfiles: vi.fn(async (list: any[]) => list),
  };
});

function wrapper({ children }: { children: React.ReactNode }) {
  return (
    <QueryClientProvider client={makeQueryClient()}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  rows.profiles = [];
  rows.companies = [];
  // Padrão: a RPC devolve as empresas pedidas (o que o banco faz para quem
  // tem acesso ao Match).
  rows.rpc.mockReset();
  rows.rpc.mockImplementation(async (_fn: string, args: { p_company_ids: string[] }) => ({
    data: rows.companies.filter((c) => args.p_company_ids.includes(c.id)),
    error: null,
  }));
});

describe("useMatchProfiles", () => {
  it("devolve os perfis publicados em ordem alfabética pelo nome exibido", async () => {
    rows.profiles = [
      { id: "p1", company_id: "c1", display_name: null, is_published: true },
      { id: "p2", company_id: "c2", display_name: "Ápice", is_published: true },
      { id: "p3", company_id: "c3", display_name: null, is_published: true },
    ];
    rows.companies = [
      { id: "c1", name: "Zebra SA", trading_name: "Zebra" },
      { id: "c2", name: "Outro nome qualquer", trading_name: "Zzz Comércio" },
      { id: "c3", name: "Beta LTDA", trading_name: null },
    ];

    const { result } = renderHook(() => useMatchProfiles(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data!.map((p) => getMatchDisplayName(p))).toEqual([
      "Ápice",
      "Beta LTDA",
      "Zebra",
    ]);
  });

  // O cliente não lê `companies` de outra empresa (RLS): o nome tem de vir da
  // RPC match.company_cards, senão o card mostra "Empresa".
  it("cliente: nome da empresa vem da RPC company_cards", async () => {
    rows.profiles = [{ id: "p1", company_id: "c1", display_name: null, is_published: true }];
    rows.companies = [{ id: "c1", name: "DHOM Consultoria LTDA", trading_name: "DHOM" }];

    const { result } = renderHook(() => useMatchProfiles(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(rows.rpc).toHaveBeenCalledWith("company_cards", { p_company_ids: ["c1"] });
    expect(getMatchDisplayName(result.current.data![0])).toBe("DHOM");
  });

  it("RPC indisponível: cai na leitura direta de companies", async () => {
    rows.rpc.mockResolvedValue({ data: null, error: { code: "PGRST202" } });
    rows.profiles = [{ id: "p1", company_id: "c1", display_name: null, is_published: true }];
    rows.companies = [{ id: "c1", name: "Beta LTDA", trading_name: null }];

    const { result } = renderHook(() => useMatchProfiles(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(getMatchDisplayName(result.current.data![0])).toBe("Beta LTDA");
  });

  it("ordena também a lista completa do staff", async () => {
    rows.profiles = [
      { id: "p1", company_id: "c1", display_name: "Omega", is_published: false },
      { id: "p2", company_id: "c2", display_name: "delta", is_published: true },
    ];
    rows.companies = [
      { id: "c1", name: "Omega", trading_name: null },
      { id: "c2", name: "Delta", trading_name: null },
    ];

    const { result } = renderHook(() => useMatchProfiles({ staffMode: true }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(result.current.data!.map((p) => getMatchDisplayName(p))).toEqual([
      "delta",
      "Omega",
    ]);
  });
});
