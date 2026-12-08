import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { Route, Routes, useLocation } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";
import { MatchNavProvider, WEB_NAV } from "@/match-app/lib/nav";

// Casca do Match web: menu lateral (computador) e barra de abas (celular),
// com a mesma navegação do PWA e as URLs do site.

const { state, signOut } = vi.hoisted(() => ({
  state: {
    isAdmin: false,
    locked: false,
    unreadMatches: 0,
    unreadDms: 0,
    eventosSemResposta: 0,
  },
  signOut: vi.fn(async () => {}),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ isAdmin: state.isAdmin }),
}));
vi.mock("../useMatchShellData", () => ({
  useMatchShellData: () => ({
    unreadMatches: state.unreadMatches,
    unreadDms: state.unreadDms,
    eventosSemResposta: state.eventosSemResposta,
    myName: "Acme Ltda",
    myAvatar: null,
    accountHint: "Sua empresa",
    sectionsLocked: state.locked,
  }),
}));
vi.mock("@/components/match/branding/MatchLogo", () => ({ MatchLogo: () => <span>MATCH</span> }));
vi.mock("@/lib/safeSignOut", () => ({ safeSignOut: signOut }));

import { MatchSidebar } from "../MatchSidebar";
import { MatchBottomNav } from "../MatchBottomNav";

function Loc() {
  const { pathname } = useLocation();
  return <span data-testid="loc">{pathname}</span>;
}

function render(ui: React.ReactElement, path = "/match") {
  return renderWithProviders(
    <MatchNavProvider value={WEB_NAV}>
      <Routes>
        <Route path="*" element={<>{ui}<Loc /></>} />
      </Routes>
    </MatchNavProvider>,
    { initialEntries: [path] },
  );
}

const sidebar = () => screen.getByRole("complementary", { name: "Navegação BRL Match" });

beforeEach(() => {
  state.isAdmin = false;
  state.locked = false;
  state.unreadMatches = 0;
  state.unreadDms = 0;
  state.eventosSemResposta = 0;
  signOut.mockClear();
});

