import { describe, expect, it, vi } from "vitest";
import {
  CHAVE_INDICE,
  CHAVE_NAV,
  PALCO_PADRAO,
  alternarFoco,
  emFoco,
  emTeatro,
  gravarPalco,
  lerPalco,
  type Palco,
} from "@/lib/academia/palco";

const palco = (nav: boolean, indice: boolean): Palco => ({
  navVisivel: nav,
  indiceAberto: indice,
});

describe("emFoco", () => {
  it("só com as DUAS recolhidas", () => {
    expect(emFoco(palco(false, false))).toBe(true);
  });

  // O caso que dá errado sem teste: meio foco. Recolher uma lateral é uma
  // escolha comum e não pode ligar nada.
  it("uma lateral só não é foco", () => {
    expect(emFoco(palco(false, true))).toBe(false);
    expect(emFoco(palco(true, false))).toBe(false);
  });

  it("tela completa não é foco", () => {
    expect(emFoco(PALCO_PADRAO)).toBe(false);
  });
});

describe("alternarFoco", () => {
  it("da tela completa, recolhe as duas", () => {
    expect(alternarFoco(PALCO_PADRAO)).toEqual(palco(false, false));
  });

  it("do foco, devolve as duas", () => {
    expect(alternarFoco(palco(false, false))).toEqual(palco(true, true));
  });

  // A REGRA QUE ISTO FIXA: entrar em foco com uma lateral já fechada recolhe a
  // outra — não devolve a fechada. Meio foco tem que virar foco inteiro, senão
  // o botão não faz o que promete justamente para quem já mexeu nas laterais.
  it("de meio foco, fecha o que faltava", () => {
    expect(alternarFoco(palco(true, false))).toEqual(palco(false, false));
    expect(alternarFoco(palco(false, true))).toEqual(palco(false, false));
  });

  it("não muda o objeto recebido", () => {
    const antes = palco(true, true);
    alternarFoco(antes);
    expect(antes).toEqual(palco(true, true));
  });

  it("ida e volta devolve a tela completa", () => {
    expect(alternarFoco(alternarFoco(PALCO_PADRAO))).toEqual(PALCO_PADRAO);
  });
});

describe("emTeatro", () => {
  it("foco com vídeo aberto", () => {
    expect(emTeatro(palco(false, false), true)).toBe(true);
  });

  // Sem isto o teatro ligaria na visão geral da trilha, alargando uma coluna
  // de texto sem nenhum vídeo para justificar.
  it("foco SEM vídeo não é teatro", () => {
    expect(emTeatro(palco(false, false), false)).toBe(false);
  });

  it("vídeo aberto sem foco também não", () => {
    expect(emTeatro(PALCO_PADRAO, true)).toBe(false);
    expect(emTeatro(palco(false, true), true)).toBe(false);
  });
});

describe("persistência", () => {
  it("chave ausente cai na tela completa", () => {
    expect(lerPalco(() => null)).toEqual(PALCO_PADRAO);
  });

  // O padrão seguro: qualquer coisa que não seja o valor "escondido" abre. Lixo
  // no storage não pode deixar o aluno sem navegação.
  it("valor corrompido também abre", () => {
    expect(lerPalco(() => "%%lixo%%")).toEqual(PALCO_PADRAO);
  });

  it("lê cada lateral da sua chave", () => {
    const mapa: Record<string, string> = {
      [CHAVE_INDICE]: "fechado",
      [CHAVE_NAV]: "visivel",
    };
    expect(lerPalco((c) => mapa[c] ?? null)).toEqual(palco(true, false));
  });

  it("grava as duas chaves", () => {
    const gravar = vi.fn();
    gravarPalco(palco(false, true), gravar);
    expect(gravar).toHaveBeenCalledWith(CHAVE_NAV, "escondida");
    expect(gravar).toHaveBeenCalledWith(CHAVE_INDICE, "aberto");
  });

  it("o que grava, lê de volta", () => {
    for (const p of [palco(true, true), palco(false, false), palco(true, false), palco(false, true)]) {
      const mapa: Record<string, string> = {};
      gravarPalco(p, (c, v) => { mapa[c] = v; });
      expect(lerPalco((c) => mapa[c] ?? null)).toEqual(p);
    }
  });

  // A chave do índice é a que já estava em uso antes deste módulo existir:
  // trocá-la apagaria em silêncio a preferência de quem já fechou o índice.
  it("a chave do índice é a antiga", () => {
    expect(CHAVE_INDICE).toBe("academia:indice-do-curso");
  });
});
