import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { useAdminActivityTimeline } from "@/hooks/useAdminDashboard";
import {
  Clock,
  TrendingUp,
  ClipboardList,
  FileCheck,
  BarChart3,
  Calendar,
  Video,
  FileText,
  CheckCircle2,
  MessageSquare,
  UserPlus,
  AlertTriangle,
  Target,
} from "lucide-react";
import { formatDistanceToNow, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { humanizeTimelineTitle } from "@/lib/timeline-humanize";

const EVENT_ICONS: Record<string, React.ElementType> = {
  journey_status_change: TrendingUp,
  diagnostic_started: ClipboardList,
  diagnostic_completed: FileCheck,
  diagnostic_progress: BarChart3,
  session_scheduled: Calendar,
  session_completed: Video,
  note_added: FileText,
  task_created: CheckCircle2,
  task_completed: CheckCircle2,
  document_uploaded: FileText,
  message_sent: MessageSquare,
  message_received: MessageSquare,
  onboarding_completed: UserPlus,
  churn_registered: AlertTriangle,
  renewal: TrendingUp,
  upsell: TrendingUp,
  planning_started: Target,
  custom: Clock,
};

const EVENT_COLORS: Record<string, string> = {
  journey_status_change: "bg-[#686868]/20 text-muted-foreground",
  diagnostic_started: "bg-[#686868]/20 text-muted-foreground",
  diagnostic_completed: "bg-[#93000E]/20 text-[#93000E]",
  diagnostic_progress: "bg-purple-500/20 text-purple-500",
  session_scheduled: "bg-[#686868]/20 text-muted-foreground",
  session_completed: "bg-[#93000E]/20 text-[#93000E]",
  note_added: "bg-slate-500/20 text-slate-500",
  task_created: "bg-[#686868]/20 text-muted-foreground",
  task_completed: "bg-[#93000E]/20 text-[#93000E]",
  document_uploaded: "bg-cyan-500/20 text-cyan-500",
  message_sent: "bg-[#93000E]/20 text-[#93000E]",
  message_received: "bg-[#93000E]/20 text-[#93000E]",
  onboarding_completed: "bg-[#93000E]/20 text-[#93000E]",
  churn_registered: "bg-red-500/20 text-red-500",
  renewal: "bg-[#93000E]/20 text-[#93000E]",
  upsell: "bg-purple-500/20 text-purple-500",
  planning_started: "bg-indigo-500/20 text-indigo-500",
  custom: "bg-muted text-muted-foreground",
};

export default function ActivityTimeline() {
  const { data: events, isLoading } = useAdminActivityTimeline();

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Atividade Recente</CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : !events || events.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            Nenhuma atividade recente
          </p>
        ) : (
          <div className="relative max-h-[320px] overflow-y-auto">
            {/* Timeline line */}
            <div className="absolute left-[15px] top-0 bottom-0 w-px bg-border" />

            <div className="space-y-0.5">
              {events.map((event) => {
                const Icon = EVENT_ICONS[event.event_type] || Clock;
                const colorClass =
                  EVENT_COLORS[event.event_type] || EVENT_COLORS.custom;

                return (
                  <div
                    key={event.id}
                    className="flex items-start gap-3 p-2 rounded-lg hover:bg-muted/30 transition-colors relative"
                  >
                    <div className={`p-1.5 rounded-full shrink-0 z-10 ${colorClass}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <div className="flex items-center gap-2">
                        <p className="text-base font-medium truncate flex-1">
                          {humanizeTimelineTitle(event.event_type, event.title, event.metadata)}
                        </p>
                        <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
                          {formatDistanceToNow(parseISO(event.created_at), {
                            addSuffix: true,
                            locale: ptBR,
                          })}
                        </span>
                      </div>
                      {event.company?.name && (
                        <Badge
                          variant="secondary"
                          className="text-xs h-4 px-1.5 mt-0.5 font-normal"
                        >
                          {event.company.name}
                        </Badge>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
