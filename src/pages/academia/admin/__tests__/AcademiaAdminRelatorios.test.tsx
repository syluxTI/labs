import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import AcademiaAdminRelatorios from "../AcademiaAdminRelatorios";
import type { RelatorioParaRevisar } from "@/hooks/academia/useAcademiaRelatorio";
import type { RelatorioAcademia } from "@/types/academia-relatorio";

/**
 * A fila de revisão lê JSON gravado pela IA, e o edge function não garantia o
 * formato: um relatório a que faltasse uma seção derrubava a ROTA inteira —
 * o staff via "Algo deu errado" no lugar da tela, sem chegar nem nos
 * relatórios que estavam bem. Estes testes prendem esse comportamento.
 */

vi.mock("@/contexts/AuthContext", () => ({
  useAuthContext: () => ({ isStaff: true }),
}));

const itens: RelatorioParaRevisar[] = [];
const escopo = { vejoTodos: true };

vi.mock("@/hooks/academia/useAcademiaRelatorio", () => ({
  useRelatoriosParaRevisar: () => ({ data: itens, isLoading: false }),
  useVejoTodosRelatorios: () => ({ data: escopo.vejoTodos }),
  useGerarRelatorio: () => ({ mutate: vi.fn(), isPending: false }),
  useSalvarRelatorio: () => ({ mutate: vi.fn(), isPending: false }),
  useAprovarRelatorio: () => ({ mutate: vi.fn(), isPending: false }),
  useReabrirRelatorio: () => ({ mutate: vi.fn(), isPending: false }),
}));

function relatorioValido(): RelatorioAcademia {
  return {
    capa: {
      empresa: "Tech Distribuidora",
      aluno: "Maria Souza",
      data: "20 de agosto de 2026",
      nota_geral: 2.8,
      nivel_geral: "fragil",
    },
    resumo_executivo: {
      titulo: "Onde a empresa está hoje",
      texto: "A operação vende, mas não sabe a que custo.",
      pontos_chave: ["Financeiro é o maior gap"],
    },
    ranking_pilares: {
      titulo: "Ranking dos pilares",
      pilares: [
        { nome: "Financeiro", nota: 1.8, nivel: "critico", leitura: "Sem apuração de margem." },
      ],
      insight: "Começar pelo financeiro.",
    },
    pontos_criticos: {
      titulo: "O que trava a empresa hoje",
      pontos: [
        {
          titulo: "Margem desconhecida",
          descricao: "Não há apuração por produto.",
          recomendacao: "Montar o plano de contas.",
          pilar: "Financeiro",
        },
      ],
    },
    proximos_passos: {
      titulo: "Próximos passos",
      texto: "A devolutiva vai priorizar o financeiro.",
      passos: ["Agendar a devolutiva"],
    },
  };
}

function linha(over: Partial<RelatorioParaRevisar>): RelatorioParaRevisar {
  return {
    sessao_id: "s1",
    matricula_id: "m1",
    aluno_nome: "Aluno",
    empresa_nome: "Empresa",
    concluido_em: "2026-09-01T12:00:00+00:00",
    overall_score: 3.2,
    maturity_level: "fragil",
    relatorio: null,
    status: "draft",
    gerado_em: null,
    ...over,
  } as RelatorioParaRevisar;
}

function renderizar(linhas: RelatorioParaRevisar[], vejoTodos = true) {
  itens.length = 0;
  itens.push(...linhas);
  escopo.vejoTodos = vejoTodos;
  return renderWithProviders(<AcademiaAdminRelatorios />);
}

describe("AcademiaAdminRelatorios", () => {
  it("desenha o relatório quando o formato está certo", () => {
    renderizar([linha({ relatorio: relatorioValido() })]);

    expect(screen.getByText("Onde a empresa está hoje")).toBeInTheDocument();
    expect(screen.getByText("Margem desconhecida")).toBeInTheDocument();
    expect(screen.getByText(/Respondeu em 1 de setembro/)).toBeInTheDocument();
  });

  it("não derruba a tela quando o relatório salvo está fora do formato", () => {
    renderizar([
      // Sem `ranking_pilares` nem `resumo_executivo`: o que a IA pode ter
      // deixado de escrever e o edge function salvou sem conferir.
      linha({ sessao_id: "ruim", aluno_nome: "Incompleto", relatorio: { capa: { empresa: "X" } } as never }),
      linha({ sessao_id: "bom", aluno_nome: "Íntegro", relatorio: relatorioValido() }),
    ]);

    // A linha quebrada continua na fila, dizendo o que houve...
    const quebrado = screen.getByText("Incompleto · Empresa").closest("section")!;
    expect(within(quebrado).getByText(/O relatório salvo está incompleto/)).toBeInTheDocument();
    expect(within(quebrado).getByRole("button", { name: /Gerar de novo/ })).toBeInTheDocument();
    // ...e o relatório íntegro segue acessível, que é o que se perdia antes.
    expect(screen.getByText("Onde a empresa está hoje")).toBeInTheDocument();
  });

  it("explica a fila vazia pelo escopo de quem está vendo", () => {
    const { unmount } = renderizar([], false);
    expect(screen.getByText("Nenhum aluno seu com diagnóstico concluído")).toBeInTheDocument();
    unmount();

    renderizar([], true);
    expect(screen.getByText("Nenhum diagnóstico concluído ainda")).toBeInTheDocument();
  });

  it("aguenta data de conclusão inválida", () => {
    renderizar([linha({ concluido_em: "31/02/2026", relatorio: relatorioValido() })]);

    expect(screen.getByText(/Sem data de conclusão/)).toBeInTheDocument();
  });
});
