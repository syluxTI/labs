import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";

/**
 * O sino do cabeçalho do Portal do Consultor era um botão sem ação. Agora leva
 * à página de Notificações e mostra a mesma contagem do badge da sidebar.
 */

const estado = vi.hoisted(() => ({ naoLidas: 0 }));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ isAdmin: false, isStaff: true }),
}));
vi.mock("@/hooks/useCsNotifications", () => ({
  useCsNotifications: () => ({ unreadCount: estado.naoLidas }),
}));
vi.mock("@/components/ui/sidebar", () => ({ SidebarTrigger: () => null }));

const { ConsultorHeader } = await import("../ConsultorHeader");

const montar = () =>
  renderWithProviders(
    <Routes>
      <Route path="/vanguard/inbox" element={<ConsultorHeader />} />
      <Route path="/vanguard/notificacoes" element={<p>Página de notificações</p>} />
    </Routes>,
    { initialEntries: ["/vanguard/inbox"] },
  );

beforeEach(() => {
  estado.naoLidas = 0;
});

describe("ConsultorHeader · sino", () => {
  it("leva à página de Notificações", () => {
    montar();
    fireEvent.click(screen.getByRole("button", { name: "Notificações" }));
    expect(screen.getByText("Página de notificações")).toBeInTheDocument();
  });

  it("mostra quantas notificações são novas", () => {
    estado.naoLidas = 3;
    montar();
    const sino = screen.getByRole("button", { name: "Notificações: 3 novas" });
    expect(sino).toHaveTextContent("3");
  });

  it("acima de 99 mostra 99+", () => {
    estado.naoLidas = 150;
    montar();
    expect(screen.getByRole("button", { name: /Notificações: 150 novas/ })).toHaveTextContent(
      "99+",
    );
  });
});