describe("MatchSidebar", () => {
  it("mostra as seções do Match com as URLs do site, na ordem do app", () => {
    render(<MatchSidebar />);
    const extras = ["BRL Match — Descobrir", "Abrir a versão mobile do Match"];
    const links = within(sidebar()).getAllByRole("link").filter((l) => !extras.includes(l.getAttribute("aria-label") ?? ""));
    expect(links.map((l) => [l.getAttribute("aria-label"), l.getAttribute("href")])).toEqual([
      ["Descobrir", "/match"],
      ["Buscar", "/match/buscar"],
      ["Matches", "/match/matches"],
      ["Conversas", "/match/mensagens"],
      ["Eventos", "/match/eventos"],
      ["Indicações", "/match/indicacoes"],
      ["Perfil", "/match/perfil"],
    ]);
  });

  it("tem o atalho para a versão mobile (/m) apontando para a tela equivalente", () => {
    render(<MatchSidebar />, "/match/mensagens/abc");
    expect(within(sidebar()).getByRole("link", { name: "Abrir a versão mobile do Match" })).toHaveAttribute("href", "/m/conversas/abc");
  });

  it("no admin (sem versão no app) o atalho vai para a raiz do /m", () => {
    state.isAdmin = true;
    render(<MatchSidebar />, "/match/admin/membros");
    expect(within(sidebar()).getByRole("link", { name: "Abrir a versão mobile do Match" })).toHaveAttribute("href", "/m");
  });

  it("marca a seção atual (Descobrir só na raiz)", () => {
    render(<MatchSidebar />, "/match/mensagens/abc");
    expect(within(sidebar()).getByRole("link", { name: "Conversas" })).toHaveAttribute("aria-current", "page");
    expect(within(sidebar()).getByRole("link", { name: "Descobrir" })).not.toHaveAttribute("aria-current");
  });

  it("mostra quantos matches e mensagens não lidos há", () => {
    state.unreadMatches = 1;
    state.unreadDms = 3;
    render(<MatchSidebar />);
    expect(screen.getAllByLabelText("1 novo").length).toBeGreaterThan(0);
    expect(screen.getAllByLabelText("3 novos").length).toBeGreaterThan(0);
  });

  it("com as seções sociais travadas, sobra só o Perfil como link", () => {
    state.locked = true;
    render(<MatchSidebar />);
    const links = within(sidebar()).getAllByRole("link").map((l) => l.getAttribute("aria-label"));
    expect(links).toContain("Perfil");
    expect(links).not.toContain("Descobrir");
    expect(screen.getByLabelText("Conversas — seção temporariamente bloqueada")).toBeInTheDocument();
  });

  it("Administração só para admin", () => {
    render(<MatchSidebar />);
    expect(within(sidebar()).queryByRole("link", { name: "Painel" })).not.toBeInTheDocument();
  });

  it("admin vê o grupo Administração com as páginas do admin do Match", () => {
    state.isAdmin = true;
    render(<MatchSidebar />);
    const hrefs = ["Painel", "Membros", "Perfis", "Gerenciar eventos", "Notificações", "Configurações"].map((name) =>
      within(sidebar()).getByRole("link", { name }).getAttribute("href"),
    );
    expect(hrefs).toEqual([
      "/match/admin",
      "/match/admin/membros",
      "/match/admin/perfis",
      "/match/admin/eventos",
      "/match/admin/notificacoes",
      "/match/admin/configuracoes",
    ]);
  });

  it("menu da conta: Minha empresa leva ao perfil; Sair desloga", async () => {
    render(<MatchSidebar />, "/match/matches");
    fireEvent.pointerDown(screen.getByRole("button", { name: "Menu da conta" }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Minha empresa/ }));
    expect(screen.getByTestId("loc")).toHaveTextContent("/match/perfil");

    fireEvent.pointerDown(screen.getByRole("button", { name: "Menu da conta" }), { button: 0, ctrlKey: false });
    fireEvent.click(await screen.findByRole("menuitem", { name: /Sair/ }));
    await vi.waitFor(() => expect(signOut).toHaveBeenCalled());
  });
});

describe("MatchBottomNav (celular)", () => {
  it.each(["/match", "/match/matches", "/match/mensagens", "/match/eventos", "/match/perfil", "/match/indicacoes"])(
    "aparece nas telas principais (%s)",
    (path) => {
      render(<MatchBottomNav />, path);
      expect(screen.getByRole("navigation", { name: "Navegação BRL Match — celular" })).toBeInTheDocument();
    },
  );

  it.each(["/match/mensagens/abc", "/match/empresa/xyz", "/match/perfil/editar", "/match/buscar", "/match/admin"])(
    "some em tela cheia e no admin (%s)",
    (path) => {
      render(<MatchBottomNav />, path);
      expect(screen.queryByRole("navigation", { name: "Navegação BRL Match — celular" })).not.toBeInTheDocument();
    },
  );

  it("abas do app: Descobrir, Matches, Conversas, Eventos e Perfil", () => {
    state.unreadDms = 2;
    state.eventosSemResposta = 3;
    render(<MatchBottomNav />, "/match/matches");
    const nav = screen.getByRole("navigation", { name: "Navegação BRL Match — celular" });
    const links = within(nav).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toEqual(["/match", "/match/matches", "/match/mensagens", "/match/eventos", "/match/perfil"]);
    ["Descobrir", "Matches", "Conversas", "Eventos", "Perfil"].forEach((label, i) => expect(links[i]).toHaveTextContent(label));
    expect(links[1]).toHaveAttribute("aria-current", "page");
    expect(within(links[2]).getByText("2")).toBeInTheDocument();
    expect(within(links[3]).getByText("3")).toBeInTheDocument();
  });
});
