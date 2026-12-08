import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { makeQueryClient } from "@/test/utils";

/**
 * Gestor(a) da consultoria abre as agendas na visão de todos. A lista de
 * gestores chega depois do primeiro render: o ajuste acontece uma vez só,
 * quando ela chega — depois disso o filtro é do usuário.
 */

const { state } = vi.hoisted(() => ({
  state: { userId: "marcia", gestores: [] as string[] },
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ user: { id: state.userId } }),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    schema: () => ({
      from: () => ({
        select: () =>
          Promise.resolve({ data: state.gestores.map((user_id) => ({ user_id })), error: null }),
      }),
    }),
  },
}));

vi.mock("@/integrations/supabase/invoke", () => ({ invokeEdgeFunction: vi.fn() }));

import { useAbrirAgendaComoGestor } from "../useConsultoriaGestores";

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={makeQueryClient()}>{children}</QueryClientProvider>;
}

describe("useAbrirAgendaComoGestor", () => {
  beforeEach(() => {
    state.userId = "marcia";
    state.gestores = [];
  });

  it("gestor(a): abre em 'todos' uma vez, mesmo com novos renders", async () => {
    state.gestores = ["marcia"];
    const abrirTodos = vi.fn();
    const { result, rerender } = renderHook(() => useAbrirAgendaComoGestor(abrirTodos), { wrapper });

    await waitFor(() => expect(result.current).toBe(true));
    rerender();
    rerender();
    expect(abrirTodos).toHaveBeenCalledTimes(1);
  });

  it("quem não é gestor(a) fica na própria agenda", async () => {
    state.gestores = ["outra-pessoa"];
    const abrirTodos = vi.fn();
    const { result } = renderHook(() => useAbrirAgendaComoGestor(abrirTodos), { wrapper });

    await new Promise((r) => setTimeout(r, 20));
    expect(result.current).toBe(false);
    expect(abrirTodos).not.toHaveBeenCalled();
  });
});
