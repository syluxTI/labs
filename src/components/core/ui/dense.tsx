/**
 * Dense presentational primitives for CORE dashboards.
 *
 * These translate the design reference in `docs/core/core-platform-v2.html`
 * into our tokens once, so screens don't re-invent the same hairline card,
 * uppercase micro-label and semantic chip. In the staff shell everything
 * renders inside `.core-theme.dark` (see `CoreLayout`) — primary is the CORE
 * yellow, and the type scale is deliberately small. Inside the client view
 * (líder nas ferramentas) the `Chip` takes the client design system's pill.
 *
 * The tone → class tables live in `@/lib/core/dense-tones` so plain
 * functions can use them without importing React.
 */

import type { ReactNode } from "react";
import { useTemaDoCliente } from "@/hooks/core/useTemaDoCliente";
import { cn } from "@/lib/utils";
import type { Tone } from "@/lib/core/priorizacao-view";
import {
  ACCENT_TONE,
  CHIP_TONE,
  FILL_TONE,
  TEXT_TONE,
} from "@/lib/core/dense-tones";

// ───────────────────────────── Primitives ─────────────────────────────

/** Uppercase section header with a hairline rule under it. */
export function SectionTitle({
  children,
  trailing,
  className,
}: {
  children: ReactNode;
  /** Optional right-aligned slot — e.g. an "Exemplo" chip. */
  trailing?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-2 border-b border-border pb-2",
        className,
      )}
    >
      <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">
        {children}
      </h2>
      {trailing}
    </div>
  );
}

/** Small uppercase label above a value. */
export function MicroLabel({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "text-[11px] font-semibold uppercase tracking-[0.09em]",
        tone === "neutral" ? "text-muted-foreground/70" : TEXT_TONE[tone],
        className,
      )}
    >
      {children}
    </p>
  );
}

export function Chip({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: Tone;
  className?: string;
}) {
  // Na visão do cliente o chip vira a etiqueta do design system dele: texto
  // em frase, legível, em pílula — em vez da micro-caixa-alta do staff.
  const cliente = useTemaDoCliente() !== null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap border",
        cliente
          ? "rounded-full px-2.5 py-0.5 text-xs font-medium"
          : "rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-[0.07em]",
        CHIP_TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * Thin progress bar. Unlike the design reference's decorative divs, this one
 * is a real progressbar so it reads to assistive tech and can be asserted on.
 */
export function Meter({
  value,
  max,
  min = 0,
  tone = "yellow",
  label,
  className,
}: {
  value: number;
  max: number;
  min?: number;
  tone?: Tone;
  label?: string;
  className?: string;
}) {
  const span = max - min;
  const pct = span > 0 ? Math.min(100, Math.max(0, ((value - min) / span) * 100)) : 0;

  return (
    <div
      role="progressbar"
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-label={label}
      className={cn(
        "h-2 overflow-hidden rounded-full bg-secondary",
        className,
      )}
    >
      <div
        className={cn("h-full rounded-full transition-all", FILL_TONE[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/**
 * Static card. Deliberately not shadcn's `<Card>`, which bakes in a hover
 * shadow + border change — fine for clickable cards, noise on a dashboard
 * where a dozen of them just display numbers.
 */
export function DenseCard({
  children,
  accent,
  dashed,
  dimmed,
  className,
}: {
  children: ReactNode;
  /** Colored accent edge: top on mobile, left from `md` up. */
  accent?: Tone;
  dashed?: boolean;
  dimmed?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-border bg-card p-5",
        dashed && "border-dashed",
        dimmed && "opacity-70",
        accent &&
          cn("border-t-[3px] md:border-l-[3px] md:border-t", ACCENT_TONE[accent]),
        className,
      )}
    >
      {children}
    </div>
  );
}
