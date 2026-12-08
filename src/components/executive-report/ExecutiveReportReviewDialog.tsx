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
import { useAuthContext } from "@/contexts/AuthContext";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Loader2, Save, CheckCircle2, Download, CircleDot } from "lucide-react";
import { downloadExecutiveReportPdf } from "./ExecutiveReportPdf";
import { captureError } from "@/lib/sentry";
import type { ExecutiveReport, ExecutiveReportData } from "@/types/executive-report";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessionId: string;
  report: ExecutiveReport;
  companyName: string;
  status?: "draft" | "approved" | string | null;
  isPublished?: boolean;
}

function EditableText({
  value,
  onChange,
  readOnly = false,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  readOnly?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      readOnly={readOnly}
      rows={1}
      className={cn(
        "w-full bg-transparent resize-none overflow-hidden border border-transparent rounded-md px-2 py-1",
        readOnly
          ? "cursor-default"
          : "hover:border-border focus:border-primary focus:ring-1 focus:ring-primary/30 focus:outline-none",
        "transition-colors text-sm leading-relaxed",
        className,
      )}
    />
  );
}

export function ExecutiveReportReviewDialog({
  open,
  onOpenChange,
  sessionId,
  report: initial,
  companyName,
  status: currentStatus,
  isPublished = false,
}: Props) {
  const { user } = useAuthContext();
  const queryClient = useQueryClient();
  const safeReport = initial?.report && typeof initial.report === 'object' && 'capa' in initial.report ? initial.report : null;
  const [data, setData] = useState<ExecutiveReportData | null>(safeReport);
  const savedRef = useRef<string>(JSON.stringify(initial?.report));
  const [saving, setSaving] = useState(false);
  const [approving, setApproving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showUnsavedAlert, setShowUnsavedAlert] = useState(false);

  useEffect(() => {
    const incoming = JSON.stringify(initial.report);
    if (incoming !== savedRef.current) {
      setData(initial.report);
      savedRef.current = incoming;
    }
  }, [initial]);

  // Snapshot original AI output on first open
  useEffect(() => {
    if (!open || !sessionId) return;
    (async () => {
      try {
        const { data: row } = await supabase
          .from("consulting_sessions")
          .select("executive_report_original")
          .eq("id", sessionId).single();
        if (!(row as any)?.executive_report_original) {
          await supabase
            .from("consulting_sessions")
            .update({ executive_report_original: initial } as any)
            .eq("id", sessionId);
        }
      } catch {
        // best-effort: o snapshot do relatório original é opcional
      }
    })();
  }, [open, sessionId]);

  const saveReportDiff = useCallback(async (original: any, edited: any) => {
    try {
      const diff = computeReportDiff(original, edited);
      if (diff.length === 0) return;
      const { data: session } = await supabase
        .from("consulting_sessions").select("company_id").eq("id", sessionId).single();
      await (supabase as any).schema('vanguard').from("report_diffs").insert({
        session_id: sessionId, report_type: "executive", original, edited, diff,
        change_count: diff.length, approved_by: user?.id || null, company_id: session?.company_id || null,
      });
    } catch (err) { console.warn("[ReportDiff] Failed to save diff:", err); }
  }, [sessionId, user?.id]);

  if (!open || !data?.capa) return null;

  const isDirty = JSON.stringify(data) !== savedRef.current;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isDirty) {
      setShowUnsavedAlert(true);
      return;
    }
    onOpenChange(nextOpen);
  };

  const buildReport = (): ExecutiveReport => ({
    ...initial,
    report: data,
  });

  const handleSaveDraft = async () => {
    setSaving(true);
    try {
      const revertToDraft = currentStatus === "approved";
      const updatePayload: Record<string, any> = {
        executive_report: buildReport() as any,
      };
      if (revertToDraft) {
        updatePayload.executive_report_status = "draft";
      }
      const { error } = await supabase
        .from("consulting_sessions")
        .update(updatePayload as any)
        .eq("id", sessionId);
      if (error) throw error;
      savedRef.current = JSON.stringify(data);
      if (revertToDraft) {
        toast.success("Alterações salvas — status voltou para rascunho");
      } else {
        toast.success("Rascunho salvo");
      }
      queryClient.invalidateQueries({ queryKey: ["report-statuses", sessionId] });
    } catch (err) {
      captureError(err, { source: "ExecutiveReportReviewDialog", operation: "saveDraft" });
      toast.error("Erro ao salvar rascunho");
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({
          executive_report: buildReport() as any,
          executive_report_status: "approved",
        } as any)
        .eq("id", sessionId);
      if (error) throw error;

      // Save diff between original AI output and consultant edits
      const { data: origRow } = await supabase
        .from("consulting_sessions")
        .select("executive_report_original")
        .eq("id", sessionId).single();
      const originalReport = (origRow as any)?.executive_report_original?.report;
      if (originalReport && data) saveReportDiff(originalReport, data);

      savedRef.current = JSON.stringify(data);
      toast.success("Relatório Executivo aprovado");
      onOpenChange(false);
      queryClient.invalidateQueries({ queryKey: ["report-statuses", sessionId] });
    } catch (err) {
      captureError(err, { source: "ExecutiveReportReviewDialog", operation: "approve" });
      toast.error("Erro ao aprovar");
    } finally {
      setApproving(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadExecutiveReportPdf(buildReport(), companyName);
    } catch (err) {
      captureError(err, { source: "ExecutiveReportReviewDialog", operation: "downloadPdf" });
      toast.error("Erro ao gerar PDF");
    } finally {
      setDownloading(false);
    }
  };

  const updateParagraph = (index: number, value: string) => {
    setData((prev) => {
      const paragrafos = [...prev.paragrafos];
      paragrafos[index] = value;
      return { ...prev, paragrafos };
    });
  };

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
          <DialogHeader className="px-6 py-3 border-b shrink-0">
            <div className="flex items-center justify-between pr-8">
              <div className="flex items-center gap-3">
                <div>
                  <DialogTitle className="text-lg">Revisar Relatório Executivo</DialogTitle>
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
                  <Button variant="outline" size="sm" onClick={handleSaveDraft} disabled={saving || approving || !isDirty}>
                    {saving ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Save className="w-4 h-4 mr-2" />}
                    Salvar Rascunho
                  </Button>
                )}
                <Button variant="outline" size="sm" onClick={handleDownload} disabled={downloading}>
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
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto px-8 py-6">
            <div className="max-w-3xl mx-auto space-y-6">
              <div className="space-y-2 border-b pb-6">
                <EditableText
                  value={data.capa.subtitulo}
                  onChange={(v) => setData((prev) => ({ ...prev, capa: { ...prev.capa, subtitulo: v } }))}
                  readOnly={isPublished}
                  rows={1}
                  className="text-lg font-semibold"
                />
                <p className="text-sm text-muted-foreground px-2">{data.capa.empresa} - {data.capa.data}</p>
              </div>

              <div className="space-y-4">
                {data.paragrafos.map((p, i) => (
                  <EditableText
                    key={i}
                    value={p}
                    onChange={(v) => updateParagraph(i, v)}
                    readOnly={isPublished}
                  />
                ))}
              </div>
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
                setData(JSON.parse(savedRef.current));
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
    </>
  );
}
