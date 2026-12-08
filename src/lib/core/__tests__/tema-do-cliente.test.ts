import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CHAVE_DO_TEMA,
  classesDoTema,
  salvarTema,
  temaInicial,
  temaSalvo,
} from "@/lib/core/tema-do-cliente";

const memoria = (inicial: Record<string, string> = {}) => {
  const dados = { ...inicial };
  return {
    getItem: (k: string) => dados[k] ?? null,
    setItem: (k: string, v: string) => {
      dados[k] = v;
    },
    dados,
  };
};

const quebrado = {
  getItem: () => {
    throw new Error("bloqueado");
  },
  setItem: () => {
    throw new Error("bloqueado");
  },
};

const matchMediaOriginal = window.matchMedia;
const sistemaEscuro = (escuro: boolean) => {
  window.matchMedia = vi.fn(
    (query: string) =>
      ({ matches: escuro && query.includes("dark"), media: query }) as MediaQueryList,
  );
};

afterEach(() => {
  window.matchMedia = matchMediaOriginal;
});

describe("tema do cliente — o que fica guardado", () => {
  it("lê o tema salvo e ignora valor estranho", () => {
    expect(temaSalvo(memoria({ [CHAVE_DO_TEMA]: "escuro" }))).toBe("escuro");
    expect(temaSalvo(memoria({ [CHAVE_DO_TEMA]: "roxo" }))).toBeNull();
    expect(temaSalvo(memoria())).toBeNull();
  });

  it("armazenamento bloqueado não quebra a tela — só não lembra", () => {
    expect(temaSalvo(quebrado)).toBeNull();
    expect(() => salvarTema("escuro", quebrado)).not.toThrow();
  });

  it("salvar grava na chave do tema", () => {
    const m = memoria();
    salvarTema("escuro", m);
    expect(m.dados[CHAVE_DO_TEMA]).toBe("escuro");
  });
});

describe("tema do cliente — com o que a tela abre", () => {
  it("a escolha salva vence o sistema", () => {
    sistemaEscuro(true);
    expect(temaInicial(memoria({ [CHAVE_DO_TEMA]: "claro" }))).toBe("claro");
  });

  it("sem escolha salva, segue o sistema operacional", () => {
    sistemaEscuro(true);
    expect(temaInicial(memoria())).toBe("escuro");
    sistemaEscuro(false);
    expect(temaInicial(memoria())).toBe("claro");
  });
});

describe("classes do shell", () => {
  it("o escuro acrescenta `.dark`; os dois levam o escopo do cliente", () => {
    expect(classesDoTema("claro")).toEqual(["core-theme", "core-cliente"]);
    expect(classesDoTema("escuro")).toEqual(["core-theme", "core-cliente", "dark"]);
  });
});
