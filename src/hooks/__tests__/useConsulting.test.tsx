import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";

async function waitFor(
  callback: () => void | Promise<void>,
  options?: { timeout?: number },
) {
  const timeout = options?.timeout ?? 2000;
  const interval = 50;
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

// Chain builder that records calls and returns chainable result
function chainBuilder(terminal: Record<string, any> = {}) {
  const chain: any = {};
  const methods = [
    "select",
    "eq",
    "in",
    "order",
    "limit",
    "single",
    "maybeSingle",
  ];
  for (const m of methods) {
    chain[m] = vi.fn().mockReturnValue(chain);
  }
  Object.assign(chain, terminal);
  return chain;
}

type FromHandler = (
  table: string,
) => ReturnType<typeof chainBuilder>;

let fromHandler: FromHandler;

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (...args: any[]) => fromHandler(args[0]),
    // `.schema('shared').from('user_roles_v2')` routes through the same
    // fromHandler so a test can match v2 reads by table name.
    schema: (_schema: string) => ({
      from: (...args: any[]) => fromHandler(args[0]),
    }),
  },
}));

// ── AuthContext mock (needed by useCompanySessions / useDevolutivaStatus) ──
let mockCompany: { id: string; name: string } | null = null;

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({
    company: mockCompany,
  }),
}));

// Import AFTER mocks
import { useConsultants, useCompanySessions, useDevolutivaStatus } from "../useConsulting";

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mockCompany = null;
});

// ─── useConsultants ─────────────────────────────────────────────

describe("useConsultants", () => {
  it("merges bio and specialties from staff_profiles into profiles data", async () => {
    fromHandler = (table: string) => {
      if (table === "user_roles_v2") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.eq.mockResolvedValue({
          data: [{ user_id: "u1" }, { user_id: "u2" }],
          error: null,
        });
        return c;
      }
      if (table === "profiles") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.in.mockReturnValue(c);
        c.eq.mockReturnValue(c);
        c.order.mockResolvedValue({
          data: [
            { id: "u1", full_name: "Alice", email: "a@t.com", phone: null, avatar_url: null, is_active: true },
            { id: "u2", full_name: "Bob", email: "b@t.com", phone: null, avatar_url: null, is_active: true },
          ],
          error: null,
        });
        return c;
      }
      if (table === "staff_profiles") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.in.mockResolvedValue({
          data: [
            { id: "u1", bio: "Bio Alice", specialties: ["Vendas"] },
            { id: "u2", bio: null, specialties: null },
          ],
          error: null,
        });
        return c;
      }
      return chainBuilder();
    };

    const { result } = renderHook(() => useConsultants(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.data).toBeDefined();
      expect(result.current.data!.length).toBe(2);
    });

    expect(result.current.data![0].bio).toBe("Bio Alice");
    expect(result.current.data![0].specialties).toEqual(["Vendas"]);
    expect(result.current.data![1].bio).toBeNull();
    expect(result.current.data![1].specialties).toBeNull();
  });

  it("returns empty array when no consultant roles exist", async () => {
    fromHandler = (table: string) => {
      if (table === "user_roles_v2") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.eq.mockResolvedValue({ data: [], error: null });
        return c;
      }
      return chainBuilder();
    };

    const { result } = renderHook(() => useConsultants(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.data).toEqual([]);
  });

  it("handles staff_profiles fetch error gracefully (falls back to null)", async () => {
    fromHandler = (table: string) => {
      if (table === "user_roles_v2") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.eq.mockResolvedValue({ data: [{ user_id: "u1" }], error: null });
        return c;
      }
      if (table === "profiles") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.in.mockReturnValue(c);
        c.eq.mockReturnValue(c);
        c.order.mockResolvedValue({
          data: [{ id: "u1", full_name: "Alice", email: "a@t.com", phone: null, avatar_url: null, is_active: true }],
          error: null,
        });
        return c;
      }
      if (table === "staff_profiles") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        // Error fetching staff profiles — data is null
        c.in.mockResolvedValue({ data: null, error: { message: "RLS error" } });
        return c;
      }
      return chainBuilder();
    };

    const { result } = renderHook(() => useConsultants(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.data).toBeDefined();
      expect(result.current.data!.length).toBe(1);
    });

    // Should fall back to null values when staff_profiles fails
    expect(result.current.data![0].bio).toBeNull();
    expect(result.current.data![0].specialties).toBeNull();
  });
});

// ─── useCompanySessions ─────────────────────────────────────────

