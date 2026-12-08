import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";

async function waitFor(callback: () => void | Promise<void>, options?: { timeout?: number }) {
  const timeout = options?.timeout ?? 1000;
  const interval = 50;
  const start = Date.now();
  while (true) {
    try {
      await callback();
      return;
    } catch (e) {
      if (Date.now() - start >= timeout) throw e;
      await new Promise(r => setTimeout(r, interval));
    }
  }
}

// Mock supabase client
const mockSelect = vi.fn();
const mockEq = vi.fn();
const mockSingle = vi.fn();
const mockUpdate = vi.fn();
const mockFrom = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: any[]) => mockFrom(...args),
    // moved tables are queried via .schema('vanguard').from(...) — route to the same mock
    schema: () => ({ from: (...args: any[]) => mockFrom(...args) }),
  },
}));

// Mock MateriaisSection type export
vi.mock("@/components/diagnostico/MateriaisSection", () => ({
  // Just re-export the type -- we only need it for type checking
}));

import { useMaterialStatuses, areMaterialsResolved } from "../useMaterialStatuses";

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

function setupSupabaseMock(metadata: any = null) {
  mockSingle.mockResolvedValue({ data: { metadata }, error: null });
  mockEq.mockReturnValue({ single: mockSingle });
  mockSelect.mockReturnValue({ eq: mockEq });
  mockFrom.mockReturnValue({
    select: mockSelect,
    update: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
});

// ─── areMaterialsResolved (pure function, already tested but let's add edge cases) ──

describe("areMaterialsResolved", () => {
  it("returns true for pilars with no materials", () => {
    // compliance materials are in diagnosticos.ts but "unknown" pilar should return true
    expect(areMaterialsResolved("nonexistent_pilar", {})).toBe(true);
  });

  it("returns false when materialStatuses is undefined", () => {
    // For a pilar that HAS materials (e.g. compliance)
    expect(areMaterialsResolved("compliance", undefined)).toBe(false);
  });
});

// ─── useMaterialStatuses hook ───────────────────────────────────

describe("useMaterialStatuses", () => {
  it("returns empty statusMap and isLoading=false when sessionId is null", async () => {
    const { result } = renderHook(() => useMaterialStatuses(null), {
      wrapper: createWrapper(),
    });

    // Query should not fire since enabled: !!sessionId is false
    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.statusMap.size).toBe(0);
  });

  it("loads statuses from supabase when sessionId is provided", async () => {
    setupSupabaseMock({
      materialStatuses: {
        "mat-1": { type: "uploaded", fileUrl: "https://example.com/file.pdf", fileName: "file.pdf" },
        "mat-2": { type: "not_available" },
      },
    });

    const { result } = renderHook(() => useMaterialStatuses("session-123"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.statusMap.size).toBe(2);
    });

    const mat1 = result.current.statusMap.get("mat-1");
    expect(mat1).toBeDefined();
    expect(mat1!.type).toBe("uploaded");
    if (mat1!.type === "uploaded") {
      expect(mat1!.fileUrl).toBe("https://example.com/file.pdf");
      expect(mat1!.fileName).toBe("file.pdf");
    }

    const mat2 = result.current.statusMap.get("mat-2");
    expect(mat2).toBeDefined();
    expect(mat2!.type).toBe("not_available");
  });

  it("handles null metadata from DB gracefully", async () => {
    setupSupabaseMock(null);

    const { result } = renderHook(() => useMaterialStatuses("session-123"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.statusMap.size).toBe(0);
  });

  it("handles metadata without materialStatuses key", async () => {
    setupSupabaseMock({ someOtherKey: "value" });

    const { result } = renderHook(() => useMaterialStatuses("session-123"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.statusMap.size).toBe(0);
  });

  it("handles DB error gracefully", async () => {
    mockSingle.mockResolvedValue({ data: null, error: { message: "Not found" } });
    mockEq.mockReturnValue({ single: mockSingle });
    mockSelect.mockReturnValue({ eq: mockEq });
    mockFrom.mockReturnValue({ select: mockSelect });

    const { result } = renderHook(() => useMaterialStatuses("session-123"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });
    expect(result.current.statusMap.size).toBe(0);
  });

  it("handles uploaded status without fileUrl gracefully", async () => {
    setupSupabaseMock({
      materialStatuses: {
        "mat-1": { type: "uploaded" },
      },
    });

    const { result } = renderHook(() => useMaterialStatuses("session-123"), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.statusMap.size).toBe(1);
    });

    const mat1 = result.current.statusMap.get("mat-1");
    expect(mat1!.type).toBe("uploaded");
    if (mat1!.type === "uploaded") {
      expect(mat1!.fileUrl).toBe("");
    }
  });
});
