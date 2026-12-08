import { afterEach, describe, expect, it } from "vitest";
import {
  LARGURA_MAX,
  LARGURA_MIN,
  alturaDe,
  gravarJanela,
  janelaInicial,
  lerJanela,
  limitarLargura,
  prenderNaTela,
  redimensionar,
  type Janela,
} from "@/lib/academia/janela-flutuante";

const TELA = { largura: 1440, altura: 900 };
const CABECALHO = 30;

describe("limites de largura", () => {
  it("não deixa o vídeo virar um selo nem tomar a tela", () => {
    expect(limitarLargura(10)).toBe(LARGURA_MIN);
    expect(limitarLargura(5000)).toBe(LARGURA_MAX);
    expect(limitarLargura(400)).toBe(400);
  });
});

describe("altura", () => {
  it("sai da largura em 16:9, mais a barra de título", () => {
    expect(alturaDe(320, 30)).toBe(180 + 30);
  });

  // Chumbar a altura do cabeçalho quebraria quem usa zoom de navegador.
  it("acompanha a altura do cabeçalho", () => {
    expect(alturaDe(320, 48) - alturaDe(320, 30)).toBe(18);
  });
});

describe("prenderNaTela", () => {
  // O pior defeito possível: a janela reabre fora da tela e não há como
  // trazê-la de volta, porque a barra de arrastar está do lado de fora.
  it("traz de volta uma janela guardada fora da tela", () => {
    const perdida: Janela = { x: 3000, y: 2000, largura: 352 };
    const j = prenderNaTela(perdida, TELA, CABECALHO);

    expect(j.x).toBeLessThan(TELA.largura);
    expect(j.y).toBeLessThan(TELA.altura);
    expect(j.x + j.largura).toBeLessThanOrEqual(TELA.largura);
    expect(j.y + alturaDe(j.largura, CABECALHO)).toBeLessThanOrEqual(TELA.altura);
  });

  it("traz de volta uma janela arrastada para cima ou para a esquerda", () => {
    const j = prenderNaTela({ x: -500, y: -500, largura: 352 }, TELA, CABECALHO);
    expect(j.x).toBeGreaterThanOrEqual(0);
    expect(j.y).toBeGreaterThanOrEqual(0);
  });

  // Reabrir num monitor menor não pode deixar o vídeo maior que a tela.
  it("encolhe a janela para caber numa tela estreita", () => {
    const estreita = { largura: 360, altura: 640 };
    const j = prenderNaTela({ x: 0, y: 0, largura: 800 }, estreita, CABECALHO);
    expect(j.largura).toBeLessThanOrEqual(estreita.largura);
  });

  it("uma janela que já cabe não é mexida", () => {
    const boa: Janela = { x: 100, y: 100, largura: 352 };
    expect(prenderNaTela(boa, TELA, CABECALHO)).toEqual(boa);
  });
});

describe("janelaInicial", () => {
  it("nasce no canto inferior direito, dentro da tela", () => {
    const j = janelaInicial(TELA, CABECALHO);
    expect(j.x + j.largura).toBeLessThanOrEqual(TELA.largura);
    expect(j.y + alturaDe(j.largura, CABECALHO)).toBeLessThanOrEqual(TELA.altura);
    // Canto inferior DIREITO: perto das bordas de baixo e da direita.
    expect(j.x).toBeGreaterThan(TELA.largura / 2);
    expect(j.y).toBeGreaterThan(TELA.altura / 2);
  });

  it("cabe numa tela de celular", () => {
    const celular = { largura: 375, altura: 667 };
    const j = janelaInicial(celular, CABECALHO);
    expect(j.x).toBeGreaterThanOrEqual(0);
    expect(j.largura).toBeLessThanOrEqual(celular.largura);
  });
});

