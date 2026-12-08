import { Badge } from "@/components/ui/badge";
import { Clock, CheckCircle2, XCircle, Loader2 } from "lucide-react";

interface AnalysisItem {
  id: string;
  instagram_username: string;
  status: string;
  scraped_data: { extracted?: { metrics?: { engagementRate?: number } } } | null;
  created_at: string;
}

interface AnalysisHistoryListProps {
  analyses: AnalysisItem[];
  onSelect: (id: string) => void;
  selectedId?: string | null;
}

const statusConfig: Record<string, { label: string; icon: React.ReactNode; className: string }> = {
  completed: { label: "Concluída", icon: <CheckCircle2 className="w-3.5 h-3.5" />, className: "bg-green-500/10 text-green-600" },
  processing: { label: "Processando", icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />, className: "bg-blue-500/10 text-blue-600" },
  pending: { label: "Pendente", icon: <Clock className="w-3.5 h-3.5" />, className: "bg-yellow-500/10 text-yellow-600" },
  failed: { label: "Erro", icon: <XCircle className="w-3.5 h-3.5" />, className: "bg-red-500/10 text-red-600" },
};

function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AnalysisHistoryList({ analyses, onSelect, selectedId }: AnalysisHistoryListProps) {
  if (analyses.length === 0) {
    return (
      <p className="text-sm text-muted-foreground text-center py-4">
        Nenhuma análise realizada ainda.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {analyses.map((a) => {
        const config = statusConfig[a.status] || statusConfig.pending;
        const engRate = a.scraped_data?.extracted?.metrics?.engagementRate;
        const isSelected = selectedId === a.id;

        return (
          <button
            key={a.id}
            onClick={() => a.status === "completed" && onSelect(a.id)}
            disabled={a.status !== "completed"}
            className={`w-full flex items-center justify-between p-3 rounded-lg border transition-colors text-left
              ${isSelected ? "border-primary bg-primary/5" : "hover:bg-muted/50"}
              ${a.status !== "completed" ? "opacity-60 cursor-not-allowed" : "cursor-pointer"}
            `}
          >
            <div className="flex items-center gap-3">
              <span className="font-medium text-sm">@{a.instagram_username}</span>
              <Badge variant="outline" className={`text-[10px] gap-1 ${config.className}`}>
                {config.icon}
                {config.label}
              </Badge>
            </div>
            <div className="flex items-center gap-3">
              {engRate !== undefined && (
                <span className="text-sm font-bold">{engRate}%</span>
              )}
              <span className="text-xs text-muted-foreground">{formatDate(a.created_at)}</span>
            </div>
          </button>
        );
      })}
    </div>
  );
}
