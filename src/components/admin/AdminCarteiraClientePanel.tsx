import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { vanguardEmpresaPath } from "@/lib/vanguard-empresa-path";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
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
  ExternalLink,
  FileText,
  Loader2,
  CheckCircle2,
  Download,
  Calendar,
  MessageSquare,
  Paperclip,
  RotateCcw,
} from "lucide-react";
import { upsertVanguardCompanyData } from '@/lib/vanguardCompanyData';
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { useCompanyDetails } from "@/hooks/useCompanyDetails";
import { useAuthContext } from "@/contexts/AuthContext";
import type { AiInsightsReport } from "@/types/devolutiva";
import type { ExecutiveReport } from "@/types/executive-report";
import type { ImplementationTimeline, FaseImplementacao, PlanningProgress } from "@/types/implementation-timeline";
import { computeOverallProgress, isKpiCompleted } from "@/hooks/usePlanejamento";
import { DevolutivaReviewDialog } from "@/components/devolutiva/DevolutivaReviewDialog";
import { ExecutiveReportReviewDialog } from "@/components/executive-report/ExecutiveReportReviewDialog";
import { ImplementationTimelineReviewDialog } from "@/components/implementation-timeline/ImplementationTimelineReviewDialog";
import {
  useGenerateDevolutiva,
  useGenerateExecutiveReport,
  useGenerateImplementationTimeline,
  useReportStatuses,
} from "@/hooks/useReportGeneration";
import { useResetDiagnostic } from "@/hooks/useResetDiagnostic";
import { downloadDevolutivaPdf } from "@/components/devolutiva/DevolutivaPdf";
import { downloadExecutiveReportPdf } from "@/components/executive-report/ExecutiveReportPdf";
import { downloadImplementationTimelinePdf } from "@/components/implementation-timeline/ImplementationTimelinePdf";
import { ReportActionRow } from "@/components/reports/ReportActionRow";
import { getStatusLabel } from "@/lib/journey-status";
import { humanizeTimelineTitle, humanizeTimelineDescription } from "@/lib/timeline-humanize";
import { materiaisPorPilar } from "@/data/materiais-validacao";
import { downloadStorageFile } from "@/lib/storage-url";

// ── Helpers ──────────────────────────────────────────────────

function formatDate(dateStr: string) {
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

function formatTime(timeStr: string) {
  return timeStr.slice(0, 5);
}

function formatDateTime(isoStr: string) {
  const d = new Date(isoStr);
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" })
    + ", " + d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function InfoItem({ label, value, href }: { label: string; value: string | null | undefined; href?: string }) {
  if (!value) return null;
  return (
    <div className="py-1.5">
      <p className="text-xs text-muted-foreground">{label}</p>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-sm text-[#93000E] hover:underline">
          {value}
        </a>
      ) : (
        <p className="text-sm text-foreground">{value}</p>
      )}
    </div>
  );
}

const brlFmt = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const maritalLabels: Record<string, string> = {
  solteiro: "Solteiro(a)",
  casado: "Casado(a)",
  uniao_estavel: "União Estável",
  divorciado: "Divorciado(a)",
  separado: "Separado(a)",
  viuvo: "Viúvo(a)",
  noivo: "Noivo(a)",
};

function phoneToWhatsApp(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "");
  const number = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${number}`;
}

function instagramUrl(handle: string | null | undefined): string | undefined {
  if (!handle) return undefined;
  const clean = handle.replace(/^@/, "");
  return `https://instagram.com/${clean}`;
}

// ── Timeline ─────────────────────────────────────────────────

interface TimelineEvent {
  date: string;
  title: string;
  description?: string;
}

