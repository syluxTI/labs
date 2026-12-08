import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { PerguntasPlayer } from "@/components/academia/PerguntasPlayer";
import type { Avaliacao, QuestaoPublica } from "@/hooks/academia/useAcademiaAvaliacoes";

/**
 * O portão de UMA pergunta: errar não passa, e passar devolve o vídeo.
 *
 * Quem escolhe QUAL pergunta abre é a `AcademiaAulaPane`, pela minutagem — essa
 * regra é função pura e tem teste em `lib/academia/__tests__/gatilho-perguntas`.
 * Aqui o assunto é o laço de dentro: responder, conferir, errar, tentar de novo,
 * acertar, voltar.
 *
 * Os hooks são mockados porque a correção vive no servidor
 * (`academia.verificar_resposta`) — o gabarito não chega ao componente, então
 * não há comparação a testar; o teste dirige o que o servidor responde.
 */

const verificarMock = vi.fn();
const treinarMock = vi.fn();
const submitMock = vi.fn();
const startMutate = vi.fn();

vi.mock("@/hooks/academia/useAcademiaAvaliacoes", () => ({
  useStartTentativa: () => ({ mutate: startMutate, isPending: false }),
  useVerificarResposta: () => ({ mutateAsync: verificarMock, isPending: false }),
  useTreinarResposta: () => ({ mutateAsync: treinarMock, isPending: false }),
  useSubmitTentativa: () => ({ mutateAsync: submitMock, isPending: false }),
}));

const AVALIACAO = {
  id: "av-1",
  title: "Perguntas da aula",
  instructions: null,
  blocks_video: true,
} as unknown as Avaliacao;

function questao(over: Partial<QuestaoPublica> = {}): QuestaoPublica {
  return {
    id: "q-1",
    avaliacao_id: "av-1",
    text: "O que sobra depois do custo variável?",
    description: null,
    input_type: "radio",
    config: {
      options: [
        { id: "a", label: "Margem de contribuição" },
        { id: "b", label: "Faturamento bruto" },
      ],
    },
    points: 1,
    order_index: 0,
    is_required: true,
    trigger_at_seconds: 120,
    ...over,
  } as QuestaoPublica;
}

const acerto = { is_correct: true, points_awarded: 1, explanation: "É a margem.", calc_steps: [] };
const erro = {
  is_correct: false,
  points_awarded: 0,
  explanation: "Faturamento não desconta o custo variável.",
  calc_steps: [],
};

function montar(props: Partial<React.ComponentProps<typeof PerguntasPlayer>> = {}) {
  const onFechar = vi.fn();
  const onAprovado = vi.fn();
  const onResolvida = vi.fn();
  render(
    <PerguntasPlayer
      avaliacao={AVALIACAO}
      questao={questao()}
      ultimaPendente
      onResolvida={onResolvida}
      onFechar={onFechar}
      onAprovado={onAprovado}
      {...props}
    />,
  );
  return { onFechar, onAprovado, onResolvida };
}

/** Marca uma alternativa (Radix expõe o item como role="radio") e confere. */
function responder(indice: number) {
  fireEvent.click(screen.getAllByRole("radio")[indice]);
  fireEvent.click(screen.getByRole("button", { name: /verificar resposta/i }));
}

beforeEach(() => {
  vi.clearAllMocks();
  startMutate.mockImplementation((_id: string, opts?: { onSuccess?: (v: string) => void }) =>
    opts?.onSuccess?.("tentativa-1"),
  );
  submitMock.mockResolvedValue({
    status: "corrigida",
    score: 100,
    max_score: 1,
    passed: true,
  });
});

