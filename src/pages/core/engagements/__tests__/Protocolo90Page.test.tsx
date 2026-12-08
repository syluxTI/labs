import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen } from "@testing-library/react";
import { Route, Routes } from "react-router-dom";
import { renderWithProviders } from "@/test/utils";
import Protocolo90Page, { ATRASO_DO_SALVAMENTO_AUTOMATICO } from "../Protocolo90Page";
import { hojeIso, type DiaLancado } from "@/lib/core/protocolo90/modelo";

const { mutate, estado } = vi.hoisted(() => ({
  mutate: vi.fn(),
  estado: {
    config: {
      engagement_id: "eng-1",
      equipe: ["Sarah", "Ariadna"],
      coordenador: "Tauan",
      gestor: "Patricia",
      meta_dia: 10,
      rituais: [] as unknown[],
      plano_feito: [] as number[],
    },
    dias: [] as unknown[],
  },
}));

vi.mock("@/hooks/use-mobile", () => ({ useIsMobile: () => false }));
vi.mock("@/hooks/core/useEngagements", () => ({
  useEngagement: () => ({ data: { id: "eng-1", company_name: "iMOV" } }),
}));
vi.mock("@/hooks/core/useProtocolo90", () => ({
  useProtocolo90Config: () => ({ data: { config: estado.config, existe: true }, isSuccess: true, error: null, refetch: vi.fn() }),
  useProtocolo90Dias: () => ({ data: estado.dias, isSuccess: true, error: null, refetch: vi.fn() }),
  useSalvarDia: () => ({ mutate, isPending: false }),
  useSalvarProtocolo90Config: () => ({ mutate: vi.fn(), isPending: false }),
}));

function abrirLancarODia() {
  return renderWithProviders(
    <Routes>
      <Route path="/core/engagements/:engagementId/protocolo-90s" element={<Protocolo90Page />} />
    </Routes>,
    { initialEntries: ["/core/engagements/eng-1/protocolo-90s?aba=lancar"] },
  );
}

function avancar(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe("Protocolo90Page: salvamento automático no Supabase", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mutate.mockReset();
    mutate.mockImplementation((dia: DiaLancado, opts?: { onSuccess?: (d: DiaLancado) => void; onSettled?: () => void }) => {
      opts?.onSuccess?.(dia);
      opts?.onSettled?.();
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("abrir a página não grava nada: um dia sem conteúdo não vira linha no banco", () => {
    abrirLancarODia();
    expect(screen.getByRole("status")).toHaveTextContent("Salva sozinho enquanto você lança");
    avancar(ATRASO_DO_SALVAMENTO_AUTOMATICO * 3);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("mudar só a meta herdada da configuração também não grava", () => {
    abrirLancarODia();
    fireEvent.change(screen.getByRole("spinbutton", { name: "Meta de agendamentos" }), { target: { value: "12" } });
    avancar(ATRASO_DO_SALVAMENTO_AUTOMATICO * 2);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("lançar um número grava o dia no acompanhamento da empresa sem clicar em Salvar, uma vez só por pausa na digitação", () => {
    abrirLancarODia();
    const whatsapp = screen.getByLabelText("WhatsApp");
    fireEvent.change(whatsapp, { target: { value: "4" } });
    avancar(ATRASO_DO_SALVAMENTO_AUTOMATICO / 2);
    expect(mutate).not.toHaveBeenCalled();
    fireEvent.change(whatsapp, { target: { value: "45" } });
    avancar(ATRASO_DO_SALVAMENTO_AUTOMATICO);
    expect(mutate).toHaveBeenCalledTimes(1);
    const [dia] = mutate.mock.calls[0] as [DiaLancado];
    expect(dia.engagement_id).toBe("eng-1");
    expect(dia.data).toBe(hojeIso());
    expect(dia.in_wpp).toBe(45);
    expect(dia.responsavel).toBe("Tauan");
    expect(screen.getByRole("status")).toHaveTextContent(/Salvo automaticamente às \d{2}:\d{2}\./);
  });

  it("o botão Salvar o dia continua gravando na hora e cancela o salvamento agendado", () => {
    abrirLancarODia();
    fireEvent.change(screen.getByLabelText("WhatsApp"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar o dia" }));
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent(/^Dia .* salvo\.$/);
    avancar(ATRASO_DO_SALVAMENTO_AUTOMATICO * 2);
    expect(mutate).toHaveBeenCalledTimes(1);
  });

  it("se a gravação falhar, avisa e aponta para o botão", () => {
    mutate.mockImplementation((_dia: DiaLancado, opts?: { onError?: (e: Error) => void; onSettled?: () => void }) => {
      opts?.onError?.(new Error("rls"));
      opts?.onSettled?.();
    });
    abrirLancarODia();
    fireEvent.change(screen.getByLabelText("Quentes"), { target: { value: "3" } });
    avancar(ATRASO_DO_SALVAMENTO_AUTOMATICO);
    expect(mutate).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status")).toHaveTextContent("Não foi possível salvar automaticamente. Use Salvar o dia.");
  });
});
