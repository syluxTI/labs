import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Loader2,
  CheckCircle2,
  Eye,
  Sparkles,
  Download,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface ReportActionRowProps {
  label: string;
  icon: LucideIcon;
  status: string | null | undefined;
  report: any;
  onGenerate?: () => void;
  onDownload: () => void;
  onReview?: () => void;
  onApprove?: () => void;
  onRegenerate?: () => void;
  generating?: boolean;
  regenerating?: boolean;
}

export function ReportActionRow({
  label,
  icon: Icon,
  status,
  report,
  onGenerate,
  onDownload,
  onReview,
  onApprove,
  onRegenerate,
  generating,
  regenerating,
}: ReportActionRowProps) {
  if (status === "pending" || status === "generating") {
    const onRetry = onGenerate ?? onRegenerate;
    return (
      <div className="flex items-center gap-2 p-3 rounded-lg border border-[#686868]/20 bg-[#686868]/10">
        <Loader2 className="h-4 w-4 text-[#686868] animate-spin shrink-0" />
        <span className="text-sm text-[#686868] flex-1">{label}: Gerando...</span>
        {onRetry && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1 h-7 text-xs px-2 shrink-0"
            onClick={onRetry}
            disabled={generating || regenerating}
          >
            <RotateCcw className="h-3 w-3" />
            <span className="hidden sm:inline">Reiniciar</span>
          </Button>
        )}
      </div>
    );
  }

  if (status === "failed") {
    return (
      <div className="flex items-center gap-2 p-3 rounded-lg border border-red-200 bg-red-50">
        <AlertCircle className="h-4 w-4 text-red-600 shrink-0" />
        <span className="text-sm text-red-700 flex-1">{label}: Falhou</span>
        {onGenerate && (
          <Button variant="outline" size="sm" className="gap-1.5 h-7 text-xs" onClick={onGenerate} disabled={generating}>
            <Sparkles className="h-3 w-3" />
            Tentar novamente
          </Button>
        )}
      </div>
    );
  }

  if ((status === "draft" || status === "approved") && report) {
    return (
      <div className="flex items-center gap-2 p-3 rounded-lg border border-[#93000E]/20 bg-[#93000E]/10">
        <CheckCircle2 className="h-4 w-4 text-[#93000E] shrink-0" />
        <span className="text-sm text-[#93000E] font-medium flex-1 min-w-0 truncate">{label}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <Badge className="text-[10px] bg-[#93000E]/20 text-[#93000E] border-[#93000E]/30">
            {status === "approved" ? "Aprovado" : "Rascunho"}
          </Badge>
          {onReview && (
            <Button variant="outline" size="sm" className="gap-1 h-7 text-xs px-2" onClick={onReview}>
              <Eye className="h-3 w-3" />
              <span className="hidden sm:inline">{status === "draft" ? "Revisar" : "Visualizar"}</span>
            </Button>
          )}
          {onApprove && status === "draft" && (
            <Button
              size="sm"
              className="gap-1 h-7 text-xs px-2 bg-emerald-600 hover:bg-emerald-700 text-white"
              onClick={onApprove}
            >
              <CheckCircle2 className="h-3 w-3" />
              <span className="hidden sm:inline">Aprovar</span>
            </Button>
          )}
          <Button variant="outline" size="sm" className="gap-1 h-7 text-xs px-2" onClick={onDownload}>
            <Download className="h-3 w-3" />
            <span className="hidden sm:inline">PDF</span>
          </Button>
          {onRegenerate && (
            <Button
              variant="outline"
              size="sm"
              className="gap-1 h-7 text-xs px-2"
              onClick={onRegenerate}
              disabled={regenerating}
            >
              {regenerating ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RotateCcw className="h-3 w-3" />
              )}
              <span className="hidden sm:inline">Regerar</span>
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Not generated yet
  if (onGenerate) {
    return (
      <Button variant="outline" size="sm" className="w-full gap-2" onClick={onGenerate} disabled={generating}>
        {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Icon className="h-4 w-4" />}
        Gerar {label}
      </Button>
    );
  }

  return (
    <p className="text-sm text-muted-foreground">Nenhuma {label.toLowerCase()} gerada</p>
  );
}
