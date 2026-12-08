import { formatarMinutagem } from "./minutagem";

/**
 * Quando as Perguntas de uma aula abrem sozinhas no meio do vídeo.
 *
 * O gatilho vem em uma de duas moedas, e o banco só aceita UMA preenchida
 * (`ck_academia_avaliacao_trigger`):
 *
 * - `trigger_at_seconds`: a MINUTAGEM exata — "aos 3:12". É a forma que o time
 *   de conteúdo usa, porque é onde o assunto realmente termina.
 * - `trigger_at_percent`: a fração da duração — herança do formulário antigo,
 *   ainda válida para as Perguntas já cadastradas.
 *
 * A regra fica aqui, e não no componente da aula, porque decide o momento em
 * que o aluno é interrompido: errar para mais nunca mostra a pergunta, errar
 * para menos mostra antes do conteúdo que ela cobra. Aqui isso entra no vitest.
 */

export interface GatilhoDaPergunta {
  trigger_at_seconds: number | null;
  trigger_at_percent: number | null;
}

/** Onde o vídeo está agora, como o player reporta. */
export interface PontoDoVideo {
  /** 0–100. */
  percent: number;
  /** Posição absoluta, em segundos. */
  segundos: number;
}

/**
 * Percentual a partir do qual a aula já conta como assistida — espelha o
 * `MILESTONE_100` do player e o `COMPLETION_THRESHOLD` da tela da aula.
 */
const LIMIAR_DE_CONCLUSAO = 95;

/**
 * true quando o vídeo já passou do ponto marcado.
 *
 * O fim do vídeo dispara o gatilho de qualquer jeito, e isso não é gentileza: a
 * minutagem é digitada à mão e nada impede um "12:00" num vídeo de nove
 * minutos. Sem esta saída, a aula chegaria ao limiar de conclusão sem nunca ter
 * mostrado as Perguntas — e o aluno levaria um erro seco da RPC
 * `mark_aula_complete`, que exige a aprovação, sem nada na tela explicando o
 * que faltou.
 */
export function gatilhoAlcancado(gatilho: GatilhoDaPergunta, ponto: PontoDoVideo): boolean {
  if (ponto.percent >= LIMIAR_DE_CONCLUSAO) return true;

  if (gatilho.trigger_at_seconds !== null && gatilho.trigger_at_seconds !== undefined) {
    return ponto.segundos >= gatilho.trigger_at_seconds;
  }

  // Sem gatilho nenhum, o ponto é o fim do vídeo: é o que a tela da aula já
  // fazia com `trigger_at_percent ?? 100`, e o CHECK do banco torna o caso raro.
  return ponto.percent >= (gatilho.trigger_at_percent ?? 100);
}

/** Como o gatilho é anunciado ao admin e ao aluno. */
export function descreverGatilho(gatilho: GatilhoDaPergunta): string {
  if (gatilho.trigger_at_seconds !== null && gatilho.trigger_at_seconds !== undefined) {
    return `aos ${formatarMinutagem(gatilho.trigger_at_seconds)}`;
  }
  if (gatilho.trigger_at_percent !== null && gatilho.trigger_at_percent !== undefined) {
    return `aos ${gatilho.trigger_at_percent}% do vídeo`;
  }
  return "no fim do vídeo";
}
