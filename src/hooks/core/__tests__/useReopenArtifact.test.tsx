import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// ── coreClient mock ─────────────────────────────────────────────
let lastUpdatePayload: Record<string, unknown> | null = null;

function chain() {
  const c: Record<string, unknown> = {};
  c.update = vi.fn((payload: Record<string, unknown>) => {
    lastUpdatePayload = payload;
    return c;
  });
  c.eq = vi.fn(() => c);
  c.select = vi.fn(() => c);
  c.single = vi.fn(() =>
    Promise.resolve({
      data: { id: "ata-1", cycle_id: "cycle-1", status: "draft" },
      error: null,
    }),
  );
  return c;
}

const fromMock = vi.fn(() => chain());

vi.mock("@/integrations/supabase/core-client", () => ({
  coreClient: { from: (...args: unknown[]) => fromMock(...(args as [])) },
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

import { useReopenArtifact } from "../useArtifacts";

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useReopenArtifact", () => {
  beforeEach(() => {
    lastUpdatePayload = null;
    fromMock.mockClear();
  });

  it("sets status back to draft and clears the signature", async () => {
    const { result } = renderHook(() => useReopenArtifact(), { wrapper });

    await act(async () => {
      await result.current.mutateAsync("ata-1");
    });

    expect(fromMock).toHaveBeenCalledWith("artifacts");
    expect(lastUpdatePayload).toEqual({
      status: "draft",
      signed_by: null,
      signed_at: null,
    });
  });
});