describe("PerguntasPlayer", () => {
  it("mostra a minutagem em que esta pergunta foi marcada", () => {
    montar({ questao: questao({ trigger_at_seconds: 440 }), ordem: { atual: 2, total: 3 } });
    expect(screen.getByText(/Pergunta 2 de 3/)).toBeInTheDocument();
    expect(screen.getByText(/marcada aos 7min 20s de vídeo/)).toBeInTheDocument();
  });

  it("errar mostra a explicação DAQUELA alternativa e não libera o vídeo", async () => {
    verificarMock.mockResolvedValue(erro);
    const { onFechar, onResolvida } = montar();

    responder(1);

    expect(await screen.findByText("Não foi dessa vez")).toBeInTheDocument();
    expect(screen.getByText("Faturamento não desconta o custo variável.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /responder de novo/i })).toBeInTheDocument();
    // O que trancaria o aluno numa aula respondida errado:
    expect(
      screen.queryByRole("button", { name: /continuar a assistir a aula/i }),
    ).not.toBeInTheDocument();
    expect(submitMock).not.toHaveBeenCalled();
    expect(onResolvida).not.toHaveBeenCalled();
    expect(onFechar).not.toHaveBeenCalled();
  });

  it("responder de novo zera a alternativa escolhida, sem gastar tentativa", async () => {
    verificarMock.mockResolvedValue(erro);
    montar();

    responder(1);
    fireEvent.click(await screen.findByRole("button", { name: /responder de novo/i }));

    await waitFor(() =>
      expect(
        screen.queryByText("Faturamento não desconta o custo variável."),
      ).not.toBeInTheDocument(),
    );
    for (const radio of screen.getAllByRole("radio")) {
      expect(radio).not.toBeChecked();
    }
    expect(screen.getByRole("button", { name: /verificar resposta/i })).toBeDisabled();
    // Uma tentativa só, retomada — nada foi queimado.
    expect(startMutate).toHaveBeenCalledTimes(1);
  });

  it("tentativas são ilimitadas: errar três vezes e acertar na quarta", async () => {
    verificarMock
      .mockResolvedValueOnce(erro)
      .mockResolvedValueOnce(erro)
      .mockResolvedValueOnce(erro)
      .mockResolvedValueOnce(acerto);
    const { onAprovado } = montar();

    for (let i = 0; i < 3; i++) {
      responder(1);
      fireEvent.click(await screen.findByRole("button", { name: /responder de novo/i }));
    }

    responder(0);
    expect(await screen.findByText("Resposta certa")).toBeInTheDocument();
    await waitFor(() => expect(onAprovado).toHaveBeenCalledTimes(1));
    expect(verificarMock).toHaveBeenCalledTimes(4);
  });

  it("acertar a última pendente fecha a tentativa e devolve o vídeo", async () => {
    verificarMock.mockResolvedValue(acerto);
    const { onFechar, onAprovado, onResolvida } = montar();

    responder(0);

    expect(await screen.findByText("Resposta certa")).toBeInTheDocument();
    expect(screen.getByText("É a margem.")).toBeInTheDocument();
    expect(onResolvida).toHaveBeenCalledWith("q-1");
    await waitFor(() => expect(submitMock).toHaveBeenCalledWith("tentativa-1"));
    expect(onAprovado).toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /continuar a assistir a aula/i }));
    expect(onFechar).toHaveBeenCalled();
  });

  it("acertar uma pergunta do MEIO não fecha a tentativa — faltam outras minutagens", async () => {
    verificarMock.mockResolvedValue(acerto);
    const { onFechar, onResolvida } = montar({ ultimaPendente: false });

    responder(0);

    expect(await screen.findByText("Resposta certa")).toBeInTheDocument();
    expect(onResolvida).toHaveBeenCalledWith("q-1");
    // Enviar aqui deixaria as perguntas seguintes sem tentativa aberta.
    expect(submitMock).not.toHaveBeenCalled();

    // A saída é sempre voltar ao vídeo: é ele que leva à pergunta seguinte.
    fireEvent.click(screen.getByRole("button", { name: /continuar a assistir a aula/i }));
    expect(onFechar).toHaveBeenCalled();
  });

  it("questão sem gabarito não tranca — quem julga é uma pessoa", async () => {
    verificarMock.mockResolvedValue({
      is_correct: null,
      points_awarded: null,
      explanation: null,
      calc_steps: [],
    });
    const { onResolvida } = montar();

    responder(0);

    expect(await screen.findByText("Resposta registrada")).toBeInTheDocument();
    expect(onResolvida).toHaveBeenCalledWith("q-1");
    expect(
      screen.getByRole("button", { name: /continuar a assistir a aula/i }),
    ).toBeInTheDocument();
  });

  it("tentativa recusada pelo servidor avisa em vez de prender", async () => {
    startMutate.mockImplementation(
      (_id: string, opts?: { onError?: (e: Error) => void }) =>
        opts?.onError?.(new Error("Sem matrícula ativa na Academia")),
    );
    const onIndisponivel = vi.fn();
    montar({ onIndisponivel });

    expect(screen.getByText("Sem matrícula ativa na Academia")).toBeInTheDocument();
    expect(onIndisponivel).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /voltar para a aula/i })).toBeInTheDocument();
  });
});

