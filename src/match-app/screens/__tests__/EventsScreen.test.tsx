import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";

// Aba Eventos (PWA e web): próximos com Confirmar/Recusar, anteriores só com a
// resposta dada; respostas fecham quando o evento começa.

const { state, mutate } = vi.hoisted(() => ({
  state: { data: undefined as unknown, isLoading: false, isError: false },
  mutate: vi.fn(),
}));

vi.mock("@/hooks/match/useMatchEvents", () => ({
  useMatchEventos: () => ({
    data: state.data,
    isLoading: state.isLoading,
    isError: state.isError,
    refetch: vi.fn(),
  }),
  useResponderEvento: () => ({ mutate, isPending: false, variables: undefined }),
}));

import { EventsScreen } from "../EventsScreen";

const H = 3_600_000;
const em = (ms: number) => new Date(Date.now() + ms).toISOString();
const evento = (over: Record<string, unknown>) => ({
  id: "e",
  title: "Evento",
  description: null,
  starts_at: em(72 * H),
  ends_at: em(75 * H),
  location: "Auditório BRL",
  address: null,
  minha_resposta: null,
  ...over,
});

const cartao = (titulo: string) => screen.getByRole("article", { name: titulo });

beforeEach(() => {
  state.data = undefined;
  state.isLoading = false;
  state.isError = false;
  mutate.mockClear();
});

describe("EventsScreen", () => {
  it("mostra o skeleton enquanto carrega", () => {
    state.isLoading = true;
    renderWithProviders(<EventsScreen />);
    expect(screen.getByRole("status", { name: "Carregando eventos" })).toBeInTheDocument();
  });

  it("sem eventos, explica o que aparece aqui", () => {
    state.data = [];
    renderWithProviders(<EventsScreen />);
    expect(screen.getByText("Nenhum evento por enquanto")).toBeInTheDocument();
  });

  it("separa próximos e anteriores", () => {
    state.data = [
      evento({ id: "a", title: "Futuro", starts_at: em(48 * H), ends_at: null }),
      evento({ id: "b", title: "Passado", starts_at: em(-72 * H), ends_at: em(-70 * H) }),
    ];
    renderWithProviders(<EventsScreen />);
    const [proximos, anteriores] = screen.getAllByRole("heading", { level: 2 });
    expect(proximos).toHaveTextContent("Próximos");
    expect(anteriores).toHaveTextContent("Anteriores");
    expect(within(cartao("Passado")).getByText("Você não respondeu")).toBeInTheDocument();
    expect(within(cartao("Passado")).queryByRole("button", { name: /Confirmar/ })).not.toBeInTheDocument();
  });

  it("confirma e recusa pelo evento certo", () => {
    state.data = [evento({ id: "ev-1", title: "Café de negócios" })];
    renderWithProviders(<EventsScreen />);
    const grupo = within(cartao("Café de negócios")).getByRole("group", { name: "Sua resposta para Café de negócios" });

    fireEvent.click(within(grupo).getByRole("button", { name: /Confirmar/ }));
    expect(mutate).toHaveBeenCalledWith({ eventId: "ev-1", status: "confirmado" });

    fireEvent.click(within(grupo).getByRole("button", { name: /Recusar/ }));
    expect(mutate).toHaveBeenCalledWith({ eventId: "ev-1", status: "recusado" });
  });

  it("marca a resposta atual e não reenvia a mesma", () => {
    state.data = [evento({ id: "ev-2", title: "Workshop", minha_resposta: "confirmado" })];
    renderWithProviders(<EventsScreen />);
    const confirmado = within(cartao("Workshop")).getByRole("button", { name: /Confirmado/ });
    expect(confirmado).toHaveAttribute("aria-pressed", "true");
    expect(within(cartao("Workshop")).getByRole("button", { name: /Recusar/ })).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(confirmado);
    expect(mutate).not.toHaveBeenCalled();
  });

  it("evento em andamento: selo 'Acontecendo agora' e respostas fechadas", () => {
    state.data = [
      evento({ id: "ev-3", title: "Ao vivo", starts_at: em(-1 * H), ends_at: em(1 * H), minha_resposta: "confirmado" }),
    ];
    renderWithProviders(<EventsScreen />);
    const c = cartao("Ao vivo");
    expect(within(c).getByText("Acontecendo agora")).toBeInTheDocument();
    expect(within(c).getByText("Você confirmou presença")).toBeInTheDocument();
    expect(within(c).queryByRole("group")).not.toBeInTheDocument();
  });

  it("com endereço, mostra o link do mapa", () => {
    state.data = [evento({ title: "Presencial", address: "Av. Paulista, 1000" })];
    renderWithProviders(<EventsScreen />);
    expect(within(cartao("Presencial")).getByRole("link", { name: /Ver no mapa/ })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=Av.%20Paulista%2C%201000",
    );
  });

  it("descrição longa começa recolhida", () => {
    state.data = [evento({ title: "Longo", description: "x".repeat(300) })];
    renderWithProviders(<EventsScreen />);
    const botao = within(cartao("Longo")).getByRole("button", { name: "Ver mais" });
    fireEvent.click(botao);
    expect(within(cartao("Longo")).getByRole("button", { name: "Ver menos" })).toBeInTheDocument();
  });
});
