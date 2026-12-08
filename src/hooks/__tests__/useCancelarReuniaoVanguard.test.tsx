import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const { invocar, toastMock } = vi.hoisted(() => ({
  invocar: vi.fn(),
  toastMock: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

vi.mock("@/integrations/supabase/invoke", () => ({ invokeEdgeFunction: (...a: unknown[]) => invocar(...a) }));
vi.mock("sonner", () => ({ toast: toastMock }));

import { useCancelarReuniaoVanguard } from "../useCancelarReuniaoVanguard";

function montar() {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const invalidar = vi.spyOn(qc, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={qc}>{children}</QueryClientProvider>
  );
  return { ...renderHook(() => useCancelarReuniaoVanguard(), { wrapper }), invalidar };
}

beforeEach(() => {
  invocar.mockReset();
  for (const f of Object.values(toastMock)) f.mockReset();
});

describe("useCancelarReuniaoVanguard", () => {
  it("chama cancel-consulting-session e atualiza a agenda", async () => {
    invocar.mockResolvedValue({ data: { success: true, convite_removido: true, journey_status: "devolutiva_awaiting_schedule" }, error: null });
    const { result, invalidar } = montar();
    await act(() => result.current.mutateAsync("s1"));
    expect(invocar).toHaveBeenCalledWith("cancel-consulting-session", { session_id: "s1" });
    expect(invalidar).toHaveBeenCalledWith({ queryKey: ["cs-agenda-sessions"] });
    expect(toastMock.success).toHaveBeenCalledWith("Reunião cancelada. O convite saiu da agenda Google de todos.");
  });

  it("avisa quando o convite não saiu do Google", async () => {
    invocar.mockResolvedValue({ data: { success: true, convite_removido: false }, error: null });
    const { result } = montar();
    await act(() => result.current.mutateAsync("s1"));
    expect(toastMock.warning).toHaveBeenCalledWith(
      "Reunião cancelada, mas o convite não saiu da agenda Google.",
      expect.anything(),
    );
  });

  it("mostra o motivo quando a função recusa", async () => {
    invocar.mockResolvedValue({
      data: null,
      error: new Error("Essa reunião não está mais agendada e não pode ser cancelada."),
    });
    const { result } = montar();
    await act(async () => {
      await expect(result.current.mutateAsync("s1")).rejects.toThrow(/não está mais agendada/);
    });
    expect(toastMock.error).toHaveBeenCalledWith("Essa reunião não está mais agendada e não pode ser cancelada.");
  });
});
