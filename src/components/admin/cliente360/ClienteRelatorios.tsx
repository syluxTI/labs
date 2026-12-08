import { Component, useState, useRef } from "react";
import type { ErrorInfo, ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { upsertVanguardCompanyData } from '@/lib/vanguardCompanyData';
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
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
import {
  FileText,
  Loader2,
  CheckCircle2,
  Download,
  Calendar,
  ChevronDown,
  ChevronUp,
  Upload,
  Ban,
  Target,
} from "lucide-react";
import { toast } from "sonner";
import type { AiInsightsReport } from "@/types/devolutiva";
import type { ExecutiveReport } from "@/types/executive-report";
import type { ImplementationTimeline } from "@/types/implementation-timeline";
import { DevolutivaReviewDialog } from "@/components/devolutiva/DevolutivaReviewDialog";
import { ExecutiveReportReviewDialog } from "@/components/executive-report/ExecutiveReportReviewDialog";
import { ImplementationTimelineReviewDialog } from "@/components/implementation-timeline/ImplementationTimelineReviewDialog";
import {
  useReportStatuses,
  useGenerateDevolutiva,
  useGenerateExecutiveReport,
  useGenerateImplementationTimeline,
} from "@/hooks/useReportGeneration";
import { downloadDevolutivaPdf } from "@/components/devolutiva/DevolutivaPdf";
import { downloadExecutiveReportPdf } from "@/components/executive-report/ExecutiveReportPdf";
import { downloadImplementationTimelinePdf } from "@/components/implementation-timeline/ImplementationTimelinePdf";
import { ReportActionRow } from "@/components/reports/ReportActionRow";
import { materiaisPorPilar } from "@/data/materiais-validacao";
import { downloadStorageFile } from "@/lib/storage-url";

// Error boundary to catch rendering errors in review dialogs without crashing the page
class DialogErrorBoundary extends Component<
  { children: ReactNode; label: string },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[${this.props.label}] Render error:`, error, info.componentStack);
  }
  render() {
    if (this.state.error) {
      return (
        <div className="p-6 border border-red-200 bg-red-50 rounded-lg space-y-2">
          <p className="text-sm font-medium text-red-700">
            Erro ao renderizar {this.props.label}
          </p>
          <p className="text-xs text-red-600 font-mono break-all">
            {this.state.error.message}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => this.setState({ error: null })}
          >
            Tentar novamente
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

interface Props {
  companyId: string;
  companyName: string;
  /** CS read-only mode: only show approved reports with download */
  readOnly?: boolean;
}

export function ClienteRelatorios({ companyId, companyName, readOnly = false }: Props) {
  const queryClient = useQueryClient();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [execReviewOpen, setExecReviewOpen] = useState(false);
  const [timelineReviewOpen, setTimelineReviewOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [reportsOpen, setReportsOpen] = useState(true);
  const [docsOpen, setDocsOpen] = useState(false);
  const [regenerateTarget, setRegenerateTarget] = useState<"devolutiva" | "executive" | "timeline" | null>(null);
  const docsRef = useRef<HTMLDivElement>(null);
  const generateDevolutiva = useGenerateDevolutiva();
  const generateExec = useGenerateExecutiveReport();
  const generateTimeline = useGenerateImplementationTimeline();
  const { data: devolutivaSession, isLoading: loadingSession } = useQuery({
    queryKey: ["cliente-relatorios-session", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("consulting_sessions")
        .select("id, ai_insights, ai_report_status, session_date, status")
        .eq("company_id", companyId)
        .eq("session_type", "devolutiva")
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data?.ai_insights && data.ai_report_status === "pending") {
        data.ai_report_status = "draft";
      }
      return data;
    },
    enabled: !!companyId,
  });

  const { data: reportStatuses } = useReportStatuses(
    devolutivaSession?.id || null
  );

  // Fetch diagnostic session materials
  const { data: materialStatuses } = useQuery({
    queryKey: ["cliente-materials", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .schema('vanguard')
        .from("diagnostic_sessions")
        .select("metadata")
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      const meta = data?.metadata as Record<string, any> | null;
      return (meta?.materialStatuses || {}) as Record<string, { type: string; fileUrl?: string; fileName?: string }>;
    },
    enabled: !!companyId,
  });

  // Build documents list from all pilars
  const allDocuments = Object.entries(materiaisPorPilar).flatMap(([, materiais]) =>
    materiais.map(m => {
      const status = materialStatuses?.[m.id];
      return {
        ...m,
        uploaded: status?.type === "uploaded",
        notAvailable: status?.type === "not_available",
        fileUrl: status?.fileUrl || "",
      };
    })
  );

  const uploadedCount = allDocuments.filter(d => d.uploaded).length;

  const handleToggleDocs = () => {
    const willOpen = !docsOpen;
    setDocsOpen(willOpen);
    if (willOpen) {
      setTimeout(() => docsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
    }
  };

  const aiInsights: AiInsightsReport | null =
    devolutivaSession?.ai_insights &&
    typeof devolutivaSession.ai_insights === "object" &&
    "report" in (devolutivaSession.ai_insights as any)
      ? (devolutivaSession.ai_insights as unknown as AiInsightsReport)
      : null;

  const allReportsApproved =
    devolutivaSession?.ai_report_status === "approved" &&
    reportStatuses?.executive_report_status === "approved" &&
    reportStatuses?.implementation_timeline_status === "approved";

  const isPublished = !!reportStatuses?.reports_published_at;

  const handlePublish = async () => {
    if (!devolutivaSession?.id) return;
    setPublishing(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({ reports_published_at: new Date().toISOString(), status: 'completed' } as any)
        .eq("id", devolutivaSession.id);
      if (error) throw error;

      // Set status based on whether timeline exists
      const hasTimeline = !!reportStatuses?.implementation_timeline;
      const { error: statusError } = await supabase
        .from("companies")
        .update({
          journey_status: hasTimeline ? "action_plan_kr1_doing" : "devolutiva_completed",
        })
        .eq("id", companyId);
      if (statusError) throw statusError;
      // Timestamp do funil Vanguard vive em vanguard.company_data (BRL-317).
      await upsertVanguardCompanyData(companyId, {
        devolutiva_completed_at: new Date().toISOString(),
      });

      toast.success("Relatórios publicados — agora visíveis para o cliente");
      queryClient.invalidateQueries({ queryKey: ["report-statuses", devolutivaSession.id] });
      queryClient.invalidateQueries({ queryKey: ["cliente-relatorios-session"] });
    } catch {
      toast.error("Erro ao publicar relatórios");
    } finally {
      setPublishing(false);
    }
  };

  const handleApproveReport = async (column: string, label: string) => {
    if (!devolutivaSession?.id) return;
    const { error } = await supabase
      .from("consulting_sessions")
      .update({ [column]: "approved" } as any)
      .eq("id", devolutivaSession.id);
    if (error) {
      toast.error("Erro ao aprovar");
    } else {
      toast.success(`${label} aprovado`);
      queryClient.invalidateQueries({ queryKey: ["report-statuses", devolutivaSession.id] });
    }
  };

  const handleConfirmRegenerate = async () => {
    if (!devolutivaSession?.id) return;
    const target = regenerateTarget;
    setRegenerateTarget(null);
    try {
      switch (target) {
        case "devolutiva":
          await generateDevolutiva.mutateAsync({ companyId, consultingSessionId: devolutivaSession.id });
          queryClient.invalidateQueries({ queryKey: ["cliente-relatorios-session", companyId] });
          toast.success("Devolutiva em regeneração...");
          break;
        case "executive":
          await generateExec.mutateAsync(devolutivaSession.id);
          toast.success("Relatório Executivo em regeneração...");
          break;
        case "timeline":
          await generateTimeline.mutateAsync(devolutivaSession.id);
          toast.success("Cronograma em regeneração...");
          break;
      }
      queryClient.invalidateQueries({ queryKey: ["report-statuses", devolutivaSession.id] });
    } catch {
      toast.error("Erro ao regerar relatório");
    }
  };

  if (loadingSession) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!devolutivaSession || !devolutivaSession.ai_report_status) {
    return (
      <div className="text-center py-12">
        <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
        <p className="text-muted-foreground">Nenhum relatório gerado para esta empresa</p>
      </div>
    );
  }

  // CS read-only: same layout but no edit/approve, only download
  if (readOnly) {
    if (!isPublished) {
      return (
        <div className="text-center py-12">
          <FileText className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
          <p className="text-muted-foreground">Relatórios ainda não publicados para o cliente</p>
        </div>
      );
    }

    return (
      <div className="space-y-4">
        <h4 className="text-sm font-semibold flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#93000E]" />
          Relatórios
        </h4>

        <div className="border rounded-lg overflow-hidden">
          <button
            onClick={() => setReportsOpen(!reportsOpen)}
            className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#93000E]" />
              <span className="text-sm font-semibold">Devolutiva — Raio X 360°</span>
              <span className="text-[10px] text-[#93000E] font-medium bg-[#93000E]/10 border border-[#93000E]/20 rounded px-1.5 py-0.5">Publicado</span>
            </div>
            {reportsOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>
          {reportsOpen && (
            <div className="px-4 pb-4 space-y-3">
              {aiInsights && (
                <ReportActionRow
                  label="Devolutiva"
                  icon={FileText}
                  status="approved"
                  report={aiInsights}
                  onDownload={async () => {
                    try { await downloadDevolutivaPdf(aiInsights, companyName); }
                    catch { toast.error("Erro ao gerar PDF"); }
                  }}
                />
              )}
              {reportStatuses?.executive_report && (
                <ReportActionRow
                  label="Relatório Executivo"
                  icon={FileText}
                  status="approved"
                  report={reportStatuses.executive_report}
                  onDownload={async () => {
                    await downloadExecutiveReportPdf(
                      reportStatuses.executive_report as ExecutiveReport,
                      companyName,
                    );
                  }}
                />
              )}
              {reportStatuses?.implementation_timeline && (
                <ReportActionRow
                  label="Cronograma de Implementação"
                  icon={Calendar}
                  status="approved"
                  report={reportStatuses.implementation_timeline}
                  onDownload={async () => {
                    await downloadImplementationTimelinePdf(
                      reportStatuses.implementation_timeline as ImplementationTimeline,
                      companyName,
                    );
                  }}
                />
              )}
            </div>
          )}
        </div>

        {/* Documentos do Cliente */}
        {allDocuments.length > 0 && (
          <div ref={docsRef} className="border rounded-lg overflow-hidden">
            <button
              onClick={handleToggleDocs}
              className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left"
            >
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#93000E]" />
                <span className="text-sm font-semibold">Documentos do Cliente</span>
                <span className="text-xs text-muted-foreground">
                  {uploadedCount} de {allDocuments.length} enviados
                </span>
              </div>
              {docsOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </button>
            {docsOpen && (
              <div className="px-4 pb-4 space-y-1.5">
                {allDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    onClick={() => doc.uploaded && doc.fileUrl && downloadStorageFile(doc.fileUrl)}
                    className={`flex items-center gap-3 p-2.5 rounded-lg text-left ${
                      doc.uploaded
                        ? "bg-secondary/50 hover:bg-secondary cursor-pointer transition-colors"
                        : "bg-secondary/20 opacity-50"
                    }`}
                  >
                    {doc.uploaded ? (
                      <FileText className="w-3.5 h-3.5 text-[#93000E] shrink-0" />
                    ) : doc.notAvailable ? (
                      <Ban className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{doc.nome}</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {doc.uploaded ? doc.categoria : doc.notAvailable ? "Não possui" : "Não enviado"}
                      </p>
                    </div>
                    {doc.uploaded && <Download className="w-3 h-3 text-muted-foreground shrink-0" />}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="space-y-4">
        <h4 className="text-sm font-semibold flex items-center gap-2">
          <FileText className="h-4 w-4 text-[#93000E]" />
          Relatórios
        </h4>

        {/* Devolutiva — Raio X 360 (dropdown) */}
        <div className="border rounded-lg overflow-hidden">
          <button
            onClick={() => setReportsOpen(!reportsOpen)}
            className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left"
          >
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-[#93000E]" />
              <span className="text-sm font-semibold">Devolutiva — Raio X 360°</span>
              {isPublished && (
                <span className="text-[10px] text-[#93000E] font-medium bg-[#93000E]/10 border border-[#93000E]/20 rounded px-1.5 py-0.5">Publicado</span>
              )}
            </div>
            {reportsOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
          </button>
          {reportsOpen && (
            <div className="px-4 pb-4 space-y-3">
              {allReportsApproved && !isPublished && (
                <div>
                  <Button
                    className="w-full gap-2 bg-[#93000E] hover:bg-[#b8001a]"
                    onClick={handlePublish}
                    disabled={publishing}
                  >
                    {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                    Publicar para o Cliente
                  </Button>
                  <p className="text-xs text-muted-foreground mt-2 text-center">
                    Todos os 3 relatórios serão liberados para o cliente
                  </p>
                </div>
              )}

              <ReportActionRow
                label="Devolutiva"
                icon={FileText}
                status={reportStatuses?.ai_report_status ?? devolutivaSession.ai_report_status}
                report={aiInsights}
                onDownload={async () => {
                  if (aiInsights) {
                    try { await downloadDevolutivaPdf(aiInsights, companyName); }
                    catch { toast.error("Erro ao gerar PDF"); }
                  }
                }}
                onReview={aiInsights ? () => setReviewOpen(true) : undefined}
                onRegenerate={!isPublished ? () => setRegenerateTarget("devolutiva") : undefined}
                regenerating={generateDevolutiva.isPending}
              />

              {(devolutivaSession.ai_report_status === "draft" || devolutivaSession.ai_report_status === "approved") && (
                <>
                  <ReportActionRow
                    label="Relatório Executivo"
                    icon={FileText}
                    status={reportStatuses?.executive_report_status}
                    report={reportStatuses?.executive_report}
                    onDownload={async () => {
                      if (reportStatuses?.executive_report) {
                        await downloadExecutiveReportPdf(
                          reportStatuses.executive_report as ExecutiveReport,
                          companyName,
                        );
                      }
                    }}
                    onReview={reportStatuses?.executive_report ? () => setExecReviewOpen(true) : undefined}
                    onApprove={() => handleApproveReport("executive_report_status", "Relatório Executivo")}
                    onRegenerate={!isPublished ? () => setRegenerateTarget("executive") : undefined}
                    regenerating={generateExec.isPending}
                  />
                  <ReportActionRow
                    label="Cronograma de Implementação"
                    icon={Calendar}
                    status={reportStatuses?.implementation_timeline_status}
                    report={reportStatuses?.implementation_timeline}
                    onDownload={async () => {
                      if (reportStatuses?.implementation_timeline) {
                        await downloadImplementationTimelinePdf(
                          reportStatuses.implementation_timeline as ImplementationTimeline,
                          companyName,
                        );
                      }
                    }}
                    onReview={reportStatuses?.implementation_timeline ? () => setTimelineReviewOpen(true) : undefined}
                    onApprove={() => handleApproveReport("implementation_timeline_status", "Cronograma")}
                    onRegenerate={!isPublished ? () => setRegenerateTarget("timeline") : undefined}
                    regenerating={generateTimeline.isPending}
                  />
                </>
              )}
            </div>
          )}
        </div>

        {/* Documentos Enviados pelo Cliente */}
        {allDocuments.length > 0 && (
          <div ref={docsRef} className="border rounded-lg overflow-hidden">
            <button
              onClick={handleToggleDocs}
              className="w-full flex items-center justify-between p-4 hover:bg-muted/30 transition-colors text-left"
            >
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-[#93000E]" />
                <span className="text-sm font-semibold">Documentos do Cliente</span>
                <span className="text-xs text-muted-foreground">
                  {uploadedCount} de {allDocuments.length} enviados
                </span>
              </div>
              {docsOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
            </button>
            {docsOpen && (
              <div className="px-4 pb-4 space-y-1.5">
                {allDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    onClick={() => doc.uploaded && doc.fileUrl && downloadStorageFile(doc.fileUrl)}
                    className={`flex items-center gap-3 p-2.5 rounded-lg text-left ${
                      doc.uploaded
                        ? "bg-secondary/50 hover:bg-secondary cursor-pointer transition-colors"
                        : "bg-secondary/20 opacity-50"
                    }`}
                  >
                    {doc.uploaded ? (
                      <FileText className="w-3.5 h-3.5 text-[#93000E] shrink-0" />
                    ) : doc.notAvailable ? (
                      <Ban className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    ) : (
                      <FileText className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium truncate">{doc.nome}</p>
                      <p className="text-[10px] text-muted-foreground truncate">
                        {doc.uploaded ? doc.categoria : doc.notAvailable ? "Não possui" : "Não enviado"}
                      </p>
                    </div>
                    {doc.uploaded && <Download className="w-3 h-3 text-muted-foreground shrink-0" />}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Review dialogs — only rendered when report data exists */}
      {aiInsights && devolutivaSession && (
        <DialogErrorBoundary label="Devolutiva">
          <DevolutivaReviewDialog
            open={reviewOpen}
            onOpenChange={setReviewOpen}
            sessionId={devolutivaSession.id}
            aiInsights={aiInsights}
            companyName={companyName}
            status={devolutivaSession.ai_report_status}
            isPublished={isPublished}
          />
        </DialogErrorBoundary>
      )}
      {reportStatuses?.executive_report && devolutivaSession && (
        <DialogErrorBoundary label="Relatório Executivo">
          <ExecutiveReportReviewDialog
            open={execReviewOpen}
            onOpenChange={setExecReviewOpen}
            sessionId={devolutivaSession.id}
            report={reportStatuses.executive_report as ExecutiveReport}
            companyName={companyName}
            status={reportStatuses.executive_report_status}
            isPublished={isPublished}
          />
        </DialogErrorBoundary>
      )}
      {reportStatuses?.implementation_timeline && devolutivaSession && (
        <DialogErrorBoundary label="Cronograma">
          <ImplementationTimelineReviewDialog
            open={timelineReviewOpen}
            onOpenChange={setTimelineReviewOpen}
            sessionId={devolutivaSession.id}
            report={reportStatuses.implementation_timeline as ImplementationTimeline}
            companyName={companyName}
            status={reportStatuses.implementation_timeline_status}
            isPublished={isPublished}
          />
        </DialogErrorBoundary>
      )}

      <AlertDialog open={!!regenerateTarget} onOpenChange={(open) => { if (!open) setRegenerateTarget(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regerar relatório?</AlertDialogTitle>
            <AlertDialogDescription>
              O conteúdo atual será substituído por uma nova versão gerada pela IA.
              Se o relatório estava aprovado, ele voltará ao status de rascunho.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={handleConfirmRegenerate}
            >
              Sim, regerar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

