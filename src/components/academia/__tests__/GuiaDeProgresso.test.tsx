import { beforeAll, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { GuiaDeProgresso, type GuiaDeProgressoProps } from "@/components/academia/GuiaDeProgresso";

/**
 * As CONTAS já são testadas em `lib/academia/__tests__/guia-progresso`. Aqui o
 * assunto é o que o aluno vê: o estado de cada nó, o selo do módulo concluído,
 * o portão da prova e — o mais importante — o que NÃO aparece.
 */

beforeAll(() => {
  // jsdom não tem ResizeObserver com `contentRect`. O mock global de
  // `src/test/setup.ts` nunca dispara o callback, então a largura fica em zero
  // — que é justamente o caminho do piso de "1 nó por linha". Bom: o teste
  // exercita o primeiro quadro real.
});

const DISCIPLINAS = [
  {
    id: "d1",
    title: "Gestão Financeira",
    modulos: [
      {
        id: "m1",
        title: "Módulo 1",
        aulas: [
          { id: "a1", title: "Rituais" },
          { id: "a2", title: "Caixa" },
        ],
      },
      { id: "m2", title: "Módulo 2", aulas: [{ id: "a3", title: "Preço" }] },
    ],
  },
  {
    id: "d2",
    title: "Gestão de Pessoas",
    modulos: [{ id: "m3", title: "Módulo 3", aulas: [{ id: "a4", title: "Contratar" }] }],
  },
];

function montar(over: Partial<GuiaDeProgressoProps> = {}) {
  const onAbrirAula = vi.fn();
  const onAbrirProva = vi.fn();
  render(
    <GuiaDeProgresso
      disciplinas={DISCIPLINAS}
      concluidas={new Set(["a1"])}
      aulaAtualId="a2"
      aulaLiberada={(id) => id !== "a3"}
      moduloVencido={() => false}
      disciplinaLiberada={(id) => id === "d1"}
      motivo={() => "Conclua a disciplina anterior"}
      onAbrirAula={onAbrirAula}
      provaDaDisciplina={() => null}
      aprovadoEm={() => false}
      onAbrirProva={onAbrirProva}
      {...over}
    />,
  );
  return { onAbrirAula, onAbrirProva };
}

describe("GuiaDeProgresso", () => {
  it("mostra cada aula com o estado do aluno", () => {
    montar();
    expect(screen.getByLabelText("Rituais — concluída")).toBeInTheDocument();
    expect(screen.getByLabelText("Caixa — onde você está")).toBeInTheDocument();
    expect(screen.getByLabelText("Preço — trancada")).toBeInTheDocument();
  });

  it("clicar numa aula liberada abre a aula", () => {
    const { onAbrirAula } = montar();
    fireEvent.click(screen.getByLabelText("Caixa — onde você está"));
    expect(onAbrirAula).toHaveBeenCalledWith("a2");
  });

  it("a aula trancada não é clicável", () => {
    const { onAbrirAula } = montar();
    const travada = screen.getByLabelText("Preço — trancada");
    expect(travada).toBeDisabled();
    fireEvent.click(travada);
    expect(onAbrirAula).not.toHaveBeenCalled();
  });

  // O guia mostra SÓ a disciplina em curso. Despejar as outras é exatamente o
  // que desmotiva, e é o motivo de o recurso existir.
  it("não lista os módulos nem as aulas das outras disciplinas", () => {
    montar();
    expect(screen.getByText("Módulo 1")).toBeInTheDocument();
    expect(screen.queryByText("Módulo 3")).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Contratar/)).not.toBeInTheDocument();
  });

  it("as outras disciplinas aparecem como porta fechada, com o motivo", () => {
    montar();
    expect(screen.getByText("Gestão de Pessoas")).toBeInTheDocument();
    expect(screen.getByText("Conclua a disciplina anterior")).toBeInTheDocument();
  });

  it("módulo vencido pelo servidor ganha o selo de concluído", () => {
    montar({ moduloVencido: (id) => id === "m1" });
    expect(screen.getByText("Concluído")).toBeInTheDocument();
  });

  it("módulo em curso mostra a contagem em vez do selo", () => {
    montar();
    expect(screen.getByText("1 de 2 aulas")).toBeInTheDocument();
  });
});

describe("o portão da prova", () => {
  const prova = { id: "p1", title: "Prova da disciplina" };

  // É o estado da PRODUÇÃO hoje: zero provas cadastradas. Um troféu que não
  // abre nada seria pior que nenhum troféu.
  it("sem prova publicada, o caminho fecha sem troféu", () => {
    montar();
    expect(screen.queryByLabelText(/Prova/)).not.toBeInTheDocument();
  });

  it("com prova e módulos pendentes, o portão aparece trancado", () => {
    const { onAbrirProva } = montar({ provaDaDisciplina: () => prova });
    const no = screen.getByLabelText(/Prova da disciplina — conclua os módulos antes/);
    expect(no).toBeDisabled();
    fireEvent.click(no);
    expect(onAbrirProva).not.toHaveBeenCalled();
  });

  it("com todos os módulos vencidos, o portão abre", () => {
    const { onAbrirProva } = montar({
      provaDaDisciplina: () => prova,
      moduloVencido: () => true,
    });
    fireEvent.click(screen.getByLabelText("Prova da disciplina"));
    expect(onAbrirProva).toHaveBeenCalledWith(prova);
  });

  it("aprovado, o portão fica marcado", () => {
    montar({
      provaDaDisciplina: () => prova,
      moduloVencido: () => true,
      aprovadoEm: () => true,
    });
    expect(screen.getByLabelText("Prova da disciplina — aprovado")).toBeInTheDocument();
  });
});

describe("degradação", () => {
  // A produção tem UMA disciplina só. A seção de outras não pode deixar título
  // órfão nem borda pendurada.
  it("com uma disciplina só, não há seção de outras", () => {
    montar({ disciplinas: [DISCIPLINAS[0]] });
    expect(screen.queryByText("Gestão de Pessoas")).not.toBeInTheDocument();
    expect(screen.queryByText("Conclua a disciplina anterior")).not.toBeInTheDocument();
  });

  it("sem nenhuma disciplina liberada, não desenha nada", () => {
    const { container } = render(
      <GuiaDeProgresso
        disciplinas={DISCIPLINAS}
        concluidas={new Set()}
        aulaAtualId={null}
        aulaLiberada={() => false}
        moduloVencido={() => false}
        disciplinaLiberada={() => false}
        motivo={() => null}
        onAbrirAula={vi.fn()}
        provaDaDisciplina={() => null}
        aprovadoEm={() => false}
        onAbrirProva={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("árvore vazia não quebra", () => {
    const { container } = render(
      <GuiaDeProgresso
        disciplinas={[]}
        concluidas={new Set()}
        aulaAtualId={null}
        aulaLiberada={() => true}
        moduloVencido={() => false}
        disciplinaLiberada={() => true}
        motivo={() => null}
        onAbrirAula={vi.fn()}
        provaDaDisciplina={() => null}
        aprovadoEm={() => false}
        onAbrirProva={vi.fn()}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
