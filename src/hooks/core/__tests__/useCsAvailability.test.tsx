import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// ── mocks ───────────────────────────────────────────────────────
const invokeMock = vi.fn();
vi.mock("@/integrations/supabase/invoke", () => ({
  invokeEdgeFunction: (...args: unknown[]) => invokeMock(...args),
}));

import { useCsAvailability } from "../useCoreAgenda";

let qc: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

const SLOTS = [
  { available_date: "2026-08-05", start_time: "14:30:00", end_time: "15:30:00" },
];

describe("useCsAvailability", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    invokeMock.mockResolvedValue({ data: { slots: SLOTS }, error: null });
    qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });

  it("com hostUserId manda host_user_id — modo HOST na edge", async () => {
    const { result } = renderHook(
      () => useCsAvailability(60, { hostUserId: "juliano-uuid" }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(invokeMock).toHaveBeenCalledWith("core-get-cs-availability", {
      days: 60,
      host_user_id: "juliano-uuid",
    });
    expect(result.current.data).toEqual(SLOTS);
  });

  it("sem hostUserId NÃO manda a chave — cai no pool das consultoras", async () => {
    const { result } = renderHook(() => useCsAvailability(60), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));

    expect(invokeMock).toHaveBeenCalledWith("core-get-cs-availability", {
      days: 60,
    });
  });

  it("host e pool não compartilham cache — a query key separa os dois", async () => {
    const { result: host } = renderHook(
      () => useCsAvailability(60, { hostUserId: "juliano-uuid" }),
      { wrapper },
    );
    await waitFor(() => expect(host.current.isSuccess).toBe(true));

    const keys = qc
      .getQueryCache()
      .getAll()
      .map((q) => q.queryKey);
    expect(keys).toContainEqual([
      "core",
      "agenda",
      "cs-availability",
      60,
      "juliano-uuid",
    ]);
    expect(keys).not.toContainEqual(["core", "agenda", "cs-availability", 60]);
  });

  it("enabled=false não busca nada — evita pedir o pool enquanto a reunião carrega", async () => {
    const { result } = renderHook(
      () => useCsAvailability(60, { hostUserId: null, enabled: false }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.fetchStatus).toBe("idle"));
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it("erro da edge vira exceção da query", async () => {
    invokeMock.mockResolvedValue({
      data: { error: "Acesso negado." },
      error: null,
    });
    const { result } = renderHook(
      () => useCsAvailability(21, { hostUserId: "outro-uuid" }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect((result.current.error as Error).message).toBe("Acesso negado.");
  });
});