function buildSyntheticTimeline(
  company: any,
  diagnosticSession: any,
  devolutivaSession: any,
  reportStatuses: any,
  dbEvents: Array<{ created_at: string; title: string; description: string | null }> = [],
): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  // DB-tracked status changes
  for (const ev of dbEvents) {
    events.push({
      date: ev.created_at,
      title: humanizeTimelineTitle("journey_status_change", ev.title, null),
      description: ev.description
        ? humanizeTimelineDescription("journey_status_change", ev.description, null)
        : undefined,
    });
  }

  if (company?.created_at) {
    events.push({ date: company.created_at, title: "Empresa cadastrada" });
  }

  if (diagnosticSession?.created_at) {
    events.push({ date: diagnosticSession.created_at, title: "Diagnóstico iniciado" });
  }

  if (diagnosticSession?.completed_at) {
    events.push({
      date: diagnosticSession.completed_at,
      title: "Diagnóstico concluído",
      description: diagnosticSession.overall_score
        ? `Score: ${Number(diagnosticSession.overall_score).toFixed(1)}`
        : undefined,
    });
  }

  if (devolutivaSession?.created_at) {
    events.push({
      date: devolutivaSession.created_at,
      title: "Devolutiva agendada",
      description: devolutivaSession.session_date
        ? `Sessão: ${formatDate(devolutivaSession.session_date)}`
        : undefined,
    });
  }

  if (devolutivaSession?.ai_report_status && devolutivaSession.ai_report_status !== "pending") {
    const isDraft = devolutivaSession.ai_report_status === "draft";
    events.push({
      date: devolutivaSession.created_at,
      title: isDraft ? "Devolutiva gerada" : "Devolutiva aprovada",
      description: isDraft ? "Rascunho" : "Aprovada",
    });
  }

  if (reportStatuses?.executive_report_status) {
    const s = reportStatuses.executive_report_status;
    if (s === "draft" || s === "approved") {
      events.push({
        date: devolutivaSession?.created_at || company?.created_at || new Date().toISOString(),
        title: s === "approved" ? "Relatório Executivo aprovado" : "Relatório Executivo gerado",
        description: s === "approved" ? "Aprovado" : "Rascunho",
      });
    }
  }

  if (reportStatuses?.implementation_timeline_status) {
    const s = reportStatuses.implementation_timeline_status;
    if (s === "draft" || s === "approved") {
      events.push({
        date: devolutivaSession?.created_at || company?.created_at || new Date().toISOString(),
        title: s === "approved" ? "Cronograma aprovado" : "Cronograma gerado",
        description: s === "approved" ? "Aprovado" : "Rascunho",
      });
    }
  }

  if (reportStatuses?.reports_published_at) {
    events.push({
      date: reportStatuses.reports_published_at,
      title: "Relatórios publicados",
      description: "Visível para o cliente",
    });
  }

  return events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

// ── Styles ───────────────────────────────────────────────────

const tabTriggerClass =
  "rounded-none bg-transparent px-4 pb-3 pt-1 text-sm font-medium text-muted-foreground " +
  "border-b-2 border-transparent transition-colors " +
  "data-[state=active]:border-[#93000E] data-[state=active]:bg-transparent " +
  "data-[state=active]:text-foreground data-[state=active]:shadow-none";

// ── Component ────────────────────────────────────────────────

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string | null;
  readOnly?: boolean;
  /** When true, renders content inline without the Sheet wrapper (for embedding in another drawer). */
  _embedded?: boolean;
  /** Tema dos popups de confirmação (ex.: "core-theme dark" no Hub) — AlertDialogs renderizam no body, fora do shell. */
  dialogClassName?: string;
  detailsPath?: string;
}

