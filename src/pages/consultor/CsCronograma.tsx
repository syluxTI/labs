import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  format,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  isSameMonth,
  isSameDay,
  addMonths,
  subMonths,
  parseISO,
  isToday,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  LogOut,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  UserPlus,
  Pencil,
  X,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
import { useAuthContext } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import {
  CsCronogramaEvent,
  CsCronogramaEventInput,
  useCreateCronogramaEvent,
  useDeleteCronogramaEvent,
  useLeaveCronogramaEvent,
  useMyCronogramaEvents,
  useTeamCronogramaEvents,
  useUpdateCronogramaEvent,
  useUserTeam,
} from "@/hooks/useCsCronograma";
import { useConsultantOptions } from "@/hooks/useConsultantOptions";
import { SkeletonRows } from "@/components/shared/Skeletons";

type ViewMode = "mine" | "team";

const COLOR_PALETTE = [
  "#93000E",
  "#1F6FEB",
  "#22A06B",
  "#F2994A",
  "#9B51E0",
  "#686868",
] as const;

interface FormState {
  title: string;
  event_date: string;
  start_time: string;
  end_time: string;
  location: string;
  description: string;
  color: string;
  attendee_ids: string[];
}

const emptyForm = (date?: Date): FormState => ({
  title: "",
  event_date: format(date ?? new Date(), "yyyy-MM-dd"),
  start_time: "",
  end_time: "",
  location: "",
  description: "",
  color: COLOR_PALETTE[0],
  attendee_ids: [],
});

const eventToForm = (e: CsCronogramaEvent): FormState => ({
  title: e.title,
  event_date: e.event_date,
  start_time: e.start_time ? e.start_time.slice(0, 5) : "",
  end_time: e.end_time ? e.end_time.slice(0, 5) : "",
  location: e.location ?? "",
  description: e.description ?? "",
  color: e.color ?? COLOR_PALETTE[0],
  attendee_ids: (e.attendees ?? []).map((a) => a.consultant_id),
});

const formToInput = (f: FormState): CsCronogramaEventInput => ({
  title: f.title.trim(),
  event_date: f.event_date,
  start_time: f.start_time ? `${f.start_time}:00` : null,
  end_time: f.end_time ? `${f.end_time}:00` : null,
  location: f.location.trim() || null,
  description: f.description.trim() || null,
  color: f.color || null,
  attendee_ids: f.attendee_ids,
});

const formatTimeRange = (e: CsCronogramaEvent) => {
  if (!e.start_time && !e.end_time) return "Dia inteiro";
  const start = e.start_time ? e.start_time.slice(0, 5) : "";
  const end = e.end_time ? e.end_time.slice(0, 5) : "";
  return end ? `${start} - ${end}` : start;
};

