import { describe, it, expect } from "vitest";
import {
  CIRCULO_POR_ESTADO,
  CONECTOR_POR_ESTADO,
  estadoDaAula,
  estadoDoConector,
  legendaDoEstado,
  LINHA_POR_ESTADO,
  type EstadoAula,
} from "@/lib/academia/estado-aula";

const TODOS: EstadoAula[] = ["concluida", "atual", "disponivel", "bloqueada"];

describe("estadoDaAula", () => {
  it("bloqueada vence tudo", () => {
    expect(estadoDaAula({ concluida: true, bloqueada: true, emFoco: true })).toBe("bloqueada");
  });

  it("distingue atual de apenas disponível", () => {
    expect(estadoDaAula({ concluida: false, bloqueada: false, emFoco: true })).toBe("atual");
    expect(estadoDaAula({ concluida: false, bloqueada: false, emFoco: false })).toBe("disponivel");
  });

  // Concluída não pode voltar a ser "atual" só porque está aberta na tela —
  // senão o aluno perde de vista onde continuar.
  it("concluída continua concluída mesmo em foco", () => {
    expect(estadoDaAula({ concluida: true, bloqueada: false, emFoco: true })).toBe("concluida");
  });
});

describe("linguagem visual", () => {
  it("todo estado tem círculo e linha definidos", () => {
    for (const e of TODOS) {
      expect(CIRCULO_POR_ESTADO[e]).toBeTruthy();
      expect(LINHA_POR_ESTADO[e]).toBeTruthy();
    }
  });

  // O ponto da mudança: nenhum verde genérico do Tailwind. Com marca verde,
  // dois verdes diferentes anulam o significado dos dois.
  it("não usa verde genérico do Tailwind", () => {
    const tudo = [...Object.values(CIRCULO_POR_ESTADO), ...Object.values(LINHA_POR_ESTADO)].join(" ");
    expect(tudo).not.toMatch(/\b(bg|text|border)-(green|emerald|lime)-\d/);
  });

  // Sólido = aja agora. Se "concluída" também fosse sólida, voltaria a
  // ambiguidade que essa refatoração existe para eliminar.
  it("só a aula atual é sólida", () => {
    expect(CIRCULO_POR_ESTADO.atual).toContain("bg-brl-primary ");
    expect(CIRCULO_POR_ESTADO.concluida).toContain("bg-brl-primary/10");
    expect(CIRCULO_POR_ESTADO.disponivel).toContain("bg-brl-primary/10");
  });

  it("só a atual ganha borda colorida", () => {
    expect(LINHA_POR_ESTADO.atual).toContain("border-brl-primary");
    expect(LINHA_POR_ESTADO.concluida).toContain("border-border");
    expect(LINHA_POR_ESTADO.disponivel).toContain("border-border");
  });

  it("bloqueada é neutra e não clicável", () => {
    expect(CIRCULO_POR_ESTADO.bloqueada).toContain("bg-muted");
    expect(LINHA_POR_ESTADO.bloqueada).toContain("cursor-not-allowed");
  });
});

describe("legendaDoEstado", () => {
  it("usa a duração quando existe", () => {
    expect(legendaDoEstado("disponivel", "12:30")).toBe("12:30 de vídeo");
    expect(legendaDoEstado("concluida", "12:30")).toBe("Concluída · 12:30 de vídeo");
    expect(legendaDoEstado("atual", "12:30")).toBe("Continuar · 12:30 de vídeo");
  });

  it("sem duração, ainda diz o estado", () => {
    expect(legendaDoEstado("disponivel")).toBe("Vídeo aula");
    expect(legendaDoEstado("concluida")).toBe("Concluída");
    expect(legendaDoEstado("atual")).toBe("Continuar");
  });

  // Bloqueada não mostra duração: a informação útil é que não dá para entrar.
  it("bloqueada ignora a duração", () => {
    expect(legendaDoEstado("bloqueada", "12:30")).toBe("Bloqueada");
  });
});

describe("estadoDoConector", () => {
  it("o trecho que sai da aula atual é o único que se move", () => {
    for (const abaixo of TODOS) {
      expect(estadoDoConector("atual", abaixo)).toBe("ativo");
    }
  });

  it("trecho já vencido fica sólido", () => {
    expect(estadoDoConector("concluida", "atual")).toBe("feito");
    expect(estadoDoConector("concluida", "concluida")).toBe("feito");
    expect(estadoDoConector("concluida", "bloqueada")).toBe("feito");
  });

  it("o que vem depois fica inerte", () => {
    expect(estadoDoConector("bloqueada", "bloqueada")).toBe("inerte");
    expect(estadoDoConector("disponivel", "bloqueada")).toBe("inerte");
  });

  // O que garante que a animação APONTA em vez de enfeitar: uma trilha inteira
  // não pode ter dois trechos ativos, porque só existe uma aula atual.
  it("uma trilha típica tem no máximo um trecho ativo", () => {
    const trilha: EstadoAula[] = ["concluida", "concluida", "atual", "bloqueada", "bloqueada"];
    const trechos = trilha
      .slice(0, -1)
      .map((estado, i) => estadoDoConector(estado, trilha[i + 1]));
    expect(trechos.filter((t) => t === "ativo")).toHaveLength(1);
    expect(trechos).toEqual(["feito", "feito", "ativo", "inerte"]);
  });

  it("todo estado de conector tem classe definida", () => {
    for (const e of ["feito", "ativo", "inerte"] as const) {
      expect(CONECTOR_POR_ESTADO[e]).toBeTruthy();
    }
  });
});
