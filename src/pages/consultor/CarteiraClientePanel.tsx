import { useState, useMemo } from "react";
import { useNavigate } from "react-router-dom";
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
  Download,
  Calendar,
  Paperclip,
  MessageSquare,
  CheckCircle2,
} from "lucide-react";
import { upsertVanguardCompanyData } from '@/lib/vanguardCompanyData';
import { supabase } from "@/integrations/supabase/client";
import { downloadStorageFile } from "@/lib/storage-url";
import { toast } from "sonner";
import type { ConsultorCompany, CompanyContact } from "@/hooks/useConsultorData";
import type { AiInsightsReport } from "@/types/devolutiva";
import type { ExecutiveReport } from "@/types/executive-report";
import type { ImplementationTimeline } from "@/types/implementation-timeline";
import { materiaisPorPilar } from "@/data/materiais-validacao";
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
import { AtasReuniaoSection } from "@/components/meeting-ata/AtasReuniaoSection";
import { getStatusLabel } from "@/lib/journey-status";
import { humanizeTimelineTitle, humanizeTimelineDescription } from "@/lib/timeline-humanize";

// ── Helpers ──────────────────────────────────────────────────

const sessionTypeLabels: Record<string, string> = {
  initial: "Inicial",
  follow_up: "Acompanhamento",
  diagnostic: "Diagnóstico",
  planning: "Planejamento",
  review: "Revisão",
};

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

function phoneToWhatsApp(phone: string | null | undefined): string | undefined {
  if (!phone) return undefined;
  const digits = phone.replace(/\D/g, "");
  const number = digits.startsWith("55") ? digits : `55${digits}`;
  return `https://wa.me/${number}`;
}

// ── Timeline ─────────────────────────────────────────────────

interface TimelineEvent {
  date: string;
  title: string;
  description?: string;
}

