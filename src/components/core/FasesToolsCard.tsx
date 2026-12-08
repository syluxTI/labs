import { Link } from "react-router-dom";
import { ArrowRight, LayoutGrid, type LucideIcon } from "lucide-react";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { cn } from "@/lib/utils";

export interface FaseToolItem {
  label: string;
  /** One-liner shown below the label, max ~80 chars. */
  description: string;
  to: string;
  icon: LucideIcon;
  /** Hide the entry when false (used for role-gated tools). */
  visible?: boolean;
  /** Render dimmed + non-clickable if true. */
  locked?: boolean;
  /** Render with a subtle accent (yellow border) — used for the recommended next action. */
  highlight?: boolean;
}

interface FasesToolsCardProps {
  /** Title above the list. Defaults to "Ferramentas desta fase". */
  title?: string;
  /** Optional sub-title under the title. */
  description?: string;
  items: FaseToolItem[];
  /** Visual density. */
  variant?: "default" | "compact";
}

/**
 * "Ferramentas desta fase" — shared card used by every CORE phase
 * landing page to surface the sub-tools that no longer live in the
 * sidebar. One uniform component → all seven phases look identical
 * and journey-aware navigation stays predictable.
 */
export function FasesToolsCard({
  title = "Ferramentas desta fase",
  description = "Atalhos para as telas de trabalho ligadas a esta fase do ciclo.",
  items,
  variant = "default",
}: FasesToolsCardProps) {
  const visibleItems = items.filter((i) => i.visible !== false);
  if (visibleItems.length === 0) return null;

  return (
    <CorePanel icon={LayoutGrid} title={title} description={description}>
      <div
        className={cn(
          "grid grid-cols-1 md:grid-cols-2",
          variant === "compact" ? "gap-2" : "gap-3",
        )}
      >
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const inner = (
            <div
              className={cn(
                "group flex h-full items-center gap-3 rounded-lg border bg-card px-3 py-3 transition-colors",
                item.locked
                  ? "cursor-not-allowed border-border opacity-50"
                  : "border-border hover:border-primary/50 hover:bg-primary/[0.04]",
                item.highlight &&
                  !item.locked &&
                  "border-primary/40 bg-primary/[0.04]",
              )}
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                  item.highlight && !item.locked
                    ? "bg-primary/15 text-primary"
                    : "bg-muted text-muted-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium leading-tight">
                  {item.label}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                  {item.description}
                </p>
              </div>
              {!item.locked ? (
                <ArrowRight
                  className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-primary"
                  aria-hidden
                />
              ) : null}
            </div>
          );
          return item.locked ? (
            <div key={item.to}>{inner}</div>
          ) : (
            <Link
              key={item.to}
              to={item.to}
              className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {inner}
            </Link>
          );
        })}
      </div>
    </CorePanel>
  );
}
