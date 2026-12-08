import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

interface InsightSectionProps {
  title: string;
  icon: React.ReactNode;
  score?: number;
  children: React.ReactNode;
  defaultOpen?: boolean;
}

function getScoreBadgeColor(score: number): string {
  if (score >= 8) return "bg-green-500/10 text-green-600";
  if (score >= 6) return "bg-yellow-500/10 text-yellow-600";
  if (score >= 4) return "bg-orange-500/10 text-orange-600";
  return "bg-red-500/10 text-red-600";
}

export function InsightSection({ title, icon, score, children, defaultOpen = true }: InsightSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between p-4 hover:bg-muted/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
            {icon}
          </div>
          <h3 className="font-semibold text-sm">{title}</h3>
          {score !== undefined && (
            <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${getScoreBadgeColor(score)}`}>
              {score}/10
            </span>
          )}
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-muted-foreground" />
        ) : (
          <ChevronDown className="w-4 h-4 text-muted-foreground" />
        )}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-0 space-y-3">
          {children}
        </div>
      )}
    </div>
  );
}
