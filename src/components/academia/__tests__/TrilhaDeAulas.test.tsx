import { describe, expect, it, vi } from "vitest";
import { fireEvent, screen, within } from "@testing-library/react";
import { renderWithProviders } from "@/test/utils";
import { TrilhaDeAulas } from "../TrilhaDeAulas";

const AULAS = [
  { id: "a1", title: "Rituais de gestão", duration: "12:30" },
  { id: "a2", title: "Enxergando o caixa", duration: "08:00", description: "Como ler o extrato" },
  { id: "a3", title: "Contratando o primeiro", duration: "15:00" },
];

/** Cenário típico: a primeira feita, a segunda é a vez, a terceira travada. */
function montar(overrides: Partial<Parameters<typeof TrilhaDeAulas>[0]> = {}) {
  const onAbrirAula = vi.fn();
  renderWithProviders(
    <TrilhaDeAulas
      aulas={AULAS}
      completedAulaIds={new Set(["a1"])}
      isUnlocked={(id) => id !== "a3"}
      proximaAulaId="a2"
      comecou
      onAbrirAula={onAbrirAula}
      contarPorAula={() => ({ perguntas: 0, atividades: 0 })}
      animar={false}
      {...overrides}
    />,
  );
  return { onAbrirAula };
}

describe("TrilhaDeAulas", () => {
  it("mantém a ordem do módulo, com a aula atual NA posição dela", () => {
    montar();
    const itens = screen.getAllByRole("listitem");
    expect(itens).toHaveLength(3);
    // A regressão que isto tranca: a versão anterior tirava a aula atual da
    // lista para virar um cartão acima, e o caminho ficava com um buraco.
    expect(within(itens[1]).getByText("Enxergando o caixa")).toBeInTheDocument();
    expect(within(itens[1]).getByText("Continue de onde parou")).toBeInTheDocument();
  });

  it("a aula bloqueada não é clicável e diz o que fazer", () => {
    const { onAbrirAula } = montar();
    const travada = screen.getByRole("button", { name: /Contratando o primeiro/ });
    expect(travada).toBeDisabled();
    expect(screen.getByText("Conclua a aula anterior para abrir")).toBeInTheDocument();

    fireEvent.click(travada);
    expect(onAbrirAula).not.toHaveBeenCalled();
  });

  it("abrir uma aula liberada avisa quem chamou", () => {
    const { onAbrirAula } = montar();
    fireEvent.click(screen.getByRole("button", { name: /Rituais de gestão/ }));
    expect(onAbrirAula).toHaveBeenCalledWith("a1");
  });

  it("troca a copy quando o aluno ainda não começou", () => {
    montar({ completedAulaIds: new Set(), proximaAulaId: "a1", comecou: false });
    expect(screen.getByText("Comece por aqui")).toBeInTheDocument();
    expect(screen.queryByText("Continue de onde parou")).not.toBeInTheDocument();
  });

  // "12:30" sozinho embaixo de um título lê como horário de uma aula ao vivo.
  it("diz que o tempo é do vídeo, e não um horário", () => {
    montar();
    expect(screen.getByText(/12:30 de vídeo/)).toBeInTheDocument();
    expect(screen.getByText("08:00 de vídeo")).toBeInTheDocument();
  });

  it("módulo sem aulas não desenha trilha nenhuma", () => {
    montar({ aulas: [] });
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});

// Só a aula ATUAL crescia, e ela é uma só no curso: apenas o primeiro módulo
// abria com o vídeo em destaque. A primeira de cada módulo agora também cresce.
describe("a primeira aula de cada módulo", () => {
  it("sai em destaque mesmo quando não é a da vez", () => {
    montar();
    const primeira = screen.getAllByRole("listitem")[0];
    expect(within(primeira).getByText("Primeira aula do módulo")).toBeInTheDocument();
    // Concluída: o convite é para rever, não para começar.
    expect(within(primeira).getByText("Assistir de novo")).toBeInTheDocument();
  });

  it("travada continua travada, só que grande", () => {
    montar({ completedAulaIds: new Set(), isUnlocked: () => false, proximaAulaId: null });
    const primeira = screen.getAllByRole("listitem")[0];
    expect(within(primeira).getByText("Primeira aula do módulo")).toBeInTheDocument();
    expect(within(primeira).getByRole("button")).toBeDisabled();
    expect(within(primeira).queryByText(/Assistir/)).not.toBeInTheDocument();
  });

  it("quando ela é a da vez, vale a tarja da atual e não duas", () => {
    montar({ completedAulaIds: new Set(), proximaAulaId: "a1", comecou: false });
    const primeira = screen.getAllByRole("listitem")[0];
    expect(within(primeira).getByText("Comece por aqui")).toBeInTheDocument();
    expect(within(primeira).queryByText("Primeira aula do módulo")).not.toBeInTheDocument();
  });

  it("as demais aulas continuam na linha compacta", () => {
    montar({ completedAulaIds: new Set(["a1", "a2"]), proximaAulaId: null, isUnlocked: () => true });
    const segunda = screen.getAllByRole("listitem")[1];
    expect(within(segunda).queryByText(/Assistir/)).not.toBeInTheDocument();
    expect(within(segunda).queryByText("Primeira aula do módulo")).not.toBeInTheDocument();
  });
});

describe("a fileira de dados da aula", () => {
  const contagens: Record<string, { perguntas: number; atividades: number }> = {
    a1: { perguntas: 3, atividades: 2 },
    a2: { perguntas: 1, atividades: 1 },
    a3: { perguntas: 0, atividades: 0 },
  };
  const contarPorAula = (id: string) => contagens[id] ?? { perguntas: 0, atividades: 0 };

  it("anuncia duração, atividades e Perguntas antes do clique", () => {
    montar({ contarPorAula });
    const primeira = screen.getAllByRole("listitem")[0];

    expect(within(primeira).getByText("12:30 de vídeo")).toBeInTheDocument();
    expect(within(primeira).getByText("2 atividades")).toBeInTheDocument();
    expect(within(primeira).getByText("3 perguntas")).toBeInTheDocument();
  });

  it("singular no um", () => {
    montar({ contarPorAula });
    const atual = screen.getAllByRole("listitem")[1];
    expect(within(atual).getByText("1 atividade")).toBeInTheDocument();
    expect(within(atual).getByText("1 pergunta")).toBeInTheDocument();
  });

  // Contagem zero não vira item: "0 atividades" ocupa o mesmo espaço que
  // informar presença e não ajuda a decidir nada.
  it("zero não aparece", () => {
    montar({ contarPorAula });
    const travada = screen.getAllByRole("listitem")[2];
    expect(within(travada).queryByText(/atividade/)).not.toBeInTheDocument();
    expect(within(travada).queryByText(/pergunta/)).not.toBeInTheDocument();
    // A duração continua, porque essa a aula tem.
    expect(within(travada).getByText("15:00 de vídeo")).toBeInTheDocument();
  });

  it("conta os materiais anexados à aula", () => {
    montar({
      aulas: [{ id: "a1", title: "Com anexo", duration: "05:00", materiais: [{ id: "m1" }, { id: "m2" }] }],
      completedAulaIds: new Set(),
      proximaAulaId: "a1",
      isUnlocked: () => true,
      contarPorAula,
    });
    expect(screen.getByText("2 materiais")).toBeInTheDocument();
  });

  // Aula sem nada preenchido não pode deixar uma fileira vazia ocupando espaço.
  it("aula sem dado nenhum não desenha a fileira", () => {
    montar({
      aulas: [{ id: "vazia", title: "Sem metadados" }],
      completedAulaIds: new Set(),
      proximaAulaId: "vazia",
      isUnlocked: () => true,
      contarPorAula: () => ({ perguntas: 0, atividades: 0 }),
    });
    expect(screen.queryByText(/de vídeo/)).not.toBeInTheDocument();
  });
});
