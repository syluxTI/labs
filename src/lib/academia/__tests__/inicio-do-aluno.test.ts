import { describe, expect, it } from "vitest";
import {
  pendencias,
  proximoPasso,
  resumirDisciplinas,
  type DisciplinaDoInicio,
  type EntradaDasPendencias,
  type EntradaDoPasso,
  type ProximoPasso,
} from "@/lib/academia/inicio-do-aluno";

const aula = (id: string, title = `Aula ${id}`) => ({ id, title });

const ARVORE: DisciplinaDoInicio[] = [
  {
    id: "d1",
    title: "Financeiro",
    modulos: [
      { id: "m1", title: "Fluxo de caixa", aulas: [aula("a1"), aula("a2")] },
      { id: "m2", title: "Precificação", aulas: [aula("a3")] },
    ],
  },
  {
    id: "d2",
    title: "Pessoas",
    modulos: [{ id: "m3", title: "Contratação", aulas: [aula("a4")] }],
  },
];

const TOTAL = 4;

const entradaDoPasso = (over: Partial<EntradaDoPasso> = {}): EntradaDoPasso => ({
  etapa: "trilha",
  disciplinas: ARVORE,
  proximaAula: null,
  concluidas: new Set(),
  devolutivaJaAconteceu: false,
  totalAulas: TOTAL,
  percentAssistido: 0,
  devolutivaMarcada: false,
  ...over,
});

describe("proximoPasso", () => {
  it("cada etapa da jornada tem seu passo", () => {
    expect(proximoPasso(entradaDoPasso({ etapa: "boas_vindas" })).tipo).toBe("boas_vindas");
    expect(proximoPasso(entradaDoPasso({ etapa: "diagnostico" })).tipo).toBe("diagnostico");
    expect(proximoPasso(entradaDoPasso({ etapa: "concluida" })).tipo).toBe("concluida");
  });

  it("na devolutiva, carrega se já há data marcada", () => {
    const semData = proximoPasso(entradaDoPasso({ etapa: "devolutiva" }));
    expect(semData).toEqual({ tipo: "devolutiva", marcada: false });
    const comData = proximoPasso(
      entradaDoPasso({ etapa: "devolutiva", devolutivaMarcada: true }),
    );
    expect(comData).toEqual({ tipo: "devolutiva", marcada: true });
  });

  // A etapa manda mais que a trilha: quem ainda não fez o diagnóstico não pode
  // receber "continue de onde parou" só porque existe aula liberada no mapa.
  it("a etapa vence a próxima aula", () => {
    const r = proximoPasso(
      entradaDoPasso({ etapa: "diagnostico", proximaAula: aula("a1") }),
    );
    expect(r.tipo).toBe("diagnostico");
  });

  it("na trilha, aponta a próxima aula com disciplina e módulo", () => {
    const r = proximoPasso(
      entradaDoPasso({ proximaAula: aula("a3"), percentAssistido: 43 }),
    );
    expect(r).toEqual({
      tipo: "aula",
      aula: aula("a3"),
      disciplina: "Financeiro",
      modulo: "Precificação",
      percentAssistido: 43,
    });
  });

  it("aula fora da árvore não quebra — só fica sem os rótulos", () => {
    const r = proximoPasso(entradaDoPasso({ proximaAula: aula("fantasma") }));
    expect(r).toMatchObject({ tipo: "aula", disciplina: null, modulo: null });
  });

  // OS TRÊS MOTIVOS DE NÃO HAVER PRÓXIMA AULA.
  //
  // É aqui que uma implementação ingênua mente: sem `proximaAula` os três casos
  // são indistinguíveis, e o cartão diria "parabéns, você concluiu a trilha"
  // para quem está travado numa prova ou entrou antes de existir conteúdo.
  it("sem próxima aula porque acabou = concluída", () => {
    const r = proximoPasso(
      entradaDoPasso({ concluidas: new Set(["a1", "a2", "a3", "a4"]) }),
    );
    expect(r.tipo).toBe("trilha_concluida");
  });

  it("sem próxima aula com aulas faltando = travada", () => {
    const r = proximoPasso(entradaDoPasso({ concluidas: new Set(["a1"]) }));
    expect(r.tipo).toBe("trilha_travada");
  });

  it("sem próxima aula porque não há aula publicada = sem conteúdo", () => {
    const r = proximoPasso(entradaDoPasso({ disciplinas: [], totalAulas: 0 }));
    expect(r.tipo).toBe("trilha_sem_conteudo");
  });

  it("árvore ainda carregando não quebra", () => {
    const r = proximoPasso(entradaDoPasso({ disciplinas: undefined, totalAulas: 0 }));
    expect(r.tipo).toBe("trilha_sem_conteudo");
  });
});

const tudoLiberado = { disciplinaLiberada: () => true, aulaLiberada: () => true };

