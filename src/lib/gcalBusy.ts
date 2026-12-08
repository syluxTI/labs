/**
 * Port de frontend dos helpers de Google Calendar busy de
 * `supabase/functions/_shared/gcal-busy.ts`. Não dá pra importar o módulo
 * Deno (esm.sh) sob o Vite, então a lógica é espelhada aqui — mantenha as
 * duas versões em sincronia.
 *
 * Usado por `useAggregatedAvailability` pra esconder slots que colidem com
 * eventos Busy do GCal pessoal do consultor (vindos da edge `get-gcal-busy`).
 */

export interface BusyRange {
  /** ISO 8601 com TZ (ex: 2026-05-22T10:00:00-03:00) ou date-only (all-day). */
  start: string;
  end: string;
}

/** Constrói o ISO do slot a partir de date + time locais Brasil (-03:00, sem DST). */
export function slotIsoBrazil(date: string, time: string): string {
  const t = /^\d{2}:\d{2}$/.test(time) ? `${time}:00` : time;
  return `${date}T${t}-03:00`;
}

/**
 * Confere se [slotStart, slotEnd) tem interseção com algum dos `busy`.
 * Converte via Date pra timestamp UTC antes de comparar (cobre TZ
 * diferentes e all-day events, cujo `start`/`end` vêm como date-only).
 */
export function slotOverlapsBusy(
  slotStartIso: string,
  slotEndIso: string,
  busy: BusyRange[],
): boolean {
  const ss = new Date(slotStartIso).getTime();
  const se = new Date(slotEndIso).getTime();
  for (const b of busy) {
    const bs = new Date(b.start).getTime();
    const be = new Date(b.end).getTime();
    if (!Number.isFinite(bs) || !Number.isFinite(be)) continue;
    // Overlap iff NOT (slot termina antes do busy começar OR slot começa depois do busy terminar)
    if (!(se <= bs || ss >= be)) return true;
  }
  return false;
}
