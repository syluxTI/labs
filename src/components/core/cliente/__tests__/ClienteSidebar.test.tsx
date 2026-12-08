import { beforeEach, describe, expect, it, vi } from "vitest";
import { useState } from "react";
import { fireEvent, screen, within } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";
import { ClienteSidebar } from "../ClienteSidebar";
import { TemaDoClienteContext } from "@/hooks/core/useTemaDoCliente";
import type { TemaDoCliente } from "@/lib/core/tema-do-cliente";
import type { Fase } from "@/lib/core-methodology";

const mocks = vi.hoisted(() => ({
  fase: "execucao_guiada" as Fase,
  papel: "dono" as "dono" | "lider",
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({
    profile: { full_name: "Karine Farias", email: "karine@acme.com" },
  }),
}));
vi.mock("@/hooks/core/useCoreRole", () => ({
  useCoreRole: () =>
    mocks.papel === "dono"
      ? {
          isOwner: true,
          isLeader: false,
          ownedEngagementId: "eng-1",
          leaderEngagementIds: [],
          pilaresResponsaveis: [],
        }
      : {
          isOwner: false,
          isLeader: true,
          ownedEngagementId: null,
          leaderEngagementIds: ["eng-1"],
          pilaresResponsaveis: ["pessoas"],
        },
}));
vi.mock("@/hooks/core/useCoreJourneyProgress", async () => {
  const { estadosDasFases } = await vi.importActual<
    typeof import("@/lib/core/journey")
  >("@/lib/core/journey");
  return {
    useCoreJourneyProgress: () => ({
      phaseStates: estadosDasFases(mocks.fase),
      currentFase: mocks.fase,
    }),
  };
});
vi.mock("@/hooks/core/useEngagements", () => ({
  useEngagement: () => ({ data: { company_name: "Inovar estética" } }),
}));
vi.mock("@/hooks/core/useCycles", () => ({
  useActiveCycle: () => ({ data: { cycle_number: 1 } }),
}));
vi.mock("@/lib/safeSignOut", () => ({ safeSignOut: vi.fn() }));

const BASE = "/core/engagements/eng-1";

function ComTema({ inicial }: { inicial: TemaDoCliente }) {
  const [tema, setTema] = useState<TemaDoCliente>(inicial);
  return (
    <TemaDoClienteContext.Provider value={{ tema, setTema }}>
      <output data-testid="tema">{tema}</output>
      <Routes>
        <Route path="/core/engagements/:engagementId/*" element={<ClienteSidebar />} />
      </Routes>
    </TemaDoClienteContext.Provider>
  );
}

function montar(caminho = BASE, inicial: TemaDoCliente = "claro") {
  renderWithProviders(<ComTema inicial={inicial} />, { initialEntries: [caminho] });
  return within(screen.getByRole("navigation", { name: "Navegação do cliente" }));
}

beforeEach(() => {
  mocks.fase = "execucao_guiada";
  mocks.papel = "dono";
});

