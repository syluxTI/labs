import { describe, expect, it } from "vitest";
import {
  FITAS,
  FORCA_DO_CURSOR,
  PERIODO,
  SEM_EMPURRAO,
  VELOCIDADE,
  avancarEmpurrao,
  centroInclinado,
  alturaDaFita,
  decairForca,
  deveAnimar,
  empurrao,
  tempoReduzido,
  type Fita,
} from "@/lib/academia/onda-xmb";

/** Varredura densa: 200 posições × 60 instantes, para cada fita. */
function varrer(fita: Fita, aplicar: (x: number, t: number, y: number) => void) {
  for (let i = 0; i <= 200; i++) {
    const x = i / 200;
    for (let j = 0; j < 60; j++) {
      const t = (j / 60) * PERIODO;
      aplicar(x, t, alturaDaFita(x, t, fita));
    }
  }
}

describe("alturaDaFita", () => {
  // A fita sangrar para fora da faixa é o defeito que aparece na tela como
  // onda passando por cima do título do cartão.
  it("nunca escapa da faixa, em nenhuma fita", () => {
    for (const fita of FITAS) {
      varrer(fita, (x, t, y) => {
        if (y < 0 || y > 1) {
          throw new Error(`fita saiu da faixa: y=${y} em x=${x} t=${t}`);
        }
      });
    }
  });

  it("também não escapa com amplitudes absurdas", () => {
    const exagerada: Fita = {
      componentes: [
        { frequencia: 1, amplitude: 999, fase: 0 },
        { frequencia: 7, amplitude: 500, fase: 2 },
      ],
      centro: 0.5, espessura: 0.1, opacidade: 0.3, velocidade: 0.2,
    };
    varrer(exagerada, (_x, _t, y) => {
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(1);
    });
  });

  it("amplitude zero devolve o centro, sem dividir por zero", () => {
    const parada: Fita = {
      componentes: [{ frequencia: 1, amplitude: 0, fase: 0 }],
      centro: 0.4, espessura: 0.1, opacidade: 0.3, velocidade: 0.1,
    };
    expect(alturaDaFita(0.5, 123, parada)).toBe(0.4);
  });

  // Frequências inteiras fazem cada fita fechar um ciclo na largura do cartão.
  //
  // Com a onda na DIAGONAL as pontas não têm mais a mesma altura — e não devem
  // ter: a fita entra em cima à esquerda e sai embaixo à direita. O que
  // continua tendo de fechar é a ONDULAÇÃO; quem separa as pontas é só a
  // inclinação. Descontando o centro inclinado, a propriedade volta.
  it("a ondulação fecha o ciclo — o que separa as pontas é só a diagonal", () => {
    for (const fita of FITAS) {
      for (const t of [0, 3.7, 100, PERIODO / 3]) {
        const naEsquerda = alturaDaFita(0, t, fita) - centroInclinado(0, fita);
        const naDireita = alturaDaFita(1, t, fita) - centroInclinado(1, fita);
        // A margem muda com o centro, então a amplitude difere; o SINAL e a
        // proporção não.
        expect(Math.sign(naEsquerda)).toBe(Math.sign(naDireita));
      }
    }
  });

  it("a fita desce da esquerda para a direita", () => {
    for (const fita of FITAS) {
      expect(centroInclinado(1, fita)).toBeGreaterThan(centroInclinado(0, fita));
    }
  });

  // Sem limitar o centro, a fita colaria na borda nas pontas da diagonal.
  it("o centro inclinado nunca encosta nas bordas", () => {
    for (const fita of FITAS) {
      for (const x of [-1, 0, 0.5, 1, 2]) {
        expect(centroInclinado(x, fita)).toBeGreaterThanOrEqual(0.05);
        expect(centroInclinado(x, fita)).toBeLessThanOrEqual(0.95);
      }
    }
  });

  // O que mata o efeito: fitas paralelas. Se a distância entre duas fitas for
  // constante ao longo de x, elas nunca se cruzam e viram listras.
  it("fitas diferentes se cruzam em vez de andar em bloco", () => {
    const [a, b] = FITAS;
    const distancias = [];
    for (let i = 0; i <= 50; i++) {
      const x = i / 50;
      distancias.push(alturaDaFita(x, 12, a) - alturaDaFita(x, 12, b));
    }
    const variacao = Math.max(...distancias) - Math.min(...distancias);
    expect(variacao).toBeGreaterThan(0.05);
  });

  it("o desenho muda com o tempo — a onda anda", () => {
    const [fita] = FITAS;
    expect(alturaDaFita(0.3, 0, fita)).not.toBeCloseTo(alturaDaFita(0.3, 5, fita), 4);
  });
});

describe("tempoReduzido", () => {
  // Sem reduzir, `t` cresce enquanto a aba fica aberta e o float de 64 bits
  // perde resolução nas casas decimais — a onda começa a tremer.
  it("mantém o tempo dentro do período", () => {
    expect(tempoReduzido(PERIODO + 3)).toBeCloseTo(3, 10);
    expect(tempoReduzido(PERIODO * 40 + 1.5)).toBeCloseTo(1.5, 8);
  });

  it("reduzir não muda o desenho", () => {
    const [fita] = FITAS;
    const t = PERIODO * 7 + 2.4;
    expect(alturaDaFita(0.6, tempoReduzido(t), fita)).toBeCloseTo(
      alturaDaFita(0.6, 2.4, fita),
      10,
    );
  });
});

