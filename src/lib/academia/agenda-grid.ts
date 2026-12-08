import {
  eachDayOfInterval,
  endOfMonth,
  format,
  isSameDay,
  isWeekend,
  parseISO,
  startOfMonth,
} from "date-fns";
import { isHoliday } from "@/lib/holidays";

/**
 * A grade do mês da agenda, e o estado de cada dia.
 *
 * Isto é uma lib e não um trecho da tela por um motivo prático: o repositório
 * não tem NENHUM teste de tela de agenda — nem para `/core/agenda`, nem para a
 * do consultor. O padrão daqui é extrair a decisão para função pura e testar
 * isso, em vez de renderizar 35 botões no jsdom. As decisões abaixo são as que
 * erram calado: um dia que aceita clique quando não devia, ou uma reunião que
 * não aparece na célula certa.
 */

/** O mínimo que a grade precisa saber de uma reunião. */
export interface ReuniaoNaGrade {
  session_date: string;
  status: string;
}

/** O mínimo que a grade precisa saber de um bloqueio. */
export interface BloqueioNaGrade {
  block_date: string;
}

export interface EstadoDoDia {
  /** Fora do mês corrente — as células de preenchimento do começo. */
  foraDoMes: boolean;
  /** Fim de semana, feriado ou bloqueio: o cadeado. */
  fechado: boolean;
  /** Só o bloqueio manual dá cadeado sólido; feriado e fim de semana são fracos. */
  bloqueioExplicito: boolean;
  /** Quantas reuniões ATIVAS no dia — é o que vira bolinha. */
  reunioes: number;
  /** Canceladas contam à parte: aparecem na lista do dia, não na bolinha. */
  canceladas: number;
  motivoDoCadeado: string | null;
}

/**
 * Os dias que a grade desenha.
 *
 * Preenche só o COMEÇO do mês, nunca o fim: a última linha fica incompleta de
 * propósito, como na agenda do CORE. Devolver as linhas junto evita que a tela
 * recalcule `Math.ceil(dias/7)` para o `gridTemplateRows` e erre por um.
 */
export function gradeDoMes(mes: Date): { dias: Date[]; linhas: number } {
  const inicio = startOfMonth(mes);
  const doMes = eachDayOfInterval({ start: inicio, end: endOfMonth(mes) });

  const vazios = inicio.getDay();
  const antes = Array.from({ length: vazios }, (_, i) => {
    const d = new Date(inicio);
    d.setDate(d.getDate() - (vazios - i));
    return d;
  });

  const dias = [...antes, ...doMes];
  return { dias, linhas: Math.ceil(dias.length / 7) };
}

/** Reuniões ativas — o que ocupa a agenda de verdade. */
const ATIVA = new Set(["scheduled", "confirmed", "completed", "no_show"]);

/**
 * O estado de um dia.
 *
 * `mesCorrente` entra separado porque as células de preenchimento pertencem ao
 * mês anterior e precisam ficar apagadas.
 */
export function estadoDoDia(
  dia: Date,
  mesCorrente: Date,
  reunioes: ReuniaoNaGrade[],
  bloqueios: BloqueioNaGrade[],
): EstadoDoDia {
  const iso = format(dia, "yyyy-MM-dd");
  const doDia = reunioes.filter((r) => r.session_date === iso);

  const bloqueioExplicito = bloqueios.some((b) => b.block_date === iso);
  const feriado = isHoliday(dia);
  const fds = isWeekend(dia);

  return {
    foraDoMes: dia.getMonth() !== mesCorrente.getMonth(),
    fechado: bloqueioExplicito || feriado || fds,
    bloqueioExplicito,
    reunioes: doDia.filter((r) => ATIVA.has(r.status)).length,
    canceladas: doDia.filter((r) => r.status === "cancelled").length,
    motivoDoCadeado: bloqueioExplicito
      ? "Há bloqueio de agenda neste dia"
      : fds
        ? "Fim de semana"
        : feriado
          ? "Feriado"
          : null,
  };
}

