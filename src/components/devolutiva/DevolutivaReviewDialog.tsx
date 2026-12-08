import { useState, useEffect, useRef, useCallback } from "react";
import { computeReportDiff } from "@/lib/report-diff";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save, CheckCircle2, Download, CircleDot, Unlock } from "lucide-react";
import { EditableReportRenderer } from "./EditableReportRenderer";
import { downloadDevolutivaPdf } from "./DevolutivaPdf";
import { captureError } from "@/lib/sentry";
import { normalizeInsight360Report } from "@/lib/devolutiva-normalize";
import type { AiInsightsReport, Insight360Report } from "@/types/devolutiva";
import { useAuthContext } from "@/contexts/AuthContext";

interface DevolutivaReviewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  aiInsights: AiInsightsReport;
  companyName: string;
  status?: "draft" | "approved" | string | null;
  isPublished?: boolean;
}

export function DevolutivaReviewDialog({
  open,
  onOpenChange,
  sessionId,
  aiInsights,
  companyName,
  status: currentStatus,
  isPublished = false,
}: DevolutivaReviewDialogProps) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const [report, setReport] = useState<Insight360Report>(() => normalizeInsight360Report(aiInsights.report));
  const savedRef = useRef<string>(JSON.stringify(normalizeInsight360Report(aiInsights.report)));
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [reopening, setReopening] = useState(false);
  const [showUnsavedAlert, setShowUnsavedAlert] = useState(false);
  const [showReopenAlert, setShowReopenAlert] = useState(false);

  useEffect(() => {
    const normalized = normalizeInsight360Report(aiInsights.report);
    const incoming = JSON.stringify(normalized);
    // Only reset local state if external data genuinely changed (skip after our own save)
    if (incoming !== savedRef.current) {
      setReport(normalized);
      savedRef.current = incoming;
    }
  }, [aiInsights]);

  // Snapshot original AI output on first open (if not already saved)
  useEffect(() => {
    if (!open || !sessionId) return;
    (async () => {
      try {
        const { data } = await supabase
          .from("consulting_sessions")
          .select("ai_insights_original")
          .eq("id", sessionId)
          .single();
        if (!(data as any)?.ai_insights_original) {
          await supabase
            .from("consulting_sessions")
            .update({ ai_insights_original: aiInsights } as any)
            .eq("id", sessionId);
        }
      } catch {
        // best-effort: o snapshot do output original da IA é opcional
      }
    })();
  }, [open, sessionId]);

  const isDirty = JSON.stringify(report) !== savedRef.current;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isDirty) {
      setShowUnsavedAlert(true);
      return;
    }
    onOpenChange(nextOpen);
  };

  const buildInsights = (status: "draft" | "approved"): Record<string, any> => {
    const updated: Record<string, any> = {
      ...aiInsights,
      report,
    };
    if (status === "approved") {
      updated.approved_at = new Date().toISOString();
      updated.approved_by = user?.id || null;
    }
    return updated;
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadDevolutivaPdf(
        { ...aiInsights, report } as AiInsightsReport,
        companyName,
      );
    } catch (err) {
      captureError(err, { source: 'DevolutivaReviewDialog', operation: 'downloadPdf' });
      toast.error("Erro ao gerar PDF");
    } finally {
      setDownloading(false);
    }
  };

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const revertToDraft = currentStatus === "approved";
      const updatePayload: Record<string, any> = {
        ai_insights: buildInsights("draft") as any,
      };
      if (revertToDraft) {
        updatePayload.ai_report_status = "draft";
      }
      const { error } = await supabase
        .from("consulting_sessions")
        .update(updatePayload as any)
        .eq("id", sessionId);

      if (error) throw error;
      savedRef.current = JSON.stringify(report);
      if (revertToDraft) {
        toast.success("Alterações salvas — status voltou para rascunho");
      } else {
        toast.success("Rascunho salvo");
      }
      queryClient.invalidateQueries({ queryKey: ["consultor-devolutiva-session"] });
      queryClient.invalidateQueries({ queryKey: ["report-statuses", sessionId] });
    } catch (err) {
      captureError(err, { source: 'DevolutivaReviewDialog', operation: 'saveDraft' });
      toast.error("Erro ao salvar rascunho");
    } finally {
      setSaving(false);
    }
  };

  const saveReportDiff = useCallback(async (reportType: string, original: any, edited: any) => {
    try {
      const diff = computeReportDiff(original, edited);
      if (diff.length === 0) return;

      const { data: session } = await supabase
        .from("consulting_sessions")
        .select("company_id")
        .eq("id", sessionId)
        .single();

      await (supabase as any).schema('vanguard').from("report_diffs").insert({
        session_id: sessionId,
        report_type: reportType,
        original,
        edited,
        diff,
        change_count: diff.length,
        approved_by: user?.id || null,
        company_id: session?.company_id || null,
      });
    } catch (err) {
      // Non-blocking — don't fail the approve flow for diff tracking
      console.warn("[ReportDiff] Failed to save diff:", err);
    }
  }, [sessionId, user?.id]);

  const handleApprove = async () => {
    setApproving(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({
          ai_insights: buildInsights("approved") as any,
          ai_report_status: "approved",
        } as any)
        .eq("id", sessionId);

      if (error) throw error;

      // Save diff between original AI output and consultant edits
      const { data: origRow } = await supabase
        .from("consulting_sessions")
        .select("ai_insights_original")
        .eq("id", sessionId)
        .single();
      const originalReport = (origRow as any)?.ai_insights_original?.report;
      if (originalReport) {
        saveReportDiff("devolutiva", originalReport, report);
      }

      savedRef.current = JSON.stringify(report);
      toast.success("Devolutiva aprovada");
      onOpenChange(false);
      queryClient.invalidateQueries({ queryKey: ["consultor-devolutiva-session"] });
      queryClient.invalidateQueries({ queryKey: ["consultor-companies"] });
      queryClient.invalidateQueries({ queryKey: ["report-statuses", sessionId] });
    } catch (err) {
      captureError(err, { source: 'DevolutivaReviewDialog', operation: 'approve' });
      toast.error("Erro ao aprovar devolutiva");
    } finally {
      setApproving(false);
    }
  };

  const handleReopen = async () => {
    setReopening(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({
          reports_published_at: null,
          ai_report_status: "draft",
        } as any)
        .eq("id", sessionId);

      if (error) throw error;

      toast.success("Devolutiva reaberta para edição");
      setShowReopenAlert(false);
      queryClient.invalidateQueries({ queryKey: ["consultor-devolutiva-session"] });
      queryClient.invalidateQueries({ queryKey: ["cliente-relatorios-session"] });
      queryClient.invalidateQueries({ queryKey: ["report-statuses", sessionId] });
    } catch (err) {
      captureError(err, { source: 'DevolutivaReviewDialog', operation: 'reopen' });
      toast.error("Erro ao reabrir devolutiva");
    } finally {
      setReopening(false);
    }
  };

  // Status badge logic
  const isApproved = currentStatus === "approved";
  const statusBadge = isPublished ? (
    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200">
      <CheckCircle2 className="w-3 h-3 mr-1" />
      Publicado — somente leitura
    </Badge>
  ) : isApproved ? (
    <Badge className="bg-amber-100 text-amber-700 border-amber-200">
      <CheckCircle2 className="w-3 h-3 mr-1" />
      Documento Revisado
    </Badge>
  ) : (
    <Badge className="bg-[#93000E]/10 text-[#93000E] border-[#93000E]/20">
      <CircleDot className="w-3 h-3 mr-1" />
      Pendente Avaliação
    </Badge>
  );

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="max-w-[95vw] w-full h-[95vh] flex flex-col p-0 gap-0">
          {/* Fixed header */}
          <DialogHeader className="px-6 py-3 border-b shrink-0">
            <div className="flex items-center justify-between pr-8">
              <div className="flex items-center gap-3">
                <div>
                  <DialogTitle className="text-lg">Revisar Devolutiva</DialogTitle>
                  <DialogDescription className="text-sm text-muted-foreground">{companyName}</DialogDescription>
                </div>
                {statusBadge}
                {isDirty && (
                  <Badge variant="outline" className="bg-amber-50 text-amber-600 border-amber-200 text-[10px]">
                    Rascunho não salvo
                  </Badge>
                )}
              </div>
              <div className="flex items-center gap-2">
                {!isPublished && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleSaveDraft}
                    disabled={saving || approving || !isDirty}
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Salvar Rascunho
                  </Button>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadPdf}
                  disabled={downloading}
                >
                  {downloading ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Download className="w-4 h-4 mr-2" />}
                  Baixar PDF
                </Button>
                {!isApproved && !isPublished && (
                  <Button
                    size="sm"
                    onClick={handleApprove}
                    disabled={saving || approving}
                    className="bg-emerald-600 hover:bg-emerald-700"
                  >
                    {approving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <CheckCircle2 className="w-4 h-4 mr-2" />}
                    Aprovar
                  </Button>
                )}
                {isPublished && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setShowReopenAlert(true)}
                    disabled={reopening}
                    className="border-amber-300 text-amber-700 hover:bg-amber-50"
                  >
                    {reopening ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Unlock className="w-4 h-4 mr-2" />}
                    Reabrir para edição
                  </Button>
                )}
              </div>
            </div>
          </DialogHeader>

          {/* Scrollable body */}
          <div className="flex-1 min-h-0 overflow-y-auto px-8 py-6">
            <div className="devolutiva-report max-w-6xl mx-auto">
              <EditableReportRenderer report={report} onChange={setReport} readOnly={isPublished} />
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={showUnsavedAlert} onOpenChange={setShowUnsavedAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Alterações não salvas</AlertDialogTitle>
            <AlertDialogDescription>
              Você tem alterações não salvas. Deseja salvar o rascunho antes de sair?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              onClick={() => {
                setShowUnsavedAlert(false);
                setReport(JSON.parse(savedRef.current));
                onOpenChange(false);
              }}
            >
              Descartar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                setShowUnsavedAlert(false);
                await handleSaveDraft();
                onOpenChange(false);
              }}
            >
              Salvar Rascunho
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={showReopenAlert} onOpenChange={setShowReopenAlert}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reabrir devolutiva para edição?</AlertDialogTitle>
            <AlertDialogDescription>
              Os relatórios publicados (Devolutiva, Relatório e Cronograma) deixarão de ser visíveis
              para o cliente até que sejam republicados. O status da devolutiva voltará para rascunho.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={reopening}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleReopen} disabled={reopening}>
              {reopening ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : null}
              Reabrir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