export function AdminCarteiraClientePanel({ open, onOpenChange, companyId, readOnly = false, _embedded = false, dialogClassName, detailsPath }: Props) {
  const navigate = useNavigate();
  const { isCS, role } = useAuthContext();
  const queryClient = useQueryClient();
  const [reviewOpen, setReviewOpen] = useState(false);
  const [execReviewOpen, setExecReviewOpen] = useState(false);
  const [timelineReviewOpen, setTimelineReviewOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [regenerateTarget, setRegenerateTarget] = useState<"devolutiva" | "executive" | "timeline" | null>(null);
  const generateDevolutiva = useGenerateDevolutiva();
  const generateExec = useGenerateExecutiveReport();
  const generateTimeline = useGenerateImplementationTimeline();
  const resetDiagnostic = useResetDiagnostic();

  const {
    company,
    contacts,
    consultingSessions,
    diagnosticSession,
    isLoading,
  } = useCompanyDetails(open ? companyId ?? undefined : undefined);

  const diagnosticSessionId = diagnosticSession?.id;
  const diagnosticTemplateId = diagnosticSession?.diagnostic_id ?? (diagnosticSession as any)?.diagnostic?.id;

  const { data: diagnosticProgress } = useQuery({
    queryKey: ["diagnostic-progress", diagnosticSessionId],
    queryFn: async () => {
      const [answersRes, questionsRes] = await Promise.all([
        supabase
          .schema('vanguard')
          .from("diagnostic_answers")
          .select("id", { count: "exact", head: true })
          .eq("session_id", diagnosticSessionId!),
        supabase
          .schema('vanguard')
          .from("diagnostic_questions")
          .select("id", { count: "exact", head: true })
          .eq("diagnostic_id", diagnosticTemplateId!),
      ]);
      const answered = answersRes.count ?? 0;
      const total = questionsRes.count ?? 0;
      return total > 0 ? Math.round((answered / total) * 100) : 0;
    },
    enabled: !!diagnosticSessionId && !!diagnosticTemplateId && diagnosticSession?.status !== "completed",
  });

  const { data: devolutivaSession } = useQuery({
    queryKey: ["admin-devolutiva-session", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("consulting_sessions")
        .select("id, ai_insights, ai_report_status, session_date, status, created_at")
        .eq("company_id", companyId!)
        .eq("session_type", "devolutiva")
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data?.ai_insights && data.ai_report_status === "pending") {
        data.ai_report_status = "draft";
      }
      return data;
    },
    enabled: open && !!companyId,
  });

  const { data: reportStatuses } = useReportStatuses(
    open && devolutivaSession?.id ? devolutivaSession.id : null
  );

  const now = new Date();
  const sortedSessions = [...consultingSessions].sort(
    (a, b) => a.session_date.localeCompare(b.session_date) || a.start_time.localeCompare(b.start_time)
  );
  const nextSession = sortedSessions.find(
    (s) => s.session_date >= now.toISOString().slice(0, 10) && s.status !== "cancelled"
  );
  const pastSessions = sortedSessions
    .filter((s) => s.session_date < now.toISOString().slice(0, 10) || s.status === "completed")
    .reverse();
  const lastSession = pastSessions[0];
  const primaryContact = contacts.find((c) => c.is_primary) || contacts[0];

  const uploadedMaterials = useMemo(() => {
    if (!diagnosticSession?.metadata) return [];
    const materialStatuses = (diagnosticSession.metadata as any).materialStatuses || {};
    const allMateriais = Object.values(materiaisPorPilar).flat();
    return allMateriais
      .map((m) => ({ ...m, status: materialStatuses[m.id] }))
      .filter((m) => m.status?.type === "uploaded" && m.status?.fileUrl);
  }, [diagnosticSession?.metadata]);

  const handleDownloadMaterial = async (fileUrl: string) => {
    try {
      const ok = await downloadStorageFile(fileUrl);
      if (!ok) throw new Error("Download failed");
    } catch {
      toast.error("Não foi possível baixar o arquivo.");
    }
  };

  const handleGenerateExec = async () => {
    if (!devolutivaSession?.id) return;
    try {
      await generateExec.mutateAsync(devolutivaSession.id);
      // A edge function só resolve depois de gravar o relatório, então
      // invalidar aqui faz a gaveta exibir o documento sem precisar de F5.
      queryClient.invalidateQueries({ queryKey: ["report-statuses", devolutivaSession.id] });
      toast.success("Relatório Executivo gerado");
    } catch {
      toast.error("Erro ao gerar relatório executivo");
    }
  };

  const handleGenerateTimeline = async () => {
    if (!devolutivaSession?.id) return;
    try {
      await generateTimeline.mutateAsync(devolutivaSession.id);
      queryClient.invalidateQueries({ queryKey: ["report-statuses", devolutivaSession.id] });
      toast.success("Cronograma gerado");
    } catch {
      toast.error("Erro ao gerar cronograma");
    }
  };

  const handleConfirmRegenerate = async () => {
    if (!devolutivaSession?.id) return;
    const target = regenerateTarget;
    setRegenerateTarget(null);
    try {
      switch (target) {
        case "devolutiva":
          if (!companyId) return;
          await generateDevolutiva.mutateAsync({ companyId, consultingSessionId: devolutivaSession.id });
          queryClient.invalidateQueries({ queryKey: ["admin-devolutiva-session", companyId] });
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

  const allReportsApproved =
    devolutivaSession?.ai_report_status === "approved" &&
    reportStatuses?.executive_report_status === "approved" &&
    reportStatuses?.implementation_timeline_status === "approved";

  const isPublished = !!reportStatuses?.reports_published_at;

  const planningTimeline = reportStatuses?.implementation_timeline as ImplementationTimeline | null;
  const planningFases: FaseImplementacao[] = planningTimeline?.report?.fases ?? [];
  const planningProgress: PlanningProgress = (reportStatuses as any)?.planning_progress || {};
  const planningOverall = planningFases.length > 0 ? computeOverallProgress(planningFases, planningProgress) : 0;

  const handlePublish = async () => {
    if (!devolutivaSession?.id) return;
    setPublishing(true);
    try {
      const { error } = await supabase
        .from("consulting_sessions")
        .update({
          reports_published_at: new Date().toISOString(),
          status: 'completed',
          ai_report_status: 'approved',
          executive_report_status: 'approved',
          implementation_timeline_status: 'approved',
        } as any)
        .eq("id", devolutivaSession.id);
      if (error) throw error;

      if (companyId) {
        const hasTimeline = !!reportStatuses?.implementation_timeline;
        await supabase
          .from("companies")
          .update({
            journey_status: hasTimeline ? "action_plan_kr1_doing" : "devolutiva_completed",
          })
          .eq("id", companyId);
        // Timestamp do funil Vanguard vive em vanguard.company_data (BRL-317).
        await upsertVanguardCompanyData(companyId, {
          devolutiva_completed_at: new Date().toISOString(),
        });
      }

      toast.success("Relatórios publicados — agora visíveis para o cliente");
      queryClient.invalidateQueries({ queryKey: ["report-statuses", devolutivaSession.id] });
    } catch {
      toast.error("Erro ao publicar relatórios");
    } finally {
      setPublishing(false);
    }
  };

  const companyName = company?.trading_name || company?.name || "";

  const aiInsights: AiInsightsReport | null =
    devolutivaSession?.ai_insights &&
    typeof devolutivaSession.ai_insights === "object" &&
    "report" in (devolutivaSession.ai_insights as any)
      ? (devolutivaSession.ai_insights as unknown as AiInsightsReport)
      : null;

  const { data: dbTimelineEvents = [] } = useQuery({
    queryKey: ["company-timeline-events", companyId],
    queryFn: async () => {
      const { data } = await supabase
        .from("company_timeline_events")
        .select("created_at, title, description")
        .eq("company_id", companyId!)
        .eq("event_type", "journey_status_change")
        .order("created_at", { ascending: false });
      return data || [];
    },
    enabled: open && !!companyId,
  });

  const timelineEvents = useMemo(
    () => buildSyntheticTimeline(company, diagnosticSession, devolutivaSession, reportStatuses, dbTimelineEvents),
    [company, diagnosticSession, devolutivaSession, reportStatuses, dbTimelineEvents],
  );

  const innerContent = (
    <>
      {isLoading || !company ? (
        <div className="space-y-6 p-6 pt-10">
          <Skeleton className="h-10 w-48" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      ) : (
        <>
          {/* ── Header ──────────────────────────────── */}
          <SheetHeader className="px-6 pt-8 pb-5 space-y-4">
                <div className="flex items-center gap-3">
                  <Avatar className="h-9 w-9 border">
                    <AvatarImage src={company.logo_url || undefined} />
                    <AvatarFallback className="text-xs bg-muted font-medium">
                      {company.name.substring(0, 2).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <SheetTitle className="text-lg font-bold text-foreground text-left truncate">
                      {companyName}
                    </SheetTitle>
                    {company.trading_name && (
                      <p className="text-xs text-muted-foreground truncate">{company.name}</p>
                    )}
                  </div>
                </div>

                <div className="flex gap-8">
                  <div>
                    <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Status</p>
                    <p className="text-sm text-foreground mt-0.5">{getStatusLabel(company.journey_status)}</p>
                  </div>
                  {company.health_score != null && (
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Health</p>
                      <p className="text-sm text-foreground mt-0.5">{company.health_score}%</p>
                    </div>
                  )}
                  {company.segment && (
                    <div>
                      <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Segmento</p>
                      <p className="text-sm text-foreground mt-0.5">{company.segment}</p>
                    </div>
                  )}
                </div>
              </SheetHeader>

              {/* ── Tabs ────────────────────────────────── */}
              <Tabs defaultValue="info" className="flex-1 flex flex-col min-h-0">
                <div className="px-6">
                  <TabsList className="bg-transparent border-b border-border rounded-none w-full justify-start h-auto p-0 gap-0">
                    <TabsTrigger value="info" className={tabTriggerClass}>Info</TabsTrigger>
                    <TabsTrigger value="empresa" className={tabTriggerClass}>Empresa</TabsTrigger>
                    <TabsTrigger value="documentos" className={tabTriggerClass}>Documentos</TabsTrigger>
                    <TabsTrigger value="timeline" className={tabTriggerClass}>Timeline</TabsTrigger>
                  </TabsList>
                </div>

                {/* ── Info ────────────────────────────── */}
                <TabsContent value="info" className="flex-1 overflow-y-auto px-6 py-5 m-0">
                  <div className="space-y-5">
                    {/* Contact */}
                    <section>
                      <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider mb-2">Contato Principal</p>
                      {primaryContact ? (
                        <div>
                          <div className="grid grid-cols-2 gap-x-6">
                            <InfoItem label="Nome" value={primaryContact.name} />
                            <InfoItem label="Telefone" value={primaryContact.phone} href={phoneToWhatsApp(primaryContact.phone)} />
                            <InfoItem label="Cargo" value={primaryContact.role} />
                            <InfoItem label="Nascimento" value={primaryContact.birth_date ? new Date(primaryContact.birth_date).toLocaleDateString("pt-BR") : null} />
                            <InfoItem label="Estado civil" value={primaryContact.marital_status ? (maritalLabels[primaryContact.marital_status] || primaryContact.marital_status) : null} />
                            <InfoItem label="Filhos" value={primaryContact.children != null ? (primaryContact.children ? "Sim" : "Não") : null} />
                            <InfoItem label="Instagram" value={primaryContact.instagram_handle} href={instagramUrl(primaryContact.instagram_handle)} />
                          </div>
                          <InfoItem label="Email" value={primaryContact.email} />
                          <InfoItem label="Endereço" value={primaryContact.address} />
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">Nenhum contato cadastrado</p>
                      )}
                    </section>

                    <div className="border-t border-border" />

                    {/* Sessions */}
                    <section>
                      <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider mb-2">Reuniões</p>
                      <div className="grid grid-cols-2 gap-x-6">
                        <InfoItem
                          label="Próxima"
                          value={nextSession
                            ? `${formatDate(nextSession.session_date)} ${formatTime(nextSession.start_time)}`
                            : "Nenhuma agendada"}
                        />
                        <InfoItem
                          label="Última"
                          value={lastSession ? formatDate(lastSession.session_date) : "Nenhuma realizada"}
                        />
                        <InfoItem label="Total" value={String(consultingSessions.filter((s: any) => s.status !== 'cancelled' && s.status !== 'no_show').length)} />
                      </div>
                    </section>

                    {/* Planning OKR summary */}
                    {planningFases.length > 0 && (() => {
                      const currentIdx = planningFases.findIndex((_, i) => {
                        const arr = planningProgress[String(i)] || [];
                        return arr.length < planningFases[i].execucoes.length || !arr.every(e => isKpiCompleted(e));
                      });
                      const idx = currentIdx === -1 ? planningFases.length - 1 : currentIdx;
                      const fase = planningFases[idx];
                      const arr = planningProgress[String(idx)] || [];
                      const done = arr.filter(e => isKpiCompleted(e)).length;
                      return (
                        <section>
                          <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider mb-2">Planejamento</p>
                          <p className="text-sm font-medium">KR {fase.fase} — {fase.nome}</p>
                          <div className="flex items-center gap-2 mt-1">
                            <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
                              <div className="h-full rounded-full bg-[#93000E]/70 transition-all" style={{ width: `${fase.execucoes.length > 0 ? (done / fase.execucoes.length) * 100 : 0}%` }} />
                            </div>
                            <span className="text-xs text-muted-foreground">{done}/{fase.execucoes.length}</span>
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">Progresso geral: {planningOverall}%</p>
                        </section>
                      );
                    })()}
                  </div>
                </TabsContent>

                {/* ── Empresa ─────────────────────────── */}
                <TabsContent value="empresa" className="flex-1 overflow-y-auto px-6 py-5 m-0">
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-x-6">
                      <InfoItem label="Segmento" value={company.segment} />
                      <InfoItem label="Funcionários" value={company.number_employees} />
                      <InfoItem label="CNPJ" value={company.cnpj} />
                      <InfoItem label="Anos de empresa" value={(company as any).years_in_business != null ? String((company as any).years_in_business) : null} />
                      <InfoItem label="Unidades" value={(company as any).business_units != null ? String((company as any).business_units) : null} />
                      <InfoItem label="Sócios" value={(company as any).has_partners != null ? ((company as any).has_partners ? "Sim" : "Não") : null} />
                      <InfoItem label="Instagram" value={(company as any).instagram_handle} href={instagramUrl((company as any).instagram_handle)} />
                      <InfoItem label="Website" value={company.website} />
                    </div>

                    {(company as any).services_description && (
                      <div>
                        <p className="text-xs text-muted-foreground">Serviços</p>
                        <p className="text-sm mt-0.5 text-foreground">{(company as any).services_description}</p>
                      </div>
                    )}

                    {((company as any).current_monthly_revenue != null || (company as any).projected_annual_revenue != null || (company as any).average_ticket != null) && (
                      <>
                        <div className="border-t border-border" />
                        <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider">Financeiro</p>
                        <div className="grid grid-cols-2 gap-x-6">
                          <InfoItem label="Faturamento mensal" value={(company as any).current_monthly_revenue != null ? brlFmt.format((company as any).current_monthly_revenue) : null} />
                          <InfoItem label="Meta anual" value={(company as any).projected_annual_revenue != null ? brlFmt.format((company as any).projected_annual_revenue) : null} />
                          <InfoItem label="Ticket médio" value={(company as any).average_ticket != null ? brlFmt.format((company as any).average_ticket) : null} />
                        </div>
                      </>
                    )}

                    {((company as any).main_pain_points || (company as any).vanguard_expectations || company.notes) && (
                      <>
                        <div className="border-t border-border" />
                        <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider">Contexto</p>
                      </>
                    )}

                    {(company as any).main_pain_points && (
                      <div>
                        <p className="text-xs text-muted-foreground">Dores</p>
                        <p className="text-sm mt-0.5 text-foreground">{(company as any).main_pain_points}</p>
                      </div>
                    )}

                    {(company as any).vanguard_expectations && (
                      <div>
                        <p className="text-xs text-muted-foreground">Expectativas</p>
                        <p className="text-sm mt-0.5 text-foreground">{(company as any).vanguard_expectations}</p>
                      </div>
                    )}

                    {company.notes && (
                      <div>
                        <p className="text-xs text-muted-foreground">Notas</p>
                        <p className="text-sm mt-0.5 text-foreground">{company.notes}</p>
                      </div>
                    )}
                  </div>
                </TabsContent>

                {/* ── Documentos ──────────────────────── */}
                <TabsContent value="documentos" className="flex-1 overflow-y-auto px-6 py-5 m-0">
                  <div className="space-y-5">
                    {/* Diagnostic */}
                    <section>
                      <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider mb-2">Diagnóstico</p>
                      {diagnosticSession ? (
                        <div className="space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1.5">
                              <div className={`h-2 w-2 rounded-full ${
                                diagnosticSession.status === "completed" ? "bg-emerald-500" : "bg-amber-500"
                              }`} />
                              <span className="text-sm">
                                {diagnosticSession.status === "completed"
                                  ? "Completo"
                                  : `Em andamento${diagnosticProgress != null ? ` — ${diagnosticProgress}%` : ""}`}
                              </span>
                            </div>
                            {diagnosticSession.overall_score != null &&
                              Number(diagnosticSession.overall_score) > 0 && (
                                <span className="text-sm text-muted-foreground">
                                  Score: {Number(diagnosticSession.overall_score).toFixed(1)}
                                </span>
                              )}
                          </div>

                          {diagnosticSession.status === "completed" && !readOnly && (
                            <button
                              className="flex items-center gap-2 text-sm text-destructive hover:text-destructive/80 transition-colors disabled:opacity-50"
                              onClick={() => setResetDialogOpen(true)}
                              disabled={resetDiagnostic.isPending}
                            >
                              {resetDiagnostic.isPending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RotateCcw className="h-3.5 w-3.5" />
                              )}
                              Resetar Diagnóstico
                            </button>
                          )}

                          {/* Uploaded materials */}
                          {uploadedMaterials.length > 0 && (
                            <div className="mt-2">
                              <div className="flex items-center gap-2 mb-2">
                                <p className="text-xs text-muted-foreground">Documentos enviados</p>
                                <Badge variant="outline" className="text-xs h-4 px-1.5">
                                  {uploadedMaterials.length}
                                </Badge>
                              </div>
                              <div className="space-y-1">
                                {uploadedMaterials.map((mat: any) => (
                                  <button
                                    key={mat.id}
                                    className="flex items-center gap-2.5 w-full text-left py-2 px-2.5 rounded-md hover:bg-muted/50 transition-colors group"
                                    onClick={() => handleDownloadMaterial(mat.status.fileUrl)}
                                  >
                                    <Paperclip className="h-3 w-3 text-muted-foreground shrink-0" />
                                    <div className="min-w-0 flex-1">
                                      <p className="text-xs truncate">{mat.nome}</p>
                                      {mat.status?.fileName && (
                                        <p className="text-xs text-muted-foreground truncate">
                                          {mat.status.fileName}
                                        </p>
                                      )}
                                    </div>
                                    <Download className="h-3 w-3 text-muted-foreground/30 opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p className="text-sm text-muted-foreground">Nenhum diagnóstico iniciado</p>
                      )}
                    </section>

                    <div className="border-t border-border" />

                    {/* Reports */}
                    <section>
                      <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider mb-3">Relatórios</p>

                      {/* CS readOnly mode */}
                      {readOnly && isPublished && (
                        <div className="space-y-2">
                          {aiInsights && (
                            <button
                              className="flex items-center gap-3 w-full text-left py-2.5 px-3 rounded-lg hover:bg-muted/50 transition-colors group"
                              onClick={async () => {
                                try { await downloadDevolutivaPdf(aiInsights, companyName); }
                                catch { toast.error("Erro ao gerar PDF"); }
                              }}
                            >
                              <Download className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
                              <span className="text-sm">Devolutiva</span>
                            </button>
                          )}
                          {reportStatuses?.executive_report && (
                            <button
                              className="flex items-center gap-3 w-full text-left py-2.5 px-3 rounded-lg hover:bg-muted/50 transition-colors group"
                              onClick={async () => {
                                await downloadExecutiveReportPdf(reportStatuses.executive_report as ExecutiveReport, companyName);
                              }}
                            >
                              <Download className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
                              <span className="text-sm">Relatório Executivo</span>
                            </button>
                          )}
                          {reportStatuses?.implementation_timeline && (
                            <button
                              className="flex items-center gap-3 w-full text-left py-2.5 px-3 rounded-lg hover:bg-muted/50 transition-colors group"
                              onClick={async () => {
                                await downloadImplementationTimelinePdf(reportStatuses.implementation_timeline as ImplementationTimeline, companyName);
                              }}
                            >
                              <Download className="h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground transition-colors" />
                              <span className="text-sm">Cronograma de Implementação</span>
                            </button>
                          )}
                        </div>
                      )}

                      {readOnly && !isPublished && (
                        <p className="text-sm text-muted-foreground">Relatórios ainda não publicados</p>
                      )}

                      {/* Admin / Consultant mode */}
                      {!readOnly && (
                        <div className="space-y-3">
                          <ReportActionRow
                            label="Devolutiva"
                            icon={FileText}
                            status={isPublished ? "approved" : (reportStatuses?.ai_report_status ?? devolutivaSession?.ai_report_status)}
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

                          {(devolutivaSession?.ai_report_status === "draft" || devolutivaSession?.ai_report_status === "approved") && (
                            <>
                              <ReportActionRow
                                label="Relatório"
                                icon={FileText}
                                status={isPublished ? "approved" : reportStatuses?.executive_report_status}
                                report={reportStatuses?.executive_report as ExecutiveReport | null}
                                onGenerate={handleGenerateExec}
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
                                generating={generateExec.isPending}
                                regenerating={generateExec.isPending}
                              />

                              <ReportActionRow
                                label="Cronograma"
                                icon={Calendar}
                                status={isPublished ? "approved" : reportStatuses?.implementation_timeline_status}
                                report={reportStatuses?.implementation_timeline as ImplementationTimeline | null}
                                onGenerate={handleGenerateTimeline}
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
                                generating={generateTimeline.isPending}
                                regenerating={generateTimeline.isPending}
                              />
                            </>
                          )}
                        </div>
                      )}
                    </section>

                    {/* Publish */}
                    {!readOnly && allReportsApproved && !isPublished && (
                      <section>
                        <Button
                          className="w-full gap-2 bg-foreground hover:bg-foreground/90 text-background"
                          onClick={handlePublish}
                          disabled={publishing}
                        >
                          {publishing ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
                          Publicar para o Cliente
                        </Button>
                        <p className="text-xs text-muted-foreground mt-2 text-center">
                          Todos os 3 relatórios serão liberados para o cliente
                        </p>
                      </section>
                    )}

                    {isPublished && (
                      <div className="flex items-center gap-2 py-2">
                        <div className="h-2 w-2 rounded-full bg-emerald-500" />
                        <span className="text-sm text-muted-foreground">Publicado — Visível para o cliente</span>
                      </div>
                    )}
                  </div>
                </TabsContent>

                {/* ── Timeline ────────────────────────── */}
                <TabsContent value="timeline" className="flex-1 overflow-y-auto px-6 py-5 m-0">
                  {timelineEvents.length === 0 ? (
                    <p className="text-sm text-muted-foreground text-center py-12">
                      Nenhum evento registrado
                    </p>
                  ) : (
                    <div className="relative pl-6">
                      {/* Vertical line */}
                      <div className="absolute left-[4px] top-2 bottom-2 w-px bg-border" />

                      <div className="space-y-7">
                        {timelineEvents.map((event, i) => (
                          <div key={i} className="relative">
                            {/* Dot */}
                            <div className="absolute -left-6 top-[5px] h-[9px] w-[9px] rounded-full bg-foreground/30 ring-[3px] ring-background" />

                            <p className="text-sm font-medium">{event.title}</p>
                            {event.description && (
                              <p className="text-xs text-muted-foreground mt-0.5">{event.description}</p>
                            )}
                            <p className="text-xs text-muted-foreground mt-1">
                              {formatDateTime(event.date)}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </TabsContent>

              </Tabs>

              {/* ── Footer ──────────────────────────────── */}
              <div className="px-6 py-4 border-t border-border flex gap-2">
                {readOnly && isCS && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1 gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      onOpenChange(false);
                      navigate("/vanguard/inbox", { state: { companyId } });
                    }}
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                    Mensagem
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="flex-1 gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    onOpenChange(false);
                    // Rota pelo papel, não pelo readOnly: no Hub o painel abre sem readOnly
                    // para consultor/CS, e a rota admin não existe no portal deles.
                    navigate(detailsPath ?? vanguardEmpresaPath(role, companyId));
                  }}
                >
                  Ver detalhes
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </div>
          </>
        )}
    </>
  );

  const dialogs = (
    <>
      {/* Review dialogs */}
      {aiInsights && devolutivaSession && (
        <DevolutivaReviewDialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          sessionId={devolutivaSession.id}
          aiInsights={aiInsights}
          companyName={companyName}
          status={devolutivaSession.ai_report_status}
          isPublished={isPublished}
        />
      )}

      {reportStatuses?.executive_report && devolutivaSession && (
        <ExecutiveReportReviewDialog
          open={execReviewOpen}
          onOpenChange={setExecReviewOpen}
          sessionId={devolutivaSession.id}
          report={reportStatuses.executive_report as ExecutiveReport}
          companyName={companyName}
          status={reportStatuses.executive_report_status}
          isPublished={isPublished}
        />
      )}

      {reportStatuses?.implementation_timeline && devolutivaSession && (
        <ImplementationTimelineReviewDialog
          open={timelineReviewOpen}
          onOpenChange={setTimelineReviewOpen}
          sessionId={devolutivaSession.id}
          report={reportStatuses.implementation_timeline as ImplementationTimeline}
          companyName={companyName}
          status={reportStatuses.implementation_timeline_status}
          isPublished={isPublished}
        />
      )}

      {/* Reset diagnostic confirmation */}
      <AlertDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <AlertDialogContent className={dialogClassName}>
          <AlertDialogHeader>
            <AlertDialogTitle>Resetar diagnóstico?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p>
                  Você está prestes a resetar o diagnóstico de{" "}
                  <strong>{companyName}</strong>. Isso irá:
                </p>
                <ul className="list-disc pl-5 mt-2 space-y-1">
                  <li>Apagar todas as respostas do diagnóstico</li>
                  <li>Remover os scores calculados</li>
                  <li>Permitir que o cliente refaça o diagnóstico</li>
                </ul>
                <p className="mt-2 text-xs text-muted-foreground">Relatórios e sessões de devolutiva não serão afetados.</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={resetDiagnostic.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={resetDiagnostic.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (!diagnosticSession?.id || !companyId) return;
                resetDiagnostic.mutate(
                  {
                    sessionId: diagnosticSession.id,
                    companyId,
                    companyName,
                  },
                  {
                    onSuccess: () => {
                      toast.success("Diagnóstico resetado com sucesso");
                      setResetDialogOpen(false);
                    },
                    onError: () => {
                      toast.error("Erro ao resetar diagnóstico");
                      setResetDialogOpen(false);
                    },
                  },
                );
              }}
            >
              {resetDiagnostic.isPending ? "Resetando..." : "Sim, resetar"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!regenerateTarget} onOpenChange={(open) => { if (!open) setRegenerateTarget(null); }}>
        <AlertDialogContent className={dialogClassName}>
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

  if (_embedded) {
    return (
      <div className="font-sora">
        {innerContent}
        {dialogs}
      </div>
    );
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="overflow-y-auto w-[92vw] sm:w-auto sm:max-w-xl lg:max-w-2xl xl:max-w-3xl p-0 flex flex-col gap-0 font-sora">
          {innerContent}
        </SheetContent>
      </Sheet>
      {dialogs}
    </>
  );
}
