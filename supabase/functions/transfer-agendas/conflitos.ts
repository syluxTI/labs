/**
 * Conflito de agenda na transferência em lote (transfer-agendas). Puro.
 *
 * Conta só SOBREPOSIÇÃO real com um compromisso do destino: reunião que
 * termina às 14h não conflita com outra que começa às 14h. É a mesma régua da
 * core-transfer-meeting — diferente do buffer de 30 min de
 * shared.horario_ocupado_da_pessoa, que serve para oferecer horário novo, não
 * para mover uma reunião que já existe.
 */

/** Horários no formato do Postgres ("HH:MM" ou "HH:MM:SS"). */
export interface Intervalo {
  data: string;
  inicio: string;
  fim: string;
}

export interface Compromisso extends Intervalo {
  /** Texto para o admin: "reunião do CORE das 14:00 às 15:00", "bloqueio: férias"… */
  descricao: string;
}

const hhmmss = (t: string) => (t.length === 5 ? `${t}:00` : t);

/** Primeiro compromisso do destino que sobrepõe a reunião, ou null. */
export function conflitoDe(
  reuniao: Intervalo,
  compromissos: Compromisso[],
): Compromisso | null {
  const inicio = hhmmss(reuniao.inicio);
  const fim = hhmmss(reuniao.fim);
  return compromissos.find(
    (c) => c.data === reuniao.data && hhmmss(c.inicio) < fim && hhmmss(c.fim) > inicio,
  ) ?? null;
}

/** "14:00" a partir de "14:00:00". */
export function hora(t: string): string {
  return t.slice(0, 5);
}
