import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// ── mocks ───────────────────────────────────────────────────────
const invokeMock = vi.fn();
vi.mock("@/integrations/supabase/invoke", () => ({
  invokeEdgeFunction: (...args: unknown[]) => invokeMock(...args),
}));

// O DELETE na tabela: `coreClient.from("meetings").delete().eq("id", id)`.
const eqMock = vi.fn();
const deleteMock = vi.fn(() => ({ eq: eqMock }));
const fromMock = vi.fn(() => ({ delete: deleteMock }));
vi.mock("@/integrations/supabase/core-client", () => ({
  coreClient: { from: (...args: unknown[]) => fromMock(...args) },
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { getSession: vi.fn() }, functions: { invoke: vi.fn() } },
}));

const toastMock = vi.fn();
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: toastMock }),
}));

import { useDeleteCoreMeeting } from "../useCoreAgenda";

let qc: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useDeleteCoreMeeting", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    eqMock.mockReset();
    deleteMock.mockClear();
    fromMock.mockClear();
    toastMock.mockReset();
    qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
  });

  it("cancela o evento no Google e só então apaga a row", async () => {
    invokeMock.mockResolvedValue({ data: { success: true }, error: null });
    eqMock.mockResolvedValue({ error: null });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    const { result } = renderHook(() => useDeleteCoreMeeting(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync("m-1");
    });

    expect(invokeMock).toHaveBeenCalledWith("core-delete-meeting", {
      meeting_id: "m-1",
    });
    expect(fromMock).toHaveBeenCalledWith("meetings");
    expect(eqMock).toHaveBeenCalledWith("id", "m-1");

    const invalidatedKeys = invalidateSpy.mock.calls.map(
      (c) => (c[0] as { queryKey: unknown[] }).queryKey,
    );
    expect(invalidatedKeys).toContainEqual(["core", "agenda"]);
    expect(invalidatedKeys).toContainEqual(["core", "meetings"]);
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Reunião excluída" }),
    );
  });

  // O ponto da ordem: se o Google falhar, a row NÃO pode ser apagada — senão
  // sobra um evento órfão na agenda dos participantes e ninguém mais consegue
  // cancelá-lo pela plataforma.
  it("não apaga a row quando o cancelamento no Google falha", async () => {
    invokeMock.mockResolvedValue({
      data: { error: "Falha ao cancelar evento no Google Calendar" },
      error: null,
    });

    const { result } = renderHook(() => useDeleteCoreMeeting(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync("m-1")).rejects.toThrow(
        "Google Calendar",
      );
    });

    expect(deleteMock).not.toHaveBeenCalled();
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Erro ao excluir", variant: "destructive" }),
    );
  });

  it("rejeita quando a própria invocação da edge function falha", async () => {
    invokeMock.mockResolvedValue({
      data: null,
      error: new Error("Edge Function returned a non-2xx status code"),
    });

    const { result } = renderHook(() => useDeleteCoreMeeting(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync("m-1")).rejects.toThrow("non-2xx");
    });

    expect(deleteMock).not.toHaveBeenCalled();
  });

  it("propaga o erro do DELETE (ex.: RLS recusando quem não é staff)", async () => {
    invokeMock.mockResolvedValue({ data: { success: true }, error: null });
    eqMock.mockResolvedValue({
      error: new Error("new row violates row-level security policy"),
    });

    const { result } = renderHook(() => useDeleteCoreMeeting(), { wrapper });
    await act(async () => {
      await expect(result.current.mutateAsync("m-1")).rejects.toThrow(
        "row-level security",
      );
    });

    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Erro ao excluir", variant: "destructive" }),
    );
  });
});
