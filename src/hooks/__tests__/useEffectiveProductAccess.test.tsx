import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useEffectiveProductAccess } from "@/hooks/useEffectiveProductAccess";
import type { ProductName } from "@/hooks/useProductAccess";

const mocks = vi.hoisted(() => ({
  useAuthContext: vi.fn(),
  useActiveCompany: vi.fn(),
  useCompanyProducts: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => mocks.useAuthContext(),
}));
vi.mock("@/hooks/useActiveCompany", () => ({
  useActiveCompany: () => mocks.useActiveCompany(),
}));
vi.mock("@/hooks/useCompanyProducts", () => ({
  useCompanyProducts: (companyId: string | null) =>
    mocks.useCompanyProducts(companyId),
}));

function setup({
  ownProducts = [] as ProductName[],
  authLoading = false,
  activeCompanyId = null as string | null,
  companyLoading = false,
  companyProducts = undefined as string[] | undefined,
  productsLoading = false,
  productsError = null as Error | null,
} = {}) {
  mocks.useAuthContext.mockReturnValue({
    hasProduct: (name: ProductName) => ownProducts.includes(name),
    isLoading: authLoading,
  });
  mocks.useActiveCompany.mockReturnValue({
    activeCompanyId,
    isLoading: companyLoading,
  });
  mocks.useCompanyProducts.mockReturnValue({
    data: companyProducts,
    isLoading: productsLoading,
    error: productsError,
  });
  return renderHook(() => useEffectiveProductAccess());
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useEffectiveProductAccess", () => {
  it("grants access via the user's own product_access", () => {
    const { result } = setup({ ownProducts: ["vanguard"] });
    expect(result.current.hasProductAccess("vanguard")).toBe(true);
    expect(result.current.isLoading).toBe(false);
  });

  it("sócio herda o acesso do dono da empresa ativa mesmo sem acesso próprio", () => {
    const { result } = setup({
      ownProducts: ["maestro"],
      activeCompanyId: "company-1",
      companyProducts: ["vanguard", "core"],
    });
    expect(result.current.hasProductAccess("vanguard")).toBe(true);
    expect(result.current.hasProductAccess("core")).toBe(true);
    expect(mocks.useCompanyProducts).toHaveBeenCalledWith("company-1");
  });

  it("nega quando nem o usuário nem a empresa ativa têm o produto", () => {
    const { result } = setup({
      ownProducts: ["maestro"],
      activeCompanyId: "company-1",
      companyProducts: ["core"],
    });
    expect(result.current.hasProductAccess("vanguard")).toBe(false);
  });

  it("segura o loading enquanto os produtos da empresa ativa não chegam", () => {
    const { result } = setup({
      ownProducts: [],
      activeCompanyId: "company-1",
      companyProducts: undefined,
    });
    expect(result.current.isLoading).toBe(true);
  });

  it("erro na RPC cai para o acesso por usuário em vez de travar o loading", () => {
    const { result } = setup({
      ownProducts: ["vanguard"],
      activeCompanyId: "company-1",
      companyProducts: undefined,
      productsError: new Error("rpc failed"),
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.hasProductAccess("vanguard")).toBe(true);
    expect(result.current.hasProductAccess("core")).toBe(false);
  });

  it("sem empresa ativa, decide só pelo acesso do usuário sem esperar a RPC", () => {
    const { result } = setup({
      ownProducts: ["vanguard"],
      activeCompanyId: null,
      companyProducts: undefined,
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.hasProductAccess("vanguard")).toBe(true);
  });
});
