import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Video,
  Disc,
  Users,
  RefreshCw,
  Search,
  Lock,
  Trash2,
  CalendarPlus,
  CalendarDays,
  ExternalLink,
  Loader2,
  XCircle,
} from "lucide-react";
import { useConsultorData } from "@/hooks/useConsultorData";
import { useAbrirAgendaComoGestor } from "@/hooks/useConsultoriaGestores";
import { useAuthContext } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isSameDay, addMonths, subMonths, parseISO, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { cn } from "@/lib/utils";
import { BlockTimeDialog } from "@/components/agenda/BlockTimeDialog";
import { ScheduleMeetingDialog } from "@/components/agenda/ScheduleMeetingDialog";
import { useCancelarReuniaoVanguard } from "@/hooks/useCancelarReuniaoVanguard";
import {
  useConsultantBlocksRange,
  useDeleteConsultantBlock,
  type ConsultantBlockedTime,
} from "@/hooks/useConsultantBlocks";
import { useConsultantTeamEventsInMonth, type CsCronogramaEvent } from "@/hooks/useCsCronograma";
import { useCsGoogleCalendarEvents, type GoogleCalendarEvent } from "@/hooks/core/useCoreAgenda";
import { CalendarClock, CalendarOff, Sparkles } from "lucide-react";
import { isHoliday } from "@/lib/holidays";
import {
  useConsultantHolidayOverridesRange,
  useCreateHolidayOverride,
  useDeleteHolidayOverride,
} from "@/hooks/useConsultantHolidayOverrides";

const sessionTypeLabels: Record<string, string> = {
  devolutiva: "Devolutiva",
  followup: "Follow-up",
  consultoria: "Consultoria",
  onboarding: "Onboarding",
};

const statusColors: Record<string, string> = {
  scheduled: "bg-[#93000E]",
  confirmed: "bg-[#93000E]",
  completed: "bg-[#686868]",
  cancelled: "bg-red-500",
  no_show: "bg-[#686868]",
};

