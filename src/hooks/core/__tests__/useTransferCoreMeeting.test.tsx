import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// ── mocks ───────────────────────────────────────────────────────
const invokeMock = vi.fn();
vi.mock("@/integrations/supabase/invoke", () => ({
  invokeEdgeFunction: (...args: unknown[]) => invokeMock(...args),
}));

const toastMock = vi.fn();
vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: toastMock }),
}));

import { useTransferCoreMeeting } from "../useCoreAgenda";

let qc: QueryClient;
function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useTransferCoreMeeting", () => {
  beforeEach(() => {
    invokeMock.mockReset();
    toastMock.mockReset();
    qc = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
  });

  it("invokes core-transfer-meeting and invalidates the agenda queries", async () => {
    invokeMock.mockResolvedValue({
      data: { success: true, meeting_id: "m-1", consultant_user_id: "luiza" },
      error: null,
    });
    const invalidateSpy = vi.spyOn(qc, "invalidateQueries");

    const { result } = renderHook(() => useTransferCoreMeeting(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        meeting_id: "m-1",
        new_consultant_user_id: "luiza",
      });
    });

    expect(invokeMock).toHaveBeenCalledWith("core-transfer-meeting", {
      meeting_id: "m-1",
      new_consultant_user_id: "luiza",
    });
    const invalidatedKeys = invalidateSpy.mock.calls.map(
      (c) => (c[0] as { queryKey: unknown[] }).queryKey,
    );
    expect(invalidatedKeys).toContainEqual(["core", "agenda"]);
    expect(invalidatedKeys).toContainEqual(["core", "meetings"]);
    expect(invalidatedKeys).toContainEqual(["core", "meeting"]);
    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({ title: "Reunião transferida" }),
    );
  });

  it("surfaces the server error message (e.g. 409 conflito de horário)", async () => {
    invokeMock.mockResolvedValue({
      data: { error: "O novo host já tem reunião nesse horário. Escolha outra pessoa ou reagende." },
      error: null,
    });

    const { result } = renderHook(() => useTransferCoreMeeting(), { wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({
          meeting_id: "m-1",
          new_consultant_user_id: "luiza",
        }),
      ).rejects.toThrow("já tem reunião nesse horário");
    });

    expect(toastMock).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Erro ao transferir",
        variant: "destructive",
      }),
    );
  });

  it("rejects when the edge function invocation itself fails", async () => {
    invokeMock.mockResolvedValue({
      data: null,
      error: new Error("Edge Function returned a non-2xx status code"),
    });

    const { result } = renderHook(() => useTransferCoreMeeting(), { wrapper });
    await act(async () => {
      await expect(
        result.current.mutateAsync({
          meeting_id: "m-1",
          new_consultant_user_id: "luiza",
        }),
      ).rejects.toThrow("non-2xx");
    });
  });
});
