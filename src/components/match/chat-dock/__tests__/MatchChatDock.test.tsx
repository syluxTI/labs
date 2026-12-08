import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";
import { useMatchNav } from "@/match-app/lib/nav";

// Chat em mini janelas do Match web (computador), como LinkedIn/Facebook.

const { state } = vi.hoisted(() => ({ state: { isMobile: false, locked: false, unread: 3 } }));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => state.isMobile }));
vi.mock("@/hooks/match/useMatchSectionsLock", () => ({ useMatchSectionsLock: () => ({ locked: state.locked }) }));
vi.mock("@/hooks/match/useMatchDm", () => ({
  useUnreadDmTotal: () => state.unread,
  useMatchDmThreads: () => ({
    data: [
      { id: "t1", partner_name: "Acme", partner_avatar: null, unread_count: 2 },
      { id: "t2", partner_name: "Beta", partner_avatar: null, unread_count: 0 },
    ],
  }),
}));
// As telas de verdade têm seus próprios testes; aqui importa a ligação com o dock.
vi.mock("@/match-app/screens/ConversationsScreen", () => ({
  ConversationsScreen: ({ onOpenThread }: { onOpenThread?: (id: string) => void }) => (
    <div>
      <button type="button" onClick={() => onOpenThread?.("t1")}>abrir Acme</button>
      <button type="button" onClick={() => onOpenThread?.("t2")}>abrir Beta</button>
    </div>
  ),
}));
vi.mock("@/match-app/screens/ChatScreen", () => ({
  ChatScreen: ({ threadId, onMinimize, onClose }: { threadId: string; onMinimize: () => void; onClose: () => void }) => (
    <div>
      <p>chat {threadId}</p>
      <button type="button" onClick={onMinimize}>Minimizar</button>
      <button type="button" onClick={onClose}>Fechar conversa</button>
    </div>
  ),
}));
vi.mock("@/match-app/components/ui", () => ({ CompanyAvatar: () => <span /> }));

import { ChatDockProvider, dockCapacity, withOpenedWindow } from "../ChatDockProvider";
import { MatchChatDock, MatchWebNavProvider } from "../MatchChatDock";

function OpenThreadProbe() {
  const { openThread } = useMatchNav();
  return <span data-testid="open-thread">{openThread ? "janela" : "navega"}</span>;
}

function render(path = "/match") {
  return renderWithProviders(
    <ChatDockProvider>
      <MatchWebNavProvider>
        <Routes>
          <Route
            path="*"
            element={
              <>
                <OpenThreadProbe />
                <MatchChatDock />
              </>
            }
          />
        </Routes>
      </MatchWebNavProvider>
    </ChatDockProvider>,
    { initialEntries: [path] },
  );
}

beforeEach(() => {
  state.isMobile = false;
  state.locked = false;
  state.unread = 3;
  window.localStorage.clear();
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1600 });
});

describe("regras das janelas", () => {
  it("quantas conversas cabem lado a lado (1 a 3)", () => {
    expect(dockCapacity(900)).toBe(1);
    expect(dockCapacity(1366)).toBe(2);
    expect(dockCapacity(1920)).toBe(3);
  });

  it("abrir traz para a frente e expande; a mais antiga sai quando não cabe", () => {
    let w = withOpenedWindow([], "a", 2);
    w = withOpenedWindow(w, "b", 2);
    expect(w.map((x) => x.threadId)).toEqual(["b", "a"]);
    w = [{ threadId: "b", minimized: false }, { threadId: "a", minimized: true }];
    expect(withOpenedWindow(w, "a", 2)).toEqual([
      { threadId: "a", minimized: false },
      { threadId: "b", minimized: false },
    ]);
    expect(withOpenedWindow(w, "c", 2).map((x) => x.threadId)).toEqual(["c", "b"]);
  });
});

describe("MatchChatDock", () => {
  it("botão flutuante com as não lidas abre a lista, e a lista abre a conversa numa janela", () => {
    render();
    expect(screen.getByLabelText("3 mensagens não lidas")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Abrir mensagens" }));
    fireEvent.click(screen.getByRole("button", { name: "abrir Acme" }));
    expect(screen.getByText("chat t1")).toBeInTheDocument();
    expect(screen.getByLabelText("Conversa com Acme")).toBeInTheDocument();
  });

  it("minimizar vira barrinha (com as não lidas da conversa) e fechar remove", () => {
    render();
    fireEvent.click(screen.getByRole("button", { name: "Abrir mensagens" }));
    fireEvent.click(screen.getByRole("button", { name: "abrir Acme" }));
    fireEvent.click(screen.getByRole("button", { name: "Minimizar" }));
    expect(screen.queryByText("chat t1")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Conversa com Acme (minimizada)")).toBeInTheDocument();
    expect(screen.getByLabelText("2 mensagens não lidas")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Abrir conversa com Acme" }));
    expect(screen.getByText("chat t1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Fechar conversa" }));
    expect(screen.queryByLabelText(/Conversa com Acme/)).not.toBeInTheDocument();
  });

  it("guarda as janelas abertas para quando a página recarregar", () => {
    render();
    fireEvent.click(screen.getByRole("button", { name: "Abrir mensagens" }));
    fireEvent.click(screen.getByRole("button", { name: "abrir Beta" }));
    expect(JSON.parse(window.localStorage.getItem("brl.matchWeb.chatDock") ?? "{}")).toEqual({
      windows: [{ threadId: "t2", minimized: false }],
    });
  });

  it("no computador, abrir conversa (Conversar, novo match) usa a janela", () => {
    render("/match/empresa/x");
    expect(screen.getByTestId("open-thread")).toHaveTextContent("janela");
  });

  it.each([
    ["no celular", () => (state.isMobile = true), "/match"],
    ["na página de Conversas", () => {}, "/match/mensagens/t1"],
    ["no cadastro guiado", () => {}, "/match/bem-vindo"],
    ["com as seções sociais travadas", () => (state.locked = true), "/match"],
  ])("%s não há dock e abrir conversa navega", (_, setup, path) => {
    setup();
    render(path);
    expect(screen.queryByRole("button", { name: "Abrir mensagens" })).not.toBeInTheDocument();
    expect(screen.getByTestId("open-thread")).toHaveTextContent("navega");
  });
});
