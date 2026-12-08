import { addDays, startOfDay } from "date-fns";

/**
 * Compute Easter Sunday for a given year using the
 * Meeus/Jones/Butcher algorithm (valid for Gregorian calendar).
 */
function computeEaster(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31); // 3 = March, 4 = April
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(year, month - 1, day);
}

/**
 * Returns all Brazilian national holidays for a given year.
 */
export function getBrazilianHolidays(year: number): Date[] {
  const easter = computeEaster(year);

  const goodFriday = addDays(easter, -2);
  const corpusChristi = addDays(easter, 60);

  return [
    // Fixed holidays
    new Date(year, 0, 1),   // Confraternização Universal
    new Date(year, 3, 21),  // Tiradentes
    new Date(year, 4, 1),   // Dia do Trabalho
    new Date(year, 8, 7),   // Independência do Brasil
    new Date(year, 9, 12),  // Nossa Senhora Aparecida
    new Date(year, 10, 2),  // Finados
    new Date(year, 10, 15), // Proclamação da República
    new Date(year, 10, 20), // Consciência Negra
    new Date(year, 11, 25), // Natal
    // Moveable holidays
    goodFriday,
    corpusChristi,
  ];
}

const holidayCache = new Map<number, Set<string>>();

function getHolidaySet(year: number): Set<string> {
  if (!holidayCache.has(year)) {
    const set = new Set<string>();
    for (const d of getBrazilianHolidays(year)) {
      set.add(startOfDay(d).getTime().toString());
    }
    holidayCache.set(year, set);
  }
  return holidayCache.get(year)!;
}

/**
 * Returns true if the given date is a Brazilian national holiday.
 */
export function isHoliday(date: Date): boolean {
  const key = startOfDay(date).getTime().toString();
  return getHolidaySet(date.getFullYear()).has(key);
}
