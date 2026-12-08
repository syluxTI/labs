import type { LucideIcon } from "lucide-react";
import { ArrowDownRight, ArrowRight, ArrowUpRight } from "lucide-react";
import { Sparkline } from "@/components/match/charts/Sparkline";

export type DeltaDir = "up" | "down" | "flat";

export interface KpiCardProps {
  label: string;
  value: string;
  icon: LucideIcon;
  /** Cor do ícone/realce (classe Tailwind). */
  tone?: string;
  /** Variação vs. período anterior — já formatada (ex.: "+2", "+5 pp"). */
  deltaLabel?: string | null;
  deltaDir?: DeltaDir;
  /** Série para o sparkline (já numérica). Omitido/curto → não renderiza. */
  sparkline?: number[] | null;
  /** Cor da linha do sparkline (CSS color). */
  sparkColor?: string;
  /** Linha de contexto (ex.: "meta: 80%"). */
  meta?: string | null;
  /** Quando o KPI não tem dado: mostra esta dica no lugar do sparkline. */
  emptyHint?: string | null;
  onClick?: () => void;
  /** Puxa o olho (borda/realce vermelho) — usado em "precisam de atenção". */
  highlight?: boolean;
}

const DELTA_TONE: Record<DeltaDir, string> = {
  up: "text-emerald-400",
  down: "text-red-400",
  flat: "text-muted-foreground",
};
const DELTA_ICON: Record<DeltaDir, LucideIcon> = {
  up: ArrowUpRight,
  down: ArrowDownRight,
  flat: ArrowRight,
};

export default function KpiCard({
  label,
  value,
  icon: Icon,
  tone = "text-muted-foreground",
  deltaLabel,
  deltaDir = "flat",
  sparkline,
  sparkColor = "hsl(var(--primary))",
  meta,
  emptyHint,
  onClick,
  highlight,
}: KpiCardProps) {
  const DeltaIcon = DELTA_ICON[deltaDir];
  const showSpark = !!sparkline && sparkline.length >= 2;
  const interactive = !!onClick;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!interactive}
      aria-label={`${label}: ${value}`}
      className={[
        "flex min-w-0 flex-col gap-2 rounded-xl border bg-card p-4 text-left transition-colors",
        interactive ? "hover:border-primary/50 cursor-pointer" : "cursor-default",
        highlight ? "border-destructive/40 bg-destructive/[0.06]" : "border-border",
      ].join(" ")}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {label}
        </span>
        <Icon
          className={`h-4 w-4 shrink-0 ${highlight ? "text-destructive" : tone}`}
          aria-hidden
        />
      </div>

      <div className="flex flex-wrap items-end gap-x-2 gap-y-1">
        <span className="text-2xl font-semibold leading-none tabular-nums">{value}</span>
        {deltaLabel ? (
          <span className={`flex items-center gap-0.5 text-xs font-medium ${DELTA_TONE[deltaDir]}`}>
            <DeltaIcon className="h-3 w-3" aria-hidden />
            {deltaLabel}
          </span>
        ) : null}
      </div>

      {meta ? <span className="text-[11px] text-muted-foreground">{meta}</span> : null}

      <div className="h-7 mt-auto">
        {showSpark ? (
          <Sparkline values={sparkline!} height={28} strokeWidth={3} color={sparkColor} />
        ) : emptyHint ? (
          <span className="text-[11px] text-muted-foreground italic">{emptyHint}</span>
        ) : null}
      </div>
    </button>
  );
}
