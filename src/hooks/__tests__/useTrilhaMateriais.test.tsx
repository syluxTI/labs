import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";

async function waitFor(cb: () => void, timeout = 1000) {
  const start = Date.now();
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try { cb(); return; } catch (e) {
      if (Date.now() - start >= timeout) throw e;
      await new Promise((r) => setTimeout(r, 25));
    }
  }
}

// Per-table fixtures, routed through .schema('vanguard').from(<table>).select().order()
let tables: Record<string, { data: any; error: any }>;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    schema: () => ({
      from: (table: string) => ({
        select: () => ({
          order: () => Promise.resolve(tables[table] ?? { data: [], error: null }),
        }),
      }),
    }),
  },
}));

import { useTrilhaModulos } from "@/hooks/useTrilhas";

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useTrilhaModulos — materials attachment", () => {
  it("attaches module-level materials to the module and lesson-level ones to the aula", async () => {
    tables = {
      trilha_modulos: { data: [{ id: "mod1", title: "Marketing Digital | Módulo 3", sort_order: 1 }], error: null },
      trilha_aulas: { data: [{ id: "aula1", module_id: "mod1", title: "Aula X", sort_order: 1 }], error: null },
      trilha_materiais: {
        data: [
          { id: "mat-mod", modulo_id: "mod1", aula_id: null, title: "Ebook do módulo", file_path: "mod1/a.pdf", sort_order: 1 },
          { id: "mat-aula", modulo_id: "mod1", aula_id: "aula1", title: "Ebook da aula", file_path: "mod1/b.pdf", sort_order: 2 },
        ],
        error: null,
      },
    };

    const { result } = renderHook(() => useTrilhaModulos(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toBeDefined());

    const mod = result.current.data![0];
    // module-level material only (aula_id null)
    expect(mod.materiais.map((m) => m.id)).toEqual(["mat-mod"]);
    // lesson-level material lands on the aula, not the module
    expect(mod.aulas[0].materiais.map((m) => m.id)).toEqual(["mat-aula"]);
  });

  it("is non-fatal when the materials query errors (degrades to empty)", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    tables = {
      trilha_modulos: { data: [{ id: "mod1", title: "Finanças | Módulo 1", sort_order: 1 }], error: null },
      trilha_aulas: { data: [{ id: "aula1", module_id: "mod1", title: "Aula", sort_order: 1 }], error: null },
      trilha_materiais: { data: null, error: { message: "relation \"trilha_materiais\" does not exist" } },
    };

    const { result } = renderHook(() => useTrilhaModulos(), { wrapper: wrapper() });
    await waitFor(() => expect(result.current.data).toBeDefined());

    const mod = result.current.data![0];
    expect(mod.materiais).toEqual([]);
    expect(mod.aulas[0].materiais).toEqual([]);
    expect(result.current.isError).toBe(false);
    warn.mockRestore();
  });
});
