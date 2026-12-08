import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// ── coreClient mock ─────────────────────────────────────────────
let lastInsertPayload: Record<string, unknown> | null = null;

function chain() {
  const c: Record<string, unknown> = {};
  c.insert = vi.fn((payload: Record<string, unknown>) => {
    lastInsertPayload = payload;
    return c;
  });
  c.select = vi.fn(() => c);
  c.single = vi.fn(() =>
    Promise.resolve({ data: { id: "ata-9", cycle_id: "cycle-1", status: "draft" }, error: null }),
  );
  return c;
}

vi.mock("@/integrations/supabase/core-client", () => ({
  coreClient: { from: () => chain() },
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ user: { id: "u1" } }),
}));

import { useCreateManualAta } from "../useArtifacts";

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useCreateManualAta", () => {
  beforeEach(() => {
    lastInsertPayload = null;
  });

  it("reunião fora da plataforma: sem source_meeting_id, tipo no content", async () => {
    const { result } = renderHook(() => useCreateManualAta(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        cycle_id: "cycle-1",
        meeting_id: null,
        session_date: "2026-10-20",
        kind: "devolutiva",
        kind_label: "Devolutiva",
      });
    });

    expect(lastInsertPayload).toMatchObject({
      cycle_id: "cycle-1",
      artifact_type: "ata_quinzenal",
      title: "Ata — Devolutiva — 2026-10-20",
      status: "draft",
      source_meeting_id: null,
      created_by: "u1",
    });
    const content = lastInsertPayload!.content as Record<string, unknown>;
    expect(content).toMatchObject({ data_reuniao: "2026-10-20", tipo_reuniao: "devolutiva" });
    expect(content).not.toHaveProperty("source_meeting_id");
    expect(content).not.toHaveProperty("ai_original");
  });

  it("reunião da agenda sem transcrição: liga a ata à reunião", async () => {
    const { result } = renderHook(() => useCreateManualAta(), { wrapper });
    await act(async () => {
      await result.current.mutateAsync({
        cycle_id: "cycle-1",
        meeting_id: "m1",
        session_date: "2026-10-20",
        kind_label: "Quinzenal",
      });
    });

    expect(lastInsertPayload).toMatchObject({ source_meeting_id: "m1" });
    const content = lastInsertPayload!.content as Record<string, unknown>;
    expect(content).toMatchObject({ source_meeting_id: "m1" });
    expect(content).not.toHaveProperty("tipo_reuniao");
  });
});
