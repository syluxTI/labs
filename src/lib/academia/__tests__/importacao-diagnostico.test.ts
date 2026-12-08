import { describe, it, expect } from "vitest";
import {
  contarPerguntas,
  diffContraProposta,
  normalizarPayloadIA,
  slugify,
  validarRascunho,
  type Rascunho,
} from "@/lib/academia/importacao-diagnostico";

describe("slugify", () => {
  it("tira acentos em vez de trocá-los por hífen", () => {
    expect(slugify("Gestão")).toBe("gestao");
    expect(slugify("Operação e Logística")).toBe("operacao-e-logistica");
    expect(slugify("Saúde do Caixa")).toBe("saude-do-caixa");
  });

  it("normaliza pontuação e espaços", () => {
    expect(slugify("  Vendas / Comercial  ")).toBe("vendas-comercial");
    expect(slugify("1. Diagnóstico Inicial")).toBe("1-diagnostico-inicial");
  });

  // O slice de 60 pode cair em cima de um separador; um slug terminado em
  // hífen é feio e ainda colide com o próximo truncado no mesmo ponto.
  it("não deixa hífen solto ao truncar", () => {
    const s = slugify("a".repeat(59) + " palavra");
    expect(s.endsWith("-")).toBe(false);
    expect(s.length).toBeLessThanOrEqual(60);
  });

  it("nunca devolve vazio", () => {
    expect(slugify("")).toBe("bloco");
    expect(slugify("!!!")).toBe("bloco");
  });
});

describe("normalizarPayloadIA", () => {
  const payload = {
    blocos: [
      {
        t: "Gestão Financeira",
        d: "Rotina de caixa",
        q: [
          { x: "Acompanho o fluxo de caixa.", d: null, i: "escala", o: null, p: 1 },
          { x: "Qual o faturamento médio?", d: null, i: "moeda", o: null, p: 1 },
        ],
      },
      {
        t: "Processo Comercial",
        d: null,
        q: [{ x: "Quais canais usa?", d: null, i: "escolha_multipla", o: ["Loja", "Online"], p: 2 }],
      },
    ],
  };

  it("converte o formato curto no longo", () => {
    const r = normalizarPayloadIA(payload);
    expect(r.blocos).toHaveLength(2);
    expect(r.blocos[0]).toMatchObject({
      title: "Gestão Financeira",
      slug: "gestao-financeira",
      description: "Rotina de caixa",
    });
    expect(r.blocos[0].perguntas[0]).toMatchObject({
      text: "Acompanho o fluxo de caixa.",
      input_type: "escala",
      is_required: true,
      pagina: 1,
    });
  });

  it("carrega as alternativas para config.opcoes", () => {
    const r = normalizarPayloadIA(payload);
    expect(r.blocos[1].perguntas[0].config).toEqual({ opcoes: ["Loja", "Online"] });
  });

  // Um `escala` com opcoes penduradas não significa nada no QuestionCard e
  // confunde o editor da prévia — o modelo às vezes preenche `o` por inércia.
  it("descarta opções em tipo que não as usa", () => {
    const r = normalizarPayloadIA({
      blocos: [{ t: "X", q: [{ x: "P", i: "escala", o: ["a", "b"] }] }],
    });
    expect(r.blocos[0].perguntas[0].config).toEqual({});
  });

  // O enum do tool tem 10 valores, mas nada garante que a resposta respeite —
  // e um input_type desconhecido faz a RPC levantar exceção na hora de aplicar.
  it("tipo desconhecido cai em escala", () => {
    const r = normalizarPayloadIA({ blocos: [{ t: "X", q: [{ x: "P", i: "carrossel" }] }] });
    expect(r.blocos[0].perguntas[0].input_type).toBe("escala");
  });

  it("gera ids distintos para blocos e perguntas", () => {
    const r = normalizarPayloadIA(payload);
    const ids = [
      ...r.blocos.map((b) => b.id),
      ...r.blocos.flatMap((b) => b.perguntas.map((q) => q.id)),
    ];
    expect(new Set(ids).size).toBe(ids.length);
  });

  // O PDF repetir título de seção é comum; slug é UNIQUE no banco.
  it("deduplica slugs iguais dentro da própria proposta", () => {
    const r = normalizarPayloadIA({
      blocos: [
        { t: "Vendas", q: [{ x: "A", i: "escala" }] },
        { t: "Vendas", q: [{ x: "B", i: "escala" }] },
        { t: "Vendas", q: [{ x: "C", i: "escala" }] },
      ],
    });
    expect(r.blocos.map((b) => b.slug)).toEqual(["vendas", "vendas-2", "vendas-3"]);
  });

  it("bloco sem título ganha um nome posicional", () => {
    const r = normalizarPayloadIA({ blocos: [{ q: [{ x: "P", i: "escala" }] }] });
    expect(r.blocos[0].title).toBe("Bloco 1");
  });

  it("aguenta payload nulo ou malformado", () => {
    expect(normalizarPayloadIA(null).blocos).toEqual([]);
    expect(normalizarPayloadIA({}).blocos).toEqual([]);
    expect(normalizarPayloadIA({ blocos: [{ t: "X" }] }).blocos[0].perguntas).toEqual([]);
  });

  it("descrição vazia vira null, não string vazia", () => {
    const r = normalizarPayloadIA({ blocos: [{ t: "X", d: "  ", q: [{ x: "P", d: "", i: "escala" }] }] });
    expect(r.blocos[0].description).toBeNull();
    expect(r.blocos[0].perguntas[0].description).toBeNull();
  });
});