describe("resumirDisciplinas", () => {
  it("conta aulas atravessando os módulos", () => {
    const r = resumirDisciplinas(ARVORE, new Set(["a1"]), tudoLiberado);
    expect(r[0]).toMatchObject({ id: "d1", titulo: "Financeiro", feitas: 1, total: 3 });
    expect(r[1]).toMatchObject({ id: "d2", feitas: 0, total: 1 });
  });

  it("os quatro estados", () => {
    const concluidas = new Set(["a1", "a2", "a3"]);
    const r = resumirDisciplinas(ARVORE, concluidas, tudoLiberado);
    expect(r[0].estado).toBe("concluida");
    expect(r[1].estado).toBe("disponivel");

    expect(resumirDisciplinas(ARVORE, new Set(["a1"]), tudoLiberado)[0].estado).toBe("em_curso");
    expect(
      resumirDisciplinas(ARVORE, new Set(), {
        ...tudoLiberado,
        disciplinaLiberada: () => false,
      })[0].estado,
    ).toBe("bloqueada");
  });

  // Divisão por zero acontece de verdade: disciplina criada antes de ter aula.
  // Sem `percentualTrilha` isto sai como "NaN%" na tela.
  it("disciplina sem aula não vira NaN nem 'concluída'", () => {
    const vazia: DisciplinaDoInicio[] = [{ id: "d9", title: "Nova", modulos: [] }];
    const r = resumirDisciplinas(vazia, new Set(), tudoLiberado)[0];
    expect(r.percentual).toBe(0);
    expect(r.estado).toBe("disponivel");
    expect(r.aulaParaAbrir).toBeNull();
  });

  it("percentual acompanha o que foi feito", () => {
    expect(resumirDisciplinas(ARVORE, new Set(["a4"]), tudoLiberado)[1].percentual).toBe(100);
    expect(resumirDisciplinas(ARVORE, new Set(["a1"]), tudoLiberado)[0].percentual).toBe(33);
  });

  it("abre na primeira liberada que falta, não na primeira da lista", () => {
    const r = resumirDisciplinas(ARVORE, new Set(["a1"]), tudoLiberado)[0];
    expect(r.aulaParaAbrir).toBe("a2");
  });

  it("disciplina inteira feita ainda abre — na primeira aula", () => {
    const r = resumirDisciplinas(ARVORE, new Set(["a1", "a2", "a3"]), tudoLiberado)[0];
    expect(r.aulaParaAbrir).toBe("a1");
  });

  // Bloqueada com link seria cadeado que abre: o servidor recusa depois.
  it("disciplina bloqueada não devolve aula para abrir", () => {
    const r = resumirDisciplinas(ARVORE, new Set(), {
      ...tudoLiberado,
      disciplinaLiberada: () => false,
    })[0];
    expect(r.aulaParaAbrir).toBeNull();
  });

  it("pula aula ainda trancada dentro de disciplina liberada", () => {
    const r = resumirDisciplinas(ARVORE, new Set(), {
      disciplinaLiberada: () => true,
      aulaLiberada: (id) => id !== "a1",
    })[0];
    expect(r.aulaParaAbrir).toBe("a2");
  });

  it("lista vazia e indefinida", () => {
    expect(resumirDisciplinas([], new Set(), tudoLiberado)).toEqual([]);
    expect(resumirDisciplinas(undefined, new Set(), tudoLiberado)).toEqual([]);
  });
});

const NA_TRILHA: ProximoPasso = { tipo: "trilha_travada" };

const entradaDasPendencias = (
  over: Partial<EntradaDasPendencias> = {},
): EntradaDasPendencias => ({
  passo: NA_TRILHA,
  etapa: "trilha",
  disciplinas: ARVORE,
  concluidas: new Set(),
  devolutivaMarcada: false,
  naoLidas: 0,
  moduloLiberado: () => true,
  moduloVencido: () => false,
  provaDoModulo: () => null,
  atividadesDoModulo: () => [],
  aprovadoEm: () => false,
  entregue: () => false,
  ...over,
});

