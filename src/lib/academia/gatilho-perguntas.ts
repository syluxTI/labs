import type { Avaliacao, QuestaoPublica } from "@/hooks/academia/useAcademiaAvaliacoes";

/**
 * Qual pergunta do vídeo abre agora.
 *
 * Vive fora do componente porque é a regra mais fácil de errar de toda a
 * Academia e a mais difícil de ver errada: um `find` mal colocado ou uma
 * comparação com o percentual em vez do segundo faz a pergunta abrir na hora
 * errada — ou nunca abrir —, e o sintoma é um aluno travado sem mensagem
 * nenhuma. Aqui é função pura e tem teste.
 *
 * A minutagem é POR QUESTÃO (`questoes.trigger_at_seconds`). O gatilho da
 * avaliação é legado e só entra como reserva para as Perguntas cadastradas
 * antes da mudança — ver 20260918160000.
 */

export interface PosicaoDoVideo {
  /** Segundos desde o início, como vem do `VideoProgressEvent`. */
  positionSeconds: number;
  /** 0–100. Só usado pelas Perguntas antigas, que só tinham percentual. */
  percent: number;
}

/** Gatilho da avaliação usado como reserva, quando a questão não tem o seu. */
type GatilhoDaAvaliacao = Pick<Avaliacao, "trigger_at_seconds" | "trigger_at_percent">;

/**
 * Segundo em que a questão entra, ou `null` quando só há referência em
 * percentual (Pergunta antiga, sem minutagem em nenhum dos dois níveis).
 */
export function segundosDaQuestao(
  questao: Pick<QuestaoPublica, "trigger_at_seconds">,
  avaliacao: GatilhoDaAvaliacao,
): number | null {
  if (questao.trigger_at_seconds != null) return questao.trigger_at_seconds;
  if (avaliacao.trigger_at_seconds != null) return avaliacao.trigger_at_seconds;
  return null;
}

/** true quando o vídeo já passou do ponto em que esta questão entra. */
export function questaoAlcancada(
  questao: Pick<QuestaoPublica, "trigger_at_seconds">,
  avaliacao: GatilhoDaAvaliacao,
  posicao: PosicaoDoVideo,
): boolean {
  const segundos = segundosDaQuestao(questao, avaliacao);
  if (segundos != null) return posicao.positionSeconds >= segundos;
  // Sem minutagem em lugar nenhum: cai no percentual da avaliação e, na falta
  // dele, no fim do vídeo — nunca "no começo", que abriria a pergunta antes de
  // a aula explicar qualquer coisa.
  return posicao.percent >= (avaliacao.trigger_at_percent ?? 100);
}

/**
 * As questões na ordem em que o VÍDEO as encontra, não na ordem de cadastro.
 *
 * Importa quando o aluno retoma a aula no meio: voltando aos 6min com gatilhos
 * em 5:00 e 2:00, ele responde a de 2:00 primeiro, que é a que o conteúdo
 * assumiu resolvida. As sem minutagem (legado em percentual) vão para o fim —
 * o percentual não é comparável com segundo sem saber a duração.
 */
export function perguntasEmOrdemDeVideo<
  T extends Pick<QuestaoPublica, "trigger_at_seconds" | "order_index">,
>(questoes: T[], avaliacao: GatilhoDaAvaliacao): T[] {
  return [...questoes].sort((a, b) => {
    const sa = segundosDaQuestao(a, avaliacao);
    const sb = segundosDaQuestao(b, avaliacao);
    if (sa == null && sb == null) return a.order_index - b.order_index;
    if (sa == null) return 1;
    if (sb == null) return -1;
    return sa === sb ? a.order_index - b.order_index : sa - sb;
  });
}

export interface SelecaoDeRevisao<T> {
  questoes: T[];
  avaliacao: GatilhoDaAvaliacao;
  /** Onde o vídeo estava na leitura anterior. */
  de: PosicaoDoVideo;
  /** Onde ele está agora. */
  para: PosicaoDoVideo;
  /** Ids que o aluno fechou para responder depois — continuam calados. */
  adiadas: ReadonlySet<string>;
}

/**
 * A pergunta cujo ponto o vídeo ACABOU DE CRUZAR — ou null.
 *
 * Serve ao aluno que volta o vídeo para refazer uma pergunta que já respondeu.
 * A pergunta é "o vídeo passou por aqui AGORA?", e a resposta é um intervalo
 * SEMIABERTO, `de < ponto <= para`:
 *
 *   - aberto embaixo, senão o ponto dispararia de novo a cada leitura enquanto
 *     o vídeo estivesse parado exatamente em cima dele;
 *   - fechado em cima, para o quadro que cai bem no segundo do gatilho contar
 *     como cruzamento e não escapar para o quadro seguinte.
 *
 * Só conta para FRENTE. Arrastar a barra para trás atravessa o ponto tanto
 * quanto assistir, mas no sentido em que o aluno ainda não reviu o trecho —
 * interromper ali seria perguntar sobre o que ele acabou de pedir para rever.
 * A pergunta volta quando ele chegar de novo ao ponto, assistindo.
 *
 * `resolvidas` não entra: aqui o cruzamento é o gesto do aluno, e ele vale para
 * pergunta respondida ou não. Quem separa "vale nota" de "é treino" é a
 * `AcademiaAulaPane`, que só usa esta função para o segundo caso — o primeiro
 * é `proximaPerguntaAlcancada`.
 */
