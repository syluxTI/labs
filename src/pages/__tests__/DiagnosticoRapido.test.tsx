import { describe, expect, it, vi, beforeEach } from "vitest";
import { act, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import DiagnosticoRapido from "@/pages/DiagnosticoRapido";

// Estado compartilhado entre os mocks (vi.mock é içado para o topo do arquivo).
const store = vi.hoisted(() => ({
  faseInicial: "questions" as string,
  setPhase: null as null | ((p: string) => void),
  // Atualizado pelo Probe a cada render — é a "URL" que o fbq leria.
  url: "",
  pageViews: [] as string[],
}));

// Hook com estado REAL (useState): se trocar a URL remontasse a página, a fase
// voltaria para `faseInicial` — é assim que o teste pega um remount.
vi.mock("@/hooks/useMiniQuiz", async () => {
  const React = await import("react");
  return {
    useMiniQuiz: () => {
      const [phase, setPhase] = React.useState(store.faseInicial);
      store.setPhase = setPhase;
      return {
        phase,
        pillarIndex: 0,
        questionIndex: 0,
        currentPilar: null,
        answers: {},
        analise: phase === "results" ? {} : null,
        lead: null,
        answeredCount: 0,
        pillarProgress: 0,
        handleLeadSubmit: vi.fn(),
        handleContinueFromHowItWorks: vi.fn(),
        updateLead: vi.fn(),
        handleStartPillar: vi.fn(),
        handleAnswer: vi.fn(),
        handleNext: vi.fn(),
        handleContinueAfterPillar: vi.fn(),
        handleRestart: vi.fn(),
      };
    },
  };
});

vi.mock("@/lib/meta-pixel", () => ({
  MAPA_ACELERACAO_PIXEL_ID: "pixel-teste",
  trackMetaPageView: () => store.pageViews.push(store.url),
}));

vi.mock("@/components/mini-quiz/MiniDevolutiva", () => ({
  MiniDevolutiva: () => <div>tela de resultado</div>,
}));
vi.mock("@/components/mini-quiz/LeadForm", () => ({ LeadForm: () => <div>formulário</div> }));
vi.mock("@/components/mini-quiz/MiniQuizHowItWorks", () => ({ MiniQuizHowItWorks: () => null }));
vi.mock("@/components/mini-quiz/MiniQuizQuestion", () => ({ MiniQuizQuestion: () => null }));
vi.mock("@/components/mini-quiz/MiniQuizPillarIntro", () => ({ MiniQuizPillarIntro: () => null }));
vi.mock("@/components/mini-quiz/MiniQuizPillarComplete", () => ({ MiniQuizPillarComplete: () => null }));

function Probe() {
  const loc = useLocation();
  store.url = loc.pathname + loc.search;
  return null;
}

// Mesma configuração de rotas do App.tsx: /resultado como rota-filha.
function renderEm(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Probe />
      <Routes>
        <Route path="/mapa-aceleracao-de-receita" element={<DiagnosticoRapido />}>
          <Route path="resultado" element={null} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("DiagnosticoRapido — URL de resultado e pixel", () => {
  beforeEach(() => {
    store.faseInicial = "questions";
    store.setPhase = null;
    store.url = "";
    store.pageViews = [];
  });

  it("na entrada dispara um PageView na URL do quiz", () => {
    renderEm("/mapa-aceleracao-de-receita?utm_source=ig");
    expect(store.url).toBe("/mapa-aceleracao-de-receita?utm_source=ig");
    expect(store.pageViews).toEqual(["/mapa-aceleracao-de-receita?utm_source=ig"]);
  });

  it("ao concluir troca para /resultado sem remontar e dispara o PageView já na URL nova", () => {
    renderEm("/mapa-aceleracao-de-receita?utm_source=ig");

    act(() => store.setPhase!("results"));

    // URL nova, com os UTMs preservados.
    expect(store.url).toBe("/mapa-aceleracao-de-receita/resultado?utm_source=ig");
    // Página não remontou: a fase continua "results" e o resultado aparece.
    expect(screen.getByText("tela de resultado")).toBeInTheDocument();
    // Um PageView por URL, o segundo já com a URL do resultado.
    expect(store.pageViews).toEqual([
      "/mapa-aceleracao-de-receita?utm_source=ig",
      "/mapa-aceleracao-de-receita/resultado?utm_source=ig",
    ]);
  });

  it("abrir /resultado sem ter respondido volta ao início sem contar PageView no /resultado", () => {
    renderEm("/mapa-aceleracao-de-receita/resultado");

    expect(store.url).toBe("/mapa-aceleracao-de-receita");
    expect(store.pageViews).toEqual(["/mapa-aceleracao-de-receita"]);
  });

  it("recomeçar a partir do resultado volta para a URL de entrada", () => {
    renderEm("/mapa-aceleracao-de-receita");
    act(() => store.setPhase!("results"));
    act(() => store.setPhase!("lead-form"));

    expect(store.url).toBe("/mapa-aceleracao-de-receita");
    expect(screen.getByText("formulário")).toBeInTheDocument();
    expect(store.pageViews).toEqual([
      "/mapa-aceleracao-de-receita",
      "/mapa-aceleracao-de-receita/resultado",
      "/mapa-aceleracao-de-receita",
    ]);
  });
});
