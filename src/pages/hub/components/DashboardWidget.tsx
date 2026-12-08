import { type ReactNode } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface DashboardWidgetProps {
  id: string;
  title: string;
  description?: string;
  /** When provided, renders an X button in the header to remove the widget. */
  onUnpin?: (id: string) => void;
  className?: string;
  /** When true, the widget spans two columns on desktop (lg). */
  wide?: boolean;
  children: ReactNode;
}

export function DashboardWidget({
  id,
  title,
  description,
  onUnpin,
  className,
  wide,
  children,
}: DashboardWidgetProps) {
  return (
    <section
      className={cn(
        "flex flex-col rounded-xl border border-border bg-card text-card-foreground shadow-sm transition-colors",
        wide && "lg:col-span-2",
        className,
      )}
    >
      <header className="flex items-start justify-between gap-2 px-5 pb-3 pt-4">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold leading-tight text-foreground">{title}</h3>
          {description && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{description}</p>
          )}
        </div>
        {onUnpin && (
          <button
            type="button"
            onClick={() => onUnpin(id)}
            aria-label={`Remover widget ${title}`}
            className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </header>
      <div className="flex-1 px-5 pb-5">{children}</div>
    </section>
  );
}