/**
 * As reuniões de um dia, na ordem em que a lista mostra.
 *
 * Canceladas por último: elas ficam à vista (uma reunião que some sem rastro
 * confunde mais do que uma riscada), mas não no meio das que ainda valem.
 */
export function reunioesDoDia<T extends ReuniaoNaGrade & { start_time: string }>(
  dia: Date,
  reunioes: T[],
): T[] {
  const iso = format(dia, "yyyy-MM-dd");
  return reunioes
    .filter((r) => r.session_date === iso)
    .sort((a, b) => {
      const cancA = a.status === "cancelled" ? 1 : 0;
      const cancB = b.status === "cancelled" ? 1 : 0;
      if (cancA !== cancB) return cancA - cancB;
      return a.start_time.localeCompare(b.start_time);
    });
}

/**
 * As próximas reuniões, quando nenhum dia está selecionado.
 *
 * Compara por dia e não por instante: uma reunião que começou há dez minutos
 * ainda é "a próxima" para quem está olhando a agenda. Canceladas ficam fora
 * daqui — no dia elas são histórico, na lista de próximas seriam ruído.
 */
export function proximasReunioes<T extends ReuniaoNaGrade & { start_time: string }>(
  reunioes: T[],
  hoje: Date,
  limite = 10,
): T[] {
  const inicioDeHoje = format(hoje, "yyyy-MM-dd");
  return reunioes
    .filter((r) => r.session_date >= inicioDeHoje && r.status !== "cancelled")
    .sort((a, b) =>
      a.session_date === b.session_date
        ? a.start_time.localeCompare(b.start_time)
        : a.session_date.localeCompare(b.session_date),
    )
    .slice(0, limite);
}

/**
 * Reuniões que já passaram e ninguém disse se aconteceram.
 *
 * É o buraco que a Academia tinha: sem tela de agenda, uma devolutiva marcada
 * ficava `scheduled` para sempre, e ninguém sabia se o aluno apareceu. Só
 * entram as que têm data no passado E comparecimento em branco.
 */
export function aguardandoComparecimento<
  T extends ReuniaoNaGrade & { attendance_answer?: string | null },
>(reunioes: T[], hoje: Date): T[] {
  const iso = format(hoje, "yyyy-MM-dd");
  return reunioes.filter(
    (r) =>
      r.session_date < iso &&
      (r.status === "scheduled" || r.status === "confirmed") &&
      !r.attendance_answer,
  );
}

/** Existe reunião ativa neste dia? Usado para avisar antes de bloquear a agenda. */
export function temReuniaoAtiva(dia: Date, reunioes: ReuniaoNaGrade[]): boolean {
  const iso = format(dia, "yyyy-MM-dd");
  return reunioes.some(
    (r) => r.session_date === iso && (r.status === "scheduled" || r.status === "confirmed"),
  );
}

/** O dia da grade que corresponde a uma data ISO, para selecionar vindo de fora. */
export function diaDaGrade(dias: Date[], iso: string): Date | null {
  const alvo = parseISO(iso);
  return dias.find((d) => isSameDay(d, alvo)) ?? null;
}

/**
 * Soma minutos a "HH:MM" ou "HH:MM:SS", devolvendo "HH:MM".
 *
 * O limite na meia-noite não é capricho: sem ele, uma reunião das 23:30 com uma
 * hora de duração "terminaria" às 00:30, e o fim ficaria MENOR que o início. O
 * banco recusaria a linha sem dizer por quê, e a tela mostraria um intervalo
 * invertido antes disso.
 */
export function somarMinutos(hora: string, minutos: number): string {
  const [h, m] = hora.split(":").map(Number);
  const total = h * 60 + m + minutos;
  const limitado = Math.min(total, 23 * 60 + 59);
  const hh = String(Math.floor(limitado / 60)).padStart(2, "0");
  const mm = String(limitado % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

/** Minutos entre duas horas — para a duração já abrir com a atual selecionada. */
export function minutosEntre(inicio: string, fim: string): number {
  const [hi, mi] = inicio.split(":").map(Number);
  const [hf, mf] = fim.split(":").map(Number);
  return hf * 60 + mf - (hi * 60 + mi);
}