export function perguntaCruzadaNoVideo<
  T extends Pick<QuestaoPublica, "id" | "trigger_at_seconds" | "order_index">,
>({ questoes, avaliacao, de, para, adiadas }: SelecaoDeRevisao<T>): T | null {
  return (
    perguntasCruzadasNoVideo({ questoes, avaliacao, de, para }).find(
      (q) => !adiadas.has(q.id),
    ) ?? null
  );
}

export interface SelecaoDeCruzamento<T> {
  questoes: T[];
  avaliacao: GatilhoDaAvaliacao;
  /** Onde o vídeo estava na leitura anterior. */
  de: PosicaoDoVideo;
  /** Onde ele está agora. */
  para: PosicaoDoVideo;
}

/**
 * TODAS as questões cujo ponto o vídeo cruzou entre duas leituras.
 *
 * Mesmo intervalo semiaberto de `perguntaCruzadaNoVideo` (`de < ponto <= para`,
 * só para frente), mas devolvendo a lista inteira em vez da primeira.
 *
 * A diferença importa porque quem chama registra os cruzamentos num conjunto
 * que sobrevive ao quadro: entre duas leituras do player cabe mais de um ponto
 * (um seek, uma aba em segundo plano), e ficar só com o primeiro perderia os
 * outros para sempre — a pergunta dos 5:00 nunca mais abriria porque a dos 2:00
 * consumiu a leitura.
 */
export function perguntasCruzadasNoVideo<
  T extends Pick<QuestaoPublica, "id" | "trigger_at_seconds" | "order_index">,
>({ questoes, avaliacao, de, para }: SelecaoDeCruzamento<T>): T[] {
  if (para.positionSeconds <= de.positionSeconds) return [];

  return perguntasEmOrdemDeVideo(questoes, avaliacao).filter((q) => {
    const segundos = segundosDaQuestao(q, avaliacao);
    // Sem minutagem em segundos não há ponto no vídeo para cruzar: a questão
    // legada em percentual só tem "no fim", e o fim não se revisita.
    if (segundos == null) return false;
    return de.positionSeconds < segundos && segundos <= para.positionSeconds;
  });
}

export interface SelecaoPorCruzamento<T> {
  questoes: T[];
  avaliacao: GatilhoDaAvaliacao;
  /** Ids cujo ponto o vídeo já cruzou NESTA sessão de player. */
  alcancadas: ReadonlySet<string>;
  /** Ids já acertados (ou registrados, quando não há gabarito). */
  resolvidas: ReadonlySet<string>;
  /** Ids que o aluno fechou para responder depois. */
  adiadas: ReadonlySet<string>;
}

/**
 * A primeira pergunta pendente ENTRE AS QUE O VÍDEO CRUZOU nesta sessão.
 *
 * É o portão da tela da aula. Antes ele perguntava "o vídeo já passou daqui?"
 * (um `>=` sobre a posição atual); hoje pergunta "o vídeo passou por aqui?".
 *
 * O defeito que isto tranca: o player do Panda reabria a aula na posição salva,
 * e `>=` era verdadeiro para toda pergunta anterior àquele ponto. Voltar a uma
 * aula parada aos 6min abria a pergunta dos 2:00 IMEDIATAMENTE — antes de o
 * vídeo aparecer, sobre um trecho que o aluno não tinha assistido nesta
 * sessão. Agora o vídeo abre do zero (`pandaEmbedSemRetomada`) e a pergunta só
 * entra quando a reprodução realmente atravessa a minutagem dela.
 *
 * O conjunto `alcancadas` é o que separa isto de um simples `>=` sobre a
 * posição atual: um ponto cruzado enquanto a Atividade estava aberta, ou
 * enquanto outra pergunta ocupava a tela, fica registrado e abre assim que a
 * tela vagar. Sem ele o cruzamento se perderia e a aula ficaria impossível de
 * concluir (`mark_aula_complete` exige todas respondidas) sem nada explicando.
 *
 * Quem arrasta a barra por cima de um ponto sem assistir não é interrompido —
 * também não devia ser, é o pedido. A pergunta continua cobrada: ela volta se
 * ele passar de novo assistindo, está no botão "Responder agora" e a conclusão
 * da aula segue barrada no servidor até ser respondida.
 */
export function proximaPerguntaAlcancada<
  T extends Pick<QuestaoPublica, "id" | "trigger_at_seconds" | "order_index">,
>({ questoes, avaliacao, alcancadas, resolvidas, adiadas }: SelecaoPorCruzamento<T>): T | null {
  return (
    perguntasEmOrdemDeVideo(questoes, avaliacao).find(
      (q) => alcancadas.has(q.id) && !resolvidas.has(q.id) && !adiadas.has(q.id),
    ) ?? null
  );
}
