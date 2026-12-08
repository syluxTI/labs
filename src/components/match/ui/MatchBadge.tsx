import { cn } from "@/lib/utils";

// Pill badge do Match. Usado pra programa (Vanguard / Iron Business / Cliente Produto)
// + neutral pra textos diversos.

type MatchBadgeVariant = "neutral" | "vanguard" | "iron" | "externo" | "navy" | "success";

interface MatchBadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: MatchBadgeVariant;
}

const STYLES: Record<MatchBadgeVariant, React.CSSProperties> = {
  neutral: { background: "var(--match-page-bg)", color: "var(--match-grey-medium)" },
  vanguard: { background: "var(--match-accent-soft)", color: "var(--match-navy)" },
  iron: { background: "rgba(43, 43, 43, 0.06)", color: "var(--match-grey-shadow)" },
  externo: { background: "rgba(104, 104, 104, 0.08)", color: "var(--match-grey-medium)" },
  navy: { background: "var(--match-navy)", color: "var(--match-white)" },
  success: { background: "rgba(46, 125, 79, 0.1)", color: "var(--match-success)" },
};

export function MatchBadge({
  variant = "neutral",
  className,
  ...rest
}: MatchBadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium font-sora",
        className,
      )}
      style={STYLES[variant]}
      {...rest}
    />
  );
}
