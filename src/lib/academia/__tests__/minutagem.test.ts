import { describe, expect, it } from "vitest";
import {
  descreverMinutagem,
  formatarMinutagem,
  mascararMinutagem,
  parseMinutagem,
} from "../minutagem";

describe("mascararMinutagem", () => {
  it("preenche da direita, como um cronômetro", () => {
    expect(mascararMinutagem("7")).toBe("7");
    expect(mascararMinutagem("72")).toBe("72");
    expect(mascararMinutagem("720")).toBe("7:20");
    expect(mascararMinutagem("1720")).toBe("17:20");
    expect(mascararMinutagem("10720")).toBe("1:07:20");
  });

  it("ignora o que não é dígito — inclusive o que o admin colou", () => {
    expect(mascararMinutagem("7:20")).toBe("7:20");
    expect(mascararMinutagem("aos 7m20s")).toBe("7:20");
    expect(mascararMinutagem("abc")).toBe("");
  });

  it("derruba zero à esquerda, mas mantém o zero sozinho", () => {
    expect(mascararMinutagem("0")).toBe("0");
    expect(mascararMinutagem("0720")).toBe("7:20");
  });

  it("para de crescer em 6 dígitos", () => {
    expect(mascararMinutagem("123456789")).toBe("45:67:89");
  });
});

describe("parseMinutagem", () => {
  it("converte a forma canônica", () => {
    expect(parseMinutagem("0:00")).toBe(0);
    expect(parseMinutagem("7:20")).toBe(440);
    expect(parseMinutagem("1:07:20")).toBe(4040);
  });

  it("número solto é segundo", () => {
    expect(parseMinutagem("45")).toBe(45);
  });

  it("tolera grupo acima de 59 — é estado de digitação, não erro", () => {
    expect(parseMinutagem("1:75")).toBe(135);
  });

  it("devolve null quando não há minutagem nenhuma", () => {
    expect(parseMinutagem("")).toBeNull();
    expect(parseMinutagem("   ")).toBeNull();
    expect(parseMinutagem(":")).toBeNull();
    expect(parseMinutagem("7:2a")).toBeNull();
  });
});

describe("formatarMinutagem", () => {
  it("usa m:ss e só sobe para h:mm:ss quando passa da hora", () => {
    expect(formatarMinutagem(0)).toBe("0:00");
    expect(formatarMinutagem(440)).toBe("7:20");
    expect(formatarMinutagem(4040)).toBe("1:07:20");
  });

  it("normaliza o que o parse aceitou tolerante", () => {
    expect(formatarMinutagem(parseMinutagem("1:75"))).toBe("2:15");
  });

  it("vazio para valor ausente", () => {
    expect(formatarMinutagem(null)).toBe("");
    expect(formatarMinutagem(undefined)).toBe("");
  });
});

describe("descreverMinutagem", () => {
  it("escreve o ponto em palavras", () => {
    expect(descreverMinutagem(0)).toBe("no começo do vídeo");
    expect(descreverMinutagem(45)).toBe("45s de vídeo");
    expect(descreverMinutagem(420)).toBe("7min de vídeo");
    expect(descreverMinutagem(440)).toBe("7min 20s de vídeo");
  });
});
