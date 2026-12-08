import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import { renderWithProviders, makeCompany } from "@/test/utils";
import { ClientLayout } from "@/components/layout/ClientLayout";

const mocks = vi.hoisted(() => ({
  useAuthContext: vi.fn(),
  useEffectiveProductAccess: vi.fn(),
  useMaestroRole: vi.fn(),
  useProductVisibility: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => mocks.useAuthContext(),
}));
vi.mock("@/hooks/useEffectiveProductAccess", () => ({
  useEffectiveProductAccess: () => mocks.useEffectiveProductAccess(),
}));
vi.mock("@/hooks/maestro/useMaestroRole", () => ({
  useMaestroRole: () => mocks.useMaestroRole(),
}));
vi.mock("@/hooks/useProductVisibility", () => ({
  useProductVisibility: () => mocks.useProductVisibility(),
}));

// Filhos pesados do layout (sidebar, header, chat) não importam para o gate.
vi.mock("@/components/layout/ClientSidebar", () => ({ ClientSidebar: () => null }));
vi.mock("@/components/layout/ClientHeader", () => ({ ClientHeader: () => null }));
vi.mock("@/components/layout/MobileSidebar", () => ({ MobileSidebar: () => null }));
vi.mock("@/components/layout/PageTransition", () => ({
  PageTransition: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/chat/CSChatWidget", () => ({ CSChatWidget: () => null }));
vi.mock("@/components/match/MatchInboundNotifier", () => ({ MatchInboundNotifier: () => null }));
vi.mock("@/contexts/GlossarioContext", () => ({
  GlossarioProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

function setAuth({
  isAuthenticated = true,
  isLoading = false,
  role = "client" as string | null,
  company = makeCompany(),
} = {}) {
  mocks.useAuthContext.mockReturnValue({ isAuthenticated, isLoading, role, company });
}

function setAccess({ products = [] as string[], isLoading = false } = {}) {
  mocks.useEffectiveProductAccess.mockReturnValue({
    hasProductAccess: (name: string) => products.includes(name),
    isLoading,
  });
}

function renderLayout() {
  return renderWithProviders(
    <Routes>
      <Route path="/vanguard" element={<ClientLayout />}>
        <Route index element={<div>portal-vanguard</div>} />
      </Route>
      <Route path="/produtos" element={<div>page-produtos</div>} />
      <Route path="/login" element={<div>page-login</div>} />
      <Route path="/maestro" element={<div>page-maestro</div>} />
    </Routes>,
    { initialEntries: ["/vanguard"] },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useMaestroRole.mockReturnValue({ hasMaestroAccess: false });
  mocks.useProductVisibility.mockReturnValue({
    data: { vanguard: { is_enabled: true } },
    isLoading: false,
  });
});

describe("ClientLayout — gate de entrada do Vanguard", () => {
  it("sócio entra no portal com acesso herdado da empresa ativa (sem acesso próprio)", () => {
    setAuth();
    setAccess({ products: ["vanguard"] });
    renderLayout();
    expect(screen.getByText("portal-vanguard")).toBeInTheDocument();
  });

  it("cliente sem acesso efetivo (nem próprio, nem da empresa) volta para /produtos", () => {
    setAuth();
    setAccess({ products: ["maestro"] });
    renderLayout();
    expect(screen.getByText("page-produtos")).toBeInTheDocument();
    expect(screen.queryByText("portal-vanguard")).not.toBeInTheDocument();
  });

  it("não decide enquanto o acesso efetivo carrega (nem entra, nem redireciona)", () => {
    setAuth();
    setAccess({ products: [], isLoading: true });
    renderLayout();
    expect(screen.queryByText("portal-vanguard")).not.toBeInTheDocument();
    expect(screen.queryByText("page-produtos")).not.toBeInTheDocument();
  });

  it("empresa inativa não trava mais — entra no portal com acesso efetivo", () => {
    setAuth({ company: makeCompany({ is_active: false }) });
    setAccess({ products: ["vanguard"] });
    renderLayout();
    expect(screen.getByText("portal-vanguard")).toBeInTheDocument();
  });

  it("não autenticado vai para /login", () => {
    setAuth({ isAuthenticated: false, role: null });
    setAccess();
    renderLayout();
    expect(screen.getByText("page-login")).toBeInTheDocument();
  });

  it("visibilidade global do vanguard desligada devolve o cliente a /produtos", () => {
    setAuth();
    setAccess({ products: ["vanguard"] });
    mocks.useProductVisibility.mockReturnValue({
      data: { vanguard: { is_enabled: false } },
      isLoading: false,
    });
    renderLayout();
    expect(screen.getByText("page-produtos")).toBeInTheDocument();
  });

  it("usuário maestro-only (sem role vanguard) é levado a /maestro", () => {
    setAuth({ role: null });
    setAccess({ products: [] });
    mocks.useMaestroRole.mockReturnValue({ hasMaestroAccess: true });
    renderLayout();
    expect(screen.getByText("page-maestro")).toBeInTheDocument();
  });
});
