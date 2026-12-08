import { Sparkles, AlertTriangle, X, ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { motion } from "framer-motion";
import type { ActiveSuggestion } from "@/hooks/useChatSuggestionAgent";

const PILLAR_LABELS: Record<string, string> = {
  pessoas: "Pessoas",
  financeiro: "Financeiro",
  vendas: "Vendas",
  processos: "Processos",
  marketing: "Marketing",
};

interface AiSuggestionBannerProps {
  suggestion: ActiveSuggestion;
  onApply: () => void;
  onDismiss: () => void;
}

export function AiSuggestionBanner({ suggestion, onApply, onDismiss }: AiSuggestionBannerProps) {
  const pillarLabel = suggestion.pillar ? PILLAR_LABELS[suggestion.pillar] || suggestion.pillar : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 8 }}
      transition={{ duration: 0.2 }}
      className="mx-3 mb-1 space-y-2"
    >
      {/* Reply suggestion */}
      <div className="flex items-start gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
        <Sparkles className="h-4 w-4 shrink-0 text-primary mt-0.5" />
        <div className="flex-1 min-w-0">
          <p className="text-xs text-muted-foreground mb-1">Sugestão de resposta</p>
          <p className="text-sm line-clamp-2">{suggestion.suggested_reply}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 text-xs text-primary hover:text-primary"
            onClick={onApply}
          >
            Usar
            <ArrowUpRight className="h-3 w-3 ml-1" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-muted-foreground"
            onClick={onDismiss}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      </div>

      {/* Technical alert */}
      {suggestion.recommend_consultant && suggestion.consultant_name && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
          <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-xs flex-1">
            Pergunta técnica sobre <strong>{pillarLabel}</strong> — Adicione o consultor{" "}
            <strong>{suggestion.consultant_name}</strong> para auxiliar
          </p>
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 text-muted-foreground shrink-0"
            onClick={onDismiss}
          >
            <X className="h-3 w-3" />
          </Button>
        </div>
      )}
    </motion.div>
  );
}
