import { ArrowDown, ArrowRight, ArrowUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface ChangeBadgeProps {
  /** Numeric delta in absolute terms (current - previous). */
  change: number;
  /** Optional previous value, used to derive percentage. */
  previousValue?: number;
  /** Suffix label, e.g. "vs mês passado", "esta semana". */
  period: string;
  /**
   * When the metric reversed-polarity (a drop is good — e.g. churn), flip the
   * color mapping. Defaults to false (up = good, down = bad).
   */
  invert?: boolean;
  className?: string;
}

export function ChangeBadge({
  change,
  previousValue,
  period,
  invert = false,
  className,
}: ChangeBadgeProps) {
  const isNeutral = change === 0;
  const isPositive = change > 0;
  const isGood = invert ? !isPositive : isPositive;

  // #22C55E, #EF4444, #888 — match the colors specified in the dashboard guide.
  const color = isNeutral ? "#888888" : isGood ? "#22C55E" : "#EF4444";
  const Icon = isNeutral ? ArrowRight : isPositive ? ArrowUp : ArrowDown;
  const sign = isPositive ? "+" : "";

  const percent =
    previousValue && previousValue !== 0
      ? `(${sign}${((change / previousValue) * 100).toFixed(1)}%)`
      : null;

  return (
    <span
      className={cn("inline-flex items-center gap-1 text-[12px] font-medium", className)}
      style={{ color }}
    >
      <Icon className="h-3 w-3" />
      <span>
        {sign}
        {change}
      </span>
      {percent && <span>{percent}</span>}
      <span className="text-[#666]">{period}</span>
    </span>
  );
}
