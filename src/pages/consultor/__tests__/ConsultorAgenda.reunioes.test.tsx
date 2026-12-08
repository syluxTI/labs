import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

/**
 * Agenda do Vanguard: CS, consultor e admin marcam (Nova reunião), reagendam
 * e cancelam reuniões em nome do cliente. Cancelar pede confirmação antes.
 */

const { papel, cancelar } = vi.hoisted(() => ({
  papel: { isCS: false, isConsultant: false, isAdmin: false },
  cancelar: vi.fn(),
}));

const SESSAO = {
  id: "s1",
  company_id: "c1",
  consultant_id: "u-consultor",
  session_date: "2030-01-15",
  start_time: "14:00:00",
  end_time: "15:00:00",
  session_type: "devolutiva",
  status: "scheduled",
  meeting_url: null,
  notes: null,
  company: { name: "Clínica Sorriso LTDA", trading_name: "Clínica Sorriso", cnpj: null },
  consultant: { full_name: "Anderson Castro", avatar_url: null },
};

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ ...papel, user: { id: "u-consultor" } }),
}));

vi.mock("@/integrations/supabase/client", () => {
  const q: Record<string, unknown> = {};
  for (const m of ["select", "order", "eq", "in", "gte", "lte"]) q[m] = () => q;
  q.then = (res: (v: unknown) => unknown) => Promise.resolve({ data: [SESSAO], error: null }).then(res);
  return { supabase: { from: () => q } };
});

vi.mock("@/hooks/useConsultorData", () => ({ useConsultorData: () => ({ sessions: [], isLoading: false }) }));
vi.mock("@/hooks/useConsultoriaGestores", () => ({ useAbrirAgendaComoGestor: () => undefined }));
vi.mock("@/hooks/useConsultantBlocks", () => ({
  useConsultantBlocksRange: () => ({ data: [] }),
  useDeleteConsultantBlock: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/hooks/useCsCronograma", () => ({ useConsultantTeamEventsInMonth: () => ({ data: [] }) }));
vi.mock("@/hooks/core/useCoreAgenda", () => ({ useCsGoogleCalendarEvents: () => ({ data: [] }) }));
vi.mock("@/hooks/useConsultantHolidayOverrides", () => ({
  useConsultantHolidayOverridesRange: () => ({ data: [] }),
  useCreateHolidayOverride: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteHolidayOverride: () => ({ mutate: vi.fn(), isPending: false }),
}));
vi.mock("@/components/agenda/BlockTimeDialog", () => ({ BlockTimeDialog: () => null }));
vi.mock("@/components/agenda/ScheduleMeetingDialog", () => ({
  ScheduleMeetingDialog: ({ open }: { open: boolean }) => (open ? <div role="dialog" aria-label="Nova reunião" /> : null),
}));
vi.mock("@/hooks/useCancelarReuniaoVanguard", () => ({
  useCancelarReuniaoVanguard: () => ({ mutate: cancelar, isPending: false }),
}));

const { default: ConsultorAgenda } = await import("../ConsultorAgenda");

async function cartaoDaReuniao() {
  const nome = await screen.findByText("Clínica Sorriso");
  return nome.closest("div.rounded-lg") as HTMLElement;
}

beforeEach(() => {
  papel.isCS = false;
  papel.isConsultant = false;
  papel.isAdmin = false;
  cancelar.mockReset();
});

describe("Agenda do Vanguard — quem gerencia reuniões", () => {
  it.each([
    ["consultor", "isConsultant"],
    ["CS", "isCS"],
    ["admin", "isAdmin"],
  ] as const)("%s marca, reagenda e cancela", async (_nome, flag) => {
    papel[flag] = true;
    renderWithProviders(<ConsultorAgenda />);
    const cartao = await cartaoDaReuniao();
    expect(within(cartao).getByRole("button", { name: /Reagendar/ })).toBeInTheDocument();
    expect(within(cartao).getByRole("button", { name: /Cancelar/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Nova reunião/ }));
    expect(screen.getByRole("dialog", { name: "Nova reunião" })).toBeInTheDocument();
  });

  it("sem papel de equipe que agenda, não aparece nenhuma das ações", async () => {
    renderWithProviders(<ConsultorAgenda />);
    const cartao = await cartaoDaReuniao();
    expect(within(cartao).queryByRole("button", { name: /Reagendar/ })).toBeNull();
    expect(within(cartao).queryByRole("button", { name: /Cancelar/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /Nova reunião/ })).toBeNull();
  });
});

describe("Agenda do Vanguard — cancelar reunião", () => {
  it("pede confirmação com a reunião e só então cancela", async () => {
    papel.isConsultant = true;
    renderWithProviders(<ConsultorAgenda />);
    const cartao = await cartaoDaReuniao();
    fireEvent.click(within(cartao).getByRole("button", { name: /Cancelar/ }));

    const confirmacao = screen.getByRole("alertdialog");
    expect(within(confirmacao).getByText(/Devolutiva de/)).toHaveTextContent(
      "Devolutiva de Clínica Sorriso em 15/01/2030 às 14:00.",
    );
    expect(cancelar).not.toHaveBeenCalled();

    fireEvent.click(within(confirmacao).getByRole("button", { name: "Cancelar reunião" }));
    expect(cancelar).toHaveBeenCalledWith("s1", expect.objectContaining({ onSuccess: expect.any(Function) }));
  });

  it("voltar fecha sem cancelar", async () => {
    papel.isCS = true;
    renderWithProviders(<ConsultorAgenda />);
    const cartao = await cartaoDaReuniao();
    fireEvent.click(within(cartao).getByRole("button", { name: /Cancelar/ }));
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Voltar" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(cancelar).not.toHaveBeenCalled();
  });
});
