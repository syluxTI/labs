import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

// ── supabase client mock (schema('shared').from('consultant_specialties')) ──
let selectRows: Array<{ specialty: string; user_id?: string }> = [];
let insertedRows: Array<{ user_id: string; specialty: string }> | null = null;
let deletedUserId: string | null = null;
let deleteError: { message: string } | null = null;

function chain() {
  const c: Record<string, unknown> = {};
  let op: "select" | "delete" | null = null;
  c.select = vi.fn(() => {
    op = "select";
    return c;
  });
  // Awaitar a chain direto (select sem .eq — caso do useAllConsultantSpecialties)
  // resolve com todas as rows.
  c.then = (onFulfilled: (v: unknown) => unknown) =>
    Promise.resolve({ data: selectRows, error: null }).then(onFulfilled);
  c.delete = vi.fn(() => {
    op = "delete";
    return c;
  });
  c.insert = vi.fn((rows: Array<{ user_id: string; specialty: string }>) => {
    insertedRows = rows;
    return Promise.resolve({ data: null, error: null });
  });
  c.eq = vi.fn((_col: string, value: string) => {
    if (op === "select") {
      return Promise.resolve({ data: selectRows, error: null });
    }
    deletedUserId = value;
    return Promise.resolve({ data: null, error: deleteError });
  });
  return c;
}

const fromMock = vi.fn(() => chain());
const schemaMock = vi.fn(() => ({ from: (...args: unknown[]) => fromMock(...(args as [])) }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { schema: (...args: unknown[]) => schemaMock(...(args as [])) },
}));

import {
  useAllConsultantSpecialties,
  useConsultantSpecialties,
  useUpdateConsultantSpecialties,
} from "../useConsultantSpecialties";

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("useConsultantSpecialties", () => {
  beforeEach(() => {
    selectRows = [];
    insertedRows = null;
    deletedUserId = null;
    deleteError = null;
    fromMock.mockClear();
    schemaMock.mockClear();
  });

  it("returns the consultant's especialidades from the shared schema", async () => {
    selectRows = [{ specialty: "comercial" }, { specialty: "financeiro" }];

    const { result } = renderHook(() => useConsultantSpecialties("user-1"), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(schemaMock).toHaveBeenCalledWith("shared");
    expect(fromMock).toHaveBeenCalledWith("consultant_specialties");
    expect(result.current.data).toEqual(["comercial", "financeiro"]);
  });

  it("does not query without a userId", () => {
    const { result } = renderHook(() => useConsultantSpecialties(null), {
      wrapper,
    });

    expect(result.current.fetchStatus).toBe("idle");
    expect(fromMock).not.toHaveBeenCalled();
  });
});

describe("useAllConsultantSpecialties", () => {
  beforeEach(() => {
    selectRows = [];
    insertedRows = null;
    deletedUserId = null;
    deleteError = null;
    fromMock.mockClear();
    schemaMock.mockClear();
  });

  it("groups especialidades by user_id in a single query", async () => {
    selectRows = [
      { user_id: "u1", specialty: "planejamento_estrategico" },
      { user_id: "u1", specialty: "marketing" },
      { user_id: "u2", specialty: "processos" },
    ];

    const { result } = renderHook(() => useAllConsultantSpecialties(), {
      wrapper,
    });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(schemaMock).toHaveBeenCalledWith("shared");
    expect(fromMock).toHaveBeenCalledWith("consultant_specialties");
    expect(result.current.data).toEqual(
      new Map([
        ["u1", ["planejamento_estrategico", "marketing"]],
        ["u2", ["processos"]],
      ]),
    );
  });

  it("does not query when disabled", () => {
    const { result } = renderHook(
      () => useAllConsultantSpecialties({ enabled: false }),
      { wrapper },
    );

    expect(result.current.fetchStatus).toBe("idle");
    expect(fromMock).not.toHaveBeenCalled();
  });
});

describe("useUpdateConsultantSpecialties", () => {
  beforeEach(() => {
    selectRows = [];
    insertedRows = null;
    deletedUserId = null;
    deleteError = null;
    fromMock.mockClear();
    schemaMock.mockClear();
  });

  it("replaces the set: deletes existing rows then inserts the new ones", async () => {
    const { result } = renderHook(() => useUpdateConsultantSpecialties(), {
      wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({
        userId: "user-1",
        especialidades: ["rh", "processos"],
      });
    });

    expect(deletedUserId).toBe("user-1");
    expect(insertedRows).toEqual([
      { user_id: "user-1", specialty: "rh" },
      { user_id: "user-1", specialty: "processos" },
    ]);
  });

  it("with an empty set only deletes, without inserting", async () => {
    const { result } = renderHook(() => useUpdateConsultantSpecialties(), {
      wrapper,
    });

    await act(async () => {
      await result.current.mutateAsync({ userId: "user-1", especialidades: [] });
    });

    expect(deletedUserId).toBe("user-1");
    expect(insertedRows).toBeNull();
  });

  it("propagates the delete error without inserting", async () => {
    deleteError = { message: "rls: not allowed" };

    const { result } = renderHook(() => useUpdateConsultantSpecialties(), {
      wrapper,
    });

    await expect(
      act(async () => {
        await result.current.mutateAsync({
          userId: "user-1",
          especialidades: ["comercial"],
        });
      }),
    ).rejects.toEqual(deleteError);
    expect(insertedRows).toBeNull();
  });
});