export default function ConsultorAgenda() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { sessions: consultorSessions, isLoading: loadingConsultor } = useConsultorData();
  const { isCS, isAdmin, isConsultant, user } = useAuthContext();
  const showAllSessions = true; // All roles see all sessions with consultant filter
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedConsultant, setSelectedConsultant] = useState<string>(isConsultant ? (user?.id || "all") : "all");
  // Gestor(a) da consultoria abre na agenda de todos, como o admin.
  const abrirTodos = useCallback(() => setSelectedConsultant("all"), []);
  useAbrirAgendaComoGestor(abrirTodos);
  const [rescheduleTarget, setRescheduleTarget] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);
  const [scheduleDialogOpen, setScheduleDialogOpen] = useState(false);
  // CS, consultor e admin marcam, reagendam e cancelam reuniões do ciclo em
  // nome do cliente direto pela Agenda (assign-consultant /
  // cancel-consulting-session aceitam os três papéis).
  const podeGerenciarReunioes = isCS || isConsultant || isAdmin;
  const [cancelTarget, setCancelTarget] = useState<{
    id: string;
    empresa: string;
    quando: string;
    tipo: string;
  } | null>(null);
  const cancelarReuniao = useCancelarReuniaoVanguard();
  // Bloqueios gravam em shared.consultant_blocked_times (insert liberado a
  // qualquer staff interno), mas o dialog cria linhas para o próprio usuário +
  // consultores marcados — só faz sentido para quem tem agenda de consultor.
  const canBlockTime = isConsultant;

  const selectConsultant = (id: string) => {
    setSelectedConsultant(id);
    setSelectedDate(null);
  };

  // Para CS: buscar TODAS as sessões (visão geral de devolutivas)
  const { data: csSessions = [], isLoading: loadingCS } = useQuery({
    queryKey: ['cs-agenda-sessions', user?.id],
    queryFn: async () => {
      if (!user?.id) return [];

      const { data, error } = await supabase
        .from('consulting_sessions')
        .select(`
          id, company_id, consultant_id, session_date, start_time, end_time,
          session_type, status, meeting_url, notes,
          company:companies(name, trading_name, cnpj),
          consultant:profiles!consulting_sessions_consultant_id_fkey(full_name, avatar_url)
        `)
        .order('session_date', { ascending: true });

      if (error) throw error;
      return (data || []).filter(d => d.company) as any[];
    },
    enabled: !!user?.id && showAllSessions,
  });

  const allSessions = showAllSessions ? csSessions : consultorSessions;
  const isLoading = showAllSessions ? loadingCS : loadingConsultor;

  // Unique consultants for CS filter (with avatar)
  const consultants = showAllSessions
    ? Array.from(
        new Map(
          allSessions
            .filter((s: any) => s.consultant?.full_name)
            .map((s: any) => [
              s.consultant_id || s.consultant?.full_name,
              { name: s.consultant.full_name, avatar: s.consultant.avatar_url },
            ])
        ).entries()
      ).map(([id, data]) => ({ id, name: data.name, avatar: data.avatar }))
    : [];

  // Filter by selected consultant
  const consultantFiltered = selectedConsultant === "all"
    ? allSessions
    : allSessions.filter((s: any) => (s.consultant_id || s.consultant?.full_name) === selectedConsultant);

  // Filter by search query (company name, trading name, email, cnpj, consultant, session type)
  const sessions = searchQuery.trim()
    ? consultantFiltered.filter((s: any) => {
        const q = searchQuery.toLowerCase();
        const companyName = (s.company?.name || "").toLowerCase();
        const tradingName = (s.company?.trading_name || "").toLowerCase();
        const cnpj = (s.company?.cnpj || "").toLowerCase();
        const consultant = (s.consultant?.full_name || "").toLowerCase();
        const type = (sessionTypeLabels[s.session_type] || s.session_type || "").toLowerCase();
        return companyName.includes(q) || tradingName.includes(q) || cnpj.includes(q) || consultant.includes(q) || type.includes(q);
      })
    : consultantFiltered;

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });

  const blocksConsultantIds = selectedConsultant === "all" ? undefined : [selectedConsultant];
  const { data: monthBlocks = [] } = useConsultantBlocksRange(
    format(monthStart, "yyyy-MM-dd"),
    format(monthEnd, "yyyy-MM-dd"),
    blocksConsultantIds,
  );
  const deleteBlock = useDeleteConsultantBlock();

  const consultantNameById = new Map<string, string>(
    consultants.map((c) => [c.id, c.name]),
  );

  const canRemoveBlock = (block: ConsultantBlockedTime) =>
    isAdmin || (isConsultant && block.consultant_id === user?.id);

  const getBlocksForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return monthBlocks.filter((b) => b.block_date === dateStr);
  };

  const { data: monthCronograma = [] } = useConsultantTeamEventsInMonth(currentMonth);

  const visibleCronograma = monthCronograma.filter((event) => {
    if (!event.start_time || !event.end_time) return false;
    if (selectedConsultant === "all") return true;
    if (event.owner_id === selectedConsultant) return true;
    return (event.attendees ?? []).some((a) => a.consultant_id === selectedConsultant);
  });

  const getCronogramaForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return visibleCronograma.filter((e) => e.event_date === dateStr);
  };

  // Eventos do Google Calendar pessoal dos consultores (display-only). "Todos"
  // → todos os consultores conectados; senão só o selecionado. Reaproveita a
  // edge `core-list-cs-calendar-events` com roles=["consultant"].
  const gcalUserIds = selectedConsultant === "all" ? undefined : [selectedConsultant];
  const { data: gcalBuckets = [] } = useCsGoogleCalendarEvents({
    fromIso: monthStart.toISOString(),
    toIso: monthEnd.toISOString(),
    userIds: gcalUserIds,
    roles: ["consultant"],
  });
  const gcalEventsFlat = gcalBuckets.flatMap((u) =>
    u.events.map((ev) => ({ event: ev, ownerUserId: u.user_id, ownerName: u.full_name })),
  );
  const getGcalForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return gcalEventsFlat.filter((it) => it.event.start.slice(0, 10) === dateStr);
  };

  const overridesConsultantIds = selectedConsultant === "all" ? undefined : [selectedConsultant];
  const { data: monthOverrides = [] } = useConsultantHolidayOverridesRange(
    format(monthStart, "yyyy-MM-dd"),
    format(monthEnd, "yyyy-MM-dd"),
    overridesConsultantIds,
  );
  const createOverride = useCreateHolidayOverride();
  const deleteOverride = useDeleteHolidayOverride();

  const myOverrideForDate = (date: Date) => {
    if (!user?.id) return undefined;
    const dateStr = format(date, "yyyy-MM-dd");
    return monthOverrides.find(
      (o) => o.consultant_id === user.id && o.override_date === dateStr,
    );
  };

  const anyOverrideForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return monthOverrides.some((o) => o.override_date === dateStr);
  };

  const startDay = monthStart.getDay();
  const previousMonthDays = Array.from({ length: startDay }, (_, i) => {
    const date = new Date(monthStart);
    date.setDate(date.getDate() - (startDay - i));
    return date;
  });

  const allDays = [...previousMonthDays, ...daysInMonth];
  const totalRows = Math.ceil(allDays.length / 7);

  const getSessionsForDate = (date: Date) => {
    return sessions.filter(s => isSameDay(parseISO(s.session_date), date));
  };

  const upcomingSessions = sessions
    .filter(s => s.status === 'scheduled' && new Date(s.session_date) >= new Date())
    .sort((a, b) => new Date(a.session_date).getTime() - new Date(b.session_date).getTime());

  const selectedDateSessions = selectedDate ? getSessionsForDate(selectedDate) : [];
  const selectedDateBlocks = selectedDate ? getBlocksForDate(selectedDate) : [];
  const selectedDateCronograma = selectedDate ? getCronogramaForDate(selectedDate) : [];
  const selectedDateGcal = selectedDate ? getGcalForDate(selectedDate) : [];
  const selectedDow = selectedDate ? selectedDate.getDay() : null;
  const selectedIsWeekend = selectedDow === 0 || selectedDow === 6;
  const selectedIsHoliday = selectedDate ? isHoliday(selectedDate) : false;
  const selectedMyOverride = selectedDate ? myOverrideForDate(selectedDate) : undefined;
  const selectedHasAnyOverride = selectedDate ? anyOverrideForDate(selectedDate) : false;

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-96" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3 h-[calc(100vh-7rem)] flex flex-col">
      <div className="shrink-0">
        <h1 className="text-2xl font-bold">Agenda</h1>
        <p className="text-muted-foreground">
          {showAllSessions ? "Visão geral das sessões" : "Suas sessões e reuniões agendadas"}
        </p>
      </div>

      {/* Search bar + block-time action */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="relative max-w-md flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por empresa, CNPJ, consultor..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 focus-visible:ring-[#93000E] focus-visible:border-[#93000E]"
          />
        </div>
        {podeGerenciarReunioes && (
          <Button
            size="sm"
            onClick={() => setScheduleDialogOpen(true)}
            style={{ backgroundColor: "#93000E" }}
            className="gap-1.5 text-white hover:opacity-90"
          >
            <CalendarPlus className="h-4 w-4" />
            Nova reunião
          </Button>
        )}
        {canBlockTime && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setBlockDialogOpen(true)}
            style={{ borderColor: "#93000E", color: "#93000E" }}
            className="gap-1.5"
          >
            <Lock className="h-4 w-4" />
            Bloquear horário
          </Button>
        )}
      </div>

      {/* Consultant avatar badges (CS only) */}
      {consultants.length > 0 && (
        <div className="flex flex-wrap gap-2 shrink-0">
          {/* "Meu calendário" for consultants — always first, always bordeaux */}
          {isConsultant && user?.id && (
            <button
              onClick={() => selectConsultant(user.id)}
              className={cn(
                "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-bold transition-colors",
                selectedConsultant === user.id
                  ? "border-[#93000E] bg-[#93000E] text-white"
                  : "border-[#93000E] bg-[#93000E]/10 text-[#93000E]"
              )}
            >
              <Calendar className="w-4 h-4" />
              Meu calendário
            </button>
          )}
          <button
            onClick={() => selectConsultant("all")}
            className={cn(
              "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-medium transition-colors",
              selectedConsultant === "all"
                ? "border-[#93000E] bg-[#93000E]/10 text-[#93000E]"
                : "border-border text-muted-foreground hover:border-[#93000E]/50"
            )}
          >
            <Users className="w-4 h-4" />
            Todos
          </button>
          {consultants.filter(c => !(isConsultant && c.id === user?.id)).map(c => {
            const initials = c.name.split(" ").map(n => n[0]).join("").slice(0, 2).toUpperCase();
            return (
              <button
                key={c.id}
                onClick={() => selectConsultant(c.id)}
                className={cn(
                  "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-medium transition-colors",
                  selectedConsultant === c.id
                    ? "border-[#93000E] bg-[#93000E]/10 text-[#93000E]"
                    : "border-border text-muted-foreground hover:border-[#93000E]/50"
                )}
              >
                <Avatar className="w-6 h-6">
                  <AvatarImage src={c.avatar || undefined} />
                  <AvatarFallback className="text-[10px]">{initials}</AvatarFallback>
                </Avatar>
                {c.name}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
        {/* Calendário */}
        <Card className="lg:col-span-2 flex flex-col min-h-0">
          <CardHeader className="flex flex-row items-center gap-2 pb-2">
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <CardTitle className="text-lg flex-1 text-center capitalize">
              {format(currentMonth, "MMMM yyyy", { locale: ptBR })}
            </CardTitle>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col min-h-0">
            {/* Dias da semana */}
            <div className="grid grid-cols-7 gap-1 mb-1 shrink-0">
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(day => (
                <div key={day} className="text-center text-sm font-medium text-muted-foreground py-2">
                  {day}
                </div>
              ))}
            </div>

            {/* Dias do mês */}
            <div className="grid grid-cols-7 gap-1 flex-1" style={{ gridTemplateRows: `repeat(${totalRows}, 1fr)` }}>
              {allDays.map((date, i) => {
                const sessionsForDay = getSessionsForDate(date);
                const blocksForDay = getBlocksForDate(date);
                const cronogramaForDay = getCronogramaForDate(date);
                const gcalForDay = getGcalForDate(date);
                const hasExplicitBlock = blocksForDay.length > 0 || cronogramaForDay.length > 0;
                const dow = date.getDay();
                const dateIsHoliday = isHoliday(date);
                const isWeekend = dow === 0 || dow === 6;
                // Override só "libera" o visual quando o consultor está vendo
                // o próprio calendário (ou um consultor específico com override).
                const hasOverrideForCurrentView =
                  dateIsHoliday &&
                  selectedConsultant !== "all" &&
                  monthOverrides.some(
                    (o) => o.consultant_id === selectedConsultant && o.override_date === format(date, "yyyy-MM-dd"),
                  );
                const holidayBlocksView = dateIsHoliday && !hasOverrideForCurrentView;
                const isUnbookable = hasExplicitBlock || isWeekend || holidayBlocksView;
                const isCurrentMonth = isSameMonth(date, currentMonth);
                const isSelected = selectedDate && isSameDay(date, selectedDate);
                const today = isToday(date);

                const blockTooltip = hasExplicitBlock
                  ? "Há bloqueio de horário neste dia"
                  : isWeekend
                    ? "Cliente não agenda no fim de semana"
                    : "Cliente não agenda em feriado";

                return (
                  <button
                    key={i}
                    onClick={() => setSelectedDate(date)}
                    title={isUnbookable ? blockTooltip : undefined}
                    className={cn(
                      "p-1 rounded-md text-sm transition-colors relative flex flex-col items-center justify-center",
                      !isCurrentMonth && "text-muted-foreground/50",
                      isSelected
                        ? "bg-[#93000E] text-white"
                        : isUnbookable
                          ? "bg-[#686868]/10 hover:bg-[#686868]/20"
                          : "hover:bg-accent",
                      today && !isSelected && "ring-2 ring-[#93000E]"
                    )}
                  >
                    {isUnbookable && (
                      <Lock
                        className={cn(
                          "absolute top-1 right-1 h-3 w-3",
                          isSelected ? "text-white" : "text-muted-foreground",
                          !hasExplicitBlock && "opacity-60"
                        )}
                      />
                    )}
                    {gcalForDay.length > 0 && (
                      <CalendarDays
                        title={`${gcalForDay.length} evento(s) do Google Agenda`}
                        className={cn(
                          "absolute top-1 left-1 h-3 w-3",
                          isSelected ? "text-white" : "text-sky-500"
                        )}
                      />
                    )}
                    <span className="block">{format(date, 'd')}</span>
                    {sessionsForDay.length > 0 && (
                      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex gap-0.5">
                        {sessionsForDay.slice(0, 3).map((_, idx) => (
                          <div
                            key={idx}
                            className={cn(
                              "w-1.5 h-1.5 rounded-full",
                              isSelected ? "bg-white" : "bg-[#93000E]"
                            )}
                          />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

          </CardContent>
        </Card>

        {/* Sidebar: selected day or upcoming */}
        <Card className="flex flex-col min-h-0">
          <CardHeader className="shrink-0">
            {selectedDate ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle className="text-lg capitalize">
                    {format(selectedDate, "dd 'de' MMMM", { locale: ptBR })}
                  </CardTitle>
                  <div className="flex items-center gap-2">
                    {canBlockTime && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs gap-1"
                        style={{ color: "#93000E" }}
                        onClick={() => setBlockDialogOpen(true)}
                      >
                        <Lock className="h-3 w-3" />
                        Bloquear
                      </Button>
                    )}
                    <Button variant="ghost" size="sm" className="text-xs" onClick={() => setSelectedDate(null)}>
                      Ver próximas
                    </Button>
                  </div>
                </div>
                <CardDescription>
                  {format(selectedDate!, "EEEE", { locale: ptBR })}
                </CardDescription>
              </>
            ) : (
              <>
                <CardTitle className="text-lg">Próximas Sessões</CardTitle>
                <CardDescription>
                  {upcomingSessions.length} reuniões agendadas
                </CardDescription>
              </>
            )}
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto min-h-0">
            {(() => {
              const renderSession = (session: any, showDate: boolean) => (
                <div
                  key={session.id}
                  className="p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2">
                      <div className={cn("w-1 h-8 rounded-full shrink-0 mt-0.5", statusColors[session.status])} />
                      <div>
                        <p className="font-medium text-sm">
                          {session.company.trading_name || session.company.name}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {showDate && `${format(parseISO(session.session_date), "dd/MM")} • `}
                          {session.start_time.slice(0, 5)}{session.end_time ? ` - ${session.end_time.slice(0, 5)}` : ""}
                          {showAllSessions && session.consultant?.full_name && ` • ${session.consultant.full_name}`}
                        </p>
                      </div>
                    </div>
                    <Badge variant="secondary" className="text-xs shrink-0">
                      {sessionTypeLabels[session.session_type] || session.session_type}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-2 mt-2 ml-3">
                    {session.meeting_url && (
                      <Button variant="link" size="sm" className="h-auto p-0" asChild>
                        <a href={session.meeting_url} target="_blank" rel="noopener noreferrer">
                          <Video className="h-3 w-3 mr-1" />
                          Entrar na reunião
                        </a>
                      </Button>
                    )}
                    {session.recording_status === 'ready' && session.recording_url && (
                      <Button variant="link" size="sm" className="h-auto p-0" asChild>
                        <a href={session.recording_url} target="_blank" rel="noopener noreferrer">
                          <Disc className="h-3 w-3 mr-1 text-red-500" />
                          Gravação
                        </a>
                      </Button>
                    )}
                    {podeGerenciarReunioes && session.status === 'scheduled' && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-auto p-0 px-1.5 py-0.5 gap-1 text-xs"
                          style={{ borderColor: "#93000E", color: "#93000E" }}
                          onClick={() => setRescheduleTarget(session.id)}
                        >
                          <RefreshCw className="h-3 w-3" />
                          Reagendar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-auto p-0 px-1.5 py-0.5 gap-1 text-xs text-muted-foreground hover:text-destructive"
                          onClick={() =>
                            setCancelTarget({
                              id: session.id,
                              empresa: session.company.trading_name || session.company.name,
                              quando: `${format(parseISO(session.session_date), "dd/MM/yyyy")} às ${session.start_time.slice(0, 5)}`,
                              tipo: sessionTypeLabels[session.session_type] || session.session_type,
                            })
                          }
                        >
                          <XCircle className="h-3 w-3" />
                          Cancelar
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              );

              const renderGcalEvent = (item: {
                event: GoogleCalendarEvent;
                ownerUserId: string;
                ownerName: string | null;
              }) => {
                const { event, ownerUserId, ownerName } = item;
                const startLabel = event.all_day
                  ? "Dia inteiro"
                  : `${format(new Date(event.start), "HH:mm")}${
                      event.end ? ` – ${format(new Date(event.end), "HH:mm")}` : ""
                    }`;
                const ownerLabel =
                  ownerUserId === user?.id ? "Você" : ownerName ?? "Consultor";
                return (
                  <div
                    key={`gcal-${event.id}`}
                    className="p-3 rounded-lg border border-dashed border-sky-400/40 bg-sky-50/40 dark:bg-sky-950/20"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0">
                        <CalendarDays className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="font-medium text-sm truncate">{event.summary}</p>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {startLabel}
                            {selectedConsultant === "all" ? ` • ${ownerLabel}` : ""}
                          </p>
                          {event.description ? (
                            <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                              {event.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      {event.html_link ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          asChild
                          className="h-auto p-1 text-sky-600 dark:text-sky-400 shrink-0"
                          title="Abrir no Google Agenda"
                        >
                          <a href={event.html_link} target="_blank" rel="noopener noreferrer">
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                );
              };

              if (!selectedDate) {
                if (upcomingSessions.length === 0) {
                  return (
                    <div className="text-center py-8 text-muted-foreground">
                      <Calendar className="h-12 w-12 mx-auto mb-2 opacity-50" />
                      <p>Nenhuma sessão agendada</p>
                    </div>
                  );
                }
                return (
                  <div className="space-y-3">
                    {upcomingSessions.slice(0, 10).map((session) => renderSession(session, true))}
                  </div>
                );
              }

              const clienteCount = selectedDateSessions.length;
              const cronogramaCount = selectedDateCronograma.length + selectedDateBlocks.length;
              const defaultTab = clienteCount === 0 && cronogramaCount > 0 ? "cronograma" : "cliente";
              const badgeCn = (active: boolean) =>
                cn(
                  "inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full text-[10px] font-semibold",
                  active ? "bg-[#93000E] text-white" : "bg-muted text-muted-foreground",
                );

              const showStructuralBanner = selectedIsWeekend || selectedIsHoliday;
              const isOwnAgenda = isConsultant && selectedConsultant === user?.id;
              const canToggleOverride = isOwnAgenda && selectedIsHoliday;
              const overrideBusy = createOverride.isPending || deleteOverride.isPending;

              return (
                <div className="flex flex-col h-full min-h-0">
                <Tabs key={format(selectedDate, "yyyy-MM-dd")} defaultValue={defaultTab} className="flex flex-col flex-1 min-h-0">
                  {showStructuralBanner && (
                    <div
                      className={cn(
                        "shrink-0 mb-3 rounded-md border p-3 text-sm flex items-start gap-2",
                        selectedMyOverride
                          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                          : "border-[#686868]/30 bg-[#686868]/10 text-muted-foreground",
                      )}
                    >
                      {selectedMyOverride ? (
                        <Sparkles className="h-4 w-4 shrink-0 mt-0.5" />
                      ) : (
                        <CalendarOff className="h-4 w-4 shrink-0 mt-0.5" />
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="font-medium leading-tight">
                          {selectedMyOverride
                            ? "Você liberou este feriado"
                            : selectedIsWeekend
                              ? "Bloqueado: fim de semana"
                              : "Bloqueado: feriado"}
                        </p>
                        <p className="text-xs mt-0.5 opacity-90">
                          {selectedMyOverride
                            ? "Clientes podem agendar reuniões com você neste dia."
                            : selectedIsWeekend
                              ? "Clientes não conseguem agendar reuniões aos sábados e domingos."
                              : selectedHasAnyOverride
                                ? "Outro consultor liberou este feriado. Clientes podem agendar com ele."
                                : "Clientes não conseguem agendar reuniões em feriados."}
                        </p>
                        {canToggleOverride && (
                          <div className="mt-2">
                            {selectedMyOverride ? (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={overrideBusy}
                                onClick={() => deleteOverride.mutate(selectedMyOverride.id)}
                                className="h-7 text-xs gap-1.5 bg-background"
                              >
                                <Lock className="h-3 w-3" />
                                Voltar a bloquear feriado
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={overrideBusy}
                                onClick={() =>
                                  createOverride.mutate(format(selectedDate, "yyyy-MM-dd"))
                                }
                                style={{ borderColor: "#686868", color: "#686868" }}
                                className="h-7 text-xs gap-1.5 bg-background"
                              >
                                <Sparkles className="h-3 w-3" />
                                Desbloquear
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                  <TabsList className="grid grid-cols-2 w-full shrink-0">
                    <TabsTrigger value="cliente" className="gap-2">
                      Cliente
                      <span className={badgeCn(clienteCount > 0)}>{clienteCount}</span>
                    </TabsTrigger>
                    <TabsTrigger value="cronograma" className="gap-2">
                      Cronograma
                      <span className={badgeCn(cronogramaCount > 0)}>{cronogramaCount}</span>
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="cliente" className="mt-3 flex-1 overflow-y-auto">
                    {clienteCount === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <Calendar className="h-12 w-12 mx-auto mb-2 opacity-50" />
                        <p>Nenhum evento de cliente neste dia</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {selectedDateSessions.map((session) => renderSession(session, false))}
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="cronograma" className="mt-3 flex-1 overflow-y-auto">
                    {cronogramaCount === 0 ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <CalendarClock className="h-12 w-12 mx-auto mb-2 opacity-50" />
                        <p>Nenhum evento de cronograma neste dia</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {selectedDateCronograma.map((event: CsCronogramaEvent) => {
                          const ownerLabel =
                            event.owner_id === user?.id
                              ? "Você"
                              : consultantNameById.get(event.owner_id) || "Consultor";
                          return (
                            <div
                              key={event.id}
                              className="p-3 rounded-lg border border-dashed bg-muted/40"
                              style={event.color ? { borderLeftColor: event.color, borderLeftWidth: 3 } : undefined}
                            >
                              <div className="flex items-start gap-2">
                                <CalendarClock className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                                <div className="min-w-0 flex-1">
                                  <p className="font-medium text-sm truncate">{event.title}</p>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    {event.start_time!.slice(0, 5)} – {event.end_time!.slice(0, 5)}
                                    {showAllSessions && ` • ${ownerLabel}`}
                                    {event.location ? ` • ${event.location}` : ""}
                                  </p>
                                  {event.description && (
                                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                                      {event.description}
                                    </p>
                                  )}
                                  {(event.attendees?.length ?? 0) > 0 && (
                                    <div className="flex items-center gap-1.5 mt-1.5">
                                      <div className="flex -space-x-1">
                                        {event.attendees!.slice(0, 4).map((a) => (
                                          <Avatar key={a.id} className="h-4 w-4 ring-1 ring-background">
                                            <AvatarImage src={a.avatar_url || undefined} />
                                            <AvatarFallback className="text-[8px]">
                                              {(a.full_name ?? "?").slice(0, 2).toUpperCase()}
                                            </AvatarFallback>
                                          </Avatar>
                                        ))}
                                      </div>
                                      <span className="text-[11px] text-muted-foreground">
                                        +{event.attendees!.length} {event.attendees!.length === 1 ? "convidado" : "convidados"}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                          );
                        })}

                        {selectedDateBlocks.length > 0 && (
                          <>
                            {selectedDateCronograma.length > 0 && (
                              <div className="pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                                Horários bloqueados
                              </div>
                            )}
                            {selectedDateBlocks.map((block) => {
                              const consultantLabel =
                                block.consultant_id === user?.id
                                  ? "Você"
                                  : consultantNameById.get(block.consultant_id) || "Consultor";
                              return (
                                <div
                                  key={block.id}
                                  className="p-3 rounded-lg border border-dashed bg-muted/40"
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="flex items-start gap-2">
                                      <Lock className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                                      <div>
                                        <p className="font-medium text-sm">
                                          {block.start_time.slice(0, 5)} – {block.end_time.slice(0, 5)}
                                        </p>
                                        <p className="text-xs text-muted-foreground mt-1">
                                          {showAllSessions && consultantLabel}
                                          {block.reason ? ` • ${block.reason}` : ""}
                                        </p>
                                      </div>
                                    </div>
                                    {canRemoveBlock(block) && (
                                      <Button
                                        variant="ghost"
                                        size="sm"
                                        className="h-auto p-1 text-muted-foreground hover:text-red-600"
                                        disabled={deleteBlock.isPending}
                                        onClick={() => deleteBlock.mutate(block.id)}
                                        title="Remover bloqueio"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </Button>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </>
                        )}
                      </div>
                    )}
                  </TabsContent>
                </Tabs>

                {/* Google Agenda — sempre visível abaixo das reuniões, fora das
                    abas, pra refletir o GCal junto com as sessões do dia. */}
                {selectedDateGcal.length > 0 && (
                  <div className="shrink-0 mt-3 pt-3 border-t space-y-2 max-h-[45%] overflow-y-auto">
                    <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-sky-600 dark:text-sky-400">
                      <CalendarDays className="h-3.5 w-3.5" />
                      Google Agenda · {selectedDateGcal.length}
                    </div>
                    {selectedDateGcal.map(renderGcalEvent)}
                  </div>
                )}
                </div>
              );
            })()}
          </CardContent>
        </Card>
      </div>

      <BlockTimeDialog
        open={blockDialogOpen}
        onOpenChange={setBlockDialogOpen}
        defaultDate={selectedDate}
      />

      <ScheduleMeetingDialog
        open={scheduleDialogOpen}
        onOpenChange={setScheduleDialogOpen}
        onScheduled={() =>
          queryClient.invalidateQueries({ queryKey: ["cs-agenda-sessions"] })
        }
      />

      {/* Reschedule AlertDialog */}
      <AlertDialog open={!!rescheduleTarget} onOpenChange={(open) => !open && setRescheduleTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reagendar sessão?</AlertDialogTitle>
            <AlertDialogDescription>
              Você escolhe a nova data e horário; a reunião e o convite do Google passam para o novo horário. Deseja continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (rescheduleTarget) {
                  navigate(`../reagendar/${rescheduleTarget}`);
                }
              }}
            >
              Continuar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Cancelar reunião */}
      <AlertDialog
        open={!!cancelTarget}
        onOpenChange={(open) => !open && !cancelarReuniao.isPending && setCancelTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancelar reunião?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  {cancelTarget?.tipo} de <strong>{cancelTarget?.empresa}</strong> em {cancelTarget?.quando}.
                </p>
                <p>
                  O convite sai da agenda Google de todos (o cliente recebe o aviso de cancelamento) e o
                  cliente volta a poder marcar essa reunião. Para só mudar o horário, use Reagendar.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelarReuniao.isPending}>Voltar</AlertDialogCancel>
            <AlertDialogAction
              disabled={cancelarReuniao.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (!cancelTarget) return;
                cancelarReuniao.mutate(cancelTarget.id, { onSuccess: () => setCancelTarget(null) });
              }}
            >
              {cancelarReuniao.isPending ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : null}
              Cancelar reunião
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
