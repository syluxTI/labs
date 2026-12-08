import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";
import PriorizacaoPage from "@/pages/core/engagements/fase3/PriorizacaoPage";
import type { MatrizDecisaoRow } from "@/hooks/core/useMatrizDecisao";

/* ─── Mocks ───────────────────────────────────────────────────────────
   A página é uma casca de wiring: busca, normaliza e decide se a prévia
   com dados de exemplo pode aparecer. Mockamos os hooks upstream e
   testamos só essas três decisões — o layout tem teste próprio em
   `PriorizacaoView.test.tsx`. */

const state = {
  isStaff: false,
  publishedAt: null as string | null,
  matriz: null as MatrizDecisaoRow | null,
  pilarPrincipal: null as string | null,
};

/** Registra com que cycleId cada hook foi chamado (trava do fetch-gating). */
const calls = { matriz: [] as (string | undefined)[] };

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ isStaff: state.isStaff, isCS: false }),
}));

vi.mock("@/hooks/core/useCycles", () => ({
  useActiveCycle: () => ({
    data: {
      id: "cycle-1",
      cycle_number: 1,
      pilar_principal: state.pilarPrincipal,
      pilar_secundario: null,
      priorizacao_published_at: state.publishedAt,
      ciclo_maturidade: null,
    },
    isLoading: false,
  }),
  useSetCyclePilares: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSetPriorizacaoPublished: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/core/useEngagements", () => ({
  useEngagement: () => ({ data: { company_name: "Empresa Teste" } }),
}));