/**
 * REVISÃO: o aluno voltou o vídeo e cruzou de novo o ponto de uma pergunta que
 * já respondeu.
 *
 * Quem decide que é revisão é a `AcademiaAulaPane`, pelo cruzamento do ponto —
 * regra pura, testada em `lib/academia/__tests__/gatilho-perguntas`. Aqui o
 * assunto é o que MUDA no laço de dentro quando o portão já foi vencido.
 */
describe("PerguntasPlayer · treino", () => {
  it("não abre tentativa nenhuma", () => {
    // `start_tentativa` recusaria quem já foi aprovado, e a recusa fecharia a
    // revisão que o aluno acabou de pedir.
    montar({ treino: true });
    expect(startMutate).not.toHaveBeenCalled();
    expect(screen.getByText(/Treino · não muda a sua aprovação/)).toBeInTheDocument();
  });

  it("confere por treinar_resposta, sem tocar na nota", async () => {
    treinarMock.mockResolvedValue(acerto);
    const { onResolvida, onAprovado } = montar({ treino: true });

    responder(0);

    expect(await screen.findByText("Resposta certa")).toBeInTheDocument();
    expect(treinarMock).toHaveBeenCalledWith({ questaoId: "q-1", value: "a" });
    // O que não pode acontecer: regravar resposta, reenviar tentativa ou
    // mexer na aprovação que já está registrada.
    expect(verificarMock).not.toHaveBeenCalled();
    expect(submitMock).not.toHaveBeenCalled();
    expect(onResolvida).not.toHaveBeenCalled();
    expect(onAprovado).not.toHaveBeenCalled();
  });

  it("errar em treino também não devolve a aula: só responder de novo", async () => {
    treinarMock.mockResolvedValue(erro);
    const { onFechar } = montar({ treino: true });

    responder(1);

    expect(await screen.findByText("Não foi dessa vez")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /responder de novo/i })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /continuar a assistir a aula/i }),
    ).not.toBeInTheDocument();
    expect(onFechar).not.toHaveBeenCalled();
    expect(submitMock).not.toHaveBeenCalled();
  });

  it("refaz quantas vezes quiser", async () => {
    treinarMock.mockResolvedValue(erro);
    montar({ treino: true });

    for (let volta = 1; volta <= 3; volta++) {
      responder(1);
      expect(await screen.findByText("Não foi dessa vez")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /responder de novo/i }));
      await waitFor(() =>
        expect(screen.queryByText("Não foi dessa vez")).not.toBeInTheDocument(),
      );
    }

    expect(treinarMock).toHaveBeenCalledTimes(3);
    expect(startMutate).not.toHaveBeenCalled();
    expect(submitMock).not.toHaveBeenCalled();
  });
});

describe("PerguntasPlayer · parada com várias perguntas", () => {
  it("mostra o stepper da parada quando há mais de uma pergunta na mesma minutagem", () => {
    montar({
      parada: [
        { id: "q-0", feito: true },
        { id: "q-1", feito: false },
        { id: "q-2", feito: false },
      ],
    });

    expect(
      screen.getByRole("region", { name: "Perguntas desta parada: 2 de 3" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Pergunta 1, respondida")).toBeInTheDocument();
    expect(screen.getByText("Pergunta 2, atual")).toBeInTheDocument();
  });

  it("não mostra o stepper quando a parada tem uma pergunta só", () => {
    montar({ parada: [{ id: "q-1", feito: false }] });
    expect(screen.queryByRole("region", { name: /perguntas desta parada/i })).not.toBeInTheDocument();
  });
});

describe("PerguntasPlayer · avançar dentro da parada", () => {
  it("acertar com outra pergunta na mesma minutagem vai para a próxima sem devolver o vídeo", async () => {
    verificarMock.mockResolvedValue(acerto);
    const onProximaDaParada = vi.fn();
    const { onFechar, onResolvida } = montar({
      ultimaPendente: false,
      parada: [
        { id: "q-1", feito: false },
        { id: "q-2", feito: false },
      ],
      onProximaDaParada,
    });

    responder(0);

    expect(await screen.findByText("Resposta certa")).toBeInTheDocument();
    expect(onResolvida).toHaveBeenCalledWith("q-1");
    expect(screen.getByText("Pergunta 1, respondida")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /continuar a assistir a aula/i }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /próxima pergunta/i }));
    expect(onProximaDaParada).toHaveBeenCalledTimes(1);
    expect(onFechar).not.toHaveBeenCalled();
  });
});
