import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { Route, Routes, useLocation } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";

// Página de instalação (/instalar, destino do QR code): só com login; o login
// volta para ela; cada aparelho vê o seu passo a passo.

const { auth, pwaState, promptInstall, tentarInstalarSozinho, signIn } = vi.hoisted(() => ({
  auth: { isAuthenticated: false, isLoading: false },
  pwaState: { installed: false, canPrompt: false, needsIosInstructions: false },
  promptInstall: vi.fn(async () => true),
  tentarInstalarSozinho: vi.fn(async () => false),
  signIn: vi.fn(async () => ({ error: null })),
}));

vi.mock("@/contexts/AuthContext", () => ({ useAuthContext: () => auth }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signInWithPassword: signIn, resetPasswordForEmail: vi.fn() } },
}));
vi.mock("@/components/natal/useNatalAtivo", () => ({ useNatalAtivo: () => false }));
vi.mock("@/components/match/branding/MatchLogo", () => ({ MatchLogo: () => <span>MATCH</span> }));
vi.mock("../../lib/pwa", () => ({
  useInstallState: () => pwaState,
  promptInstall,
  tentarInstalarSozinho,
  isStandalone: () => false,
  appInstaladoNoAparelho: async () => false,
}));

import { InstalarScreen, SoComLogin } from "../InstalarScreen";
import { LoginScreen } from "../AuthScreens";

const UA_ANDROID =
  "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const UA_IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
const UA_INSTAGRAM =
  "Mozilla/5.0 (Linux; Android 14; SM-A546E; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 359.0.0.40.94 Android";
const UA_PC =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

const uaOriginal = navigator.userAgent;
function definirUA(ua: string) {
  Object.defineProperty(navigator, "userAgent", { configurable: true, value: ua });
}

function Onde() {
  const l = useLocation();
  return <span data-testid="onde">{l.pathname + l.search}</span>;
}

function abrir(caminho: string) {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/entrar" element={<LoginScreen />} />
        <Route path="/esqueci-senha" element={<span>esqueci</span>} />
        <Route path="/descobrir" element={<span>descobrir</span>} />
        <Route path="/instalar" element={<SoComLogin><InstalarScreen /></SoComLogin>} />
      </Routes>
      <Onde />
    </>,
    { initialEntries: [caminho] },
  );
}

beforeEach(() => {
  auth.isAuthenticated = false;
  auth.isLoading = false;
  pwaState.installed = false;
  pwaState.canPrompt = false;
  promptInstall.mockClear();
  tentarInstalarSozinho.mockClear();
  signIn.mockReset();
  // Entrar deixa a pessoa logada (o AuthContext real faz isso pelo onAuthStateChange).
  signIn.mockImplementation(async () => {
    auth.isAuthenticated = true;
    return { error: null };
  });
  definirUA(UA_ANDROID);
});

afterEach(() => definirUA(uaOriginal));

describe("acesso pelo QR code", () => {
  it("sem login, vai para o login com a volta no endereço", () => {
    abrir("/instalar");
    expect(screen.getByTestId("onde")).toHaveTextContent("/entrar?voltar=%2Finstalar");
  });

  it("depois de entrar, o login leva para a instalação", async () => {
    abrir("/entrar?voltar=%2Finstalar");
    fireEvent.change(screen.getByPlaceholderText("voce@empresa.com.br"), { target: { value: "a@b.com" } });
    fireEvent.change(document.querySelector('input[type="password"]')!, { target: { value: "segredo123" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await vi.waitFor(() => expect(screen.getByTestId("onde")).toHaveTextContent(/^\/instalar$/));
  });

  it("o Esqueci minha senha leva a volta junto", () => {
    abrir("/entrar?voltar=%2Finstalar");
    expect(screen.getByRole("link", { name: "Esqueci minha senha" })).toHaveAttribute(
      "href",
      "/esqueci-senha?voltar=%2Finstalar",
    );
  });

  it("login normal (sem QR) continua indo para o Descobrir", async () => {
    abrir("/entrar");
    expect(screen.getByRole("link", { name: "Esqueci minha senha" })).toHaveAttribute("href", "/esqueci-senha");
    fireEvent.change(screen.getByPlaceholderText("voce@empresa.com.br"), { target: { value: "a@b.com" } });
    fireEvent.change(document.querySelector('input[type="password"]')!, { target: { value: "segredo123" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await vi.waitFor(() => expect(screen.getByTestId("onde")).toHaveTextContent(/^\/descobrir$/));
  });

  it("destino de fora no ?voltar= é ignorado", async () => {
    abrir("/entrar?voltar=https%3A%2F%2Fgolpe.com");
    fireEvent.change(screen.getByPlaceholderText("voce@empresa.com.br"), { target: { value: "a@b.com" } });
    fireEvent.change(document.querySelector('input[type="password"]')!, { target: { value: "segredo123" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    await vi.waitFor(() => expect(screen.getByTestId("onde")).toHaveTextContent(/^\/descobrir$/));
  });

  it("aberto dentro do Instagram: pede para abrir no Chrome antes do login", () => {
    definirUA(UA_INSTAGRAM);
    abrir("/instalar");
    expect(screen.getByTestId("onde")).toHaveTextContent(/^\/instalar$/);
    expect(screen.getByRole("link", { name: /Abrir no Chrome/ }).getAttribute("href")).toMatch(
      /^intent:\/\/localhost(:\d+)?\/m\/instalar#Intent;scheme=http;package=com\.android\.chrome;/,
    );
  });
});

describe("página de instalação (logado)", () => {
  beforeEach(() => {
    auth.isAuthenticated = true;
  });

  it("Android: botão Instalar abre o diálogo do navegador", async () => {
    pwaState.canPrompt = true;
    abrir("/instalar");
    fireEvent.click(screen.getByRole("button", { name: /Instalar o BRL Match/ }));
    await vi.waitFor(() => expect(promptInstall).toHaveBeenCalled());
  });

  it("Android: tenta abrir o diálogo sozinho assim que o navegador oferece", () => {
    pwaState.canPrompt = true;
    abrir("/instalar");
    expect(tentarInstalarSozinho).toHaveBeenCalledTimes(1);
  });

  it("Android sem oferta do navegador: o botão abre o passo a passo do menu", () => {
    abrir("/instalar");
    expect(tentarInstalarSozinho).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Instalar o BRL Match/ }));
    expect(screen.getByText(/O botão não funcionou\? Instale pelo menu do navegador/)).toBeInTheDocument();
    expect(screen.getByText(/no canto de cima, à direita/)).toBeInTheDocument();
  });

  it("iPhone: passo a passo do Compartilhar, sem botão de instalar", () => {
    definirUA(UA_IPHONE);
    abrir("/instalar");
    expect(screen.queryByRole("button", { name: /Instalar o BRL Match/ })).not.toBeInTheDocument();
    expect(screen.getByText("Adicionar à Tela de Início")).toBeInTheDocument();
    expect(screen.getByText(/a Apple não permite um botão de instalar/)).toBeInTheDocument();
    expect(tentarInstalarSozinho).not.toHaveBeenCalled();
  });

  it("computador: manda abrir no celular, com o link para copiar", () => {
    definirUA(UA_PC);
    abrir("/instalar");
    expect(screen.getByText("Abra este link no celular")).toBeInTheDocument();
    expect(screen.getByText(/\/m\/instalar$/)).toBeInTheDocument();
  });

  it("dá para seguir no navegador sem instalar", () => {
    abrir("/instalar");
    expect(screen.getByRole("link", { name: "Continuar no navegador" })).toHaveAttribute("href", "/descobrir");
  });
});
