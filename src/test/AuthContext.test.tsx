import { describe, it, expect, vi, beforeEach } from "vitest";
// @ts-ignore - testing library types
import { renderHook } from "@testing-library/react";
import { useAuthContext, AuthProvider } from "@/contexts/AuthContext";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ReactNode } from "react";

const mocks = vi.hoisted(() => ({
  useProfile: vi.fn(),
  useUserCompany: vi.fn(),
  useUserRole: vi.fn(),
  useProductAccess: vi.fn(),
}));

vi.mock("@/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: "test-user-id", email: "test@test.com" },
    isAuthenticated: true,
    loading: false,
  }),
}));

vi.mock("@/hooks/useCompany", () => ({
  useProfile: () => mocks.useProfile(),
  useUserCompany: () => mocks.useUserCompany(),
  useUserRole: () => mocks.useUserRole(),
}));

vi.mock("@/hooks/useProductAccess", () => ({
  useProductAccess: () => mocks.useProductAccess(),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}

function setHydrated() {
  mocks.useProfile.mockReturnValue({
    data: { id: "test-user-id", full_name: "Test User", company_id: "company-1" },
    isLoading: false,
    error: null,
  });
  mocks.useUserCompany.mockReturnValue({
    company: { id: "company-1", name: "Test Company" },
    isLoading: false,
  });
  mocks.useUserRole.mockReturnValue({
    data: "admin",
    isLoading: false,
    error: null,
  });
  mocks.useProductAccess.mockReturnValue({
    products: [],
    data: [],
    isLoading: false,
    error: null,
    hasProduct: () => false,
  });
}

describe("AuthContext", () => {
  beforeEach(() => {
    setHydrated();
  });

  it("provides authentication state", () => {
    const { result } = renderHook(() => useAuthContext(), {
      wrapper: createWrapper(),
    });

    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.isLoading).toBe(false);
    expect(result.current.user).toBeDefined();
  });

  it("correctly identifies admin role", () => {
    const { result } = renderHook(() => useAuthContext(), {
      wrapper: createWrapper(),
    });

    expect(result.current.role).toBe("admin");
    expect(result.current.isAdmin).toBe(true);
    expect(result.current.isStaff).toBe(true);
    expect(result.current.isClient).toBe(false);
  });

  it("provides company data", () => {
    const { result } = renderHook(() => useAuthContext(), {
      wrapper: createWrapper(),
    });

    expect(result.current.company).toBeDefined();
    expect(result.current.company.name).toBe("Test Company");
  });

  it("keeps isLoading true when productAccess data is still undefined", () => {
    // Race window: per-query isLoading already false, but raw data hasn't
    // arrived yet. Without the downstreamIncomplete guard, hasProduct() would
    // return false here and consumers would lock UI / redirect to /produtos.
    mocks.useProductAccess.mockReturnValue({
      products: [],
      data: undefined,
      isLoading: false,
      error: null,
      hasProduct: () => false,
    });

    const { result } = renderHook(() => useAuthContext(), {
      wrapper: createWrapper(),
    });

    expect(result.current.isLoading).toBe(true);
  });

  it("keeps isLoading true when role data is still undefined", () => {
    mocks.useUserRole.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: null,
    });

    const { result } = renderHook(() => useAuthContext(), {
      wrapper: createWrapper(),
    });

    expect(result.current.isLoading).toBe(true);
  });

  it("releases isLoading when query errors out (avoids infinite spinner)", () => {
    mocks.useProductAccess.mockReturnValue({
      products: [],
      data: undefined,
      isLoading: false,
      error: new Error("RPC failed"),
      hasProduct: () => false,
    });

    const { result } = renderHook(() => useAuthContext(), {
      wrapper: createWrapper(),
    });

    expect(result.current.isLoading).toBe(false);
  });

  it("throws when used outside provider", () => {
    expect(() => {
      renderHook(() => useAuthContext());
    }).toThrow("useAuthContext must be used within an AuthProvider");
  });

  /* ─── Per-role classification matrix ───────────────────────────── */
  /* The five role classes drive every redirect/gate decision in the
     app. A misclassification (e.g. consultant treated as client)
     bounces the user to /produtos. Locking the matrix here. */

  it.each([
    ["admin",      { isAdmin: true,  isDirector: false, isConsultant: false, isCS: false, isStaff: true,  isClient: false }],
    ["director",   { isAdmin: false, isDirector: true,  isConsultant: false, isCS: false, isStaff: true,  isClient: false }],
    ["consultant", { isAdmin: false, isDirector: false, isConsultant: true,  isCS: false, isStaff: true,  isClient: false }],
    ["cs",         { isAdmin: false, isDirector: false, isConsultant: false, isCS: true,  isStaff: true,  isClient: false }],
    ["client",     { isAdmin: false, isDirector: false, isConsultant: false, isCS: false, isStaff: false, isClient: true }],
  ] as const)("classifies role=%s correctly", (role, expected) => {
    mocks.useUserRole.mockReturnValue({ data: role, isLoading: false, error: null });
    const { result } = renderHook(() => useAuthContext(), { wrapper: createWrapper() });
    expect({
      isAdmin: result.current.isAdmin,
      isDirector: result.current.isDirector,
      isConsultant: result.current.isConsultant,
      isCS: result.current.isCS,
      isStaff: result.current.isStaff,
      isClient: result.current.isClient,
    }).toEqual(expected);
  });

  /* ─── Authenticated but role is null ───────────────────────────── */

  it("treats an authenticated user with null role as isClient=true (default fallback)", () => {
    // role being null after the role query has resolved (no row in
    // user_roles) must still grant a usable client context, otherwise
    // newly-invited users are stranded with no portal access.
    mocks.useUserRole.mockReturnValue({ data: null, isLoading: false, error: null });
    const { result } = renderHook(() => useAuthContext(), { wrapper: createWrapper() });

    expect(result.current.role).toBe(null);
    expect(result.current.isStaff).toBe(false);
    expect(result.current.isClient).toBe(true);
    expect(result.current.isAuthenticated).toBe(true);
  });

  /* ─── Profile-load error doesn't deadlock the spinner ──────────── */

  it("releases isLoading when the profile query errors out", () => {
    mocks.useProfile.mockReturnValue({
      data: undefined,
      isLoading: false,
      error: new Error("RLS denied profile read"),
    });
    const { result } = renderHook(() => useAuthContext(), { wrapper: createWrapper() });
    // downstreamIncomplete skips profile when error is set — so isLoading
    // can resolve to false even if the data never arrived.
    expect(result.current.isLoading).toBe(false);
  });

  /* ─── isClient honors a real role even before isStaff coverage ── */

  it("returns isClient=true for role='client' explicitly (not just by default)", () => {
    mocks.useUserRole.mockReturnValue({ data: "client", isLoading: false, error: null });
    const { result } = renderHook(() => useAuthContext(), { wrapper: createWrapper() });
    expect(result.current.isClient).toBe(true);
    expect(result.current.isStaff).toBe(false);
  });

  /* ─── productAccess wiring ─────────────────────────────────────── */

  it("exposes productAccess + hasProduct from useProductAccess verbatim", () => {
    const hasProductMock = vi.fn((name: string) => name === "vanguard");
    mocks.useProductAccess.mockReturnValue({
      products: ["vanguard"],
      data: [{ product: "vanguard" }],
      isLoading: false,
      error: null,
      hasProduct: hasProductMock,
    });
    const { result } = renderHook(() => useAuthContext(), { wrapper: createWrapper() });
    expect(result.current.productAccess).toEqual(["vanguard"]);
    expect(result.current.hasProduct("vanguard")).toBe(true);
    expect(result.current.hasProduct("maestro")).toBe(false);
    expect(hasProductMock).toHaveBeenCalledWith("maestro");
  });
});
