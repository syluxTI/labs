import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCronogramMeetings } from "@/hooks/useCronogramMeetings";
import { useAssignedConsultant } from "@/hooks/useAssignedConsultant";
import { getStatusIndex } from "@/lib/journey-status";
import type { CronogramMeeting, CronogramMeetingStatus } from "@/lib/cronogram";
import { ModuloLockScreen } from "@/components/shared/ModuloLockScreen";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { MeetingsOverview } from "@/components/meeting/MeetingsOverview";
import { usePendingKrNps } from "@/hooks/usePendingKrNps";
import { KrNpsSurvey } from "@/components/devolutiva/KrNpsSurvey";

// ---------------------------------------------------------------------------
// Brand colors
// ---------------------------------------------------------------------------

const BORDEAUX = "#93000E";
const GREY = "#686868";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatSessionDate(dateStr: string): string {
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}`;
}

function formatSessionTime(time: string): string {
  return time.slice(0, 5);
}

// ---------------------------------------------------------------------------
// Horizontal Timeline Node
// ---------------------------------------------------------------------------

import vanguardAsterisk from "@/assets/vanguard-asterisk.webp";

const ICON_SIZE = 52;

function TimelineNode({
  meeting,
  isLast,
  isSelected,
  onSelect,
  isTransitionEdge,
}: {
  meeting: CronogramMeeting;
  isLast: boolean;
  isSelected: boolean;
  onSelect: () => void;
  isTransitionEdge: boolean;
}) {
  const st = meeting.status;
  const isDone = st === "concluido";
  const isScheduled = st === "agendado";
  const isAvailable = st === "disponivel";
  const isInProgress = st === "em_andamento";
  const isBlocked = st === "bloqueado";
  const isPast = isDone || isScheduled;
  const isClickable = !isBlocked;

  // Icon style: exact #93000E for current step via CSS mask, greyscale for blocked
  const isCurrent = isAvailable || isInProgress;
  const iconStyle: React.CSSProperties = isBlocked
    ? { filter: "grayscale(1) brightness(2) contrast(0.3)" }
    : {};
  const useMask = isCurrent;

  // The line going forward from this node:
  // - isPast (done/scheduled): animated bordeaux
  // - isActive (available/in_progress): animated grey "progressing forward"
  // - else: static dashed grey
  const isActive = isAvailable || isInProgress;

  return (
    <div
      className={cn(
        "flex flex-col items-center flex-1 min-w-0 relative",
        isClickable && "cursor-pointer group",
      )}
      onClick={isClickable ? onSelect : undefined}
      role={isClickable ? "button" : undefined}
      tabIndex={isClickable ? 0 : undefined}
      onKeyDown={isClickable ? (e) => { if (e.key === "Enter" || e.key === " ") onSelect(); } : undefined}
    >
      {/* ── Connector line ── */}
      {!isLast && (
        isPast && isTransitionEdge ? (
          /* Animated line: only on the last completed step → next step */
          <div
            className="absolute h-[5px] rounded-full"
            style={{
              top: (ICON_SIZE + 8) / 2,
              left: "50%",
              right: "-50%",
              zIndex: 0,
              background: `linear-gradient(90deg, rgb(128, 128, 128), rgb(196, 66, 79), ${BORDEAUX})`,
              backgroundSize: "200% 100%",
              animation: "timeline-sweep 3s linear infinite",
            }}
          />
        ) : isPast ? (
          /* Static bordeaux line for all previous completed steps */
          <div
            className="absolute h-[5px] rounded-full"
            style={{
              top: (ICON_SIZE + 8) / 2,
              left: "50%",
              right: "-50%",
              zIndex: 0,
              backgroundColor: BORDEAUX,
            }}
          />
        ) : (
          /* Dashed line for future steps */
          <div
            className="absolute"
            style={{
              top: (ICON_SIZE + 8) / 2,
              left: "50%",
              right: "-50%",
              zIndex: 0,
              borderTop: "3px dashed #d4d4d4",
            }}
          />
        )
      )}

      {/* ── Asterisk logo ── */}
      <div
        className={cn(
          "relative z-10 flex items-center justify-center rounded-full transition-all",
          isClickable && "group-hover:bg-[#93000E]/10 group-hover:scale-110",
          isSelected && "ring-2 ring-[#93000E]/40 bg-[#93000E]/10",
        )}
        style={{ width: ICON_SIZE + 8, height: ICON_SIZE + 8 }}
      >
        {useMask ? (
          <div
            className={cn(
              isInProgress && "animate-[spin_4s_linear_infinite]",
              isClickable && "transition-transform group-hover:scale-105",
            )}
            style={{
              width: ICON_SIZE,
              height: ICON_SIZE,
              backgroundColor: BORDEAUX,
              WebkitMaskImage: `url(${vanguardAsterisk})`,
              WebkitMaskSize: "contain",
              WebkitMaskRepeat: "no-repeat",
              WebkitMaskPosition: "center",
              maskImage: `url(${vanguardAsterisk})`,
              maskSize: "contain",
              maskRepeat: "no-repeat",
              maskPosition: "center",
            }}
          />
        ) : (
          <img
            src={vanguardAsterisk}
            alt=""
            className={cn(
              isInProgress && "animate-[spin_4s_linear_infinite]",
              isClickable && "transition-transform group-hover:scale-105",
            )}
            style={{ width: ICON_SIZE, height: ICON_SIZE, ...iconStyle }}
          />
        )}
      </div>

      {/* ── Label ── */}
      <div className="mt-3 flex flex-col items-center">
        {meeting.title.startsWith("KR") ? (
          <>
            <span
              className={cn(
                "text-xs font-bold tracking-widest uppercase",
                isBlocked ? "text-muted-foreground/70" : "text-[#93000E]"
              )}
            >
              KR
            </span>
            <span
              className={cn(
                "text-xl font-bold leading-none -mt-0.5",
                isBlocked ? "text-muted-foreground/70" : "text-foreground"
              )}
            >
              {meeting.title.replace("KR ", "")}
            </span>
          </>
        ) : (
          <span
            className={cn(
              "text-base font-bold text-center leading-tight",
              isBlocked ? "text-muted-foreground/70" : "text-foreground"
            )}
          >
            {meeting.title}
          </span>
        )}
      </div>

      {/* ── Status badge ── */}
      <div className="mt-2">
        {isDone && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full text-white" style={{ backgroundColor: BORDEAUX }}>
            Concluído
          </span>
        )}
        {isScheduled && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: "#faf0f0", color: BORDEAUX }}>
            Agendado
          </span>
        )}
        {isAvailable && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full text-white" style={{ backgroundColor: GREY }}>
            Disponível
          </span>
        )}
        {isInProgress && (
          <span className="text-xs font-semibold px-2.5 py-1 rounded-full" style={{ backgroundColor: "#faf0f0", color: BORDEAUX }}>
            Em andamento
          </span>
        )}
        {isBlocked && (
          <span className="text-xs px-2.5 py-1 rounded-full text-muted-foreground/70 bg-muted">
            Bloqueado
          </span>
        )}
      </div>

      {/* ── Date ── */}
      {meeting.session && (isDone || isScheduled) && meeting.session.session_date && (
        <span className="mt-1.5 text-sm font-semibold text-[#666]">
          {formatSessionDate(meeting.session.session_date)} · {formatSessionTime(meeting.session.start_time)}
        </span>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Component
// ---------------------------------------------------------------------------

const Consultorias = () => {
  const { company } = useAuthContext();
  const queryClient = useQueryClient();
  const { meetings, isLoading, completedCount } = useCronogramMeetings();
  const { consultantId } = useAssignedConsultant();
  const [selectedMeetingNum, setSelectedMeetingNum] = useState<number | null>(null);

  // Reunião final NPS — overlay shown before cronograma if consultor unlocked it
  const { data: finalNpsPending } = usePendingKrNps();

  // Check which meetings were already rescheduled to enforce one-reschedule limit.
  // The was_rescheduled flag on the active session tracks this.
  const { data: rescheduledKeys } = useQuery({
    queryKey: ['rescheduled-session-keys', company?.id],
    queryFn: async () => {
      if (!company?.id) return new Set<string>();
      const { data } = await supabase
        .from('consulting_sessions')
        .select('session_type, kr_number')
        .eq('company_id', company.id)
        .eq('was_rescheduled', true)
        .in('status', ['scheduled', 'confirmed', 'completed']);
      const keys = new Set<string>();
      for (const s of data || []) {
        keys.add(`${s.session_type}-${s.kr_number ?? 'null'}`);
      }
      return keys;
    },
    enabled: !!company?.id,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const journeyStatus = (company as any)?.journey_status ?? "";
  const minIdx = getStatusIndex("devolutiva_awaiting_schedule");
  const currentIdx = getStatusIndex(journeyStatus);

  if (currentIdx < minIdx) {
    return <ModuloLockScreen />;
  }

  // Reunião final NPS — overlay before showing cronograma
  const finalNpsSession = finalNpsPending?.find((s) => s.kr_number === 6);
  if (finalNpsSession) {
    return (
      <div className="fixed inset-0 z-50 bg-background overflow-y-auto">
        <KrNpsSurvey
          consultingSessionId={finalNpsSession.id}
          surveyType="reuniao_final"
          krNumber={6}
          consultantId={finalNpsSession.consultant_id}
          onComplete={() => {
            queryClient.invalidateQueries({ queryKey: ["pending-kr-nps"] });
          }}
        />
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="space-y-4 animate-fade-in">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-72" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  // Default "active" meeting: first non-completed, non-blocked
  const defaultActive =
    meetings.find((m) => m.status === "disponivel") ||
    meetings.find((m) => m.status === "agendado") ||
    meetings.find((m) => m.status === "em_andamento") ||
    null;

  const activeMeeting = selectedMeetingNum != null
    ? meetings.find((m) => m.number === selectedMeetingNum && m.status !== "bloqueado") || defaultActive
    : defaultActive;

  return (
    <div className="space-y-6 animate-fade-in">
      <style>{`
        @keyframes timeline-sweep {
          0% { background-position: 200% center; }
          100% { background-position: -200% center; }
        }
        @keyframes progress-pulse {
          0%, 100% { opacity: 0.85; }
          50% { opacity: 1; }
        }
      `}</style>
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight" style={{ color: "#1a1a1a" }}>
          Consultorias
        </h1>
        <p className="mt-1 text-sm" style={{ color: "#888" }}>
          Acompanhe suas reuniões ao longo do ciclo.
        </p>
      </div>

      <div className="space-y-4">
          {/* Progress counter */}
          <div className="flex items-center gap-3 mb-4">
            <svg width="48" height="48" viewBox="0 0 48 48" className="shrink-0">
              <circle cx="24" cy="24" r="20" fill="none" stroke="#f0f0f0" strokeWidth="4" />
              <circle
                cx="24" cy="24" r="20" fill="none"
                stroke={BORDEAUX}
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={`${(completedCount / 7) * 125.6} 125.6`}
                transform="rotate(-90 24 24)"
                style={{ transition: "stroke-dasharray 0.7s ease" }}
              />
              <text x="24" y="26" textAnchor="middle" fontSize="14" fontWeight="700" fill="#1a1a1a">
                {completedCount}
              </text>
            </svg>
            <div>
              <p className="text-2xl font-bold leading-none" style={{ color: "#1a1a1a" }}>
                {completedCount} <span className="text-base font-normal" style={{ color: "#888" }}>de 7</span>
              </p>
              <p className="text-sm mt-0.5" style={{ color: "#999" }}>reuniões concluídas</p>
            </div>
          </div>

          {/* Progress bar */}
          <div className="flex items-center gap-3 mb-6">
            <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{
                  width: `${(completedCount / 7) * 100}%`,
                  backgroundColor: BORDEAUX,
                }}
              />
            </div>
            <span className="text-xs font-medium" style={{ color: GREY }}>
              {completedCount}/7
            </span>
          </div>

          {/* Horizontal Timeline */}
          <div className="overflow-x-auto pt-2 pb-2">
            <div className="flex items-start min-w-[600px] gap-0">
              {meetings.map((meeting, idx) => {
                const isPast = meeting.status === "concluido" || meeting.status === "agendado";
                const nextIsPast = idx < meetings.length - 1 &&
                  (meetings[idx + 1].status === "concluido" || meetings[idx + 1].status === "agendado");
                return (
                  <TimelineNode
                    key={meeting.number}
                    meeting={meeting}
                    isLast={idx === meetings.length - 1}
                    isSelected={activeMeeting?.number === meeting.number}
                    onSelect={() => {
                      setSelectedMeetingNum(meeting.number);
                      setTimeout(() => {
                        document.getElementById(`meeting-${meeting.number}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }, 50);
                    }}
                    isTransitionEdge={isPast && !nextIsPast}
                  />
                );
              })}
            </div>
          </div>

          {/* No per-meeting detail card: every timeline node now just scrolls
              down to that meeting's existing card in MeetingsOverview. */}

          {/* Meetings overview — Devolutiva hero + OKR grid + Reunião Final */}
          {meetings.length > 0 && (
            <MeetingsOverview
              meetings={meetings}
              activeMeeting={activeMeeting}
              completedCount={completedCount}
              onSelectMeeting={setSelectedMeetingNum}
              canReschedule={(m) =>
                !!consultantId &&
                !!m.session &&
                !rescheduledKeys?.has(`${m.sessionType}-${m.krNumber ?? 'null'}`)
              }
            />
          )}
      </div>
    </div>
  );
};

export default Consultorias;

