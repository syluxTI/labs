import { describe, it, expect } from "vitest";
import { render, screen, within, fireEvent } from "@testing-library/react";
import { ConsolidacaoView, ConsolidacaoEmAndamento } from "../ConsolidacaoView";
import { CONSOLIDACAO_MOCK } from "@/data/core/consolidacao-mock";
import type { ConsolidacaoViewModel } from "@/lib/core/consolidacao-view";

/** A view é função pura das props — renderiza sem provider algum. */
function realVM(over: Partial<ConsolidacaoViewModel> = {}): ConsolidacaoViewModel {
  return {
    ...CONSOLIDACAO_MOCK,
    source: "real",
    header: {
      faseLabel: "Fase 6 — Consolidação",
      subtitulo: "Ciclo 1 · Fechamento formal do ciclo",
      statusLabel: "Ciclo encerrado",
      statusTone: "green",
      chips: ["Ciclo 1", "Fase 6 — Consolidação"],
    },
    ...over,
  };
}

const EMPRESA = "Palomares Advogados";

describe("ConsolidacaoView — Evolução (aba padrão)", () => {
  it("renderiza header, hero e os indicadores em andamento", () => {
    render(<ConsolidacaoView vm={realVM()} empresa={EMPRESA} />);

    expect(screen.getByRole("heading", { level: 1, name: "Consolidação" })).toBeInTheDocument();
    expect(screen.getByText("Ciclo encerrado")).toBeInTheDocument();
    expect(screen.getByText("Evolução do Ciclo 1 — Antes, Agora e Projeção")).toBeInTheDocument();

    const card = screen.getByRole("article", { name: "Indicador — Taxa de retrabalho" });
    expect(within(card).getByText("40%")).toBeInTheDocument();
    expect(within(card).getByText("24%")).toBeInTheDocument();
    expect(within(card).getByText("Meta: ≤ 10%")).toBeInTheDocument();
    expect(within(card).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "53");
  });

  it("antes vs depois com as duas colunas e o delta", () => {
    render(<ConsolidacaoView vm={realVM()} empresa={EMPRESA} />);

    expect(screen.getByText("Antes — Semana 0")).toBeInTheDocument();
    expect(screen.getByText("Atual — Semana 9")).toBeInTheDocument();
    expect(screen.getByText("2.20 — Instável")).toBeInTheDocument();
    expect(screen.getByText("↓ 16pp")).toBeInTheDocument();
    expect(screen.getByText(/Projeção semana 16 com trajetória atual/)).toBeInTheDocument();
  });

  it("score por pilar com início → final e as tags", () => {
    render(<ConsolidacaoView vm={realVM()} empresa={EMPRESA} />);

    const operacao = screen.getByLabelText("Score — Operação");
    expect(within(operacao).getByText("2.2")).toBeInTheDocument();
    expect(within(operacao).getByText("2.9")).toBeInTheDocument();
    expect(within(operacao).getByText("Pilar 1")).toBeInTheDocument();
    expect(screen.getByLabelText("Score — Financeiro")).toBeInTheDocument();
    expect(screen.getByText("Validador")).toBeInTheDocument();
  });

  it("pilar sem reaplicação mostra 'pendente' em vez de número", () => {
    const vm = realVM();
    vm.evolucao = {
      ...vm.evolucao,
      pilares: [{ pilar: "operacao", label: "Operação", papel: "Pilar principal", papelTone: "neutral", tag: "Pilar 1", inicio: 2.2, final: null }],
    };
    render(<ConsolidacaoView vm={vm} empresa={EMPRESA} />);
    expect(within(screen.getByLabelText("Score — Operação")).getByText("pendente")).toBeInTheDocument();
  });

  it("impacto cruzado e direcionamento", () => {
    render(<ConsolidacaoView vm={realVM()} empresa={EMPRESA} />);

    expect(screen.getByText("O que a melhora em Operação gera nos outros pilares")).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Clareza de função sem atacar Pessoas diretamente" })).toBeInTheDocument();
    expect(screen.getByText("Direcionamento — Ciclo 2")).toBeInTheDocument();
    const candidatos = screen.getByRole("article", { name: "Candidatos ao Ciclo 2" });
    expect(within(candidatos).getByText(/Pessoas — clareza de função/)).toBeInTheDocument();
  });
});

