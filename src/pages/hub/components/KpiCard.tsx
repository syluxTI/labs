import { type ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { ChangeBadge } from "./ChangeBadge";
import { Sparkline } from "./Sparkline";

export interface KpiCardProps {
  /** Discreet label above the value (e.g. "Clientes ativos"). */
  label: string;
  /** The number itself. Strings allowed for formatted values like "R$ 12k". */
  value: string | number | null | undefined;
  /** Absolute delta vs the previous period. Set null to hide the badge. */
  change?: number | null;
  /** Optional previous value — when provided, the badge also shows the percentage. */
  previousValue?: number;
  /** Suffix on the change badge (e.g. "vs mês passado"). */
  changePeriod?: string;
  /** Historical series oldest→newest for the sparkline. */
  sparklineData?: number[];
  /** Accent color used for value text and sparkline (defaults to CORE yellow). */
  accentColor?: string;
  /**
   * When true, a drop is interpreted as good (e.g. churn rate). Defaults to false.
   */
  invertChange?: boolean;
  isLoading?: boolean;
  /** Slot to render extra context (icon, badge). */
  icon?: ReactNode;
  /** Alert state — red border + faint red tint (CORE KpiCard pattern). */
  highlight?: boolean;
  className?: string;
}

export function KpiCard({
  label,
  value,
  change = null,
  previousValue,
  changePeriod = "vs mês passado",
  sparklineData,
  accentColor = "#FFD633",
  invertChange = false,
  isLoading = false,
  icon,
  highlight = false,
  className,
}: KpiCardProps) {
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-xl border bg-card p-4 transition-colors",
        highlight
          ? "border-red-500/50 bg-red-500/5"
          : "border-border hover:border-primary/40",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {icon}
      </div>

      {isLoading ? (
        <Skeleton className="h-8 w-20 bg-muted" />
      ) : (
        <div className="text-2xl font-semibold leading-none" style={{ color: accentColor }}>
          {value ?? "—"}
        </div>
      )}

      {!isLoading && change !== null && change !== undefined ? (
        <ChangeBadge
          change={change}
          previousValue={previousValue}
          period={changePeriod}
          invert={invertChange}
        />
      ) : !isLoading ? (
        <span className="text-[11px] text-muted-foreground">Sem comparação disponível</span>
      ) : (
        <Skeleton className="h-3 w-32 bg-muted" />
      )}

      {sparklineData && sparklineData.length > 0 ? (
        <div className="mt-auto pt-1">
          <Sparkline data={sparklineData} color={accentColor} height={36} />
        </div>
      ) : (
        // Reserve the height so cards with and without sparkline stay aligned.
        <div className="mt-auto h-9" />
      )}
    </div>
  );
}
