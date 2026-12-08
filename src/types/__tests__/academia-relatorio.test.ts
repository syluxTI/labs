import { describe, expect, it } from "vitest";
import {
  nivelDaNota,
  validarRelatorio,
  type RelatorioAcademia,
} from "@/types/academia-relatorio";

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
      titulo: "Onde a empresa está",
      texto: "A operação vende, mas não sabe a que custo.",
      pontos_chave: ["Financeiro é o maior gap", "Vendas depende do dono"],
    },
    ranking_pilares: {
      titulo: "Ranking dos pilares",
      pilares: [
        { nome: "Financeiro", nota: 1.8, nivel: "critico", leitura: "Sem controle de margem." },
        { nome: "Vendas", nota: 3.4, nivel: "em_desenvolvimento", leitura: "Funil existe, falta ritmo." },
      ],
      insight: "Começar pelo financeiro sustenta o resto.",
    },
    pontos_criticos: {
      titulo: "O que trava hoje",
      pontos: [
        {
          titulo: "Margem desconhecida",
          descricao: "Não há apuração por produto.",
          recomendacao: "Montar o plano de contas antes de mexer no preço.",
          pilar: "Financeiro",
        },
      ],
    },
    proximos_passos: {
      titulo: "Próximos passos",
      texto: "A devolutiva vai priorizar o financeiro.",
      passos: ["Agendar a devolutiva", "Começar a trilha pelo módulo de finanças"],
    },
  };
}

describe("nivelDaNota", () => {
  // A classificação é conta, e por isso não vai no prompt: se a IA decidisse a
  // faixa, o mesmo 2,4 poderia sair "frágil" num relatório e "crítico" noutro.
  it("classifica pelas faixas fixas", () => {
    expect(nivelDaNota(1.0)).toBe("critico");
    expect(nivelDaNota(1.99)).toBe("critico");
    expect(nivelDaNota(2.0)).toBe("fragil");
    expect(nivelDaNota(2.9)).toBe("fragil");
    expect(nivelDaNota(3.0)).toBe("em_desenvolvimento");
    expect(nivelDaNota(3.99)).toBe("em_desenvolvimento");
    expect(nivelDaNota(4.0)).toBe("estruturado");
    expect(nivelDaNota(5)).toBe("estruturado");
  });

  it("é estável nas bordas — nota igual, faixa igual", () => {
    expect(nivelDaNota(2)).toBe(nivelDaNota(2.0));
    expect(nivelDaNota(4)).toBe(nivelDaNota(4.0));
  });
});

describe("validarRelatorio", () => {
  it("aceita um relatório completo", () => {
    const r = validarRelatorio(relatorioValido());
    expect(r.ok).toBe(true);
  });

  // O motivo do schema existir: sem ele, um campo faltando só apareceria como
  // tela quebrada na frente do consultor, com o aluno esperando.
  it("recusa seção faltando e diz qual", () => {
    const semRanking = { ...relatorioValido() } as Record<string, unknown>;
    delete semRanking.ranking_pilares;
    const r = validarRelatorio(semRanking);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toContain("ranking_pilares");
  });

  it("recusa nível inventado pela IA", () => {
    const bruto = relatorioValido();
    (bruto.capa as Record<string, unknown>).nivel_geral = "mais_ou_menos";
    const r = validarRelatorio(bruto);
    expect(r.ok).toBe(false);
  });

  it("recusa nota fora da escala de 1 a 5", () => {
    const bruto = relatorioValido();
    bruto.ranking_pilares.pilares[0].nota = 8.5;
    expect(validarRelatorio(bruto).ok).toBe(false);
  });

  it("recusa ponto crítico sem recomendação — diagnóstico sem saída não serve", () => {
    const bruto = relatorioValido();
    bruto.pontos_criticos.pontos[0].recomendacao = "";
    expect(validarRelatorio(bruto).ok).toBe(false);
  });

  it("recusa lista vazia onde a seção não faz sentido vazia", () => {
    const bruto = relatorioValido();
    bruto.pontos_criticos.pontos = [];
    expect(validarRelatorio(bruto).ok).toBe(false);
  });

  it("não explode com lixo", () => {
    for (const lixo of [null, undefined, "texto", 42, []]) {
      expect(validarRelatorio(lixo).ok).toBe(false);
    }
  });
});
