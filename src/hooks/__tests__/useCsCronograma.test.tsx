import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";
import { format } from "date-fns";

async function waitFor(callback: () => void | Promise<void>, options?: { timeout?: number }) {
  const timeout = options?.timeout ?? 2000;
  const interval = 30;
  const start = Date.now();
  while (true) {
    try {
      await callback();
      return;
    } catch (e) {
      if (Date.now() - start >= timeout) throw e;
      await new Promise((r) => setTimeout(r, interval));
    }
  }
}

// ── Supabase mock ──────────────────────────────────────────────
function chainBuilder(terminal: Record<string, any> = {}) {
  const chain: any = {};
  const methods = [
    "select",
    "eq",
    "in",
    "gte",
    "lte",
    "order",
    "limit",
    "single",
    "maybeSingle",
    "insert",
    "update",
    "delete",
  ];
  for (const m of methods) {
    chain[m] = vi.fn().mockReturnValue(chain);
  }
  Object.assign(chain, terminal);
  return chain;
}

let lastChain: any = null;
let chainsByTable: Record<string, any> = {};

const fromMock = vi.fn((table: string) => {
  const c = chainBuilder();
  lastChain = c;
  chainsByTable[table] = c;
  return c;
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: any[]) => fromMock(args[0]),
    // `.schema('vanguard').from('cs_cronograma_events')` routes through the
    // same fromMock so tests keep matching by table name after the schema move.
    schema: (_schema: string) => ({
      from: (...args: any[]) => fromMock(args[0]),
    }),
  },
}));

// ── Sonner mock ────────────────────────────────────────────────
const { toastMock } = vi.hoisted(() => ({
  toastMock: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
}));
vi.mock("sonner", () => ({ toast: toastMock }));

// ── AuthContext mock ──────────────────────────────────────────
let mockUser: { id: string } | null = { id: "cs-user-1" };
let mockRole: string | null = "cs";
vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ user: mockUser, role: mockRole }),
}));

// Import AFTER mocks
import {
  useMyCronogramaEvents,
  useTeamCronogramaEvents,
  useTodayCronogramaEvents,
  useCreateCronogramaEvent,
  useUpdateCronogramaEvent,
  useDeleteCronogramaEvent,
} from "../useCsCronograma";

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    queryClient,
    Wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  fromMock.mockClear();
  lastChain = null;
  chainsByTable = {};
  mockUser = { id: "cs-user-1" };
  mockRole = "cs";
});

// ─── useMyCronogramaEvents ─────────────────────────────────────

describe("useMyCronogramaEvents", () => {
  it("filters by owner_id, team='cs', and the visible month range when role is cs", async () => {
    const month = new Date("2026-05-15");

    fromMock.mockImplementationOnce((table: string) => {
      const c = chainBuilder();
      lastChain = c;
      chainsByTable[table] = c;
      // Last chained call is .order; have it resolve.
      let orderCalls = 0;
      c.order = vi.fn().mockImplementation(() => {
        orderCalls += 1;
        if (orderCalls < 2) return c;
        return Promise.resolve({ data: [], error: null });
      });
      return c;
    });

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useMyCronogramaEvents(month), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    expect(fromMock).toHaveBeenCalledWith("cs_cronograma_events");
    const c = chainsByTable["cs_cronograma_events"];
    expect(c.eq).toHaveBeenCalledWith("owner_id", "cs-user-1");
    expect(c.eq).toHaveBeenCalledWith("team", "cs");
    expect(c.gte).toHaveBeenCalledWith("event_date", "2026-05-01");
    expect(c.lte).toHaveBeenCalledWith("event_date", "2026-05-31");
  });

  it("filters by team='consultant' when role is consultant", async () => {
    mockRole = "consultant";
    fromMock.mockImplementationOnce(() => {
      const c = chainBuilder();
      chainsByTable["cs_cronograma_events"] = c;
      let orderCalls = 0;
      c.order = vi.fn().mockImplementation(() => {
        orderCalls += 1;
        if (orderCalls < 2) return c;
        return Promise.resolve({ data: [], error: null });
      });
      return c;
    });

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useMyCronogramaEvents(new Date("2026-05-15")), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const c = chainsByTable["cs_cronograma_events"];
    expect(c.eq).toHaveBeenCalledWith("team", "consultant");
  });

  it("is disabled when role is neither cs nor consultant", async () => {
    mockRole = "client";
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useMyCronogramaEvents(new Date()), { wrapper: Wrapper });
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current.fetchStatus).toBe("idle");
    expect(fromMock).not.toHaveBeenCalled();
  });

  it("does not run when user is missing", async () => {
    mockUser = null;
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useMyCronogramaEvents(new Date()), { wrapper: Wrapper });
    // Disabled query: data is undefined and supabase is never hit.
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current.fetchStatus).toBe("idle");
    expect(fromMock).not.toHaveBeenCalled();
  });
});

