import { describe, it, expect } from "vitest";
import {
  avaliarParecer,
  gerarTextoDoParecer,
  linhas,
  parecerVazio,
  temEliminatorioReprovado,
  type DadosDoParecer,
} from "../parecer";
import { FAMILIAS_PADRAO } from "@/data/talentos/metodologia";

const COMERCIAL = FAMILIAS_PADRAO.find((f) => f.slug === "comercial")!;

function dados(): DadosDoParecer {
  return {
    ...parecerVazio(),
    cliente: "Clínica Horizonte",
    vaga: "SDR / pré-vendas inbound",
    familiaNome: "Comercial",
    complexidade: "Simples",
    consultora: "Juliana Castro",
    data: "2026-11-12",
    rodada: "1ª rodada · finalista 1 de 3",
    candidato: "Camila Duarte",
    fonte: "LinkedIn",
    pretensao: "R$ 3.200 fixo mais comissão · imediata",
    requisitos: [
      { rotulo: "Formação", exigencia: "Ensino médio completo", atende: "Sim" },
      { rotulo: "Experiência mínima", exigencia: "1 ano em pré-vendas", atende: "Sim" },
    ],
    notas: { comportamental: 4, fit_cultural: 3, tecnica: 4 },
    evidencias: {
      comportamental: ["Reativou 40 leads parados em 30 dias", ""],
      fit_cultural: ["Valoriza metas claras", ""],
      tecnica: ["Role-play de venda aprovado", ""],
    },
    riscos: "Fit cultural no limite\nPretensão no teto da faixa",
    pontosAValidar: "Simular conversa com lead inseguro",
    proximosPassos: "Entrevista com os sócios",
  };
}

describe("linhas", () => {
  it("quebra o texto em linhas limpas e descarta as vazias", () => {
    expect(linhas("  um \n\n dois  \n")).toEqual(["um", "dois"]);
    expect(linhas(null)).toEqual([]);
  });
});

describe("temEliminatorioReprovado", () => {
  it("detecta um 'Não' em qualquer requisito", () => {
    expect(temEliminatorioReprovado([{ rotulo: "x", exigencia: "", atende: "Sim" }])).toBe(false);
    expect(temEliminatorioReprovado([{ rotulo: "x", exigencia: "", atende: "N/A" }])).toBe(false);
    expect(temEliminatorioReprovado([{ rotulo: "x", exigencia: "", atende: "Não" }])).toBe(true);
  });
});

describe("avaliarParecer", () => {
  it("usa as notas e os pesos da família", () => {
    const resultado = avaliarParecer(dados(), COMERCIAL);
    expect(resultado.notaFinal).toBeCloseTo(3.7, 10);
    expect(resultado.recomendacao).toBe("recomendado");
  });

  it("um requisito eliminatório não atendido encerra a avaliação", () => {
    const base = dados();
    base.requisitos[0].atende = "Não";
    const resultado = avaliarParecer(base, COMERCIAL);
    expect(resultado.recomendacao).toBe("eliminado");
    expect(resultado.aprovado).toBe(false);
  });
});

describe("gerarTextoDoParecer", () => {
  it("monta as seis seções do modelo", () => {
    const texto = gerarTextoDoParecer(dados(), COMERCIAL);
    expect(texto).toContain("PARECER DO CANDIDATO · BRL Talentos");
    expect(texto).toContain("1. Requisitos eliminatórios");
    expect(texto).toContain("2. Avaliação nos três pilares (nota de 1 a 5)");
    expect(texto).toContain("3. Resultado");
    expect(texto).toContain("4. Riscos e ressalvas");
    expect(texto).toContain("5. Pontos a validar na entrevista com o cliente");
    expect(texto).toContain("6. Próximos passos");
  });

  it("escreve a nota por pilar com o peso da família", () => {
    const texto = gerarTextoDoParecer(dados(), COMERCIAL);
    expect(texto).toContain("- Comportamental: nota 4 (peso 40)");
    expect(texto).toContain("- Fit cultural: nota 3 (peso 30)");
    expect(texto).toContain("- Técnica: nota 4 (peso 30)");
  });

  it("escreve a nota final com a memória de cálculo e a aderência", () => {
    const texto = gerarTextoDoParecer(dados(), COMERCIAL);
    expect(texto).toContain("Nota final ponderada: 3,70 = (4 × 40 + 3 × 30 + 4 × 30) ÷ 100");
    expect(texto).toContain("Aderência: 74%");
    expect(texto).toContain("Recomendação: Recomendado");
  });

  it("diz em qual pilar o candidato foi reprovado", () => {
    const base = dados();
    base.notas.fit_cultural = 2;
    const texto = gerarTextoDoParecer(base, COMERCIAL);
    expect(texto).toContain("Aprovado nos três pilares: Não (reprovado em fit cultural)");
    expect(texto).toContain("Recomendação: Não apresentar");
  });

  it("numera riscos e próximos passos, uma linha cada", () => {
    const texto = gerarTextoDoParecer(dados(), COMERCIAL);
    expect(texto).toContain("1. Fit cultural no limite");
    expect(texto).toContain("2. Pretensão no teto da faixa");
  });

  it("sempre fecha com o aviso de confidencialidade e LGPD", () => {
    const texto = gerarTextoDoParecer(dados(), COMERCIAL);
    expect(texto.trimEnd().endsWith("Não repasse este documento a terceiros.")).toBe(true);
  });

  it("avisa quando as notas estão incompletas em vez de inventar nota", () => {
    const base = dados();
    base.notas.tecnica = null;
    const texto = gerarTextoDoParecer(base, COMERCIAL);
    expect(texto).toContain("- Notas incompletas.");
    expect(texto).not.toContain("Nota final ponderada");
  });

  it("não escreve travessão em nenhuma linha do parecer", () => {
    const texto = gerarTextoDoParecer(dados(), COMERCIAL);
    expect(texto).not.toMatch(/—|–/);
  });
});