describe("useCompanySessions", () => {
  it("enriches session consultant data with staff_profiles bio/specialties", async () => {
    mockCompany = { id: "comp-1", name: "Test Co" };

    fromHandler = (table: string) => {
      if (table === "consulting_sessions") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.eq.mockReturnValue(c);
        c.order.mockResolvedValue({
          data: [
            {
              id: "s1",
              consultant_id: "u1",
              company_id: "comp-1",
              session_date: "2026-04-01",
              start_time: "10:00",
              end_time: "11:00",
              status: "scheduled",
              session_type: "devolutiva",
              consultant: {
                id: "u1",
                full_name: "Alice",
                email: "a@t.com",
                phone: null,
                avatar_url: null,
                is_active: true,
              },
            },
          ],
          error: null,
        });
        return c;
      }
      if (table === "staff_profiles") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.in.mockResolvedValue({
          data: [{ id: "u1", bio: "Expert consultant", specialties: ["Finanças", "Vendas"] }],
          error: null,
        });
        return c;
      }
      return chainBuilder();
    };

    const { result } = renderHook(() => useCompanySessions(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.data).toBeDefined();
      expect(result.current.data!.length).toBe(1);
    });

    const session = result.current.data![0];
    expect(session.consultant.bio).toBe("Expert consultant");
    expect(session.consultant.specialties).toEqual(["Finanças", "Vendas"]);
  });

  it("does not fetch when company is null", async () => {
    mockCompany = null;

    const { result } = renderHook(() => useCompanySessions(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    // Query is disabled (enabled: !!company?.id), data stays undefined
    expect(result.current.data).toBeUndefined();
  });

  it("skips staff_profiles fetch when no sessions exist", async () => {
    mockCompany = { id: "comp-1", name: "Test Co" };

    const staffFromCalled = vi.fn();

    fromHandler = (table: string) => {
      if (table === "consulting_sessions") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.eq.mockReturnValue(c);
        c.order.mockResolvedValue({ data: [], error: null });
        return c;
      }
      if (table === "staff_profiles") {
        staffFromCalled();
        return chainBuilder();
      }
      return chainBuilder();
    };

    const { result } = renderHook(() => useCompanySessions(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    expect(result.current.data).toEqual([]);
    // staff_profiles should NOT have been queried since there are no consultant IDs
    expect(staffFromCalled).not.toHaveBeenCalled();
  });
});

// ─── useDevolutivaStatus ────────────────────────────────────────

describe("useDevolutivaStatus", () => {
  it("enriches completed devolutiva session with staff bio/specialties", async () => {
    mockCompany = { id: "comp-1", name: "Test Co" };

    fromHandler = (table: string) => {
      if (table === "consulting_sessions") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.eq.mockReturnValue(c);
        c.in.mockReturnValue(c);
        c.order.mockReturnValue(c);
        c.limit.mockReturnValue(c);
        c.maybeSingle.mockResolvedValue({
          data: {
            id: "s1",
            consultant_id: "u1",
            company_id: "comp-1",
            session_date: "2026-03-15",
            start_time: "14:00",
            end_time: "15:00",
            status: "completed",
            session_type: "devolutiva",
            consultant: {
              id: "u1",
              full_name: "Alice",
              email: "a@t.com",
              phone: null,
              avatar_url: null,
              is_active: true,
            },
          },
          error: null,
        });
        return c;
      }
      if (table === "staff_profiles") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.eq.mockReturnValue(c);
        c.single.mockResolvedValue({
          data: { bio: "Senior consultant", specialties: ["Estratégia"] },
          error: null,
        });
        return c;
      }
      return chainBuilder();
    };

    const { result } = renderHook(() => useDevolutivaStatus(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.data?.status).toBe("completed");
    });

    expect(result.current.data?.session?.consultant.bio).toBe("Senior consultant");
    expect(result.current.data?.session?.consultant.specialties).toEqual(["Estratégia"]);
    expect(result.current.data?.hasScheduled).toBe(true);
  });

  it("returns not_scheduled when no sessions exist", async () => {
    mockCompany = { id: "comp-1", name: "Test Co" };

    fromHandler = (table: string) => {
      if (table === "consulting_sessions") {
        const c = chainBuilder();
        c.select.mockReturnValue(c);
        c.eq.mockReturnValue(c);
        c.in.mockReturnValue(c);
        c.order.mockReturnValue(c);
        c.limit.mockReturnValue(c);
        c.maybeSingle.mockResolvedValue({ data: null, error: null });
        return c;
      }
      return chainBuilder();
    };

    const { result } = renderHook(() => useDevolutivaStatus(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.data).toBeDefined();
    });

    expect(result.current.data?.status).toBe("not_scheduled");
    expect(result.current.data?.session).toBeNull();
    expect(result.current.data?.hasScheduled).toBe(false);
  });

  it("does not fetch when company is null", async () => {
    mockCompany = null;

    fromHandler = () => chainBuilder();

    const { result } = renderHook(() => useDevolutivaStatus(), {
      wrapper: createWrapper(),
    });

    await waitFor(() => {
      expect(result.current.isLoading).toBe(false);
    });

    // Query is disabled (enabled: !!company?.id), data stays undefined
    expect(result.current.data).toBeUndefined();
  });
});