describe("deveAnimar", () => {
  const caso = (semMovimento: boolean, visivel: boolean, abaOculta: boolean) =>
    deveAnimar({ semMovimento, visivel, abaOculta });

  it("roda só com o cartão à vista, aba ativa e movimento permitido", () => {
    expect(caso(false, true, false)).toBe(true);
  });

  // Um laço que continua com a aba escondida não aparece na tela — aparece na
  // bateria.
  it("para com a aba oculta", () => {
    expect(caso(false, true, true)).toBe(false);
  });

  it("para com o cartão fora da tela", () => {
    expect(caso(false, false, false)).toBe(false);
  });

  it("movimento reduzido vence tudo", () => {
    expect(caso(true, true, false)).toBe(false);
    expect(caso(true, false, true)).toBe(false);
  });

  it("a tabela inteira, sem surpresa", () => {
    const esperado = [
      [false, false, false, false],
      [false, false, true, false],
      [false, true, false, true],
      [false, true, true, false],
      [true, false, false, false],
      [true, false, true, false],
      [true, true, false, false],
      [true, true, true, false],
    ] as const;
    for (const [sm, vis, oculta, r] of esperado) {
      expect(caso(sm, vis, oculta)).toBe(r);
    }
  });
});

describe("empurrao", () => {
  it("sem cursor, não empurra nada", () => {
    expect(empurrao(0.5, null, 1)).toBe(0);
  });

  it("força zero não empurra, mesmo com cursor em cima", () => {
    expect(empurrao(0.5, 0.5, 0)).toBe(0);
  });

  it("é máximo exatamente sob o cursor", () => {
    expect(empurrao(0.5, 0.5, 1)).toBeCloseTo(1, 10);
    expect(empurrao(0.5, 0.5, 0.4)).toBeCloseTo(0.4, 10);
  });

  it("decai com a distância, dos dois lados igual", () => {
    const perto = empurrao(0.55, 0.5, 1);
    const longe = empurrao(0.75, 0.5, 1);
    expect(perto).toBeGreaterThan(longe);
    // Simétrico: o cursor não tem lado preferido.
    expect(empurrao(0.42, 0.5, 1)).toBeCloseTo(empurrao(0.58, 0.5, 1), 10);
  });

  // Borda dura deixaria um bico visível onde o empurrão começa.
  it("some suave em vez de cortar", () => {
    expect(empurrao(0.9, 0.5, 1)).toBeLessThan(0.01);
    expect(empurrao(0.9, 0.5, 1)).toBeGreaterThanOrEqual(0);
  });
});

describe("alturaDaFita com o cursor", () => {
  // A INVARIANTE QUE PROTEGE O TÍTULO. A fita sair da faixa já aconteceu uma
  // vez e custou uma rodada de conserto; o empurrão torna isso possível de
  // novo, e é este limite que impede.
  it("nunca escapa da faixa, nem com força absurda", () => {
    for (const fita of FITAS) {
      for (const forca of [-50, -1, 1, 50, 1000]) {
        for (let i = 0; i <= 60; i++) {
          const x = i / 60;
          for (const t of [0, 4.2, 77]) {
            const y = alturaDaFita(x, t, fita, empurrao(x, 0.5, forca));
            expect(y).toBeGreaterThanOrEqual(0);
            expect(y).toBeLessThanOrEqual(1);
          }
        }
      }
    }
  });

  it("empurra para BAIXO — longe do cursor, que vem de cima", () => {
    const [fita] = FITAS;
    const semCursor = alturaDaFita(0.5, 3, fita, 0);
    const comCursor = alturaDaFita(0.5, 3, fita, empurrao(0.5, 0.5, 0.5));
    // y cresce para baixo.
    expect(comCursor).toBeGreaterThan(semCursor);
  });

  it("longe do cursor a fita não sente nada", () => {
    const [fita] = FITAS;
    const x = 0.95;
    expect(alturaDaFita(x, 3, fita, empurrao(x, 0.1, 0.5))).toBeCloseTo(
      alturaDaFita(x, 3, fita, 0),
      6,
    );
  });
});