describe("validarRascunho", () => {
  const bloco = (perguntas: any[]) => ({
    blocos: [{ id: "b1", title: "T", slug: "t", description: null, perguntas }],
  }) as Rascunho;

  it("aceita rascunho íntegro", () => {
    expect(
      validarRascunho(
        bloco([{ id: "q1", text: "A", description: null, input_type: "escala", config: {}, is_required: true }]),
      ),
    ).toEqual([]);
  });

  it("reclama de rascunho sem nenhuma pergunta", () => {
    expect(validarRascunho({ blocos: [] })[0].mensagem).toMatch(/Nenhuma pergunta/);
  });

  it("reclama de enunciado vazio", () => {
    const p = validarRascunho(
      bloco([{ id: "q1", text: "   ", description: null, input_type: "escala", config: {}, is_required: true }]),
    );
    expect(p[0]).toMatchObject({ perguntaId: "q1" });
    expect(p[0].mensagem).toMatch(/enunciado/);
  });

  // Uma escolha com 0 ou 1 alternativa passa pela RPC (config é jsonb livre) e
  // vira um campo inutilizável na tela do aluno.
  it("reclama de escolha com menos de 2 alternativas", () => {
    const p = validarRascunho(
      bloco([
        {
          id: "q1",
          text: "A",
          description: null,
          input_type: "escolha_unica",
          config: { opcoes: ["só uma"] },
          is_required: true,
        },
      ]),
    );
    expect(p[0].mensagem).toMatch(/2 alternativas/);
  });

  it("ignora o que está marcado como removido", () => {
    const p = validarRascunho(
      bloco([
        { id: "q1", text: "", description: null, input_type: "escala", config: {}, is_required: true, removida: true },
        { id: "q2", text: "ok", description: null, input_type: "escala", config: {}, is_required: true },
      ]),
    );
    expect(p).toEqual([]);
  });

  it("não reclama do título de bloco que será descartado por estar vazio", () => {
    const r: Rascunho = {
      blocos: [
        { id: "b1", title: "", slug: "x", description: null, perguntas: [] },
        {
          id: "b2",
          title: "T",
          slug: "t",
          description: null,
          perguntas: [
            { id: "q1", text: "A", description: null, input_type: "escala", config: {}, is_required: true },
          ],
        },
      ],
    };
    expect(validarRascunho(r)).toEqual([]);
  });
});

describe("contarPerguntas", () => {
  it("conta só o que sobrevive ao filtro", () => {
    const r: Rascunho = {
      blocos: [
        {
          id: "b1",
          title: "T",
          slug: "t",
          description: null,
          perguntas: [
            { id: "q1", text: "A", description: null, input_type: "escala", config: {}, is_required: true },
            { id: "q2", text: "B", description: null, input_type: "escala", config: {}, is_required: true, removida: true },
          ],
        },
        {
          id: "b2",
          title: "U",
          slug: "u",
          description: null,
          removido: true,
          perguntas: [
            { id: "q3", text: "C", description: null, input_type: "escala", config: {}, is_required: true },
          ],
        },
      ],
    };
    expect(contarPerguntas(r)).toBe(1);
  });
});

describe("diffContraProposta", () => {
  const proposta = {
    blocos: [
      {
        t: "Gestão",
        q: [
          { x: "Pergunta um", i: "escala" },
          { x: "Pergunta dois", i: "escala" },
        ],
      },
    ],
  };

  it("um rascunho intocado não acusa mudança", () => {
    expect(diffContraProposta(normalizarPayloadIA(proposta), proposta)).toEqual({
      blocosRemovidos: 0,
      perguntasRemovidas: 0,
      perguntasEditadas: 0,
      tiposTrocados: 0,
    });
  });

  it("conta edição de texto e troca de tipo separadamente", () => {
    const r = normalizarPayloadIA(proposta);
    r.blocos[0].perguntas[0].text = "Pergunta um, reescrita";
    r.blocos[0].perguntas[1].input_type = "texto";
    const d = diffContraProposta(r, proposta);
    expect(d.perguntasEditadas).toBe(1);
    expect(d.tiposTrocados).toBe(1);
  });

  it("conta removidas", () => {
    const r = normalizarPayloadIA(proposta);
    r.blocos[0].perguntas[1].removida = true;
    expect(diffContraProposta(r, proposta).perguntasRemovidas).toBe(1);
  });

  // Os ids são regenerados a cada normalização e não sobrevivem ao ida-e-volta
  // pelo banco: casar por id daria "tudo editado" em todo rascunho recarregado.
  it("casa por posição, não por id", () => {
    const r = normalizarPayloadIA(proposta); // ids novos, conteúdo idêntico
    expect(diffContraProposta(r, proposta).perguntasEditadas).toBe(0);
  });
});