// ─── useTeamCronogramaEvents ───────────────────────────────────

describe("useTeamCronogramaEvents", () => {
  it("filters by team and NOT owner_id, then joins profiles in a second call", async () => {
    const month = new Date("2026-05-15");

    fromMock.mockImplementation((table: string) => {
      const c = chainBuilder();
      chainsByTable[table] = c;
      if (table === "cs_cronograma_events") {
        let orderCalls = 0;
        c.order = vi.fn().mockImplementation(() => {
          orderCalls += 1;
          if (orderCalls < 2) return c;
          return Promise.resolve({
            data: [
              {
                id: "e1",
                owner_id: "u1",
                title: "T",
                event_date: "2026-05-12",
                start_time: null,
                end_time: null,
                description: null,
                location: null,
                color: null,
                created_at: "",
                updated_at: "",
              },
            ],
            error: null,
          });
        });
      }
      if (table === "profiles") {
        c.in = vi.fn().mockResolvedValue({
          data: [{ id: "u1", full_name: "Alice", avatar_url: null }],
          error: null,
        });
      }
      return c;
    });

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useTeamCronogramaEvents(month), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const eventsChain = chainsByTable["cs_cronograma_events"];
    const eqCalls = eventsChain.eq.mock.calls.map((c: any[]) => c[0]);
    // The team query filters by team but NOT by owner_id.
    expect(eqCalls).not.toContain("owner_id");
    expect(eventsChain.eq).toHaveBeenCalledWith("team", "cs");

    expect(eventsChain.gte).toHaveBeenCalledWith("event_date", "2026-05-01");
    expect(eventsChain.lte).toHaveBeenCalledWith("event_date", "2026-05-31");

    // Profiles fetched as the second step
    expect(fromMock).toHaveBeenCalledWith("profiles");
    expect(result.current.data?.[0].owner?.full_name).toBe("Alice");
  });
});

// ─── useTodayCronogramaEvents ──────────────────────────────────

describe("useTodayCronogramaEvents", () => {
  it("filters by owner_id, team, and today's date", async () => {
    const today = format(new Date(), "yyyy-MM-dd");

    fromMock.mockImplementationOnce((table: string) => {
      const c = chainBuilder();
      chainsByTable[table] = c;
      c.order = vi.fn().mockResolvedValue({ data: [], error: null });
      return c;
    });

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useTodayCronogramaEvents(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const c = chainsByTable["cs_cronograma_events"];
    expect(c.eq).toHaveBeenCalledWith("owner_id", "cs-user-1");
    expect(c.eq).toHaveBeenCalledWith("team", "cs");
    expect(c.eq).toHaveBeenCalledWith("event_date", today);
  });

  it("runs for consultant role with team='consultant'", async () => {
    mockRole = "consultant";
    fromMock.mockImplementationOnce(() => {
      const c = chainBuilder();
      chainsByTable["cs_cronograma_events"] = c;
      c.order = vi.fn().mockResolvedValue({ data: [], error: null });
      return c;
    });

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useTodayCronogramaEvents(), { wrapper: Wrapper });

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });

    const c = chainsByTable["cs_cronograma_events"];
    expect(c.eq).toHaveBeenCalledWith("team", "consultant");
  });

  it("is disabled when role is neither cs nor consultant", async () => {
    mockRole = "admin";
    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useTodayCronogramaEvents(), { wrapper: Wrapper });
    await new Promise((r) => setTimeout(r, 10));
    expect(result.current.fetchStatus).toBe("idle");
    expect(fromMock).not.toHaveBeenCalled();
  });
});

// ─── useCreateCronogramaEvent ──────────────────────────────────

