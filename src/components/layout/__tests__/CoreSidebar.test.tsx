import { describe, it, expect, vi, beforeEach } from "vitest";
import { screen, within } from "@testing-library/react";
import { Routes, Route } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";
import { CoreSidebar } from "@/components/layout/CoreSidebar";
import type { Fase } from "@/lib/core-methodology";

const mocks = vi.hoisted(() => ({
  useAuthContext: vi.fn(),
  useCoreRole: vi.fn(),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => mocks.useAuthContext(),
}));
vi.mock("@/hooks/core/useCoreRole", () => ({
  useCoreRole: () => mocks.useCoreRole(),
}));
vi.mock("@/hooks/core/useCoreJourneyProgress", () => ({
  // Ciclo na Execução Guiada: fases anteriores concluídas, a Consolidação
  // ainda bloqueada.
  useCoreJourneyProgress: () => ({
    phaseStates: {
      imersao: "completed",
      diagnostico: "completed",
      priorizacao: "completed",
      arquitetura: "completed",
      execucao_guiada: "active",
      consolidacao: "locked",
    } satisfies Record<Fase, string>,
    currentFase: "execucao_guiada",
  }),
}));
vi.mock("@/hooks/core/usePerfilViews", () => ({
  usePerfilViews: () => ({ allViewed: false }),
}));
vi.mock("@/hooks/core/useCoreUnreadCompanyChats", () => ({
  useCoreUnreadCompanyChats: () => ({ data: [] }),
}));
vi.mock("@/hooks/core/useCoreNotifications", () => ({
  useCoreNotifications: () => ({ unreadCount: 0 }),
}));
vi.mock("@/hooks/core/useEngagements", () => ({
  useEngagement: () => ({ data: { company_name: "Acme" } }),
}));
vi.mock("@/components/core/CoreCommandPalette", () => ({
  useCoreCommand: () => ({ openCommand: vi.fn() }),
}));
vi.mock("@/lib/safeSignOut", () => ({ safeSignOut: vi.fn() }));

const EID = "eng-1";
const BASE = `/core/engagements/${EID}`;

/** Staff dentro da Visão do Cliente — a única barra que ainda é esta. */
function setStaff() {
  mocks.useAuthContext.mockReturnValue({
    profile: { full_name: "Consultora BRL", email: "consultora@brl.com" },
    isStaff: true,
    isCS: false,
    role: "consultant",
  });
  mocks.useCoreRole.mockReturnValue({
    role: "staff",
    isLeader: false,
    isOwner: false,
    ownedEngagementId: null,
    leaderEngagementIds: [],
    pilaresResponsaveis: [],
  });
}

function renderAt(path: string) {
  renderWithProviders(
    <Routes>
      <Route path="/core/engagements/:engagementId/*" element={<CoreSidebar />} />
    </Routes>,
    { initialEntries: [path] },
  );
  return within(screen.getByRole("navigation"));
}

beforeEach(() => {
  vi.clearAllMocks();
  setStaff();
});

/**
 * Dono e líder (a visão do cliente) usam a `ClienteSidebar` — ver
 * components/core/cliente/__tests__. Esta barra é a do staff.
 */
describe("CoreSidebar — staff dentro do acompanhamento", () => {
  it("mostra Início e as seis fases da jornada, sem o Mapa do CORE", () => {
    const nav = renderAt(BASE);
    expect(nav.getByRole("link", { name: /Início/ })).toHaveAttribute("href", BASE);
    expect(nav.queryByRole("link", { name: /Mapa do CORE/ })).not.toBeInTheDocument();
    for (const fase of [/Imersão/, /Diagnóstico/, /Priorização/, /Arquitetura/, /Execução Guiada/, /Consolidação/]) {
      expect(nav.getByRole("link", { name: fase })).toBeInTheDocument();
    }
  });

  it("na Execução Guiada, abre as ferramentas como sub-linhas", () => {
    const nav = renderAt(`${BASE}/execucao`);
    for (const tool of ["Plano de Execução", "Checklists de Tarefas", "Guia de Implementação", "Controle"]) {
      expect(nav.getByRole("link", { name: tool })).toBeInTheDocument();
    }
  });

  it("na Imersão, abre as três colunas — inclusive os Documentos", () => {
    const nav = renderAt(`${BASE}/imersao?view=documents`);
    for (const aba of ["Sua entrevista", "Líderes", "Documentos"]) {
      expect(nav.getByRole("link", { name: aba })).toBeInTheDocument();
    }
  });
});