describe("ClienteSidebar — as duas portas do cliente", () => {
  it("mostra só o Mapa do CORE e o Plano de execução", () => {
    const nav = montar();
    expect(nav.getAllByRole("link")).toHaveLength(2);
    expect(nav.getByRole("link", { name: "Mapa do CORE" })).toHaveAttribute("href", BASE);
    expect(nav.getByRole("link", { name: "Plano de execução" })).toHaveAttribute(
      "href",
      `${BASE}/kanban`,
    );
  });

  it("o Plano leva um ✓ — não o número da fase", () => {
    const plano = montar().getByRole("link", { name: "Plano de execução" });
    expect(within(plano).queryByText("5")).toBeNull();
    expect(plano.querySelector('svg[class*="check"]')).not.toBeNull();
  });

  it("não oferece as fases conduzidas pelo time BRL", () => {
    const nav = montar();
    for (const fora of [/Imersão/, /Diagnóstico/, /Priorização/, /Arquitetura/, /Consolidação/, /Início/]) {
      expect(nav.queryByText(fora)).toBeNull();
    }
  });

  it("marca a página atual", () => {
    const nav = montar(`${BASE}/kanban`);
    expect(nav.getByRole("link", { name: "Plano de execução" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(nav.getByRole("link", { name: "Mapa do CORE" })).not.toHaveAttribute(
      "aria-current",
    );
  });

  it("antes da Execução, o Plano fica com cadeado e não navega", () => {
    mocks.fase = "arquitetura";
    const nav = montar();
    expect(nav.getAllByRole("link")).toHaveLength(1);
    const plano = nav.getByRole("button", { name: /Plano de execução/ });
    expect(plano).toHaveAttribute("aria-disabled", "true");
  });

  it("mostra a empresa e em que fase o ciclo está", () => {
    montar();
    expect(screen.getByText("Inovar estética")).toBeInTheDocument();
    expect(screen.getByText(/Fase 5 de 6/)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Progresso da jornada" })).toBeInTheDocument();
  });
});

describe("ClienteSidebar — o líder", () => {
  it("tem só as duas portas: o Mapa do CORE e o Plano de execução", () => {
    mocks.papel = "lider";
    const nav = montar();
    expect(nav.getAllByRole("link")).toHaveLength(2);
    expect(nav.getByRole("link", { name: "Mapa do CORE" })).toHaveAttribute("href", BASE);
    expect(nav.getByRole("link", { name: "Plano de execução" })).toHaveAttribute(
      "href",
      `${BASE}/kanban`,
    );
    for (const fora of [
      /Execução Guiada/,
      /Checklists/,
      /Guia de implementação/,
      /Controle/,
      /Documentos/,
    ]) {
      expect(nav.queryByText(fora)).toBeNull();
    }
  });

  it("diz quais pilares ele lidera", () => {
    mocks.papel = "lider";
    montar();
    expect(screen.getByText("Você lidera · Pessoas")).toBeInTheDocument();
  });

  it("antes da Execução, o Plano fica com cadeado e só o Mapa abre", () => {
    mocks.papel = "lider";
    mocks.fase = "arquitetura";
    const nav = montar();
    expect(nav.getAllByRole("link").map((l) => l.textContent)).toEqual([
      "Mapa do CORE",
    ]);
    expect(nav.getByRole("button", { name: /Plano de execução/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });
});

describe("ClienteSidebar — Protocolo 90s", () => {
  it("o botão fica fora da navegação, acima da Aparência, e leva à página do protocolo", () => {
    montar();
    const botao = screen.getByRole("link", { name: "Protocolo 90s" });
    expect(botao).toHaveAttribute("href", `${BASE}/protocolo-90s`);
    expect(within(screen.getByRole("navigation", { name: "Navegação do cliente" })).queryByRole("link", { name: "Protocolo 90s" })).toBeNull();
    const aparencia = screen.getByText("Aparência");
    expect(botao.compareDocumentPosition(aparencia) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("marca a página atual quando o protocolo está aberto", () => {
    montar(`${BASE}/protocolo-90s?aba=resultados`);
    expect(screen.getByRole("link", { name: "Protocolo 90s" })).toHaveAttribute("aria-current", "page");
  });
});

describe("ClienteSidebar — tema claro/escuro", () => {
  it("o seletor mostra a escolha atual e troca de tema", () => {
    montar(BASE, "claro");
    const grupo = screen.getByRole("radiogroup", { name: "Aparência" });
    const claro = within(grupo).getByRole("radio", { name: "Claro" });
    const escuro = within(grupo).getByRole("radio", { name: "Escuro" });
    expect(claro).toHaveAttribute("aria-checked", "true");
    expect(escuro).toHaveAttribute("aria-checked", "false");

    fireEvent.click(escuro);
    expect(screen.getByTestId("tema")).toHaveTextContent("escuro");
    expect(escuro).toHaveAttribute("aria-checked", "true");
  });

  it("as setas do teclado também trocam", () => {
    montar(BASE, "escuro");
    fireEvent.keyDown(screen.getByRole("radio", { name: "Escuro" }), { key: "ArrowLeft" });
    expect(screen.getByTestId("tema")).toHaveTextContent("claro");
  });
});
