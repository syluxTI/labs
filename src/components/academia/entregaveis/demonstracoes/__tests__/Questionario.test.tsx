import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { blankState } from "@/lib/academia/demonstracoes/engine";
import Questionario from "../Questionario";

const mocks = vi.hoisted(() => ({
  consulta: { data: null, isError: false, error: null, refetch: vi.fn() },
  gravar: vi.fn(),
}));

vi.mock("@/hooks/academia/useDemonstracoes", () => ({
  useDemonstracoes: () => mocks.consulta,
  gravarDemonstracoes: (estado: unknown) => mocks.gravar(estado),
}));

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({
    profile: { full_name: "Karine Farias" },
    company: { name: "Acme LTDA" },
  }),
}));

describe("Questionário de Demonstrações Financeiras", () => {
  beforeEach(() => {
    mocks.consulta = { data: null, isError: false, error: null, refetch: vi.fn() };
    mocks.gravar = vi.fn().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("espera o preenchimento da conta antes de desenhar o questionário", () => {
    renderWithProviders(<Questionario />);

    expect(screen.getByText("Carregando…")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: /Questionário de Demonstrações/ })).toBeNull();
  });

  it("não abre o questionário quando a leitura falha, para não apagar o que já estava salvo", () => {
    mocks.consulta = {
      data: null,
      isError: true,
      error: new Error("Sem conexão"),
      refetch: vi.fn(),
    };
    renderWithProviders(<Questionario />);

    expect(screen.getByRole("heading", { name: "Não foi possível abrir o questionário" })).toBeInTheDocument();
    expect(screen.getByText("Sem conexão")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(mocks.consulta.refetch).toHaveBeenCalled();
  });

  it("mostra a empresa da conta e sugere a pessoa logada como responsável", () => {
    mocks.consulta.data = blankState();
    renderWithProviders(<Questionario />);

    expect(screen.getByLabelText("Empresa")).toHaveValue("Acme LTDA");
    expect(screen.getByLabelText("Responsável pelo preenchimento")).toHaveValue("Karine Farias");
  });

  it("abre com os lançamentos na coluna de lançamentos, já preenchidos", () => {
    mocks.consulta.data = {
      ...blankState(),
      id: { setor: "Clínica", responsavel: "Luís", ano0: "2025", ano1: "2026" },
      v: [{ caixa: "160" }, { caixa: "110" }],
    };
    renderWithProviders(<Questionario />);

    expect(screen.getByLabelText("Segmento")).toHaveValue("Clínica");
    expect(screen.getByLabelText("Caixa e equivalentes de caixa · 2025")).toHaveValue("160");
    expect(screen.getByLabelText("Caixa e equivalentes de caixa · 2026")).toHaveValue("110");
  });

  it("não mostra mais a faixa de metadados do cabeçalho", () => {
    mocks.consulta.data = blankState();
    renderWithProviders(<Questionario />);

    expect(screen.queryByText(/Valores em/)).toBeNull();
    expect(screen.getByRole("heading", { name: /Questionário de Demonstrações/ })).toBeInTheDocument();
  });

  it("separa o formulário da computação: a tabela de análise não tem campos", () => {
    mocks.consulta.data = blankState();
    const { container } = renderWithProviders(<Questionario />);

    const dock = container.querySelector(".df-dock");
    expect(dock.querySelectorAll("input").length).toBeGreaterThan(20);
    for (const tabela of container.querySelectorAll(".df-palco main table")) {
      expect(tabela.querySelectorAll("input")).toHaveLength(0);
    }
  });

  it("troca a aba para lançar a DRE e o orçamento", () => {
    mocks.consulta.data = blankState();
    renderWithProviders(<Questionario />);

    expect(screen.queryByLabelText("Receita operacional bruta · 20X2")).toBeNull();

    fireEvent.click(screen.getByRole("tab", { name: "DRE" }));
    expect(screen.getByLabelText("Receita operacional bruta · 20X2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Orçamento" }));
    expect(screen.getByLabelText("Orçado · Receita operacional bruta")).toBeInTheDocument();
  });

  it("grava no banco o saldo digitado, depois da pausa de digitação", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.consulta.data = blankState();
    renderWithProviders(<Questionario />);

    fireEvent.change(screen.getByLabelText("Estoques · 20X2"), { target: { value: "130" } });

    expect(mocks.gravar).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(900);
    });

    expect(mocks.gravar).toHaveBeenCalledTimes(1);
    expect(mocks.gravar.mock.calls[0][0].v[1].estoques).toBe("130");
    await waitFor(() => expect(screen.getByText(/^Salvo às /)).toBeInTheDocument());
  }, 20000);

  it("recalcula as análises com o que foi lançado", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    mocks.consulta.data = blankState();
    renderWithProviders(<Questionario />);

    fireEvent.click(screen.getByRole("tab", { name: "DRE" }));
    fireEvent.change(screen.getByLabelText("Receita operacional bruta · 20X2"), {
      target: { value: "4850" },
    });
    fireEvent.change(screen.getByLabelText("(−) Deduções da receita · 20X2"), {
      target: { value: "534" },
    });

    const linhas = screen.getAllByText("Receita operacional líquida").map((n) => n.closest("tr"));
    await waitFor(() => expect(linhas.some((l) => l.textContent.includes("4.316"))).toBe(true));
  }, 20000);

  it("clicar na linha de uma conta leva o foco ao campo que a alimenta", async () => {
    mocks.consulta.data = blankState();
    const { container } = renderWithProviders(<Questionario />);

    const linha = container.querySelector('#df-balanco tr[data-conta="clientes"]');
    expect(linha).not.toBeNull();
    fireEvent.click(linha);

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText("Clientes (contas a receber) · 20X2")),
    );
  });

  it("mostra a conferência do balanço junto dos campos", () => {
    mocks.consulta.data = {
      ...blankState(),
      id: { setor: "", responsavel: "", ano0: "2025", ano1: "2026" },
      v: [
        { caixa: "100", capital: "100" },
        { caixa: "100", capital: "90" },
      ],
    };
    const { container } = renderWithProviders(<Questionario />);

    const pe = container.querySelector(".df-dock-pe");
    expect(pe.textContent).toContain("2025: o balanço fecha");
    expect(pe.textContent).toContain("2026: fora por R$ 10 mil");
  });
});