describe("pendencias", () => {
  it("nada pendente devolve lista vazia — a faixa some", () => {
    expect(pendencias(entradaDasPendencias())).toEqual([]);
  });

  // A REGRA QUE EVITA A TELA REPETIDA: o cartão de cima já diz "faça o
  // diagnóstico"; listá-lo de novo logo abaixo é a mesma frase duas vezes.
  it("não repete o que o cartão de cima já está dizendo", () => {
    const comum = { etapa: "diagnostico" as const };
    expect(
      pendencias(entradaDasPendencias({ ...comum, passo: { tipo: "diagnostico" } })),
    ).toEqual([]);
    expect(
      pendencias(entradaDasPendencias({ ...comum, passo: NA_TRILHA })),
    ).toEqual([{ tipo: "diagnostico" }]);
  });

  it("devolutiva sem data só entra quando o cartão fala de outra coisa", () => {
    expect(
      pendencias(
        entradaDasPendencias({
          etapa: "devolutiva",
          passo: { tipo: "devolutiva", marcada: false },
        }),
      ),
    ).toEqual([]);
    expect(
      pendencias(entradaDasPendencias({ etapa: "devolutiva", passo: NA_TRILHA })),
    ).toEqual([{ tipo: "devolutiva_sem_data" }]);
  });

  it("devolutiva já marcada não é pendência", () => {
    const r = pendencias(
      entradaDasPendencias({ etapa: "devolutiva", passo: NA_TRILHA, devolutivaMarcada: true }),
    );
    expect(r).toEqual([]);
  });

  // O CASO QUE MAIS ERRA: cobrar a prova de um módulo em que ainda faltam
  // aulas. A prova nem abre — o servidor a mantém trancada — então a linha
  // seria uma cobrança impossível de cumprir.
  it("prova de módulo só com as aulas todas concluídas", () => {
    const prova = (id: string) => (id === "m1" ? { id: "p1" } : null);
    const semAulas = pendencias(entradaDasPendencias({ provaDoModulo: prova }));
    expect(semAulas).toEqual([]);

    const comAulas = pendencias(
      entradaDasPendencias({ provaDoModulo: prova, concluidas: new Set(["a1", "a2"]) }),
    );
    expect(comAulas).toEqual([
      { tipo: "prova_modulo", moduloId: "m1", moduloTitulo: "Fluxo de caixa", avaliacaoId: "p1" },
    ]);
  });

  it("prova já aprovada, ou módulo vencido, saem da lista", () => {
    const base = {
      provaDoModulo: (id: string) => (id === "m1" ? { id: "p1" } : null),
      concluidas: new Set(["a1", "a2"]),
    };
    expect(
      pendencias(entradaDasPendencias({ ...base, aprovadoEm: (id) => id === "p1" })),
    ).toEqual([]);
    expect(
      pendencias(entradaDasPendencias({ ...base, moduloVencido: (id) => id === "m1" })),
    ).toEqual([]);
  });

  it("módulo ainda trancado não cobra nada", () => {
    const r = pendencias(
      entradaDasPendencias({
        moduloLiberado: () => false,
        provaDoModulo: () => ({ id: "p1" }),
        concluidas: new Set(["a1", "a2", "a3", "a4"]),
        atividadesDoModulo: () => [{ id: "x1", title: "Atividade" }],
      }),
    );
    expect(r).toEqual([]);
  });

  it("atividade não entregue vira pendência; entregue, não", () => {
    const atividades = (id: string) =>
      id === "m2" ? [{ id: "x1", title: "Planilha de preços" }] : [];
    expect(pendencias(entradaDasPendencias({ atividadesDoModulo: atividades }))).toEqual([
      {
        tipo: "atividade_modulo",
        moduloId: "m2",
        moduloTitulo: "Precificação",
        avaliacaoId: "x1",
        titulo: "Planilha de preços",
      },
    ]);
    expect(
      pendencias(
        entradaDasPendencias({ atividadesDoModulo: atividades, entregue: (id) => id === "x1" }),
      ),
    ).toEqual([]);
  });

  it("mensagens não lidas entram só quando há alguma", () => {
    expect(pendencias(entradaDasPendencias({ naoLidas: 0 }))).toEqual([]);
    expect(pendencias(entradaDasPendencias({ naoLidas: 3 }))).toEqual([
      { tipo: "mensagens", quantidade: 3 },
    ]);
  });

  // A ordem é a da urgência: o que trava a jornada inteira vem antes do que
  // trava um módulo, e o recado da equipe fecha a lista.
  it("ordena do que mais trava para o que menos trava", () => {
    const r = pendencias(
      entradaDasPendencias({
        etapa: "diagnostico",
        passo: NA_TRILHA,
        concluidas: new Set(["a1", "a2"]),
        provaDoModulo: (id) => (id === "m1" ? { id: "p1" } : null),
        atividadesDoModulo: (id) => (id === "m2" ? [{ id: "x1", title: "Planilha" }] : []),
        naoLidas: 2,
      }),
    );
    expect(r.map((p) => p.tipo)).toEqual([
      "diagnostico",
      "prova_modulo",
      "atividade_modulo",
      "mensagens",
    ]);
  });

  it("árvore indefinida não quebra", () => {
    expect(pendencias(entradaDasPendencias({ disciplinas: undefined }))).toEqual([]);
  });
});

// O estado que a tela não sabia nomear: a conversa já foi, o relatório não. Sem
// ele o cartão prometeria "depois dela sua trilha abre" sobre uma reunião que
// já aconteceu, por tempo indeterminado.
describe("aguardando o relatório", () => {
  it("depois da devolutiva, o passo deixa de ser a devolutiva", () => {
    expect(
      proximoPasso(
        entradaDoPasso({ etapa: "devolutiva", devolutivaMarcada: true, devolutivaJaAconteceu: true }),
      ),
    ).toEqual({ tipo: "aguardando_relatorio" });
  });

  it("antes dela, continua sendo a devolutiva", () => {
    expect(
      proximoPasso(
        entradaDoPasso({ etapa: "devolutiva", devolutivaMarcada: true, devolutivaJaAconteceu: false }),
      ),
    ).toEqual({ tipo: "devolutiva", marcada: true });
  });

  it("sem devolutiva marcada, o passo é marcar", () => {
    expect(
      proximoPasso(
        entradaDoPasso({ etapa: "devolutiva", devolutivaMarcada: false, devolutivaJaAconteceu: false }),
      ),
    ).toEqual({ tipo: "devolutiva", marcada: false });
  });
});