describe("useCreateCronogramaEvent", () => {
  it("injects owner_id and team='cs' from auth and invalidates cs-cronograma on success", async () => {
    const created = {
      id: "new-id",
      owner_id: "cs-user-1",
      team: "cs",
      title: "Hi",
      event_date: "2026-05-12",
      start_time: null,
      end_time: null,
      description: null,
      location: null,
      color: null,
      created_at: "",
      updated_at: "",
    };

    fromMock.mockImplementationOnce(() => {
      const c = chainBuilder();
      c.single = vi.fn().mockResolvedValue({ data: created, error: null });
      lastChain = c;
      return c;
    });

    const { Wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useCreateCronogramaEvent(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        title: "Hi",
        event_date: "2026-05-12",
      });
    });

    expect(lastChain.insert).toHaveBeenCalledTimes(1);
    const inserted = lastChain.insert.mock.calls[0][0];
    expect(inserted.owner_id).toBe("cs-user-1");
    expect(inserted.team).toBe("cs");
    expect(inserted.title).toBe("Hi");
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["cs-cronograma"] });
    expect(toastMock.success).toHaveBeenCalled();
  });

  it("injects team='consultant' when role is consultant", async () => {
    mockRole = "consultant";
    fromMock.mockImplementationOnce(() => {
      const c = chainBuilder();
      c.single = vi.fn().mockResolvedValue({
        data: { id: "x", owner_id: "cs-user-1", team: "consultant", title: "x", event_date: "2026-05-12", start_time: null, end_time: null, description: null, location: null, color: null, created_at: "", updated_at: "" },
        error: null,
      });
      lastChain = c;
      return c;
    });

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useCreateCronogramaEvent(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({ title: "x", event_date: "2026-05-12" });
    });

    expect(lastChain.insert.mock.calls[0][0].team).toBe("consultant");
  });

  it("rejects when role has no associated team", async () => {
    mockRole = "client";

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useCreateCronogramaEvent(), { wrapper: Wrapper });

    await act(async () => {
      try {
        await result.current.mutateAsync({ title: "x", event_date: "2026-05-12" });
      } catch {
        // expected
      }
    });

    expect(fromMock).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalled();
  });

  it("calls toast.error and does not invalidate on failure", async () => {
    fromMock.mockImplementationOnce(() => {
      const c = chainBuilder();
      c.single = vi.fn().mockResolvedValue({ data: null, error: { message: "RLS denied" } });
      return c;
    });

    const { Wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useCreateCronogramaEvent(), { wrapper: Wrapper });

    await act(async () => {
      try {
        await result.current.mutateAsync({ title: "x", event_date: "2026-05-12" });
      } catch {
        // expected
      }
    });

    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalled();
  });
});

// ─── useUpdateCronogramaEvent ──────────────────────────────────

describe("useUpdateCronogramaEvent", () => {
  it("strips owner_id and team from the patch payload", async () => {
    fromMock.mockImplementationOnce(() => {
      const c = chainBuilder();
      c.single = vi.fn().mockResolvedValue({
        data: { id: "x", owner_id: "cs-user-1", team: "cs", title: "x", event_date: "2026-05-12", start_time: null, end_time: null, description: null, location: null, color: null, created_at: "", updated_at: "" },
        error: null,
      });
      lastChain = c;
      return c;
    });

    const { Wrapper } = createWrapper();
    const { result } = renderHook(() => useUpdateCronogramaEvent(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync({
        id: "x",
        patch: { title: "renamed", owner_id: "another-user", team: "consultant" } as any,
      });
    });

    const patch = lastChain.update.mock.calls[0][0];
    expect(patch.title).toBe("renamed");
    expect(patch.owner_id).toBeUndefined();
    expect(patch.team).toBeUndefined();
  });
});

// ─── useDeleteCronogramaEvent ──────────────────────────────────

describe("useDeleteCronogramaEvent", () => {
  it("invalidates and toasts on success", async () => {
    fromMock.mockImplementationOnce(() => {
      const c = chainBuilder();
      c.eq = vi.fn().mockResolvedValue({ error: null });
      lastChain = c;
      return c;
    });

    const { Wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useDeleteCronogramaEvent(), { wrapper: Wrapper });

    await act(async () => {
      await result.current.mutateAsync("evt-1");
    });

    expect(lastChain.delete).toHaveBeenCalledTimes(1);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["cs-cronograma"] });
    expect(toastMock.success).toHaveBeenCalled();
  });

  it("calls toast.error and does not invalidate on failure", async () => {
    fromMock.mockImplementationOnce(() => {
      const c = chainBuilder();
      c.eq = vi.fn().mockResolvedValue({ error: { message: "denied" } });
      return c;
    });

    const { Wrapper, queryClient } = createWrapper();
    const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
    const { result } = renderHook(() => useDeleteCronogramaEvent(), { wrapper: Wrapper });

    await act(async () => {
      try {
        await result.current.mutateAsync("evt-1");
      } catch {
        // expected
      }
    });

    expect(invalidateSpy).not.toHaveBeenCalled();
    expect(toastMock.error).toHaveBeenCalled();
  });
});