describe("decairForca", () => {
  it("caminha na direção do alvo", () => {
    expect(decairForca(0, 1, 0.05)).toBeGreaterThan(0);
    expect(decairForca(0, 1, 0.05)).toBeLessThan(1);
    expect(decairForca(1, 0, 0.05)).toBeLessThan(1);
  });

  it("assenta no alvo, sem passar dele", () => {
    let f = 0;
    for (let i = 0; i < 200; i++) f = decairForca(f, 1, 0.016);
    expect(f).toBeCloseTo(1, 3);
    expect(f).toBeLessThanOrEqual(1);
  });

  // Quadro sem tempo decorrido não pode mexer em nada — senão o efeito
  // avançaria em quadros duplicados.
  it("dt zero ou negativo não mexe", () => {
    expect(decairForca(0.3, 1, 0)).toBe(0.3);
    expect(decairForca(0.3, 1, -1)).toBe(0.3);
  });

  // O resultado não pode depender da taxa de quadros: a 30fps e a 120fps o
  // efeito tem que levar o mesmo TEMPO.
  it("independe da taxa de quadros", () => {
    let a = 0;
    for (let i = 0; i < 30; i++) a = decairForca(a, 1, 1 / 30);
    let b = 0;
    for (let i = 0; i < 120; i++) b = decairForca(b, 1, 1 / 120);
    expect(a).toBeCloseTo(b, 2);
  });

  it("dt gigante não estoura o alvo", () => {
    expect(decairForca(0, 1, 999)).toBeCloseTo(1, 6);
  });
});

describe("VELOCIDADE", () => {
  // O ritmo mora num número só: sem ele, ajustar a velocidade vira seis edições
  // e a proporção entre as fitas — o que faz umas cruzarem as outras — se perde
  // no caminho.
  it("é o mesmo desenho, só que adiantado no tempo", () => {
    const [fita] = FITAS;
    // Uma fita com a velocidade DIVIDIDA pelo multiplicador anda na velocidade
    // "de antes". Ela em `t * VELOCIDADE` tem que dar a mesma altura que a
    // fita normal em `t`.
    const lenta: Fita = { ...fita, velocidade: fita.velocidade / VELOCIDADE };
    for (const t of [0.4, 3, 11.7]) {
      expect(alturaDaFita(0.3, t, fita)).toBeCloseTo(
        alturaDaFita(0.3, t * VELOCIDADE, lenta),
        10,
      );
    }
  });

  it("acelera de verdade — mais que o dobro", () => {
    expect(VELOCIDADE).toBeGreaterThan(2);
  });
});

describe("avancarEmpurrao", () => {
  const quadro = 1 / 60;

  it("com o cursor presente, ganha força no lugar dele", () => {
    const e = avancarEmpurrao(SEM_EMPURRAO, 0.4, quadro);
    expect(e.x).toBe(0.4);
    expect(e.forca).toBeGreaterThan(0);
  });

  it("segue o cursor enquanto ele anda", () => {
    let e = avancarEmpurrao(SEM_EMPURRAO, 0.2, quadro);
    e = avancarEmpurrao(e, 0.7, quadro);
    expect(e.x).toBe(0.7);
  });

  // O BUG QUE ISTO TRANCA: a versão anterior decaía a força mas passava o
  // cursor como `null` assim que ele saía — e `empurrao()` com cursor nulo
  // devolve zero na hora, seja qual for a força. O decaimento existia e nunca
  // era usado: a onda voltava num quadro só, de forma brusca. As duas peças
  // estavam certas isoladas e erradas juntas, e era a COMPOSIÇÃO que faltava
  // testar.
  it("cursor sai: a força cai devagar, e o LUGAR fica", () => {
    let e = SEM_EMPURRAO;
    for (let i = 0; i < 30; i++) e = avancarEmpurrao(e, 0.6, quadro);
    const noAuge = e.forca;

    e = avancarEmpurrao(e, null, quadro);
    expect(e.x).toBe(0.6);                    // sem isto, o desenho perde a referência
    expect(e.forca).toBeLessThan(noAuge);
    expect(e.forca).toBeGreaterThan(noAuge * 0.8); // some devagar, não de golpe
  });

  it("a volta leva vários quadros, não um", () => {
    let e = SEM_EMPURRAO;
    for (let i = 0; i < 40; i++) e = avancarEmpurrao(e, 0.5, quadro);

    let quadros = 0;
    while (e.forca > 0 && quadros < 600) { e = avancarEmpurrao(e, null, quadro); quadros++; }

    // ~0,25s de constante de tempo: dezenas de quadros, nunca um só.
    expect(quadros).toBeGreaterThan(20);
    expect(quadros).toBeLessThan(120);
  });

  it("no fim zera de vez, para não desenhar um empurrão invisível", () => {
    let e = { x: 0.5, forca: FORCA_DO_CURSOR };
    for (let i = 0; i < 300; i++) e = avancarEmpurrao(e, null, quadro);
    expect(e).toEqual(SEM_EMPURRAO);
  });

  it("voltar com o cursor no meio do recuo retoma sem saltar", () => {
    let e = SEM_EMPURRAO;
    for (let i = 0; i < 30; i++) e = avancarEmpurrao(e, 0.3, quadro);
    for (let i = 0; i < 8; i++) e = avancarEmpurrao(e, null, quadro);
    const noMeio = e.forca;

    e = avancarEmpurrao(e, 0.3, quadro);
    expect(e.forca).toBeGreaterThan(noMeio);
    expect(e.forca).toBeLessThanOrEqual(FORCA_DO_CURSOR);
  });

  it("dt zero não mexe em nada", () => {
    const e = { x: 0.5, forca: 0.3 };
    expect(avancarEmpurrao(e, 0.5, 0)).toEqual(e);
  });
});
