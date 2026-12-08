// Formatação para as telas do PWA (pt-BR).

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "agora", "há 5 min", "há 3 h", "ontem", "há 4 dias", "12/03". */
export function timeAgo(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "";
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return "";
  const diff = now.getTime() - t;
  if (diff < MINUTE) return "agora";
  if (diff < HOUR) return `há ${Math.floor(diff / MINUTE)} min`;
  if (diff < DAY) return `há ${Math.floor(diff / HOUR)} h`;
  if (diff < 2 * DAY) return "ontem";
  if (diff < 7 * DAY) return `há ${Math.floor(diff / DAY)} dias`;
  return new Date(t).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

/** Hora para a lista de conversas: hoje → "14:32", ontem → "ontem", semana → "seg.", antes → "12/03". */
export function threadTime(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  }
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return "ontem";
  if (now.getTime() - d.getTime() < 7 * DAY) return d.toLocaleDateString("pt-BR", { weekday: "short" });
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

/** Separador de dia no chat: "Hoje", "Ontem", "12 de março". */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  if (d.toDateString() === now.toDateString()) return "Hoje";
  const yest = new Date(now);
  yest.setDate(yest.getDate() - 1);
  if (d.toDateString() === yest.toDateString()) return "Ontem";
  return d.toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    ...(d.getFullYear() !== now.getFullYear() ? { year: "numeric" } : {}),
  });
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

export function formatBRL(value: number | null | undefined): string {
  return value == null ? "" : brl.format(value);
}

/**
 * Tamanho (px) do nome da empresa no cartão do Descobrir: nome curto cresce,
 * nome longo encolhe. Maiúsculas ocupam mais espaço, então "DHOM SOLUÇÕES"
 * conta mais que "Dhom Soluções". O cartão ainda quebra em até 2 linhas, para
 * o nome nunca ser cortado.
 */
export function cardNameFontSize(name: string | null | undefined): number {
  let width = 0;
  for (const ch of (name ?? "").trim()) {
    width += ch !== ch.toLowerCase() ? 1.3 : 1;
  }
  if (width <= 12) return 30;
  if (width <= 19) return 26;
  if (width <= 25) return 22;
  if (width <= 33) return 19;
  return 17;
}

export function initials(name: string | null | undefined): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
