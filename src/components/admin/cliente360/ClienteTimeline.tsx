import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { 
  Clock, 
  MessageSquare, 
  FileText, 
  Video, 
  CheckCircle2,
  AlertTriangle,
  TrendingUp,
  UserPlus,
  FileCheck,
  Calendar,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  ClipboardList,
  Target,
  BarChart3
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { CompanyTimelineEvent } from "@/hooks/useCompanyDetails";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { MeetingArtifactsCard } from "@/components/meeting/MeetingArtifactsCard";
import type { RecordingStatus, TranscriptStatus } from "@/hooks/useConsulting";
import {
  humanizeTimelineTitle,
  humanizeTimelineDescription,
  humanizeMetadataKey,
  humanizeMetadataValue,
  shouldHideMetadataKey,
} from "@/lib/timeline-humanize";

interface ClienteTimelineProps {
  events: CompanyTimelineEvent[];
  diagnosticSession?: {
    id: string;
    status: string;
    overall_score: number | null;
    maturity_level: string | null;
    started_at: string | null;
    completed_at: string | null;
    diagnostic?: { name: string };
  } | null;
  consultingSessions?: Array<{
    id: string;
    session_date: string;
    start_time: string;
    end_time: string;
    session_type: string;
    status: string;
    meeting_url: string | null;
    notes: string | null;
    recording_status?: RecordingStatus | null;
    recording_url?: string | null;
    transcript_status?: TranscriptStatus | null;
    transcript_text?: string | null;
    consultant?: { name: string; email: string };
  }>;
}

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

const ACTOR_LABELS: Record<string, string> = {
  staff: "Equipe",
  client: "Cliente",
  system: "Sistema",
};

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
  scheduled: { label: "Agendado", color: "bg-[#686868]/20 text-muted-foreground" },
  completed: { label: "Concluído", color: "bg-[#93000E]/20 text-[#93000E]" },
  cancelled: { label: "Cancelado", color: "bg-red-500/20 text-red-700" },
  no_show: { label: "Não compareceu", color: "bg-[#686868]/20 text-muted-foreground" },
  not_started: { label: "Não iniciado", color: "bg-slate-500/20 text-slate-700" },
  in_progress: { label: "Em andamento", color: "bg-[#686868]/20 text-muted-foreground" },
  
};

type FilterType = 'all' | 'staff' | 'client' | 'system';