describe("redimensionar", () => {
  const inicial: Janela = { x: 400, y: 300, largura: 400 };

  it("puxar a borda direita cresce, e o canto esquerdo fica onde estava", () => {
    const j = redimensionar(inicial, "e", 100, 0, TELA, CABECALHO);
    expect(j.largura).toBe(500);
    expect(j.x).toBe(inicial.x);
  });

  // A ancoragem é o que se SENTE: sem ela a janela foge sob o cursor.
  it("puxar a borda esquerda cresce mantendo a borda direita parada", () => {
    const direitaAntes = inicial.x + inicial.largura;
    const j = redimensionar(inicial, "o", -100, 0, TELA, CABECALHO);

    expect(j.largura).toBe(500);
    expect(j.x + j.largura).toBe(direitaAntes);
  });

  it("puxar a borda de cima mantém a borda de baixo parada", () => {
    const baixoAntes = inicial.y + alturaDe(inicial.largura, CABECALHO);
    const j = redimensionar(inicial, "n", 0, -50, TELA, CABECALHO);

    expect(j.largura).toBeGreaterThan(inicial.largura);
    expect(j.y + alturaDe(j.largura, CABECALHO)).toBe(baixoAntes);
  });

  it("puxar a borda de baixo cresce, e o topo fica parado", () => {
    const j = redimensionar(inicial, "s", 0, 50, TELA, CABECALHO);
    expect(j.largura).toBeGreaterThan(inicial.largura);
    expect(j.y).toBe(inicial.y);
  });

  // Arrastar uma borda vertical 50px tem que mexer TANTO quanto arrastar uma
  // horizontal os mesmos 50px em área — senão a borda de baixo parece travada.
  it("a borda vertical converte o arraste pela proporção", () => {
    const vertical = redimensionar(inicial, "s", 0, 50, TELA, CABECALHO);
    // 50px de altura em 16:9 valem ~89px de largura.
    expect(vertical.largura).toBe(400 + Math.round(50 / (9 / 16)));
  });

  it("o canto sudoeste cresce para a esquerda ancorando a direita", () => {
    const direitaAntes = inicial.x + inicial.largura;
    const j = redimensionar(inicial, "so", -80, 0, TELA, CABECALHO);
    expect(j.largura).toBe(480);
    expect(j.x + j.largura).toBe(direitaAntes);
  });

  it("respeita o mínimo sem deslocar a janela para fora", () => {
    const j = redimensionar(inicial, "e", -5000, 0, TELA, CABECALHO);
    expect(j.largura).toBe(LARGURA_MIN);
    expect(j.x).toBeGreaterThanOrEqual(0);
  });

  it("respeita o máximo", () => {
    const j = redimensionar(inicial, "e", 5000, 0, TELA, CABECALHO);
    expect(j.largura).toBeLessThanOrEqual(LARGURA_MAX);
  });

  it("o resultado nunca sai da tela", () => {
    for (const dir of ["n", "s", "e", "o", "ne", "no", "se", "so"] as const) {
      for (const d of [-400, -50, 50, 400]) {
        const j = redimensionar(inicial, dir, d, d, TELA, CABECALHO);
        expect(j.x).toBeGreaterThanOrEqual(0);
        expect(j.y).toBeGreaterThanOrEqual(0);
        expect(j.x + j.largura).toBeLessThanOrEqual(TELA.largura);
        expect(j.y + alturaDe(j.largura, CABECALHO)).toBeLessThanOrEqual(TELA.altura);
      }
    }
  });
});

describe("persistência", () => {
  afterEach(() => localStorage.clear());

  it("guarda e devolve a janela", () => {
    const j: Janela = { x: 120, y: 80, largura: 480 };
    gravarJanela(j);
    expect(lerJanela()).toEqual(j);
  });

  it("sem nada guardado, devolve null", () => {
    expect(lerJanela()).toBeNull();
  });

  // Um valor corrompido não pode derrubar a aula — nem posicionar a janela em
  // NaN, que a faria desaparecer sem erro nenhum no console.
  it("ignora lixo guardado em vez de quebrar", () => {
    for (const lixo of ['{"x":1}', "não é json", '{"x":null,"y":2,"largura":3}', "[]"]) {
      localStorage.setItem("academia:janela-video", lixo);
      expect(lerJanela()).toBeNull();
    }
  });
});