vi.mock("@/hooks/core/useMatrizDecisao", () => ({
  useMatrizDecisao: (cycleId: string | undefined) => {
    calls.matriz.push(cycleId);
    return { data: cycleId ? state.matriz : null };
  },
  useSubcriterioScores: () => ({ data: [] }),
  useComputeMatriz: () => ({ mutate: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/core/useArtifacts", () => ({
  useArtifactByType: () => ({ data: null }),
  useUpsertArtifact: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSignArtifact: () => ({ mutateAsync: vi.fn(), isPending: false }),
}));

vi.mock("@/hooks/core/useParticipants", () => ({
  useParticipants: () => ({ data: [] }),
}));

function renderPage(search = "") {
  return renderWithProviders(
    <Routes>
      <Route
        path="/core/engagements/:engagementId/priorizacao"
        element={<PriorizacaoPage />}
      />
    </Routes>,
    { initialEntries: [`/core/engagements/e1/priorizacao${search}`] },
  );
}

const matrizFixture = (): MatrizDecisaoRow =>
  ({
    cycle_id: "cycle-1",
    pilar_scores: {},
    indice_core: 2.4,
    indice_classificacao: "instavel",
    financeiro_score: 2,
    filtro_financeiro_by_pilar: {
      gestao: true,
      pessoas: true,
      operacao: true,
      receita: true,
    },
    impacto_by_pilar: {
      operacao: { total: 17, components: {} },
      gestao: { total: 15, components: {} },
      pessoas: { total: 11, components: {} },
      receita: { total: 9, components: {} },
    },
    viabilidade: {
      total: 16,
      classification: "viavel",
      components: { clareza: 3, acesso: 4, decisao: 3, execucao: 3, aderencia: 3 },
    },
    sustentacao: {
      total: 46,
      classification: "funcional",
      centralizacao: 19,
      responsabilidade: 15,
      capacidade_crescimento: 12,
    },
    travado: false,
    corte: "2pilares-4krs",
    pilar_principal: "operacao",
    pilar_secundario: "gestao",
    desempate_por_efeito_dominio: false,
    warnings: [],
    computed_at: "2026-07-20T10:00:00.000Z",
    computed_by_model: "claude-opus-5",
  }) as MatrizDecisaoRow;

beforeEach(() => {
  state.isStaff = false;
  state.publishedAt = null;
  state.matriz = null;
  state.pilarPrincipal = null;
  calls.matriz = [];
});

describe("PriorizacaoPage", () => {
  it("shows the em-revisão state when the cycle has nothing to show", () => {
    renderPage();

    expect(screen.getByText("Em revisão")).toBeInTheDocument();
    expect(screen.getByText(/finalizando o Mapa de Decisão/i)).toBeInTheDocument();
  });

  it("renders the real matriz, published or not", () => {
    state.pilarPrincipal = "operacao";
    state.matriz = matrizFixture();

    renderPage();

    expect(screen.getByText("16")).toBeInTheDocument();
    expect(screen.getByText("46")).toBeInTheDocument();
    expect(
      screen.queryByText("Prévia com dados de exemplo"),
    ).not.toBeInTheDocument();
    expect(calls.matriz).toContain("cycle-1");
  });

  it("never shows fabricated numbers to a client with no computed matriz", () => {
    state.isStaff = false;

    renderPage();

    expect(
      screen.queryByText("Prévia com dados de exemplo"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("16")).not.toBeInTheDocument();
    expect(screen.queryByText("46")).not.toBeInTheDocument();
  });

  it("shows the labelled demo preview to staff", () => {
    state.isStaff = true;

    renderPage();

    expect(screen.getByText("Prévia com dados de exemplo")).toBeInTheDocument();
    expect(screen.getByText("16")).toBeInTheDocument();
  });

  it("opens the demo preview for anyone with ?demo=1", () => {
    state.isStaff = false;

    renderPage("?demo=1");

    expect(screen.getByText("Prévia com dados de exemplo")).toBeInTheDocument();
  });

  /* ── Card "Priorização CORE" ────────────────────────────────────────
     Ele saiu da aba Diagnóstico do console e passou a viver aqui, colado à
     decisão que embasa. Os três casos abaixo prendem o que a mudança
     promete: que ele aparece, que NÃO duplica os blocos que ele já imprime
     por dentro (§A6/§A7/Síntese), e que o modo demo continua intacto. */

  /* O card se chama "Priorização CORE" na tela — o título foi renomeado em
     MatrizDiagnosticoPanel no mesmo PR que trouxe o card para cá. Os nomes dos
     testes falam "Diagnóstico CORE" porque descrevem a PROCEDÊNCIA (ele saiu
     da aba Diagnóstico do console), não o rótulo. */
  it("traz o card Diagnóstico CORE, que saiu da aba Diagnóstico", () => {
    state.pilarPrincipal = "operacao";
    state.matriz = matrizFixture();

    renderPage();

    expect(screen.getByText("Priorização CORE")).toBeInTheDocument();
  });

  it("não duplica viabilidade e sustentação — o card substitui os blocos soltos", () => {
    state.pilarPrincipal = "operacao";
    state.matriz = matrizFixture();

    renderPage();

    // O painel já imprime §A6 (16) e §A7 (46). Com os ScoreCards soltos
    // acima, cada número saía duas vezes na mesma tela.
    expect(screen.getAllByText("16")).toHaveLength(1);
    expect(screen.getAllByText("46")).toHaveLength(1);
  });

  it("não mostra o card no modo demo — matriz real não se mistura com número inventado", () => {
    state.isStaff = false;
    state.matriz = matrizFixture();

    renderPage("?demo=1");

    expect(screen.getByText("Prévia com dados de exemplo")).toBeInTheDocument();
    expect(screen.queryByText("Priorização CORE")).not.toBeInTheDocument();
  });

  /* Matriz parcial: o pipeline já pontuou os subcritérios e fechou o Índice
     CORE, mas §A6/§A7, o mapa de decisão e a árvore ainda não existem. Antes
     da mudança esse estado era visível na aba Diagnóstico do console; a tela
     de Priorização caía em "Em revisão" e engolia o card. */
  it("mostra o card quando só há matriz parcial, em vez de cair em Em revisão", () => {
    state.matriz = {
      ...matrizFixture(),
      viabilidade: null,
      sustentacao: null,
      pilar_principal: null,
      pilar_secundario: null,
    };

    renderPage();

    expect(screen.queryByText("Em revisão")).not.toBeInTheDocument();
    expect(screen.getByText("Priorização CORE")).toBeInTheDocument();
  });

  /* Pilar assinado à mão, matriz nunca calculada — estado que o próprio
     `resolvePriorizacaoView` documenta como esperado. O estado vazio do painel
     manda "usar o Checklist de Maturidade abaixo", que não existe nesta tela,
     e engoliria a Síntese (que vem do artefato, não da matriz). Então o card
     simplesmente não monta. */
  it("não monta o card sem matriz — o vazio dele aponta pra um checklist que não existe aqui", () => {
    state.pilarPrincipal = "operacao";
    state.matriz = null;

    renderPage();

    expect(screen.queryByText(/Checklist de Maturidade/i)).not.toBeInTheDocument();
    expect(screen.queryByText("Priorização CORE")).not.toBeInTheDocument();
    // Sem matriz, sem árvore e sem síntese não sobra nada exibível (os
    // pilares definidos saíram da tela) — cai no "em revisão", não numa
    // página em branco.
    expect(screen.getByText(/finalizando o Mapa de Decisão/i)).toBeInTheDocument();
  });
});
