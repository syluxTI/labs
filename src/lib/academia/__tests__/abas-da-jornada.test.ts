import { describe, expect, it } from "vitest";
import {
  abaLiberada,
  oQueFalta,
  type AbaId,
  type Jornada,
} from "@/lib/academia/abas-da-jornada";

const jornada = (over: Partial<Jornada> = {}): Jornada => ({
  etapa: "boas_vindas",
  etapa_efetiva: "boas_vindas",
  boas_vindas_ok: false,
  diagnostico_ok: false,
  devolutiva_ok: false,
  devolutiva_marcada: false,
  relatorio_ok: false,
  trilha_aberta: false,
  abas: ["boas_vindas"],
  ...over,
});

describe("abaLiberada", () => {
  it("lê a lista do servidor, não recalcula", () => {
    const j = jornada({ abas: ["boas_vindas", "inicio"] });
    expect(abaLiberada(j, "inicio")).toBe(true);
    expect(abaLiberada(j, "trilha")).toBe(false);
  });

  // O estado que erra calado se tratado como "travado": enquanto carrega, a
  // tela não pode desenhar cadeado — pareceria que o aluno perdeu acesso.
  it("sem jornada carregada, nada está liberado — e nada está decidido", () => {
    expect(abaLiberada(undefined, "trilha")).toBe(false);
    expect(oQueFalta(undefined, "trilha")).toBeNull();
  });

  it("lista ausente não quebra", () => {
    expect(abaLiberada({ ...jornada(), abas: undefined as unknown as AbaId[] }, "trilha")).toBe(
      false,
    );
  });
});

describe("oQueFalta", () => {
  it("aba aberta não tem cadeado", () => {
    expect(oQueFalta(jornada({ abas: ["boas_vindas"] }), "boas_vindas")).toBeNull();
  });

  it("no começo, tudo aponta para os vídeos", () => {
    const j = jornada();
    for (const aba of ["inicio", "diagnostico", "reunioes", "trilha"] as AbaId[]) {
      expect(oQueFalta(j, aba)).toContain("vídeos de boas-vindas");
    }
  });

  it("depois dos vídeos, Reuniões aponta para o diagnóstico", () => {
    const j = jornada({
      boas_vindas_ok: true,
      abas: ["boas_vindas", "inicio", "diagnostico"],
    });
    expect(oQueFalta(j, "reunioes")).toContain("diagnóstico");
    expect(oQueFalta(j, "trilha")).toContain("diagnóstico");
  });

  // As três esperas da trilha são DIFERENTES, e é isso que o aluno precisa
  // saber: numa ele age, na outra espera a data, na terceira espera a equipe.
  describe("a trilha tem três esperas distintas", () => {
    const base = {
      boas_vindas_ok: true,
      diagnostico_ok: true,
      abas: ["boas_vindas", "inicio", "diagnostico", "reunioes"] as AbaId[],
    };

    it("sem devolutiva marcada: a ação é dele", () => {
      expect(oQueFalta(jornada(base), "trilha")).toContain("Marque a sua devolutiva");
    });

    it("marcada mas ainda não aconteceu: espera a data", () => {
      const t = oQueFalta(jornada({ ...base, devolutiva_marcada: true }), "trilha");
      expect(t).toContain("depois da sua devolutiva");
      expect(t).not.toContain("Marque");
    });

    // O ÚNICO estado em que a espera não depende do aluno. Sem esta frase ele
    // fica procurando o que fazer e não há nada.
    it("aconteceu e o relatório não saiu: espera a equipe", () => {
      const t = oQueFalta(
        jornada({ ...base, devolutiva_marcada: true, devolutiva_ok: true }),
        "trilha",
      );
      expect(t).toContain("relatório");
      expect(t).not.toContain("Marque");
      expect(t).not.toContain("depois da sua devolutiva");
    });
  });

  it("com tudo liberado, nenhuma aba tem cadeado", () => {
    const j = jornada({
      boas_vindas_ok: true,
      diagnostico_ok: true,
      devolutiva_marcada: true,
      devolutiva_ok: true,
      relatorio_ok: true,
      trilha_aberta: true,
      abas: ["boas_vindas", "inicio", "diagnostico", "reunioes", "trilha", "suporte"],
    });
    for (const aba of ["boas_vindas", "inicio", "diagnostico", "reunioes", "trilha", "suporte"] as AbaId[]) {
      expect(oQueFalta(j, aba)).toBeNull();
    }
  });

  // Não-regressão: quem já estava na trilha entra, e não pode ver cadeado
  // nenhum mesmo sem relatório.
  it("aluno antigo na trilha sem relatório não vê cadeado", () => {
    const j = jornada({
      etapa: "trilha",
      etapa_efetiva: "trilha",
      boas_vindas_ok: true,
      diagnostico_ok: true,
      trilha_aberta: true,
      abas: ["boas_vindas", "inicio", "diagnostico", "reunioes", "trilha", "suporte"],
    });
    expect(oQueFalta(j, "trilha")).toBeNull();
    expect(oQueFalta(j, "suporte")).toBeNull();
  });
});

// O portão é o carimbo, e não o relatório. Se alguém "simplificar" para gatear
// por `relatorio_ok`, a equipe reabrindo um relatório para corrigir uma vírgula
// fecharia a trilha embaixo de um aluno no meio da aula. Este teste é o que
// impede essa simplificação de passar despercebida.
describe("a trilha aberta não retrai quando o relatório volta a rascunho", () => {
  it("relatorio_ok falso com trilha_aberta verdadeiro segue liberada", () => {
    const j = jornada({
      boas_vindas_ok: true,
      diagnostico_ok: true,
      devolutiva_marcada: true,
      devolutiva_ok: true,
      relatorio_ok: false,
      trilha_aberta: true,
      abas: ["boas_vindas", "inicio", "diagnostico", "reunioes", "trilha", "suporte"],
    });
    expect(abaLiberada(j, "trilha")).toBe(true);
    expect(oQueFalta(j, "trilha")).toBeNull();
  });
});