export default function CsCronograma() {
  const { user, isCS, isConsultant } = useAuthContext();
  const team = useUserTeam();

  const [viewMode, setViewMode] = useState<ViewMode>("mine");
  const [currentMonth, setCurrentMonth] = useState<Date>(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedEvent, setSelectedEvent] = useState<CsCronogramaEvent | null>(null);
  const [editing, setEditing] = useState<CsCronogramaEvent | null>(null);
  const [creating, setCreating] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CsCronogramaEvent | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [formError, setFormError] = useState<string | null>(null);

  const myQuery = useMyCronogramaEvents(currentMonth);
  const teamQuery = useTeamCronogramaEvents(currentMonth);
  const createMut = useCreateCronogramaEvent();
  const updateMut = useUpdateCronogramaEvent();
  const deleteMut = useDeleteCronogramaEvent();
  const leaveMut = useLeaveCronogramaEvent();

  // Lista de consultores para convidar — só faz sentido para o time consultor.
  const consultantOptionsQuery = useConsultantOptions(isConsultant && (creating || !!editing));
  const otherConsultants = useMemo(
    () => (consultantOptionsQuery.data ?? []).filter((c) => c.id !== user?.id),
    [consultantOptionsQuery.data, user?.id],
  );

  const toggleAttendee = (consultantId: string) => {
    setForm((prev) => {
      const exists = prev.attendee_ids.includes(consultantId);
      return {
        ...prev,
        attendee_ids: exists
          ? prev.attendee_ids.filter((id) => id !== consultantId)
          : [...prev.attendee_ids, consultantId],
      };
    });
  };

  const amIAttendee = (e: CsCronogramaEvent | null): boolean => {
    if (!e || !user?.id) return false;
    return (e.attendees ?? []).some((a) => a.consultant_id === user.id);
  };

  const activeQuery = viewMode === "mine" ? myQuery : teamQuery;
  const events = activeQuery.data ?? [];
  const isLoading = activeQuery.isLoading;

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return events;
    return events.filter((e) => {
      const title = e.title.toLowerCase();
      const location = (e.location ?? "").toLowerCase();
      const description = (e.description ?? "").toLowerCase();
      const owner = (e.owner?.full_name ?? "").toLowerCase();
      return (
        title.includes(q) ||
        location.includes(q) ||
        description.includes(q) ||
        owner.includes(q)
      );
    });
  }, [events, searchQuery]);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startDay = monthStart.getDay();
  const previousMonthDays = Array.from({ length: startDay }, (_, i) => {
    const d = new Date(monthStart);
    d.setDate(d.getDate() - (startDay - i));
    return d;
  });
  const allDays = [...previousMonthDays, ...daysInMonth];
  const totalRows = Math.ceil(allDays.length / 7);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CsCronogramaEvent[]>();
    for (const e of filteredEvents) {
      const key = e.event_date;
      const list = map.get(key) ?? [];
      list.push(e);
      map.set(key, list);
    }
    return map;
  }, [filteredEvents]);

  const eventsForDate = (date: Date): CsCronogramaEvent[] => {
    return eventsByDate.get(format(date, "yyyy-MM-dd")) ?? [];
  };

  const upcomingEvents = useMemo(() => {
    const today = format(new Date(), "yyyy-MM-dd");
    return filteredEvents
      .filter((e) => e.event_date >= today)
      .slice(0, 20);
  }, [filteredEvents]);

  const selectedDateEvents = selectedDate ? eventsForDate(selectedDate) : [];

  const isMine = (e: CsCronogramaEvent) => !!user?.id && e.owner_id === user.id;
  const canCreate = viewMode === "mine" && !!team;

  if (!isCS && !isConsultant) {
    return <Navigate to="/vanguard" replace />;
  }

  const teamLabel = team === "consultant" ? "consultoria" : "Customer Success";

  const openCreate = (date?: Date) => {
    setForm(emptyForm(date ?? selectedDate ?? new Date()));
    setFormError(null);
    setCreating(true);
  };

  const openEdit = (e: CsCronogramaEvent) => {
    setForm(eventToForm(e));
    setFormError(null);
    setEditing(e);
    setSelectedEvent(null);
  };

  const closeForm = () => {
    setCreating(false);
    setEditing(null);
    setFormError(null);
  };

  const validateForm = (): string | null => {
    if (!form.title.trim()) return "Informe um título";
    if (!form.event_date) return "Informe uma data";
    if (form.start_time && form.end_time && form.end_time < form.start_time) {
      return "Horário final precisa ser depois do horário inicial";
    }
    return null;
  };

  const submitForm = async () => {
    const err = validateForm();
    if (err) {
      setFormError(err);
      return;
    }
    const input = formToInput(form);
    try {
      if (editing) {
        await updateMut.mutateAsync({ id: editing.id, patch: input });
      } else {
        await createMut.mutateAsync(input);
      }
      closeForm();
    } catch {
      // toasts handled inside mutations
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    setSelectedEvent((curr) => (curr?.id === id ? null : curr));
    try {
      await deleteMut.mutateAsync(id);
    } catch {
      // toast handled inside mutation
    }
  };

  return (
    <div className="space-y-3 h-[calc(100vh-7rem)] flex flex-col">
      <div className="shrink-0 flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold">Cronograma</h1>
          <p className="text-muted-foreground">
            {viewMode === "mine"
              ? "Seus eventos pessoais e compromissos"
              : `Cronograma de toda a equipe de ${teamLabel}`}
          </p>
        </div>
        {canCreate && (
          <Button
            onClick={() => openCreate()}
            className="gap-2 text-white"
            style={{ backgroundColor: "#93000E" }}
          >
            <Plus className="h-4 w-4" />
            Novo evento
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <div className="relative max-w-md w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar evento, local ou pessoa..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 focus-visible:ring-[#93000E] focus-visible:border-[#93000E]"
          />
        </div>

        <div className="flex items-center gap-2 ml-auto">
          <button
            onClick={() => {
              setViewMode("mine");
              setSelectedDate(null);
            }}
            className={cn(
              "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-medium transition-colors",
              viewMode === "mine"
                ? "border-[#93000E] bg-[#93000E] text-white"
                : "border-border text-muted-foreground hover:border-[#93000E]/50",
            )}
          >
            <CalendarDays className="w-4 h-4" />
            Meu cronograma
          </button>
          <button
            onClick={() => {
              setViewMode("team");
              setSelectedDate(null);
            }}
            className={cn(
              "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-medium transition-colors",
              viewMode === "team"
                ? "border-[#93000E] bg-[#93000E]/10 text-[#93000E]"
                : "border-border text-muted-foreground hover:border-[#93000E]/50",
            )}
          >
            <Users className="w-4 h-4" />
            Equipe
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1 min-h-0">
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
            <div className="grid grid-cols-7 gap-1 mb-1 shrink-0">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((day) => (
                <div
                  key={day}
                  className="text-center text-sm font-medium text-muted-foreground py-2"
                >
                  {day}
                </div>
              ))}
            </div>

            <div
              className="grid grid-cols-7 gap-1 flex-1"
              style={{ gridTemplateRows: `repeat(${totalRows}, 1fr)` }}
            >
              {allDays.map((date, i) => {
                const dayEvents = eventsForDate(date);
                const isCurrentMonth = isSameMonth(date, currentMonth);
                const isSelected = selectedDate && isSameDay(date, selectedDate);
                const today = isToday(date);
                return (
                  <button
                    key={i}
                    onClick={() => setSelectedDate(date)}
                    className={cn(
                      "p-1 rounded-md text-sm transition-colors relative flex flex-col items-center justify-start min-h-[3rem]",
                      !isCurrentMonth && "text-muted-foreground/50",
                      isSelected ? "bg-[#93000E] text-white" : "hover:bg-accent",
                      today && !isSelected && "ring-2 ring-[#93000E]",
                    )}
                  >
                    <span className="block">{format(date, "d")}</span>
                    {dayEvents.length > 0 && (
                      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex gap-0.5">
                        {dayEvents.slice(0, 3).map((e, idx) => (
                          <div
                            key={idx}
                            className="w-1.5 h-1.5 rounded-full"
                            style={{
                              backgroundColor: isSelected
                                ? "#fff"
                                : e.color ?? "#93000E",
                            }}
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

        <Card className="flex flex-col min-h-0">
          <CardHeader className="shrink-0">
            {selectedDate ? (
              <>
                <div className="flex items-center justify-between">
                  <CardTitle className="text-lg capitalize">
                    {format(selectedDate, "dd 'de' MMMM", { locale: ptBR })}
                  </CardTitle>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-xs"
                    onClick={() => setSelectedDate(null)}
                  >
                    Ver próximos
                  </Button>
                </div>
                <CardDescription>
                  {selectedDateEvents.length}{" "}
                  {selectedDateEvents.length === 1 ? "evento" : "eventos"} neste dia
                </CardDescription>
              </>
            ) : (
              <>
                <CardTitle className="text-lg">Próximos eventos</CardTitle>
                <CardDescription>
                  {upcomingEvents.length} eventos no horizonte
                </CardDescription>
              </>
            )}
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto min-h-0">
            {isLoading ? (
              <SkeletonRows rows={4} rowClassName="h-16" label="Carregando eventos" />
            ) : (() => {
              const list = selectedDate ? selectedDateEvents : upcomingEvents;
              if (list.length === 0) {
                return (
                  <div className="text-center py-8 text-muted-foreground">
                    <CalendarDays className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>
                      {selectedDate
                        ? "Nenhum evento neste dia"
                        : viewMode === "mine"
                          ? "Nenhum evento próximo. Adicione o primeiro!"
                          : "Nenhum evento da equipe"}
                    </p>
                    {canCreate && selectedDate && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="mt-3"
                        onClick={() => openCreate(selectedDate)}
                      >
                        <Plus className="h-3 w-3 mr-1" />
                        Adicionar evento
                      </Button>
                    )}
                  </div>
                );
              }
              return (
                <div className="space-y-3">
                  {list.map((e) => (
                    <button
                      key={e.id}
                      onClick={() => setSelectedEvent(e)}
                      className="w-full text-left p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                    >
                      <div className="flex items-start gap-2">
                        <div
                          className="w-1 h-8 rounded-full shrink-0 mt-0.5"
                          style={{ backgroundColor: e.color ?? "#93000E" }}
                        />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{e.title}</p>
                          <p className="text-xs text-muted-foreground mt-1">
                            {!selectedDate &&
                              `${format(parseISO(e.event_date), "dd/MM")} • `}
                            {formatTimeRange(e)}
                            {e.location ? ` • ${e.location}` : ""}
                          </p>
                          {viewMode === "team" && e.owner?.full_name && (
                            <div className="flex items-center gap-1.5 mt-1.5">
                              <Avatar className="h-4 w-4">
                                <AvatarImage src={e.owner.avatar_url || undefined} />
                                <AvatarFallback className="text-[8px]">
                                  {e.owner.full_name.slice(0, 2).toUpperCase()}
                                </AvatarFallback>
                              </Avatar>
                              <span className="text-[11px] text-muted-foreground truncate">
                                {e.owner.full_name}
                              </span>
                            </div>
                          )}
                          {(e.attendees?.length ?? 0) > 0 && (
                            <div className="flex items-center gap-1 mt-1.5">
                              <div className="flex -space-x-1">
                                {e.attendees!.slice(0, 3).map((a) => (
                                  <Avatar key={a.id} className="h-4 w-4 ring-1 ring-background">
                                    <AvatarImage src={a.avatar_url || undefined} />
                                    <AvatarFallback className="text-[8px]">
                                      {(a.full_name ?? "?").slice(0, 2).toUpperCase()}
                                    </AvatarFallback>
                                  </Avatar>
                                ))}
                              </div>
                              <span className="text-[11px] text-muted-foreground">
                                +{e.attendees!.length} {e.attendees!.length === 1 ? "convidado" : "convidados"}
                              </span>
                            </div>
                          )}
                        </div>
                        {isMine(e) ? (
                          <Badge variant="secondary" className="text-[10px] shrink-0">
                            Seu
                          </Badge>
                        ) : amIAttendee(e) ? (
                          <Badge variant="outline" className="text-[10px] shrink-0">
                            Convidado
                          </Badge>
                        ) : null}
                      </div>
                    </button>
                  ))}
                </div>
              );
            })()}
          </CardContent>
        </Card>
      </div>

      <Sheet
        open={!!selectedEvent}
        onOpenChange={(open) => !open && setSelectedEvent(null)}
      >
        <SheetContent className="w-full sm:max-w-md flex flex-col">
          {selectedEvent && (
            <>
              <SheetHeader>
                <div className="flex items-center gap-2">
                  <div
                    className="w-2 h-6 rounded-full shrink-0"
                    style={{ backgroundColor: selectedEvent.color ?? "#93000E" }}
                  />
                  <SheetTitle className="flex-1">{selectedEvent.title}</SheetTitle>
                </div>
                <SheetDescription className="capitalize">
                  {format(parseISO(selectedEvent.event_date), "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                </SheetDescription>
              </SheetHeader>
              <div className="flex-1 overflow-y-auto space-y-4 pt-4">
                <div className="flex items-center gap-2 text-sm">
                  <CalendarDays className="h-4 w-4 text-muted-foreground" />
                  <span>{formatTimeRange(selectedEvent)}</span>
                </div>
                {selectedEvent.location && (
                  <div className="flex items-center gap-2 text-sm">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    <span>{selectedEvent.location}</span>
                  </div>
                )}
                {selectedEvent.description && (
                  <div className="text-sm whitespace-pre-wrap text-muted-foreground border-l-2 border-border pl-3">
                    {selectedEvent.description}
                  </div>
                )}
                {(selectedEvent.owner?.full_name || (selectedEvent.attendees?.length ?? 0) > 0) && (
                  <div className="pt-2 border-t space-y-2">
                    <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      Participantes
                    </p>
                    {selectedEvent.owner?.full_name && (
                      <div className="flex items-center gap-2 text-sm">
                        <Avatar className="h-6 w-6">
                          <AvatarImage src={selectedEvent.owner.avatar_url || undefined} />
                          <AvatarFallback className="text-[10px]">
                            {selectedEvent.owner.full_name.slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-muted-foreground">
                          {isMine(selectedEvent) ? "Você" : selectedEvent.owner.full_name}
                        </span>
                        <Badge variant="outline" className="text-[10px]">Criador</Badge>
                      </div>
                    )}
                    {(selectedEvent.attendees ?? []).map((a) => (
                      <div key={a.id} className="flex items-center gap-2 text-sm">
                        <Avatar className="h-6 w-6">
                          <AvatarImage src={a.avatar_url || undefined} />
                          <AvatarFallback className="text-[10px]">
                            {(a.full_name ?? "?").slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-muted-foreground">
                          {a.consultant_id === user?.id ? "Você" : (a.full_name ?? "Consultor")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 pt-3 border-t">
                {isMine(selectedEvent) && (
                  <>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2"
                      onClick={() => openEdit(selectedEvent)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-2 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(selectedEvent)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remover
                    </Button>
                  </>
                )}
                {!isMine(selectedEvent) && amIAttendee(selectedEvent) && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-2 text-destructive hover:text-destructive"
                    disabled={leaveMut.isPending}
                    onClick={async () => {
                      const eventId = selectedEvent.id;
                      setSelectedEvent(null);
                      try {
                        await leaveMut.mutateAsync(eventId);
                      } catch {
                        // toast handled in hook
                      }
                    }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Sair do evento
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="ml-auto gap-2"
                  onClick={() => setSelectedEvent(null)}
                >
                  <X className="h-3.5 w-3.5" />
                  Fechar
                </Button>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <Dialog
        open={creating || !!editing}
        onOpenChange={(open) => !open && closeForm()}
      >
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar evento" : "Novo evento"}</DialogTitle>
            <DialogDescription>
              {editing
                ? "Atualize as informações abaixo."
                : "Adicione um evento ao seu cronograma."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="cronograma-title">Título *</Label>
              <Input
                id="cronograma-title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Ex: Reunião com cliente"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-2 sm:col-span-1">
                <Label htmlFor="cronograma-date">Data *</Label>
                <Input
                  id="cronograma-date"
                  type="date"
                  value={form.event_date}
                  onChange={(e) => setForm({ ...form, event_date: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cronograma-start">Início</Label>
                <Input
                  id="cronograma-start"
                  type="time"
                  value={form.start_time}
                  onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="cronograma-end">Fim</Label>
                <Input
                  id="cronograma-end"
                  type="time"
                  value={form.end_time}
                  onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cronograma-location">Local</Label>
              <Input
                id="cronograma-location"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Ex: Google Meet, Escritório, ..."
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="cronograma-description">Descrição</Label>
              <Textarea
                id="cronograma-description"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                rows={3}
                placeholder="Notas, agenda da reunião, links úteis..."
              />
            </div>

            <div className="space-y-2">
              <Label>Cor</Label>
              <div className="flex flex-wrap gap-2">
                {COLOR_PALETTE.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setForm({ ...form, color: c })}
                    className={cn(
                      "w-7 h-7 rounded-full border-2 transition-all",
                      form.color === c ? "border-foreground scale-110" : "border-transparent",
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={`Cor ${c}`}
                  />
                ))}
              </div>
            </div>

            {isConsultant && (
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5">
                  <UserPlus className="h-3.5 w-3.5" />
                  Outros consultores no evento
                </Label>
                <p className="text-xs text-muted-foreground">
                  Marque outros consultores para bloquear a agenda deles no mesmo horário.
                </p>
                {consultantOptionsQuery.isLoading ? (
                  <SkeletonRows rows={3} rowClassName="h-8" />
                ) : otherConsultants.length === 0 ? (
                  <p className="text-xs text-muted-foreground">Nenhum outro consultor disponível.</p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    {otherConsultants.map((c) => {
                      const selected = form.attendee_ids.includes(c.id);
                      const initials = (c.full_name || "?")
                        .split(" ")
                        .map((n) => n[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase();
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => toggleAttendee(c.id)}
                          className={cn(
                            "flex items-center gap-2 px-3 py-1 rounded-full border text-sm transition-colors",
                            selected
                              ? "border-[#93000E] bg-[#93000E] text-white"
                              : "border-border text-muted-foreground hover:border-[#93000E]/50",
                          )}
                        >
                          <Avatar className="h-5 w-5">
                            <AvatarImage src={c.avatar_url || undefined} />
                            <AvatarFallback className="text-[9px] text-foreground">
                              {initials}
                            </AvatarFallback>
                          </Avatar>
                          {c.full_name || "Consultor"}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {formError && (
              <p className="text-sm text-destructive">{formError}</p>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={closeForm}>
              Cancelar
            </Button>
            <Button
              onClick={submitForm}
              disabled={createMut.isPending || updateMut.isPending}
              className="text-white"
              style={{ backgroundColor: "#93000E" }}
            >
              {editing ? "Salvar" : "Criar evento"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remover evento?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. O evento "{deleteTarget?.title}" será
              removido do seu cronograma.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="text-white"
              style={{ backgroundColor: "#93000E" }}
            >
              Remover
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