describe("ConsolidacaoView — Parecer", () => {
  it("a aba PESTEL foi desativada — não aparece nem com relatório no view-model", () => {
    render(<ConsolidacaoView vm={realVM()} empresa={EMPRESA} />);
    expect(screen.queryByRole("tab", { name: /PESTEL/ })).not.toBeInTheDocument();
  });

  it("aba Parecer: hero com metadados, status, resolvido/pendente, leitura, recomendação, alerta e assinatura", () => {
    render(<ConsolidacaoView vm={realVM()} empresa={EMPRESA} defaultTab="parecer" />);

    expect(screen.getByText("Parecer Executivo — Conclusão do Ciclo 1")).toBeInTheDocument();
    expect(screen.getByText("3.35 — Estruturando")).toBeInTheDocument();
    expect(screen.getByText("Avançar para Ciclo 2")).toBeInTheDocument();
    expect(screen.getByText("Meta ≤ 10% ✓")).toBeInTheDocument();

    const resolvido = screen.getByRole("article", { name: "Resolvido no ciclo" });
    expect(within(resolvido).getByText("8 itens")).toBeInTheDocument();
    const pendente = screen.getByRole("article", { name: "Pendente — entrada para o próximo ciclo" });
    expect(within(pendente).getByText("4 itens")).toBeInTheDocument();

    expect(screen.getByRole("article", { name: "Leitura do consultor" })).toBeInTheDocument();
    expect(screen.getByText("Pessoas (principal) + Financeiro — Precificação (secundário)")).toBeInTheDocument();
    expect(screen.getByLabelText("Condição de risco")).toBeInTheDocument();
    const ass = screen.getByRole("article", { name: "Encerramento formal" });
    expect(within(ass).getByText("Caroline Palomares")).toBeInTheDocument();
    expect(within(ass).getByText("22 out 2025")).toBeInTheDocument();
    expect(within(ass).getByText("Ciclo encerrado")).toBeInTheDocument();
  });

  it("aba sem relatório mostra o estado vazio com o CTA de quem chama", () => {
    render(
      <ConsolidacaoView
        vm={realVM({ pestel: null, parecer: null })}
        empresa={EMPRESA}
        parecerEmpty={<button type="button">Gerar Relatório</button>}
      />,
    );
    expect(screen.getAllByText("· pendente")).toHaveLength(1);

    // Radix ativa a aba no mouseDown, não no click.
    fireEvent.mouseDown(screen.getByRole("tab", { name: /Parecer Executivo/ }));
    expect(screen.getByText("Parecer Executivo ainda não gerado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Gerar Relatório" })).toBeInTheDocument();
  });

  it("navegação de rodapé troca de aba", () => {
    render(<ConsolidacaoView vm={realVM()} empresa={EMPRESA} />);
    fireEvent.click(screen.getByRole("button", { name: "Próximo: Parecer Executivo →" }));
    expect(screen.getByText("Parecer Executivo — Conclusão do Ciclo 1")).toBeInTheDocument();
  });

  it("nunca menciona dados de exemplo com dados reais", () => {
    render(<ConsolidacaoView vm={realVM()} empresa={EMPRESA} />);
    expect(screen.queryByText(/exemplo/i)).not.toBeInTheDocument();
  });
});

describe("ConsolidacaoView — demo e vazio", () => {
  it("o mock é rotulado como exemplo", () => {
    render(<ConsolidacaoView vm={CONSOLIDACAO_MOCK} empresa={EMPRESA} />);
    expect(screen.getByText("Prévia com dados de exemplo")).toBeInTheDocument();
  });

  it("em andamento", () => {
    render(<ConsolidacaoEmAndamento />);
    expect(screen.getByText("Consolidação em preparação pela equipe BRL")).toBeInTheDocument();
  });
});
