import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook } from "@testing-library/react";
import { useCoreAccess } from "@/hooks/core/useCoreAccess";

const mocks = vi.hoisted(() => ({
  useAuthContext: vi.fn(),
  useEffectiveProductAccess: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => mocks.useAuthContext(),
}));
vi.mock("@/hooks/useEffectiveProductAccess", () => ({
  useEffectiveProductAccess: () => mocks.useEffectiveProductAccess(),
}));

function setup({
  isStaff = false,
  products = [] as string[],
  accessLoading = false,
} = {}) {
  mocks.useAuthContext.mockReturnValue({ isStaff });
  mocks.useEffectiveProductAccess.mockReturnValue({
    hasProductAccess: (name: string) => products.includes(name),
    isLoading: accessLoading,
  });
  return renderHook(() => useCoreAccess());
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("useCoreAccess", () => {
  it("staff bypassa o entitlement", () => {
    const { result } = setup({ isStaff: true });
    expect(result.current.hasCoreAccess).toBe(true);
  });

  it("sócio tem acesso via empresa ativa (acesso efetivo)", () => {
    const { result } = setup({ products: ["core"] });
    expect(result.current.hasCoreAccess).toBe(true);
  });

  it("cliente sem core efetivo não acessa", () => {
    const { result } = setup({ products: ["vanguard"] });
    expect(result.current.hasCoreAccess).toBe(false);
  });

  it("propaga o loading do acesso efetivo", () => {
    const { result } = setup({ accessLoading: true });
    expect(result.current.isLoading).toBe(true);
  });
});