function buildSyntheticTimeline(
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
      date: devolutivaSession.created_at || new Date().toISOString(),
      title: isDraft ? "Devolutiva gerada" : "Devolutiva aprovada",
      description: isDraft ? "Rascunho" : "Aprovada",
    });
  }

  if (reportStatuses?.executive_report_status) {
    const s = reportStatuses.executive_report_status;
    if (s === "draft" || s === "approved") {
      events.push({
        date: devolutivaSession?.created_at || new Date().toISOString(),
        title: s === "approved" ? "Relatório Executivo aprovado" : "Relatório Executivo gerado",
        description: s === "approved" ? "Aprovado" : "Rascunho",
      });
    }
  }

  if (reportStatuses?.implementation_timeline_status) {
    const s = reportStatuses.implementation_timeline_status;
    if (s === "draft" || s === "approved") {
      events.push({
        date: devolutivaSession?.created_at || new Date().toISOString(),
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
  company: ConsultorCompany | null;
  contact: CompanyContact | null;
  readOnly?: boolean;
}

export default function CarteiraClientePanel({ open, onOpenChange, company, contact, readOnly }: Props) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [publishing, setPublishing] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [execReviewOpen, setExecReviewOpen] = useState(false);
  const [timelineReviewOpen, setTimelineReviewOpen] = useState(false);
  const [regenerateConfirmOpen, setRegenerateConfirmOpen] = useState(false);
  const generateDevolutiva = useGenerateDevolutiva();
  const generateExec = useGenerateExecutiveReport();
  const generateTimeline = useGenerateImplementationTimeline();

  const { data: devolutivaSession } = useQuery({
    queryKey: ["consultor-devolutiva-session", company?.company_id],
    queryFn: async () => {
      const { data } = await supabase
        .from("consulting_sessions")
        .select("id, ai_insights, ai_report_status, session_date, status, created_at")
        .eq("company_id", company!.company_id)
        .eq("session_type", "devolutiva")
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (data?.ai_insights && data.ai_report_status === "pending") {
        data.ai_report_status = "draft";
      }
      return data;
    },
    enabled: open && !!company?.company_id,
  });

  const { data: reportStatuses } = useReportStatuses(
    open && devolutivaSession?.id ? devolutivaSession.id : null
  );

  const { data: diagnosticSession } = useQuery({
    queryKey: ["carteira-diagnostic-session", company?.company_id],
    queryFn: async () => {
      const { data } = await supabase
        .schema('vanguard')
        .from("diagnostic_sessions")
        .select("id, status, completed_at, overall_score, metadata, diagnostic_id, created_at")
        .eq("company_id", company!.company_id)
        .in("status", ["in_progress", "completed"])
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      return data;
    },
    enabled: open && !!company?.company_id,
  });

  const [exportingCSV, setExportingCSV] = useState(false);

  const uploadedMaterials = useMemo(() => {
    if (!diagnosticSession?.metadata) return [];
    const materialStatuses = (diagnosticSession.metadata as any).materialStatuses || {};
    const allMateriais = Object.values(materiaisPorPilar).flat();
    return allMateriais
      .map((m) => ({ ...m, status: materialStatuses[m.id] }))
      .filter((m) => m.status?.type === "uploaded" && m.status?.fileUrl);
  }, [diagnosticSession?.metadata]);

  const handleExportCSV = async () => {
    if (!diagnosticSession?.id || !company) return;
    const c = company.company;
    setExportingCSV(true);
    try {
      const [answersRes, blocksRes] = await Promise.all([
        supabase
          .schema('vanguard')
          .from("diagnostic_answers")
          .select("*, question:diagnostic_questions(text, input_type, block_id)")
          .eq("session_id", diagnosticSession.id),
        supabase
          .schema('vanguard')
          .from("diagnostic_blocks")
          .select("id, name")
          .order("order_index"),
      ]);

      const answers = answersRes.data || [];
      const blocks = blocksRes.data || [];
      const blockMap = new Map(blocks.map((b: any) => [b.id, b.name]));

      const formatValue = (value: any, inputType: string) => {
        if (value === null || value === undefined) return "-";
        if (typeof value === "object") {
          if (Array.isArray(value)) return value.join(", ");
          if (inputType === "yes_no_explain" && value.answer !== undefined) {
            return value.answer ? `Sim${value.explanation ? `: ${value.explanation}` : ""}` : "Não";
          }
          return JSON.stringify(value, null, 2);
        }
        if (inputType === "likert") {
          const labels: Record<number, string> = { 1: "1 - Não executo", 2: "2 - Executo, mas é falho", 3: "3 - Funciona parcialmente", 4: "4 - Funciona bem", 5: "5 - Executo em alta performance" };
          return labels[value] || String(value);
        }
        if (inputType === "currency") return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(value);
        if (inputType === "percentage") return `${value}%`;
        if (inputType === "yes_no") return value ? "Sim" : "Não";
        return String(value);
      };

      const rows = answers.map((a: any) => ({
        Pilar: blockMap.get(a.question?.block_id) || "",
        Pergunta: a.question?.text || "",
        Resposta: formatValue(a.value, a.question?.input_type),
        Score: a.raw_score ?? "",
        Notas: a.notes || "",
      }));

      const headers = ["Pilar", "Pergunta", "Resposta", "Score", "Notas"];
      const csvContent =
        "\uFEFF" +
        [
          headers.join(";"),
          ...rows.map((r: any) =>
            headers.map((h) => `"${String(r[h]).replace(/"/g, '""')}"`).join(";")
          ),
        ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `diagnostico-${(c.trading_name || c.name).replace(/\s+/g, "-").toLowerCase()}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Erro ao exportar CSV");
    } finally {
      setExportingCSV(false);
    }
  };

  const handleDownloadMaterial = async (fileUrl: string) => {
    try {
      const ok = await downloadStorageFile(fileUrl);
      if (!ok) throw new Error("Download failed");
    } catch {
      toast.error("Não foi possível baixar o arquivo.");
    }
  };

  const isPublished = !!reportStatuses?.reports_published_at;

  const allReportsApproved =
    devolutivaSession?.ai_report_status === "approved" &&
    reportStatuses?.executive_report_status === "approved" &&
    reportStatuses?.implementation_timeline_status === "approved";

  const publishBlockers = (() => {
    const reasonFor = (status: string | null | undefined): string | null => {
      if (status === "approved") return null;
      if (status === "draft") return "aprovação pendente";
      if (status === "pending" || status === "generating") return "geração em andamento";
      if (status === "failed") return "geração falhou — reiniciar";
      return "ainda não gerado";
    };
    const items: { label: string; reason: string }[] = [];
    const dev = reasonFor(devolutivaSession?.ai_report_status);
    if (dev) items.push({ label: "Devolutiva", reason: dev });
    const exec = reasonFor(reportStatuses?.executive_report_status);
    if (exec) items.push({ label: "Relatório Executivo", reason: exec });
    const tl = reasonFor(reportStatuses?.implementation_timeline_status);
    if (tl) items.push({ label: "Cronograma", reason: tl });
    return items;
  })();

  const handleGenerateDevolutiva = async () => {
    if (!devolutivaSession?.id || !company?.company_id) return;
    try {
      await generateDevolutiva.mutateAsync({
        companyId: company.company_id,
        consultingSessionId: devolutivaSession.id,
      });
      toast.success("Devolutiva em geração...");
      queryClient.invalidateQueries({ queryKey: ["consultor-devolutiva-session", company.company_id] });
      queryClient.invalidateQueries({ queryKey: ["report-statuses", devolutivaSession.id] });
    } catch {
      toast.error("Erro ao gerar devolutiva");
    }
  };

  const handleConfirmRegenerate = async () => {
    setRegenerateConfirmOpen(false);
    await handleGenerateDevolutiva();
  };

  const handleApproveReport = async (
    column: "ai_report_status" | "executive_report_status" | "implementation_timeline_status",
    label: string,
  ) => {
    if (!devolutivaSession?.id) return;
    const { error } = await supabase
      .from("consulting_sessions")
      .update({ [column]: "approved" } as any)
      .eq("id", devolutivaSession.id);
    if (error) {
      toast.error(`Erro ao aprovar ${label}`);
    } else {
      toast.success(`${label} aprovado`);
      queryClient.invalidateQueries({ queryKey: ["consultor-devolutiva-session", company?.company_id] });
      queryClient.invalidateQueries({ queryKey: ["report-statuses", devolutivaSession.id] });
    }
  };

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

      if (company?.company_id) {
        const hasTimeline = !!reportStatuses?.implementation_timeline;
        await supabase
          .from("companies")
          .update({
            journey_status: hasTimeline ? "action_plan_kr1_doing" : "devolutiva_completed",
          })
          .eq("id", company.company_id);
        // Timestamp do funil Vanguard vive em vanguard.company_data (BRL-317).
        await upsertVanguardCompanyData(company.company_id, {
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

  const { data: dbTimelineEvents = [] } = useQuery({
    queryKey: ["company-timeline-events", company?.company_id],
    queryFn: async () => {
      const { data } = await supabase
        .from("company_timeline_events")
        .select("created_at, title, description")
        .eq("company_id", company!.company_id)
        .eq("event_type", "status_change")
        .order("created_at", { ascending: false });
      return data || [];
    },
    enabled: open && !!company?.company_id,
  });

  const timelineEvents = useMemo(
    () => buildSyntheticTimeline(diagnosticSession, devolutivaSession, reportStatuses, dbTimelineEvents),
    [diagnosticSession, devolutivaSession, reportStatuses, dbTimelineEvents],
  );

  if (!company) return null;

  const c = company.company;

  const aiInsights: AiInsightsReport | null =
    devolutivaSession?.ai_insights &&
    typeof devolutivaSession.ai_insights === "object" &&
    "report" in (devolutivaSession.ai_insights as any)
      ? (devolutivaSession.ai_insights as unknown as AiInsightsReport)
      : null;

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent className="overflow-y-auto w-[92vw] sm:w-auto sm:max-w-xl lg:max-w-2xl xl:max-w-3xl p-0 flex flex-col gap-0 font-sora">
          {/* ── Header ──────────────────────────────── */}
          <SheetHeader className="px-6 pt-8 pb-5 space-y-4">
            <div className="flex items-center gap-3">
              <Avatar className="h-9 w-9 border">
                <AvatarImage src={c.logo_url || undefined} />
                <AvatarFallback className="text-xs bg-muted font-medium">
                  {c.name.substring(0, 2).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <SheetTitle className="text-lg font-bold text-foreground text-left truncate">
                  {c.trading_name || c.name}
                </SheetTitle>
                {c.trading_name && (
                  <p className="text-xs text-muted-foreground truncate">{c.name}</p>
                )}
              </div>
            </div>

            <div className="flex gap-8">
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Status</p>
                <p className="text-sm text-foreground mt-0.5">{getStatusLabel(c.journey_status)}</p>
              </div>
              {c.health_score != null && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Health</p>
                  <p className="text-sm text-foreground mt-0.5">{c.health_score}%</p>
                </div>
              )}
              {c.segment && (
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-wider font-medium">Segmento</p>
                  <p className="text-sm text-foreground mt-0.5">{c.segment}</p>
                </div>
              )}
            </div>
          </SheetHeader>

          {/* ── Tabs ────────────────────────────────── */}
          <Tabs defaultValue="info" className="flex-1 flex flex-col min-h-0">
            <div className="px-6">
              <TabsList className="bg-transparent border-b border-border rounded-none w-full justify-start h-auto p-0 gap-0">
                <TabsTrigger value="info" className={tabTriggerClass}>Info</TabsTrigger>
                <TabsTrigger value="documentos" className={tabTriggerClass}>Documentos</TabsTrigger>
                <TabsTrigger value="timeline" className={tabTriggerClass}>Timeline</TabsTrigger>
              </TabsList>
            </div>

            {/* ── Info ────────────────────────────── */}
            <TabsContent value="info" className="flex-1 overflow-y-auto px-6 py-5 m-0">
              <div className="space-y-5">
                {/* Company */}
                <section>
                  <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider mb-2">Empresa</p>
                  <div className="grid grid-cols-2 gap-x-6">
                    <InfoItem label="Segmento" value={c.segment} />
                    <InfoItem label="Funcionários" value={c.number_employees} />
                    <InfoItem label="CNPJ" value={c.cnpj} />
                    <InfoItem label="Anos de empresa" value={c.years_in_business != null ? String(c.years_in_business) : null} />
                    <InfoItem label="Unidades" value={c.business_units != null ? String(c.business_units) : null} />
                    <InfoItem label="Sócios" value={c.has_partners != null ? (c.has_partners ? "Sim" : "Não") : null} />
                    <InfoItem label="Instagram" value={c.instagram_handle} />
                    <InfoItem label="Website" value={c.website} />
                  </div>

                  {c.services_description && (
                    <div className="mt-3">
                      <p className="text-xs text-muted-foreground">Serviços</p>
                      <p className="text-sm mt-0.5">{c.services_description}</p>
                    </div>
                  )}

                  {(c.current_monthly_revenue != null || c.projected_annual_revenue != null || c.average_ticket != null) && (
                    <>
                      <div className="border-t border-border my-3" />
                      <div className="grid grid-cols-2 gap-x-6">
                        <InfoItem label="Faturamento mensal" value={c.current_monthly_revenue != null ? brlFmt.format(c.current_monthly_revenue) : null} />
                        <InfoItem label="Meta anual" value={c.projected_annual_revenue != null ? brlFmt.format(c.projected_annual_revenue) : null} />
                        <InfoItem label="Ticket médio" value={c.average_ticket != null ? brlFmt.format(c.average_ticket) : null} />
                      </div>
                    </>
                  )}

                  {c.main_pain_points && (
                    <div className="mt-3">
                      <p className="text-xs text-muted-foreground">Dores</p>
                      <p className="text-sm mt-0.5">{c.main_pain_points}</p>
                    </div>
                  )}

                  {c.vanguard_expectations && (
                    <div className="mt-3">
                      <p className="text-xs text-muted-foreground">Expectativas</p>
                      <p className="text-sm mt-0.5">{c.vanguard_expectations}</p>
                    </div>
                  )}

                  {c.notes && (
                    <div className="mt-3">
                      <p className="text-xs text-muted-foreground">Notas</p>
                      <p className="text-sm mt-0.5">{c.notes}</p>
                    </div>
                  )}
                </section>

                <div className="border-t border-border" />

                {/* Contact */}
                <section>
                  <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider mb-2">Contato Principal</p>
                  {contact ? (
                    <div className="grid grid-cols-2 gap-x-6">
                      <InfoItem label="Nome" value={contact.name} />
                      <InfoItem label="Email" value={contact.email} />
                      <InfoItem label="Telefone" value={contact.phone} href={phoneToWhatsApp(contact.phone)} />
                      <InfoItem label="Cargo" value={contact.role} />
                      <InfoItem label="Endereço" value={contact.address} />
                      <InfoItem label="Estado civil" value={contact.marital_status ? (maritalLabels[contact.marital_status] || contact.marital_status) : null} />
                      <InfoItem label="Filhos" value={contact.children != null ? (contact.children ? "Sim" : "Não") : null} />
                      <InfoItem label="Nascimento" value={contact.birth_date ? new Date(contact.birth_date).toLocaleDateString("pt-BR") : null} />
                      <InfoItem label="Instagram" value={contact.instagram_handle} />
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">Nenhum contato principal cadastrado</p>
                  )}
                </section>

                <div className="border-t border-border" />

                {/* Sessions */}
                <section>
                  <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider mb-2">Reuniões</p>
                  <div className="grid grid-cols-2 gap-x-6">
                    <InfoItem
                      label="Próxima"
                      value={company.nextSession
                        ? `${formatDate(company.nextSession.session_date)} ${formatTime(company.nextSession.start_time)}${company.nextSession.session_type ? ` (${sessionTypeLabels[company.nextSession.session_type] || company.nextSession.session_type})` : ""}`
                        : "Nenhuma agendada"}
                    />
                    <InfoItem
                      label="Última"
                      value={company.lastSession ? formatDate(company.lastSession.session_date) : "Nenhuma realizada"}
                    />
                    <InfoItem label="Total" value={String(company.totalSessions)} />
                  </div>
                </section>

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
                            {diagnosticSession.status === "completed" ? "Completo" : "Em andamento"}
                          </span>
                        </div>
                        {diagnosticSession.overall_score != null &&
                          Number(diagnosticSession.overall_score) > 0 && (
                            <span className="text-sm text-muted-foreground">
                              Score: {Number(diagnosticSession.overall_score).toFixed(1)}
                            </span>
                          )}
                      </div>

                      <button
                        className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors disabled:opacity-50"
                        onClick={handleExportCSV}
                        disabled={exportingCSV}
                      >
                        {exportingCSV ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        Exportar Respostas (CSV)
                      </button>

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
                    <div className="space-y-1">
                      {aiInsights && (
                        <button
                          className="flex items-center gap-3 w-full text-left py-2.5 px-3 rounded-lg hover:bg-muted/50 transition-colors group"
                          onClick={async () => {
                            try { await downloadDevolutivaPdf(aiInsights, c.trading_name || c.name); }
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
                            await downloadExecutiveReportPdf(reportStatuses.executive_report as ExecutiveReport, c.trading_name || c.name);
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
                            await downloadImplementationTimelinePdf(reportStatuses.implementation_timeline as ImplementationTimeline, c.trading_name || c.name);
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

                  {/* Consultant / Admin mode */}
                  {!readOnly && (
                    <div className="space-y-3">
                      <ReportActionRow
                        label="Devolutiva"
                        icon={FileText}
                        status={isPublished ? "approved" : devolutivaSession?.ai_report_status}
                        report={aiInsights}
                        onGenerate={!isPublished ? handleGenerateDevolutiva : undefined}
                        onDownload={async () => {
                          if (aiInsights) {
                            try { await downloadDevolutivaPdf(aiInsights, c.trading_name || c.name); }
                            catch { toast.error("Erro ao gerar PDF"); }
                          }
                        }}
                        onReview={aiInsights ? () => setReviewOpen(true) : undefined}
                        onApprove={!isPublished ? () => handleApproveReport("ai_report_status", "Devolutiva") : undefined}
                        onRegenerate={!isPublished ? () => setRegenerateConfirmOpen(true) : undefined}
                        generating={generateDevolutiva.isPending}
                        regenerating={generateDevolutiva.isPending}
                      />

                      {(devolutivaSession?.ai_report_status === "draft" || devolutivaSession?.ai_report_status === "approved") && (
                        <>
                          <ReportActionRow
                            label="Relatório"
                            icon={FileText}
                            status={isPublished ? "approved" : reportStatuses?.executive_report_status}
                            report={reportStatuses?.executive_report as ExecutiveReport | null}
                            onGenerate={async () => {
                              if (!devolutivaSession?.id) return;
                              try {
                                await generateExec.mutateAsync(devolutivaSession.id);
                                toast.success("Relatório Executivo em geração...");
                              } catch {
                                toast.error("Erro ao gerar relatório executivo");
                              }
                            }}
                            generating={generateExec.isPending}
                            onDownload={async () => {
                              if (reportStatuses?.executive_report) {
                                await downloadExecutiveReportPdf(
                                  reportStatuses.executive_report as ExecutiveReport,
                                  c.trading_name || c.name,
                                );
                              }
                            }}
                            onReview={reportStatuses?.executive_report ? () => setExecReviewOpen(true) : undefined}
                            onApprove={!isPublished ? () => handleApproveReport("executive_report_status", "Relatório Executivo") : undefined}
                          />

                          <ReportActionRow
                            label="Cronograma"
                            icon={Calendar}
                            status={isPublished ? "approved" : reportStatuses?.implementation_timeline_status}
                            report={reportStatuses?.implementation_timeline as ImplementationTimeline | null}
                            onGenerate={async () => {
                              if (!devolutivaSession?.id) return;
                              try {
                                await generateTimeline.mutateAsync(devolutivaSession.id);
                                toast.success("Cronograma em geração...");
                              } catch {
                                toast.error("Erro ao gerar cronograma");
                              }
                            }}
                            generating={generateTimeline.isPending}
                            onDownload={async () => {
                              if (reportStatuses?.implementation_timeline) {
                                await downloadImplementationTimelinePdf(
                                  reportStatuses.implementation_timeline as ImplementationTimeline,
                                  c.trading_name || c.name,
                                );
                              }
                            }}
                            onReview={reportStatuses?.implementation_timeline ? () => setTimelineReviewOpen(true) : undefined}
                            onApprove={!isPublished ? () => handleApproveReport("implementation_timeline_status", "Cronograma") : undefined}
                          />
                        </>
                      )}
                    </div>
                  )}
                </section>

                <div className="border-t border-border" />

                {/* Atas de Reunião */}
                <section>
                  <p className="text-xs font-semibold text-[#93000E] uppercase tracking-wider mb-3">
                    Atas de Reunião
                  </p>
                  <AtasReuniaoSection
                    companyId={company.company_id}
                    companyName={c.trading_name || c.name}
                    readOnly={readOnly}
                    enabled={open}
                  />
                </section>

                {/* Publish */}
                {!readOnly && allReportsApproved && !isPublished && (
                  <section>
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
                  </section>
                )}

                {!readOnly && !allReportsApproved && !isPublished && publishBlockers.length > 0 && (
                  <section className="rounded-lg border border-[#686868]/20 bg-[#686868]/5 p-3">
                    <p className="text-xs font-medium text-foreground mb-1.5">
                      Para publicar para o cliente, faltam:
                    </p>
                    <ul className="text-xs text-muted-foreground space-y-0.5">
                      {publishBlockers.map((b) => (
                        <li key={b.label}>
                          • <span className="font-medium text-foreground">{b.label}:</span> {b.reason}
                        </li>
                      ))}
                    </ul>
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
            {readOnly && (
              <Button
                variant="ghost"
                size="sm"
                className="flex-1 gap-1.5 text-sm text-muted-foreground hover:text-foreground"
                onClick={() => {
                  onOpenChange(false);
                  navigate("/vanguard/inbox", { state: { companyId: company.company_id } });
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
                navigate(`/vanguard/empresa/${company.company_id}`);
              }}
            >
              Ver detalhes
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </div>
        </SheetContent>
      </Sheet>

      {/* Review dialogs */}
      {aiInsights && devolutivaSession && (
        <DevolutivaReviewDialog
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          sessionId={devolutivaSession.id}
          aiInsights={aiInsights}
          companyName={c.trading_name || c.name}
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
          companyName={c.trading_name || c.name}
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
          companyName={c.trading_name || c.name}
          status={reportStatuses.implementation_timeline_status}
          isPublished={isPublished}
        />
      )}

      <AlertDialog open={regenerateConfirmOpen} onOpenChange={setRegenerateConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Regerar devolutiva?</AlertDialogTitle>
            <AlertDialogDescription>
              O conteúdo atual será substituído por uma nova versão gerada pela IA.
              Se a devolutiva estava aprovada, ela voltará ao status de rascunho.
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
