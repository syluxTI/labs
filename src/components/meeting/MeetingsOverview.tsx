import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { CronogramMeeting, CronogramMeetingStatus } from "@/lib/cronogram";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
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
  Calendar,
  Clock,
  CheckCircle2,
  FileText,
  Lock,
  RefreshCw,
  ArrowRight,
  Video,
  ChevronDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { DownloadAtaButton } from "@/components/meeting-ata/DownloadAtaButton";
import { useAuthContext } from "@/contexts/AuthContext";

// Wrapper that pulls the client's company name from auth context
function AtaButton({ meeting, className, style }: { meeting: CronogramMeeting; className?: string; style?: React.CSSProperties }) {
  const { company } = useAuthContext();
  const companyName = company?.trading_name || company?.name || "";
  if (!companyName) return null;
  return <DownloadAtaButton meeting={meeting} companyName={companyName} className={className} style={style} size="sm" variant="ghost" />;
}

// ---------------------------------------------------------------------------
// Shine animation styles
// ---------------------------------------------------------------------------

const shineStyles = `
@keyframes card-shine {
  0% { transform: translateX(-100%) skewX(-15deg); }
  100% { transform: translateX(300%) skewX(-15deg); }
}
`;

function ShineOverlay() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div
        className="absolute inset-0"
        style={{
          width: "40%",
          background: "linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)",
          animation: "card-shine 3s ease-in-out infinite",
        }}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Constants & Helpers
// ---------------------------------------------------------------------------

const BORDEAUX = "#93000E";
const BORDO = "#550000";
const GREY = "#686868";
const INACTIVE_BG = "#f0f0f0";

function getInitials(name: string): string {
  return name.split(" ").map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
}

function formatSessionDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}`;
}

function formatSessionTime(time: string): string {
  return time.slice(0, 5);
}

// ---------------------------------------------------------------------------
// StatusBadge
// ---------------------------------------------------------------------------

const statusConfig: Record<CronogramMeetingStatus, { label: string; className: string; style: React.CSSProperties }> = {
  concluido: {
    label: "Concluído",
    className: "text-white",
    style: { backgroundColor: BORDEAUX },
  },
  agendado: {
    label: "Agendado",
    className: "border",
    style: { backgroundColor: BORDEAUX + "10", color: BORDEAUX, borderColor: BORDEAUX + "30" },
  },
  disponivel: {
    label: "Disponível",
    className: "text-white",
    style: { backgroundColor: GREY },
  },
  em_andamento: {
    label: "Em andamento",
    className: "",
    style: { backgroundColor: BORDEAUX + "10", color: BORDEAUX },
  },
  bloqueado: {
    label: "Bloqueado",
    className: "",
    style: { backgroundColor: "#e0e0e0", color: "#111" },
  },
};

function StatusBadge({ status }: { status: CronogramMeetingStatus }) {
  const cfg = statusConfig[status];
  return (
    <span
      className={cn("inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full", cfg.className)}
      style={cfg.style}
    >
      {cfg.label}
    </span>
  );
}

// ---------------------------------------------------------------------------
// ConsultantRow — shared consultant + date/time display
// ---------------------------------------------------------------------------

function ConsultantDateRow({ meeting, light = false }: { meeting: CronogramMeeting; light?: boolean }) {
  const consultant = meeting.session?.consultant;
  const hasDate = meeting.session?.session_date;

  if (!consultant && !hasDate) return null;

  return (
    <div className="flex items-center gap-3 flex-wrap mt-3">
      {consultant && (
        <div className="flex items-center gap-2 shrink-0">
          <Avatar className="h-8 w-8 border" style={{ borderColor: light ? "#ffffff30" : BORDEAUX + "25" }}>
            <AvatarImage src={consultant.avatar_url || undefined} />
            <AvatarFallback
              className="text-[10px] font-semibold"
              style={{ backgroundColor: light ? "#ffffff20" : "#33333320", color: light ? "#fff" : "#333" }}
            >
              {getInitials(consultant.full_name || "?")}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-sm font-medium truncate" style={{ color: light ? "#fff" : "#111" }}>
              {consultant.full_name}
            </p>
            <p className="text-xs" style={{ color: light ? "#ccc" : "#333" }}>Consultor</p>
          </div>
        </div>
      )}

      {hasDate && (
        <>
          {consultant && <div className="w-px h-7 shrink-0" style={{ backgroundColor: light ? "#ffffff30" : undefined }} />}
          <div className="flex items-center gap-2">
            <span
              className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-md px-2.5 py-1.5"
              style={{ backgroundColor: light ? "#ffffff20" : "#33333315", color: light ? "#fff" : "#333" }}
            >
              <Calendar className="h-3.5 w-3.5" />
              {formatSessionDate(meeting.session!.session_date)}
            </span>
            <span
              className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-md px-2.5 py-1.5"
              style={{ backgroundColor: light ? "#ffffff20" : "#33333315", color: light ? "#fff" : "#333" }}
            >
              <Clock className="h-3.5 w-3.5" />
              {formatSessionTime(meeting.session!.start_time)}
            </span>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// DevolutivaCard (Tier 1)
// ---------------------------------------------------------------------------

function DevolutivaCard({
  meeting,
  canReschedule,
  navigate,
  onReschedule,
}: {
  meeting: CronogramMeeting;
  canReschedule: boolean;
  navigate: ReturnType<typeof useNavigate>;
  onReschedule: (meeting: CronogramMeeting) => void;
}) {
  const isCurrent = meeting.status === "disponivel" || meeting.status === "em_andamento";
  const isAvailable = meeting.status === "disponivel";
  const isScheduled = meeting.status === "agendado";
  const isDone = meeting.status === "concluido";
  const isInProgress = meeting.status === "em_andamento";

  return (
    <Card
      id={`meeting-${meeting.number}`}
      className="overflow-hidden transition-all relative"
      style={{
        borderLeft: `4px solid ${isCurrent ? "#fff" : BORDEAUX}`,
        borderColor: GREY,
        background: isCurrent ? `linear-gradient(135deg, ${BORDEAUX}, ${BORDO})` : INACTIVE_BG,
      }}
    >
      {isCurrent && <ShineOverlay />}
      <CardContent className="p-5 relative">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <span className="text-xs font-bold uppercase tracking-widest" style={{ color: isCurrent ? "#ddd" : "#333" }}>
              Etapa 1
            </span>
            <h3 className="text-lg font-bold mt-0.5" style={{ color: isCurrent ? "#fff" : "#111" }}>
              {meeting.title}
            </h3>
            <p className="text-sm mt-1" style={{ color: isCurrent ? "#ccc" : "#333" }}>
              {meeting.description}
            </p>
            <ConsultantDateRow meeting={meeting} light={isCurrent} />
          </div>
          <div className="shrink-0 mt-1">
            <StatusBadge status={meeting.status} />
          </div>
        </div>
      </CardContent>

      {/* Actions section — always visible */}
      <div
        className="px-5 pb-5 pt-0 border-t"
        style={{ borderColor: isCurrent ? "#ffffff20" : "#e0e0e0" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mt-3 flex flex-col gap-2">
          {isAvailable && (
            <Button
              size="sm"
              className="gap-1.5 text-white text-xs"
              style={{ backgroundColor: BORDEAUX }}
              onClick={() => navigate(meeting.scheduleRoute)}
            >
              Agendar
              <ArrowRight className="h-3 w-3" />
            </Button>
          )}

          {isScheduled && (
            <>
              {meeting.session?.meeting_url && (
                <Button
                  size="sm"
                  className="gap-1.5 text-white text-xs"
                  style={{ backgroundColor: BORDEAUX }}
                  onClick={() => window.open(meeting.session!.meeting_url!, '_blank')}
                >
                  <Video className="h-3 w-3" />
                  Entrar
                </Button>
              )}
              {canReschedule ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 text-xs"
                  style={{ borderColor: isCurrent ? "#fff" : BORDEAUX, color: isCurrent ? "#fff" : BORDEAUX }}
                  onClick={() => onReschedule(meeting)}
                >
                  <RefreshCw className="h-3 w-3" />
                  Reagendar
                </Button>
              ) : (
                <span
                  className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium rounded-md px-2.5 py-1.5"
                  style={{ backgroundColor: BORDEAUX, color: "#fff" }}
                >
                  <RefreshCw className="h-3 w-3" />
                  Reagendamento já utilizado
                </span>
              )}
            </>
          )}

          {isInProgress && (
            <p className="text-[11px] mt-1" style={{ color: isCurrent ? "#ccc" : BORDEAUX }}>
              Fase de execução em andamento — conclua as tarefas para liberar o agendamento.
            </p>
          )}

          {isDone && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                className="gap-2 text-sm font-semibold"
                style={{ color: isCurrent ? "#fff" : BORDEAUX }}
                asChild
              >
                <Link to="/vanguard/devolutiva">
                  <FileText className="h-4 w-4" />
                  Ver Documentos da Devolutiva
                </Link>
              </Button>
              <AtaButton
                meeting={meeting}
                className="gap-2 text-sm font-semibold"
                style={{ color: isCurrent ? "#fff" : BORDEAUX }}
              />
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// OkrProgressDots
// ---------------------------------------------------------------------------

function OkrProgressDots({ okrs }: { okrs: CronogramMeeting[] }) {
  return (
    <div className="flex items-center gap-1.5">
      {okrs.map((m) => (
        <div
          key={m.number}
          className="w-3 h-3 rounded-full border-2 transition-colors"
          style={{
            borderColor:
              m.status === "concluido" ? BORDEAUX
              : m.status === "agendado" || m.status === "em_andamento" ? BORDEAUX + "60"
              : "#d4d4d4",
            backgroundColor: m.status === "concluido" ? BORDEAUX : "transparent",
          }}
        />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// OkrCard (Tier 2) — expandable with inline scheduling
// ---------------------------------------------------------------------------

function OkrCard({
  meeting,
  isExpanded,
  onToggle,
  canReschedule,
  navigate,
  onReschedule,
}: {
  meeting: CronogramMeeting;
  isExpanded: boolean;
  onToggle: () => void;
  canReschedule: boolean;
  navigate: ReturnType<typeof useNavigate>;
  onReschedule: (meeting: CronogramMeeting) => void;
}) {
  const isClickable = meeting.status !== "bloqueado";
  const isBlocked = meeting.status === "bloqueado";
  const isDone = meeting.status === "concluido";
  const isScheduled = meeting.status === "agendado";
  const isCurrent = meeting.status === "disponivel" || meeting.status === "em_andamento";
  const isInProgress = meeting.status === "em_andamento";
  const isAvailable = meeting.status === "disponivel";
  const krLabel = meeting.title.replace("KR ", "");
  const consultant = meeting.session?.consultant;
  const hasSession = meeting.session && (isDone || isScheduled);

  return (
    <Card
      id={`meeting-${meeting.number}`}
      className={cn(
        "overflow-hidden transition-all relative",
        isClickable && "cursor-pointer hover:shadow-md",
        isExpanded && "ring-2 ring-[#686868] shadow-sm",
        isBlocked && "opacity-30",
      )}
      style={{
        borderTop: `3px solid ${isCurrent ? "#fff" : isDone ? BORDEAUX : isScheduled ? "#c4424f" : "#d4d4d4"}`,
        ...(isExpanded ? { borderColor: GREY } : { borderColor: GREY }),
        background: isCurrent ? `linear-gradient(135deg, ${BORDEAUX}, ${BORDO})` : INACTIVE_BG,
      }}
      onClick={isClickable ? onToggle : undefined}
    >
      {isCurrent && <ShineOverlay />}
      <CardContent className="p-4 flex flex-col items-center text-center relative">
        {/* KR label + number */}
        <span
          className="text-xs font-bold uppercase tracking-widest"
          style={{ color: isCurrent ? "#ddd" : isBlocked ? "#111" : "#333" }}
        >
          KR
        </span>
        <span
          className="text-3xl font-bold leading-none"
          style={{ color: isCurrent ? "#fff" : isBlocked ? "#111" : "#111" }}
        >
          {krLabel}
        </span>

        {/* Status */}
        <div className="mt-2">
          <StatusBadge status={meeting.status} />
        </div>

        {/* Chevron indicator for expandable cards */}
        {isClickable && !isBlocked && (
          <ChevronDown
            className={cn(
              "h-4 w-4 mt-2 transition-transform duration-200",
              isExpanded && "rotate-180",
            )}
            style={{ color: isCurrent ? "#ccc" : "#999" }}
          />
        )}

        {/* Blocked icon */}
        {isBlocked && !consultant && (
          <div className="mt-3">
            <Lock className="h-4 w-4 text-[#111]" />
          </div>
        )}
      </CardContent>

      {/* ── Expanded section ── */}
      <div
        className={cn(
          "overflow-hidden transition-all duration-300 ease-in-out",
          isExpanded ? "max-h-[400px] opacity-100" : "max-h-0 opacity-0",
        )}
      >
        <div
          className="px-4 pb-4 pt-0 border-t"
          style={{ borderColor: isCurrent ? "#ffffff20" : "#e0e0e0" }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Consultant + date/time */}
          {hasSession && (
            <div className="mt-3 space-y-2">
              {consultant && (
                <div className="flex items-center gap-2">
                  <Avatar className="h-7 w-7 border" style={{ borderColor: isCurrent ? "#ffffff30" : BORDEAUX + "25" }}>
                    <AvatarImage src={consultant.avatar_url || undefined} />
                    <AvatarFallback
                      className="text-[9px] font-semibold"
                      style={{ backgroundColor: isCurrent ? "#ffffff20" : "#33333320", color: isCurrent ? "#fff" : "#333" }}
                    >
                      {getInitials(consultant.full_name || "?")}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="text-xs font-medium truncate" style={{ color: isCurrent ? "#fff" : "#111" }}>
                      {consultant.full_name}
                    </p>
                    <p className="text-[10px]" style={{ color: isCurrent ? "#ccc" : "#666" }}>Consultor</p>
                  </div>
                </div>
              )}

              {meeting.session?.session_date && (
                <div className="flex flex-wrap gap-1.5">
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold rounded-md px-2 py-1"
                    style={{ backgroundColor: isCurrent ? "#ffffff20" : BORDEAUX + "10", color: isCurrent ? "#fff" : BORDEAUX }}
                  >
                    <Calendar className="h-3 w-3" />
                    {formatSessionDate(meeting.session.session_date)}
                  </span>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-semibold rounded-md px-2 py-1"
                    style={{ backgroundColor: isCurrent ? "#ffffff20" : BORDEAUX + "10", color: isCurrent ? "#fff" : BORDEAUX }}
                  >
                    <Clock className="h-3 w-3" />
                    {formatSessionTime(meeting.session.start_time)}
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="mt-3 flex flex-col gap-2">
            {/* Agendar — available meetings */}
            {isAvailable && (
              <Button
                size="sm"
                className="w-full gap-1.5 text-white text-xs"
                style={{ backgroundColor: BORDEAUX }}
                onClick={() => navigate(meeting.scheduleRoute)}
              >
                Agendar
                <ArrowRight className="h-3 w-3" />
              </Button>
            )}

            {/* Scheduled: Entrar + Reagendar */}
            {isScheduled && (
              <>
                {meeting.session?.meeting_url && (
                  <Button
                    size="sm"
                    className="w-full gap-1.5 text-white text-xs"
                    style={{ backgroundColor: BORDEAUX }}
                    onClick={() => window.open(meeting.session!.meeting_url!, '_blank')}
                  >
                    <Video className="h-3 w-3" />
                    Entrar
                  </Button>
                )}
                {canReschedule ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full gap-1.5 text-xs"
                    style={{ borderColor: isCurrent ? "#fff" : BORDEAUX, color: isCurrent ? "#fff" : BORDEAUX }}
                    onClick={() => onReschedule(meeting)}
                  >
                    <RefreshCw className="h-3 w-3" />
                    Reagendar
                  </Button>
                ) : (
                  <span
                    className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium rounded-md px-2.5 py-1.5"
                    style={{ backgroundColor: BORDEAUX, color: "#fff" }}
                  >
                    <RefreshCw className="h-3 w-3" />
                    Reagendamento já utilizado
                  </span>
                )}
              </>
            )}

            {/* In progress message */}
            {isInProgress && (
              <p className="text-[11px] mt-1" style={{ color: isCurrent ? "#ccc" : BORDEAUX }}>
                Fase de execução em andamento — conclua as tarefas para liberar o agendamento.
              </p>
            )}

            {/* Completed: documents link + ATA download */}
            {isDone && meeting.sessionType === "followup" && (
              <Button
                size="sm"
                variant="ghost"
                className="w-full gap-1 text-xs h-auto py-1.5"
                style={{ color: "#333" }}
                asChild
              >
                <Link to="/vanguard/devolutiva">
                  <FileText className="h-3 w-3" />
                  Ver Documentos
                </Link>
              </Button>
            )}
            {isDone && (
              <AtaButton
                meeting={meeting}
                className="w-full gap-1 text-xs h-auto py-1.5"
                style={{ color: "#333" }}
              />
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// ReuniaoFinalCard (Tier 3)
// ---------------------------------------------------------------------------

function ReuniaoFinalCard({
  meeting,
  isExpanded,
  onToggle,
  canReschedule,
  navigate,
  onReschedule,
}: {
  meeting: CronogramMeeting;
  isExpanded: boolean;
  onToggle: () => void;
  canReschedule: boolean;
  navigate: ReturnType<typeof useNavigate>;
  onReschedule: (meeting: CronogramMeeting) => void;
}) {
  const isClickable = meeting.status !== "bloqueado";
  const isBlocked = meeting.status === "bloqueado";
  const isCurrent = meeting.status === "disponivel" || meeting.status === "em_andamento";
  const isAvailable = meeting.status === "disponivel";
  const isScheduled = meeting.status === "agendado";
  const isDone = meeting.status === "concluido";
  const isInProgress = meeting.status === "em_andamento";

  return (
    <Card
      id={`meeting-${meeting.number}`}
      className={cn(
        "overflow-hidden transition-all relative",
        isClickable && "cursor-pointer hover:shadow-md",
        isExpanded && "ring-2 ring-[#686868] shadow-sm",
        isBlocked && "opacity-30",
      )}
      style={{
        borderLeft: `4px solid ${isCurrent ? "#fff" : isBlocked ? "#d4d4d4" : BORDEAUX}`,
        borderTop: `2px solid ${isCurrent ? "#ffffff30" : isBlocked ? "#e8e8e8" : BORDEAUX + "40"}`,
        ...(isExpanded ? { borderColor: GREY } : { borderColor: GREY }),
        background: isCurrent ? `linear-gradient(135deg, ${BORDEAUX}, ${BORDO})` : INACTIVE_BG,
      }}
      onClick={isClickable ? onToggle : undefined}
    >
      {isCurrent && <ShineOverlay />}
      <CardContent className="p-5 relative">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <span
              className="text-xs font-bold uppercase tracking-widest"
              style={{ color: isCurrent ? "#ddd" : isBlocked ? "#111" : "#333" }}
            >
              Etapa Final
            </span>
            <h3
              className="text-lg font-bold mt-0.5"
              style={{ color: isCurrent ? "#fff" : isBlocked ? "#111" : "#111" }}
            >
              {meeting.title}
            </h3>
            <p className="text-sm mt-1" style={{ color: isCurrent ? "#ccc" : isBlocked ? "#111" : "#333" }}>
              {meeting.description}
            </p>
            {!isBlocked && <ConsultantDateRow meeting={meeting} light={isCurrent} />}
          </div>
          <div className="shrink-0 mt-1 flex items-center gap-2">
            <StatusBadge status={meeting.status} />
            {isClickable && !isBlocked && (
              <ChevronDown
                className={cn("h-4 w-4 transition-transform duration-200", isExpanded && "rotate-180")}
                style={{ color: isCurrent ? "#ccc" : "#999" }}
              />
            )}
          </div>
        </div>
      </CardContent>

      {/* Expanded section */}
      <div
        className={cn(
          "overflow-hidden transition-all duration-300 ease-in-out",
          isExpanded ? "max-h-[400px] opacity-100" : "max-h-0 opacity-0",
        )}
      >
        <div
          className="px-5 pb-5 pt-0 border-t"
          style={{ borderColor: isCurrent ? "#ffffff20" : "#e0e0e0" }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="mt-3 flex flex-col gap-2">
            {isAvailable && (
              <Button
                size="sm"
                className="gap-1.5 text-white text-xs"
                style={{ backgroundColor: BORDEAUX }}
                onClick={() => navigate(meeting.scheduleRoute)}
              >
                Agendar
                <ArrowRight className="h-3 w-3" />
              </Button>
            )}

            {isScheduled && (
              <>
                {meeting.session?.meeting_url && (
                  <Button
                    size="sm"
                    className="gap-1.5 text-white text-xs"
                    style={{ backgroundColor: BORDEAUX }}
                    onClick={() => window.open(meeting.session!.meeting_url!, '_blank')}
                  >
                    <Video className="h-3 w-3" />
                    Entrar
                  </Button>
                )}
                {canReschedule ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5 text-xs"
                    style={{ borderColor: isCurrent ? "#fff" : BORDEAUX, color: isCurrent ? "#fff" : BORDEAUX }}
                    onClick={() => onReschedule(meeting)}
                  >
                    <RefreshCw className="h-3 w-3" />
                    Reagendar
                  </Button>
                ) : (
                  <span
                    className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium rounded-md px-2.5 py-1.5"
                    style={{ backgroundColor: BORDEAUX, color: "#fff" }}
                  >
                    <RefreshCw className="h-3 w-3" />
                    Reagendamento já utilizado
                  </span>
                )}
              </>
            )}

            {isInProgress && (
              <p className="text-[11px] mt-1" style={{ color: isCurrent ? "#ccc" : BORDEAUX }}>
                Fase de execução em andamento — conclua as tarefas para liberar o agendamento.
              </p>
            )}

            {isDone && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="gap-1.5 text-xs"
                  style={{ color: isCurrent ? "#fff" : "#333" }}
                  asChild
                >
                  <Link to="/vanguard/devolutiva">
                    <FileText className="h-3.5 w-3.5" />
                    Ver Documentos
                  </Link>
                </Button>
                <AtaButton
                  meeting={meeting}
                  className="gap-1.5 text-xs"
                  style={{ color: isCurrent ? "#fff" : "#333" }}
                />
              </>
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// MeetingsOverview (exported)
// ---------------------------------------------------------------------------

interface MeetingsOverviewProps {
  meetings: CronogramMeeting[];
  activeMeeting: CronogramMeeting | null;
  completedCount: number;
  onSelectMeeting: (num: number) => void;
  canReschedule: (meeting: CronogramMeeting) => boolean;
}

export function MeetingsOverview({
  meetings,
  activeMeeting,
  completedCount,
  onSelectMeeting,
  canReschedule,
}: MeetingsOverviewProps) {
  const navigate = useNavigate();
  const devolutiva = meetings.find((m) => m.number === 1);
  const okrs = meetings.filter((m) => m.number >= 2 && m.number <= 6);
  const reuniaoFinal = meetings.find((m) => m.number === 7);

  // Only one card expanded at a time (across all tiers)
  const [expandedCard, setExpandedCard] = useState<number | null>(null);
  // Reschedule dialog
  const [rescheduleTarget, setRescheduleTarget] = useState<CronogramMeeting | null>(null);

  return (
    <div className="mt-6 space-y-4">
      <style>{shineStyles}</style>
      {/* Section header */}
      <div className="flex items-center gap-2">
        <CheckCircle2 className="h-5 w-5" style={{ color: BORDEAUX }} />
        <p className="text-base font-semibold" style={{ color: "#1a1a1a" }}>
          Reuniões
        </p>
        <Badge
          variant="outline"
          className="ml-1 text-xs"
          style={{ borderColor: BORDEAUX + "40", color: BORDEAUX }}
        >
          {completedCount} de {meetings.length}
        </Badge>
      </div>

      {/* Tier 1: Devolutiva */}
      {devolutiva && (
        <DevolutivaCard
          meeting={devolutiva}
          canReschedule={canReschedule(devolutiva)}
          navigate={navigate}
          onReschedule={setRescheduleTarget}
        />
      )}

      {/* Tier 2: KRs */}
      {okrs.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-sm font-semibold" style={{ color: GREY }}>
              Acompanhamentos KR
            </p>
            <OkrProgressDots okrs={okrs} />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3">
            {okrs.map((m) => (
              <OkrCard
                key={m.number}
                meeting={m}
                isExpanded={expandedCard === m.number}
                onToggle={() => {
                  setExpandedCard(expandedCard === m.number ? null : m.number);
                  onSelectMeeting(m.number);
                }}
                canReschedule={canReschedule(m)}
                navigate={navigate}
                onReschedule={setRescheduleTarget}
              />
            ))}
          </div>
        </div>
      )}

      {/* Tier 3: Reunião Final */}
      {reuniaoFinal && (
        <ReuniaoFinalCard
          meeting={reuniaoFinal}
          isExpanded={expandedCard === reuniaoFinal.number}
          onToggle={() => {
            setExpandedCard(expandedCard === reuniaoFinal.number ? null : reuniaoFinal.number);
            onSelectMeeting(reuniaoFinal.number);
          }}
          canReschedule={canReschedule(reuniaoFinal)}
          navigate={navigate}
          onReschedule={setRescheduleTarget}
        />
      )}

      {/* Reschedule AlertDialog */}
      <AlertDialog open={!!rescheduleTarget} onOpenChange={(open) => !open && setRescheduleTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reagendar {rescheduleTarget?.title}?</AlertDialogTitle>
            <AlertDialogDescription>
              Você pode reagendar cada reunião <strong>apenas uma vez</strong>. Após o
              reagendamento, não será possível alterar novamente. Deseja continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (rescheduleTarget) {
                  navigate(rescheduleTarget.scheduleRoute + '?reschedule=true');
                }
              }}
            >
              Continuar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
