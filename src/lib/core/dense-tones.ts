/**
 * Semantic tone → Tailwind class, for the dense CORE dashboards.
 *
 * Kept out of the component file so plain functions can import a tone table
 * without pulling in React (and so the component file stays fast-refreshable).
 *
 * Every value is a full literal class string on purpose: Tailwind's JIT can't
 * see `bg-${tone}-500/10`, so interpolating class names silently ships
 * unstyled markup.
 */

import type { Tone } from "@/lib/core/priorizacao-view";

export const CHIP_TONE: Record<Tone, string> = {
  yellow: "bg-primary/10 text-primary border-primary/25",
  green: "bg-emerald-500/10 text-emerald-400 border-emerald-500/25",
  blue: "bg-blue-500/10 text-blue-300 border-blue-500/25",
  amber: "bg-amber-500/10 text-amber-300 border-amber-500/30",
  orange: "bg-orange-500/10 text-orange-400 border-orange-500/25",
  red: "bg-destructive/10 text-destructive border-destructive/30",
  neutral: "bg-muted text-muted-foreground border-border",
};

export const TEXT_TONE: Record<Tone, string> = {
  yellow: "text-primary",
  green: "text-emerald-400",
  blue: "text-blue-300",
  amber: "text-amber-300",
  orange: "text-orange-400",
  red: "text-destructive",
  neutral: "text-muted-foreground",
};

export const FILL_TONE: Record<Tone, string> = {
  yellow: "bg-primary",
  green: "bg-emerald-500",
  blue: "bg-blue-500",
  amber: "bg-amber-500",
  orange: "bg-orange-500",
  red: "bg-destructive",
  neutral: "bg-muted-foreground/40",
};

/** Accent edge used by the árvore cards: top on mobile, left from `md` up. */
export const ACCENT_TONE: Record<Tone, string> = {
  yellow: "border-t-primary md:border-l-primary",
  green: "border-t-emerald-500 md:border-l-emerald-500",
  blue: "border-t-blue-500 md:border-l-blue-500",
  amber: "border-t-amber-500 md:border-l-amber-500",
  orange: "border-t-orange-500 md:border-l-orange-500",
  red: "border-t-destructive md:border-l-destructive",
  neutral: "border-t-border md:border-l-border",
};

/** Superfície tingida (borda + fundo) — pills de pilar, cards gargalo/meta. */
export const SOFT_TONE: Record<Tone, string> = {
  yellow: "border-primary/25 bg-primary/[0.06]",
  green: "border-emerald-500/25 bg-emerald-500/[0.06]",
  blue: "border-blue-500/25 bg-blue-500/[0.06]",
  amber: "border-amber-500/25 bg-amber-500/[0.06]",
  orange: "border-orange-500/25 bg-orange-500/[0.06]",
  red: "border-destructive/25 bg-destructive/[0.06]",
  neutral: "border-border bg-muted/40",
};

/** Filete superior colorido — nós do Blueprint, colunas de impacto. */
export const BORDER_TOP_TONE: Record<Tone, string> = {
  yellow: "border-t-primary",
  green: "border-t-emerald-500",
  blue: "border-t-blue-500",
  amber: "border-t-amber-500",
  orange: "border-t-orange-500",
  red: "border-t-destructive",
  neutral: "border-t-border",
};