export function ClienteTimeline({ events, diagnosticSession, consultingSessions = [] }: ClienteTimelineProps) {
  const [filter, setFilter] = useState<FilterType>('all');
  const [expandedEvents, setExpandedEvents] = useState<Set<string>>(new Set());
  const [selectedEvent, setSelectedEvent] = useState<CompanyTimelineEvent | null>(null);
  const [selectedSession, setSelectedSession] = useState<typeof consultingSessions[0] | null>(null);

  // Combinar eventos da timeline com dados de diagnóstico e sessões
  const enrichedEvents = [...events];

  // Adicionar evento de diagnóstico se existir
  if (diagnosticSession) {
    const diagStatus = diagnosticSession.status;
    if (diagStatus === 'completed' && diagnosticSession.completed_at) {
      const existingDiag = events.find(e => e.event_type === 'diagnostic_completed');
      if (!existingDiag) {
        enrichedEvents.push({
          id: `diag-completed-${diagnosticSession.id}`,
          company_id: '',
          event_type: 'diagnostic_completed',
          title: `Diagnóstico "${diagnosticSession.diagnostic?.name || 'Empresarial'}" concluído`,
          description: diagnosticSession.overall_score 
            ? `Pontuação: ${diagnosticSession.overall_score.toFixed(1)}% | Nível: ${diagnosticSession.maturity_level || 'N/A'}`
            : null,
          metadata: { session_id: diagnosticSession.id, score: diagnosticSession.overall_score },
          actor_type: 'client',
          actor_id: null,
          created_at: diagnosticSession.completed_at,
        });
      }
    } else if (diagStatus === 'in_progress' && diagnosticSession.started_at) {
      const existingStart = events.find(e => e.event_type === 'diagnostic_started');
      if (!existingStart) {
        enrichedEvents.push({
          id: `diag-started-${diagnosticSession.id}`,
          company_id: '',
          event_type: 'diagnostic_started',
          title: `Diagnóstico "${diagnosticSession.diagnostic?.name || 'Empresarial'}" iniciado`,
          description: 'O cliente começou a responder o diagnóstico',
          metadata: { session_id: diagnosticSession.id },
          actor_type: 'client',
          actor_id: null,
          created_at: diagnosticSession.started_at,
        });
      }
    }
  }

  // Adicionar sessões de consultoria
  for (const session of consultingSessions) {
    const existingSession = events.find(e => 
      e.event_type === 'session_scheduled' && 
      (e.metadata as Record<string, unknown>)?.session_id === session.id
    );
    if (!existingSession) {
      enrichedEvents.push({
        id: `session-${session.id}`,
        company_id: '',
        event_type: session.status === 'completed' ? 'session_completed' : 'session_scheduled',
        title: `${session.session_type === 'devolutiva' ? 'Devolutiva' : 'Consultoria'} ${session.status === 'completed' ? 'realizada' : 'agendada'}`,
        description: `${format(new Date(session.session_date), "dd/MM/yyyy", { locale: ptBR })} às ${session.start_time.slice(0, 5)} - ${session.end_time.slice(0, 5)}${session.consultant?.name ? ` com ${session.consultant.name}` : ''}`,
        metadata: { 
          session_id: session.id, 
          session_type: session.session_type,
          consultant: session.consultant?.name,
          meeting_url: session.meeting_url,
          notes: session.notes,
        },
        actor_type: 'system',
        actor_id: null,
        created_at: session.session_date,
      });
    }
  }

  // Ordenar por data
  enrichedEvents.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const filteredEvents = enrichedEvents.filter(event => {
    if (filter === 'all') return true;
    return event.actor_type === filter;
  });

  const toggleExpanded = (eventId: string) => {
    const newExpanded = new Set(expandedEvents);
    if (newExpanded.has(eventId)) {
      newExpanded.delete(eventId);
    } else {
      newExpanded.add(eventId);
    }
    setExpandedEvents(newExpanded);
  };

  const handleEventClick = (event: CompanyTimelineEvent) => {
    const metadata = event.metadata as Record<string, unknown>;
    
    // Se for uma sessão, abrir modal específico
    if ((event.event_type === 'session_scheduled' || event.event_type === 'session_completed') && metadata?.session_id) {
      const session = consultingSessions.find(s => s.id === metadata.session_id);
      if (session) {
        setSelectedSession(session);
        return;
      }
    }
    
    // Para outros eventos, expandir detalhes
    setSelectedEvent(event);
  };

  return (
    <>
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-medium flex items-center gap-2">
              <Clock className="w-4 h-4" />
              Jornada do Cliente
            </CardTitle>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1">
                {(['all', 'staff', 'client'] as FilterType[]).map((f) => (
                  <Button
                    key={f}
                    variant={filter === f ? "secondary" : "ghost"}
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => setFilter(f)}
                  >
                    {f === 'all' ? 'Todos' : f === 'staff' ? 'Equipe' : 'Cliente'}
                  </Button>
                ))}
              </div>
              <Badge variant="outline" className="text-xs">
                {filteredEvents.length} eventos
              </Badge>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">Histórico completo de interações - clique para ver detalhes</p>
        </CardHeader>
        <CardContent>
          {filteredEvents.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Nenhum evento registrado</p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredEvents.map((event) => {
                const Icon = EVENT_ICONS[event.event_type] || Clock;
                const colorClass = EVENT_COLORS[event.event_type] || EVENT_COLORS.custom;
                const isExpanded = expandedEvents.has(event.id);
                const metadata = event.metadata as Record<string, unknown>;
                const displayTitle = humanizeTimelineTitle(event.event_type, event.title, metadata);
                const displayDescription = humanizeTimelineDescription(event.event_type, event.description, metadata);
                const hasDetails = !!displayDescription || Object.keys(metadata || {}).length > 0;

                return (
                  <div 
                    key={event.id} 
                    className={cn(
                      "flex gap-4 p-3 rounded-lg transition-colors cursor-pointer hover:bg-muted/50",
                      isExpanded && "bg-muted/30"
                    )}
                    onClick={() => hasDetails && handleEventClick(event)}
                  >
                    <div className={cn(
                      "w-10 h-10 rounded-lg flex items-center justify-center shrink-0",
                      colorClass
                    )}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs text-muted-foreground">
                          {format(new Date(event.created_at), "dd 'de' MMM 'de' yyyy 'às' HH:mm", { locale: ptBR })}
                        </span>
                        <Badge variant="outline" className="text-[10px]">
                          {ACTOR_LABELS[event.actor_type]}
                        </Badge>
                        {hasDetails && (
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-5 px-1 ml-auto"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleExpanded(event.id);
                            }}
                          >
                            {isExpanded ? (
                              <ChevronUp className="h-4 w-4" />
                            ) : (
                              <ChevronDown className="h-4 w-4" />
                            )}
                          </Button>
                        )}
                      </div>
                      <p className="font-medium text-sm">{displayTitle}</p>

                      {/* Preview da descrição */}
                      {displayDescription && !isExpanded && (
                        <p className="text-xs text-muted-foreground mt-1 truncate">
                          {displayDescription}
                        </p>
                      )}

                      {/* Detalhes expandidos */}
                      {isExpanded && (
                        <div className="mt-3 p-3 bg-muted/50 rounded-lg space-y-2">
                          {displayDescription && (
                            <p className="text-sm text-muted-foreground">{displayDescription}</p>
                          )}
                          
                          {/* Metadata específica por tipo */}
                          {metadata?.score && (
                            <div className="flex items-center gap-2">
                              <BarChart3 className="h-4 w-4 text-muted-foreground" />
                              <span className="text-sm">Pontuação: <strong>{Number(metadata.score).toFixed(1)}%</strong></span>
                            </div>
                          )}
                          
                          {metadata?.meeting_url && (
                            <a 
                              href={String(metadata.meeting_url)} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sm text-[#93000E] hover:underline"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <ExternalLink className="h-3 w-3" />
                              Link da reunião
                            </a>
                          )}
                          
                          {metadata?.notes && (
                            <div className="border-t pt-2 mt-2">
                              <p className="text-xs text-muted-foreground">Notas:</p>
                              <p className="text-sm">{String(metadata.notes)}</p>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Modal de detalhes do evento */}
      <Dialog open={!!selectedEvent} onOpenChange={() => setSelectedEvent(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selectedEvent && (
                <>
                  {(() => {
                    const Icon = EVENT_ICONS[selectedEvent.event_type] || Clock;
                    return <Icon className="w-5 h-5" />;
                  })()}
                  {humanizeTimelineTitle(
                    selectedEvent.event_type,
                    selectedEvent.title,
                    selectedEvent.metadata as Record<string, unknown> | null,
                  )}
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {selectedEvent && format(new Date(selectedEvent.created_at), "dd 'de' MMMM 'de' yyyy 'às' HH:mm", { locale: ptBR })}
            </DialogDescription>
          </DialogHeader>
          {selectedEvent && (() => {
            const description = humanizeTimelineDescription(
              selectedEvent.event_type,
              selectedEvent.description,
              selectedEvent.metadata as Record<string, unknown> | null,
            );
            const metadataEntries = Object.entries(
              (selectedEvent.metadata as Record<string, unknown>) || {},
            ).filter(([key, value]) => !shouldHideMetadataKey(key) && value != null && value !== "");
            return (
              <div className="space-y-4">
                {description && <p className="text-sm">{description}</p>}

                {metadataEntries.length > 0 && (
                  <div className="bg-muted p-4 rounded-lg space-y-2">
                    <p className="text-xs font-medium text-muted-foreground uppercase">Detalhes</p>
                    {metadataEntries.map(([key, value]) => (
                      <div key={key} className="flex justify-between text-sm gap-4">
                        <span className="text-muted-foreground capitalize">{humanizeMetadataKey(key)}:</span>
                        <span className="font-medium text-right">{humanizeMetadataValue(key, value)}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}
        </DialogContent>
      </Dialog>

      {/* Modal de detalhes da sessão */}
      <Dialog open={!!selectedSession} onOpenChange={() => setSelectedSession(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="w-5 h-5" />
              {selectedSession?.session_type === 'devolutiva' ? 'Devolutiva' : 'Sessão de Consultoria'}
            </DialogTitle>
            <DialogDescription>
              {selectedSession && format(new Date(selectedSession.session_date), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
            </DialogDescription>
          </DialogHeader>
          {selectedSession && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Horário</p>
                  <p className="font-medium">{selectedSession.start_time.slice(0, 5)} - {selectedSession.end_time.slice(0, 5)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <Badge className={STATUS_LABELS[selectedSession.status]?.color || ''}>
                    {STATUS_LABELS[selectedSession.status]?.label || selectedSession.status}
                  </Badge>
                </div>
                {selectedSession.consultant && (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">Consultor</p>
                    <p className="font-medium">{selectedSession.consultant.name}</p>
                    <p className="text-xs text-muted-foreground">{selectedSession.consultant.email}</p>
                  </div>
                )}
              </div>
              
              {selectedSession.meeting_url && (
                <a 
                  href={selectedSession.meeting_url} 
                  target="_blank" 
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-2 w-full p-3 bg-[#93000E] text-white rounded-lg hover:bg-[#b8001a] transition-colors"
                >
                  <Video className="h-4 w-4" />
                  Entrar na Reunião
                </a>
              )}
              
              {selectedSession.notes && (
                <div className="bg-muted p-4 rounded-lg">
                  <p className="text-xs font-medium text-muted-foreground uppercase mb-2">Notas</p>
                  <p className="text-sm">{selectedSession.notes}</p>
                </div>
              )}

              {/* Meeting artifacts (recording + transcript) */}
              {(selectedSession.recording_status || selectedSession.transcript_status) && (
                <MeetingArtifactsCard
                  sessionId={selectedSession.id}
                  recordingStatus={selectedSession.recording_status || null}
                  recordingUrl={selectedSession.recording_url || null}
                  transcriptStatus={selectedSession.transcript_status || null}
                  transcriptText={selectedSession.transcript_text || null}
                  showManualFetch
                />
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
