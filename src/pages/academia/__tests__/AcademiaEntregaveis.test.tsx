import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { ENTREGAVEIS, type Entregavel } from "@/data/academia/entregaveis";
import AcademiaEntregaveis from "../AcademiaEntregaveis";

const mocks = vi.hoisted(() => ({
  bloqueios: { data: {} as Record<string, boolean>, isLoading: false },
}));

vi.mock("@/hooks/academia/useEntregaveisConfig", () => ({
  BLOQUEIO_PADRAO: {} as Record<string, boolean>,
  useEntregaveisBloqueados: () => mocks.bloqueios,
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({
    profile: { full_name: "Karine Farias" },
    company: { name: "Acme LTDA" },
  }),
}));

vi.mock("@/components/academia/PainelEntregavel", () => ({
  PainelEntregavel: ({ entregavel }: { entregavel: Entregavel }) => (
    <div data-testid="painel">{entregavel.id}</div>
  ),
}));

describe("AcademiaEntregaveis", () => {
  beforeEach(() => {
    mocks.bloqueios.data = {};
    mocks.bloqueios.isLoading = false;
  });

  it("mostra um cartão por entregável", () => {
    renderWithProviders(<AcademiaEntregaveis />);
    for (const e of ENTREGAVEIS) {
      expect(screen.getByRole("heading", { name: e.titulo })).toBeInTheDocument();
    }
  });

  it("mostra o skeleton enquanto a configuração não chega", () => {
    mocks.bloqueios.isLoading = true;
    renderWithProviders(<AcademiaEntregaveis />);

    expect(screen.getByLabelText("Carregando entregáveis")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: ENTREGAVEIS[0].titulo })).toBeNull();
  });

  it("bloqueia só os entregáveis marcados pelo admin", () => {
    mocks.bloqueios.data = { "diagnostico-final": true };
    const { container } = renderWithProviders(<AcademiaEntregaveis />);

    const cartao = container.querySelector('[data-entregavel="diagnostico-final"]');
    expect(cartao).not.toBeNull();
    expect(cartao).toHaveAttribute("data-bloqueado", "true");
    expect(screen.getAllByText("Bloqueado")).toHaveLength(1);

    const liberado = container.querySelector('[data-entregavel="plano-estrategico"]');
    expect(liberado).toHaveAttribute("data-bloqueado", "false");
    expect(
      screen.getByRole("button", { name: "Plano Estratégico: abrir e preencher" }),
    ).toBeInTheDocument();
  });

  it("monta o painel do entregável clicado", async () => {
    renderWithProviders(<AcademiaEntregaveis />);

    expect(screen.queryByTestId("painel")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Organograma: abrir e preencher" }));

    const painel = await screen.findByTestId("painel");
    expect(painel).toHaveTextContent("organograma");
  });
});
