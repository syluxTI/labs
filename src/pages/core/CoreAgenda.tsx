import { useState, useMemo, type ReactNode, useCallback } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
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
  AlertTriangle,
  Calendar,
  CalendarClock,
  CalendarDays,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lock,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useConsultantOptions } from "@/hooks/useConsultantOptions";
import { useAbrirAgendaComoGestor } from "@/hooks/useConsultoriaGestores";
import { useCSOptions } from "@/hooks/useCSOptions";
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
import { cn } from "@/lib/utils";
import { CoreBlockTimeDialog } from "@/components/core/CoreBlockTimeDialog";
import { CoreTransferMeetingDialog } from "@/components/core/CoreTransferMeetingDialog";
import { CoreMeetingDetailsDialog } from "@/components/core/CoreMeetingDetailsDialog";
import {
  useCoreConsultantBlocksRange,
  useDeleteCoreConsultantBlock,
  type CoreConsultantBlockedTime,
} from "@/hooks/core/useCoreConsultantBlocks";
import { isHoliday } from "@/lib/holidays";
import {
  useConsultantHolidayOverridesRange,
  useCreateHolidayOverride,
  useDeleteHolidayOverride,
} from "@/hooks/useConsultantHolidayOverrides";
import {
  useCoreAgendaMeetings,
  useCsGoogleCalendarEvents,
  useDeleteCoreMeeting,
  type AgendaMeeting,
  type GoogleCalendarEvent,
} from "@/hooks/core/useCoreAgenda";
import { useConnectGoogleCalendar } from "@/hooks/core/useConnectGoogleCalendar";
import { useMarkMeetingAttendance } from "@/hooks/core/useCoreMeetings";
import { attendanceUiState } from "@/lib/core/meeting-attendance";
import { KIND_LABELS } from "@/lib/core/meeting-labels";
import { supabase } from "@/integrations/supabase/client";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";

const PILAR_LABELS: Record<string, string> = {
  gestao: "Gestão",
  pessoas: "Pessoas",
  operacao: "Operação",
  receita: "Receita",
};

// Barrinha vertical lateral do card — usa tokens da paleta CORE em vez de
// hard-codes (`#93000E` é o bordeaux do Vanguard).
const STATUS_BAR: Record<string, string> = {
  scheduled: "bg-primary",
  confirmed: "bg-primary",
  completed: "bg-muted-foreground",
  cancelled: "bg-destructive",
  no_show: "bg-destructive",
};

/**
 * Etiqueta do card de reunião: tons do `Chip`, mas sem caixa-alta — a coluna
 * é estreita e o rótulo longo empurrava empresa/participante pro truncate.
 */
function MeetingTag({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <Chip tone={tone} className="py-0.5 normal-case tracking-normal">
      {children}
    </Chip>
  );
}

/**
 * Agenda do CS no CORE — visão global de todas as reuniões em
 * `core.meetings` (todos os engagements). Estrutura visual herdada da
 * agenda do Vanguard (`ConsultorAgenda`), com a paleta do CORE aplicada
 * via CSS vars (`var(--primary)` = #FFCD01). Acesso restrito a CS.
 *
 * Bloqueios pessoais (`consultant_blocked_times`) e holiday overrides
 * são compartilhados com a agenda do Vanguard porque modelam
 * disponibilidade da PESSOA, não do produto — `compute_host_availability`
 * já consulta essas tabelas. Cronograma interno (`cs_cronograma_events`)
 * NÃO é exibido aqui — o CORE não usa esse conceito hoje.
 */
export default function CoreAgenda() {
  const navigate = useNavigate();
  const { user, role, isAdmin } = useAuthContext();
  // Agenda visível para CS e consultor (ambos têm reuniões com clientes do CORE)
  // e para admin, que tem visão total e alterna entre as agendas de consultores e CS.
  const isAgendaUser =
    role === "cs" || role === "consultant" || role === "admin";

  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  // Admin não tem agenda própria — começa em "Todos". CS/consultor abrem no
  // próprio calendário.
  const [selectedConsultant, setSelectedConsultant] = useState<string>(() =>
    isAdmin ? "all" : user?.id ?? "all",
  );
  // Gestor(a) da consultoria abre na agenda de todos, como o admin, e vê
  // todos os tipos de reunião (inclusive as entrevistas escondidas abaixo).
  const abrirTodos = useCallback(() => setSelectedConsultant("all"), []);
  const isGestor = useAbrirAgendaComoGestor(abrirTodos);
  // Escopo da agenda: alterna entre consultores e CS. Disponível para admin
  // (visão total) e para o consultor (ex.: Renata), que precisa enxergar a
  // agenda do CS — incluindo as entrevistas de líder — para poder substituir
  // o CS quando necessário. O CS logado não troca de escopo (vê só a própria).
  const [agendaScope, setAgendaScope] = useState<"consultant" | "cs">(
    "consultant",
  );
  const canSwitchScope = isAdmin || role === "consultant";
  // Consultor olhando a Agenda do CS PODE reagendar as reuniões do CS (ex.:
  // entrevistas de líder, quando precisa substituir o CS) — o backend já
  // autoriza (staff). O que ele ainda NÃO faz nesse escopo é bloquear horário
  // ou liberar feriado: essas ações modelam a disponibilidade pessoal do CS e
  // pertencem ao CS / admin.
  const isCsReadOnlyScope = role === "consultant" && agendaScope === "cs";
  const [rescheduleTarget, setRescheduleTarget] = useState<string | null>(null);
  const [transferTarget, setTransferTarget] = useState<AgendaMeeting | null>(
    null,
  );
  // Card da agenda mostra só o resumo; o detalhe completo (e as ações) vive
  // no dialog — a coluna é estreita demais para os dois.
  const [detailsTarget, setDetailsTarget] = useState<AgendaMeeting | null>(
    null,
  );
  // Exclusão: guarda a reunião inteira (e não só o id) porque a confirmação
  // precisa dizer QUAL reunião vai embora — empresa, dia e horário.
  const [deleteTarget, setDeleteTarget] = useState<AgendaMeeting | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [blockDialogOpen, setBlockDialogOpen] = useState(false);

  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);

  const { data: meetings = [], isLoading } = useCoreAgendaMeetings({
    fromDate: format(monthStart, "yyyy-MM-dd"),
    untilDate: format(monthEnd, "yyyy-MM-dd"),
    consultantId: selectedConsultant === "all" ? null : selectedConsultant,
  });

  // Lista de consultores (CS) que aparecem nas reuniões — usada para
  // construir os badges de filtro. Como a página é CS-only, todos os
  // consultores aqui também são CS.
  // Lista fixa de consultores ativos pra alimentar os chips de filtro.
  // Não depende de haver meetings no mês — sempre visível, igual ao
  // Vanguard que mostra a barra mesmo sem sessões. CS são staff
  // operacional, não aparecem nos chips.
  const { data: consultantList = [] } = useConsultantOptions({
    forCore: true,
  });
  // Lista de CS — carregada para quem pode alternar para a agenda do CS
  // (admin e consultor).
  const { data: csList = [] } = useCSOptions({
    enabled: canSwitchScope,
    forCore: true,
  });
  const sourceList =
    canSwitchScope && agendaScope === "cs" ? csList : consultantList;
  const consultants = useMemo(() => {
    return sourceList.map((c) => ({
      id: c.id,
      name: c.full_name || (agendaScope === "cs" ? "CS" : "Consultor"),
      avatar_url: c.avatar_url ?? null,
    }));
  }, [sourceList, agendaScope]);

  const consultantNameById = new Map<string, string>(
    consultants.map((c) => [c.id, c.name]),
  );

  // Bloqueios + overrides (mesmas tabelas do Vanguard, cross-product)
  const blocksConsultantIds =
    selectedConsultant === "all" ? undefined : [selectedConsultant];
  const { data: monthBlocks = [] } = useCoreConsultantBlocksRange(
    format(monthStart, "yyyy-MM-dd"),
    format(monthEnd, "yyyy-MM-dd"),
    blocksConsultantIds,
  );
  const deleteBlock = useDeleteCoreConsultantBlock();
  const deleteMeeting = useDeleteCoreMeeting();
  const markAttendance = useMarkMeetingAttendance();

  const overridesConsultantIds =
    selectedConsultant === "all" ? undefined : [selectedConsultant];
  const { data: monthOverrides = [] } = useConsultantHolidayOverridesRange(
    format(monthStart, "yyyy-MM-dd"),
    format(monthEnd, "yyyy-MM-dd"),
    overridesConsultantIds,
  );
  const createOverride = useCreateHolidayOverride();
  const deleteOverride = useDeleteHolidayOverride();

  // ───────── Google Calendar overlay (somente leitura) ─────────
  // Qualquer staff (CS/consultor) pode conectar a própria conta — o GCal
  // overlay agora consulta TODOS os CS que conectaram, não só a whitelist
  // antiga (Rafaela, Kamila, Juliano).
  const { data: myConnection } = useQuery({
    queryKey: ["core", "agenda", "my-gcal-connection", user?.id] as const,
    queryFn: async () => {
      if (!user?.id) return null;
      const { data } = await supabase
        .from("staff_profiles")
        .select("google_calendar_connected")
        .eq("id", user.id)
        .maybeSingle();
      return data;
    },
    enabled: !!user?.id && isAgendaUser,
  });
  const callerIsConnected = myConnection?.google_calendar_connected === true;

  const { connect: connectGoogle, isConnecting: connectingGoogle } =
    useConnectGoogleCalendar({
      invalidateOnClose: [
        ["core", "agenda", "my-gcal-connection", user?.id],
        ["core", "agenda", "gcal"],
      ],
    });

  // userIds que vão pra busca: "all" → undefined (todos os whitelisted no
  // edge fn), senão o id selecionado. Função filtra por whitelist server-side.
  const gcalUserIds = useMemo<string[] | undefined>(
    () => (selectedConsultant === "all" ? undefined : [selectedConsultant]),
    [selectedConsultant],
  );
  const { data: gcalBuckets = [] } = useCsGoogleCalendarEvents({
    fromIso: monthStart.toISOString(),
    toIso: monthEnd.toISOString(),
    userIds: gcalUserIds,
    // No escopo CS busca os calendários dos CS; no escopo consultor, os dos
    // consultores. Sem isso o overlay sempre cairia no default ["cs"].
    roles: agendaScope === "cs" ? ["cs"] : ["consultant"],
  });
  // Achata em "evento + owner" para facilitar renderização. O edge devolve
  // todo mundo do role com GCal conectado, sem olhar is_active_core — quem
  // foi desativado no CORE não deve aparecer na grade, então filtramos pelo
  // sourceList (que já vem só com is_active_core=true).
  const gcalEventsFlat = useMemo(() => {
    const activeIds = new Set(sourceList.map((c) => c.id));
    return gcalBuckets
      .filter((u) => activeIds.has(u.user_id))
      .flatMap((u) =>
        u.events.map((ev) => ({
          event: ev,
          ownerUserId: u.user_id,
          ownerName: u.full_name,
        })),
      );
  }, [gcalBuckets, sourceList]);
  const getGcalEventsForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return gcalEventsFlat.filter((it) => it.event.start.slice(0, 10) === dateStr);
  };

  // Entrevistas com o líder são responsabilidade do CS e nunca aparecem na
  // agenda de um consultor. Um consultor (ex.: Renata) pode entrar numa
  // entrevista para substituir o CS, mas isso é combinado por fora da
  // plataforma — ele acessa o link pela visão do cliente, não pela própria
  // agenda. Por isso escondemos `entrevista_lider` de qualquer visão de
  // consultor: consultor logado, ou admin no escopo "Consultores". No escopo
  // CS (e para o CS logado) elas continuam visíveis, marcadas na agenda deles.
  const hideLeaderInterviews =
    !isGestor && canSwitchScope && agendaScope === "consultant";

  // Simétrico ao acima: a entrevista do dono é hospedada pelo consultor
  // (ex.: Renata, `consultant_user_id` aponta pra ela), não pelo CS. O hook
  // `useCoreAgendaMeetings` traz TODAS as reuniões do engagement vinculado ao
  // CS — então a entrevista de dono vaza pra agenda do CS por estar no mesmo
  // cliente. CS só tem entrevistas com líderes; por isso escondemos
  // `entrevista_dono` de qualquer visão de CS: CS logado, ou admin/consultor
  // no escopo "CS". No escopo Consultores ela continua visível.
  const hideOwnerInterviews =
    !isGestor && (role === "cs" || (canSwitchScope && agendaScope === "cs"));

  // Busca textual: nome de empresa, participante, consultor, kind, pilar
  const filtered = useMemo(() => {
    const base = meetings.filter((m) => {
      if (hideLeaderInterviews && m.kind === "entrevista_lider") return false;
      if (hideOwnerInterviews && m.kind === "entrevista_dono") return false;
      return true;
    });
    if (!searchQuery.trim()) return base;
    const q = searchQuery.toLowerCase();
    return base.filter((m) => {
      const company = (m.company_name ?? "").toLowerCase();
      const participant = (
        m.participant_name ?? m.leader_contact_name ?? ""
      ).toLowerCase();
      const consultant = (m.consultant_name ?? "").toLowerCase();
      const kindLabel = (KIND_LABELS[m.kind] ?? m.kind ?? "").toLowerCase();
      const pilar = m.pilar ? (PILAR_LABELS[m.pilar] ?? m.pilar).toLowerCase() : "";
      return (
        company.includes(q) ||
        participant.includes(q) ||
        consultant.includes(q) ||
        kindLabel.includes(q) ||
        pilar.includes(q)
      );
    });
  }, [meetings, searchQuery, hideLeaderInterviews, hideOwnerInterviews]);

  const daysInMonth = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startDay = monthStart.getDay();
  const previousMonthDays = Array.from({ length: startDay }, (_, i) => {
    const date = new Date(monthStart);
    date.setDate(date.getDate() - (startDay - i));
    return date;
  });
  const allDays = [...previousMonthDays, ...daysInMonth];
  const totalRows = Math.ceil(allDays.length / 7);

  const getMeetingsForDate = (date: Date) =>
    filtered.filter((m) => isSameDay(parseISO(m.session_date), date));
  const getBlocksForDate = (date: Date) => {
    const dateStr = format(date, "yyyy-MM-dd");
    return monthBlocks.filter((b) => b.block_date === dateStr);
  };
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

  const now = new Date();
  const upcoming = filtered
    .filter(
      (m) =>
        (m.status === "scheduled" || m.status === "confirmed") &&
        new Date(`${m.session_date}T${m.start_time}`) >= now,
    )
    .sort(
      (a, b) =>
        new Date(`${a.session_date}T${a.start_time}`).getTime() -
        new Date(`${b.session_date}T${b.start_time}`).getTime(),
    );

  // Reuniões que precisam ser reagendadas e ficam invisíveis na lista de
  // "próximas": (1) canceladas — o cliente vê "Cancelada" e fica sem ação;
  // (2) no_show confirmado pelo staff; (3) cuja data já passou mas continuam
  // "scheduled"/"confirmed" (ninguém marcou o status). Expostas aqui para que
  // CS/consultor/admin possam reagendar. Mais recentes primeiro.
  const needsReschedule = filtered
    .filter(
      (m) =>
        m.status === "cancelled" ||
        m.status === "no_show" ||
        ((m.status === "scheduled" || m.status === "confirmed") &&
          new Date(`${m.session_date}T${m.start_time}`) < now),
    )
    .sort(
      (a, b) =>
        new Date(`${b.session_date}T${b.start_time}`).getTime() -
        new Date(`${a.session_date}T${a.start_time}`).getTime(),
    );

  const selectedDateMeetings = selectedDate
    ? getMeetingsForDate(selectedDate)
    : [];
  const selectedDateBlocks = selectedDate
    ? getBlocksForDate(selectedDate)
    : [];
  const selectedDateGcal = selectedDate
    ? getGcalEventsForDate(selectedDate)
    : [];
  const selectedDow = selectedDate ? selectedDate.getDay() : null;
  const selectedIsWeekend = selectedDow === 0 || selectedDow === 6;
  const selectedIsHoliday = selectedDate ? isHoliday(selectedDate) : false;
  const selectedMyOverride = selectedDate
    ? myOverrideForDate(selectedDate)
    : undefined;
  const selectedHasAnyOverride = selectedDate
    ? anyOverrideForDate(selectedDate)
    : false;

  const canRemoveBlock = (block: CoreConsultantBlockedTime) =>
    block.consultant_id === user?.id;

  // Gate: CS ou consultor. Outras roles caem fora do CORE pela rota raiz.
  if (!isAgendaUser) {
    return <Navigate to="/core" replace />;
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-16 w-72" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Skeleton className="h-96 rounded-xl lg:col-span-2" />
          <Skeleton className="h-96 rounded-xl" />
        </div>
      </div>
    );
  }

  const renderMeeting = (m: AgendaMeeting, showDate: boolean) => {
    const participantLabel =
      m.participant_name ?? m.leader_contact_name ?? "—";
    const attState = attendanceUiState(m);
    return (
      <div
        key={m.id}
        role="button"
        tabIndex={0}
        aria-label={`Ver detalhes da reunião de ${m.company_name ?? "empresa sem nome"}`}
        onClick={() => setDetailsTarget(m)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            setDetailsTarget(m);
          }
        }}
        className={cn(
          "rounded-lg border border-border bg-background/40 p-3 transition-colors hover:bg-muted/50",
          "cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          attState === "no_show" && "border-destructive/40 bg-destructive/[0.06]",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <div
              className={cn(
                "w-1 h-8 rounded-full shrink-0 mt-0.5",
                STATUS_BAR[m.status] ?? "bg-muted-foreground",
              )}
            />
            <div className="min-w-0">
              <p className="font-medium text-sm truncate">
                {m.company_name ?? "(sem empresa)"}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5 truncate">
                {participantLabel} ·{" "}
                {showDate &&
                  `${format(parseISO(m.session_date), "dd/MM")} • `}
                {m.start_time.slice(0, 5)}
                {m.end_time ? ` - ${m.end_time.slice(0, 5)}` : ""}
                {selectedConsultant === "all" &&
                  m.consultant_name &&
                  ` • ${m.consultant_name}`}
              </p>
            </div>
          </div>
          <div className="flex flex-col items-end gap-1 shrink-0">
            <MeetingTag>{KIND_LABELS[m.kind] ?? m.kind}</MeetingTag>
            {m.pilar ? (
              <MeetingTag>{PILAR_LABELS[m.pilar] ?? m.pilar}</MeetingTag>
            ) : null}
            {m.was_rescheduled ? (
              <MeetingTag tone="blue">Reagendada</MeetingTag>
            ) : null}
            {/* Rótulos curtos: numa coluna estreita o badge longo empurrava a
                empresa/participante para o truncate. O texto completo está no
                dialog de detalhes. */}
            {attState === "awaiting_transcript" ? (
              <MeetingTag>Aguardando transcrição</MeetingTag>
            ) : null}
            {attState === "transcript_late" ? (
              <MeetingTag tone="amber">Transcrição atrasada</MeetingTag>
            ) : null}
            {attState === "no_show" ? (
              <MeetingTag tone="red">Não compareceu</MeetingTag>
            ) : null}
          </div>
        </div>
        {/* Fica no card (e não no dialog de detalhes) de propósito: é um
            pedido de resposta, precisa estar visível sem exigir um clique.
            `stopPropagation` para responder não abrir o dialog junto. */}
        {attState === "ask" ? (
          <div
            className="mt-2 ml-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.stopPropagation()}
          >
            <p className="text-xs font-medium">
              O cliente compareceu à reunião?
            </p>
            <p className="text-[11px] text-muted-foreground">
              A transcrição ainda não foi encontrada.
            </p>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                className="h-auto px-2 py-0.5 text-xs"
                disabled={markAttendance.isPending}
                onClick={() =>
                  markAttendance.mutate({ meetingId: m.id, attended: true })
                }
              >
                Sim, compareceu
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-auto px-2 py-0.5 text-xs border-destructive/50 text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={markAttendance.isPending}
                onClick={() =>
                  markAttendance.mutate({ meetingId: m.id, attended: false })
                }
              >
                Não compareceu
              </Button>
            </div>
          </div>
        ) : null}
        {attState === "no_show" ? (
          <p className="mt-2 ml-3 text-xs font-medium text-destructive">
            Cliente não compareceu — reagende a entrevista com o{" "}
            {m.kind === "entrevista_lider" ? "líder" : "dono"}.
          </p>
        ) : null}
      </div>
    );
  };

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
        className="rounded-lg border border-dashed border-sky-500/30 bg-sky-500/[0.06] p-3"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-start gap-2 min-w-0">
            <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
            <div className="min-w-0">
              <p className="font-medium text-sm truncate">
                {event.summary}
              </p>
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
              className="h-auto shrink-0 p-1 text-sky-400 hover:text-sky-300"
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

  return (
    <div className="flex h-[calc(100vh-7rem)] flex-col space-y-4">
      <CorePageHeader
        className="shrink-0"
        eyebrow="Operação"
        eyebrowIcon={CalendarClock}
        title="Agenda"
        description="Reuniões do CORE de todos os clientes, com bloqueios e eventos do Google Agenda."
        actions={
          <>
            {isAgendaUser && !callerIsConnected ? (
              <Button
                variant="outline"
                size="sm"
                disabled={connectingGoogle}
                onClick={() => void connectGoogle()}
                className="gap-1.5"
              >
                {connectingGoogle ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <CalendarDays className="h-4 w-4" />
                )}
                Conectar Google Agenda
              </Button>
            ) : null}
            {!isCsReadOnlyScope ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setBlockDialogOpen(true)}
                className="gap-1.5 border-primary/40 text-primary hover:bg-primary/10 hover:text-primary"
              >
                <Lock className="h-4 w-4" />
                Bloquear horário
              </Button>
            ) : null}
          </>
        }
      />

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative min-w-0 max-w-md flex-1 basis-64">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar por empresa, participante, consultor, pilar..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
          />
        </div>

        {/* Escopo da agenda (admin + consultor): consultores vs CS */}
        {canSwitchScope ? (
          <Tabs
            value={agendaScope}
            onValueChange={(v) => {
              setAgendaScope(v as "consultant" | "cs");
              setSelectedConsultant("all");
              setSelectedDate(null);
            }}
            className="shrink-0"
          >
            <TabsList className="grid w-full max-w-xs grid-cols-2">
              <TabsTrigger value="consultant">Agenda Consultores</TabsTrigger>
              <TabsTrigger value="cs">Agenda CS</TabsTrigger>
            </TabsList>
          </Tabs>
        ) : null}
      </div>

      {/* Filtros de consultor */}
      {consultants.length > 0 ? (
        <div className="flex flex-wrap gap-2 shrink-0">
          {user?.id && !isAdmin ? (
            <button
              onClick={() => {
                setSelectedConsultant(user.id);
                setSelectedDate(null);
              }}
              className={cn(
                "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-bold transition-colors",
                selectedConsultant === user.id
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border text-muted-foreground hover:border-primary/50",
              )}
            >
              <Calendar className="w-4 h-4" />
              Meu calendário
            </button>
          ) : null}
          <button
            onClick={() => {
              setSelectedConsultant("all");
              setSelectedDate(null);
            }}
            className={cn(
              "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-medium transition-colors",
              selectedConsultant === "all"
                ? "border-primary bg-primary/10 text-primary"
                : "border-border text-muted-foreground hover:border-primary/50",
            )}
          >
            <Users className="w-4 h-4" />
            Todos
          </button>
          {consultants
            .filter((c) => c.id !== user?.id)
            .map((c) => {
              const initials = c.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase();
              return (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedConsultant(c.id);
                    setSelectedDate(null);
                  }}
                  className={cn(
                    "flex items-center gap-2 px-3.5 py-1.5 rounded-full border text-sm font-medium transition-colors",
                    selectedConsultant === c.id
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border text-muted-foreground hover:border-primary/50",
                  )}
                >
                  <Avatar className="w-6 h-6">
                    <AvatarImage src={c.avatar_url ?? undefined} />
                    <AvatarFallback className="text-[10px]">
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  {c.name}
                </button>
              );
            })}
        </div>
      ) : null}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Calendário */}
        <section className="flex min-h-0 flex-col rounded-xl border border-border bg-card lg:col-span-2">
          <div className="flex shrink-0 items-center gap-2 p-5 pb-3">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Mês anterior"
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <h2 className="flex-1 text-center text-base font-semibold capitalize">
              {format(currentMonth, "MMMM yyyy", { locale: ptBR })}
            </h2>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              aria-label="Próximo mês"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col px-5 pb-5">
            <div className="mb-1 grid shrink-0 grid-cols-7 gap-1">
              {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"].map((day) => (
                <div
                  key={day}
                  className="py-2 text-center text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground"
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
                const meetingsForDay = getMeetingsForDate(date);
                const blocksForDay = getBlocksForDate(date);
                const gcalForDay = getGcalEventsForDate(date);
                const hasExplicitBlock = blocksForDay.length > 0;
                const dow = date.getDay();
                const dateIsHoliday = isHoliday(date);
                const isWeekend = dow === 0 || dow === 6;
                const hasOverrideForCurrentView =
                  dateIsHoliday &&
                  selectedConsultant !== "all" &&
                  monthOverrides.some(
                    (o) =>
                      o.consultant_id === selectedConsultant &&
                      o.override_date === format(date, "yyyy-MM-dd"),
                  );
                const holidayBlocksView =
                  dateIsHoliday && !hasOverrideForCurrentView;
                const isUnbookable =
                  hasExplicitBlock || isWeekend || holidayBlocksView;
                const isCurrentMonth = isSameMonth(date, currentMonth);
                const isSelected =
                  selectedDate && isSameDay(date, selectedDate);
                const today = isToday(date);
                const blockTooltip = hasExplicitBlock
                  ? "Há bloqueio neste dia"
                  : isWeekend
                    ? "Cliente não agenda no fim de semana"
                    : "Cliente não agenda em feriado";

                return (
                  <button
                    key={i}
                    onClick={() => setSelectedDate(date)}
                    title={isUnbookable ? blockTooltip : undefined}
                    className={cn(
                      "relative flex flex-col items-center justify-center rounded-lg p-1 text-sm tabular-nums transition-colors",
                      !isCurrentMonth && "text-muted-foreground/50",
                      isSelected
                        ? "bg-primary text-primary-foreground"
                        : isUnbookable
                          ? "bg-muted/40 hover:bg-muted"
                          : "hover:bg-accent",
                      today && !isSelected && "ring-2 ring-primary",
                    )}
                  >
                    {isUnbookable ? (
                      <Lock
                        className={cn(
                          "absolute top-1 right-1 h-3 w-3",
                          isSelected
                            ? "text-primary-foreground"
                            : "text-muted-foreground",
                          !hasExplicitBlock && "opacity-60",
                        )}
                      />
                    ) : null}
                    <span className="block">{format(date, "d")}</span>
                    {meetingsForDay.length > 0 ? (
                      <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex gap-0.5">
                        {meetingsForDay.slice(0, 3).map((_, idx) => (
                          <div
                            key={idx}
                            className={cn(
                              "w-1.5 h-1.5 rounded-full",
                              isSelected
                                ? "bg-primary-foreground"
                                : "bg-primary",
                            )}
                          />
                        ))}
                      </div>
                    ) : null}
                    {gcalForDay.length > 0 ? (
                      <div
                        title={`${gcalForDay.length} evento(s) do Google Agenda`}
                        className={cn(
                          "absolute top-1 left-1 w-1.5 h-1.5 rounded-full",
                          isSelected ? "bg-primary-foreground" : "bg-sky-500",
                        )}
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Sidebar: dia selecionado ou próximas */}
        <section className="flex min-h-0 flex-col rounded-xl border border-border bg-card">
          <div className="shrink-0 p-5 pb-4">
            {selectedDate ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-base font-semibold capitalize">
                    {format(selectedDate, "dd 'de' MMMM", { locale: ptBR })}
                  </h2>
                  <div className="flex items-center gap-1">
                    {!isCsReadOnlyScope ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-xs gap-1 text-primary"
                        onClick={() => setBlockDialogOpen(true)}
                      >
                        <Lock className="h-3 w-3" />
                        Bloquear
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-xs"
                      onClick={() => setSelectedDate(null)}
                    >
                      Ver próximas
                    </Button>
                  </div>
                </div>
                <p className="mt-0.5 text-xs capitalize text-muted-foreground">
                  {format(selectedDate, "EEEE", { locale: ptBR })}
                </p>
              </>
            ) : (
              <>
                <h2 className="flex items-center gap-2 text-base font-semibold">
                  <Calendar className="h-4 w-4 shrink-0 text-primary" />
                  Próximas reuniões
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {upcoming.length} reuniões agendadas
                  {needsReschedule.length > 0
                    ? ` · ${needsReschedule.length} aguardando reagendamento`
                    : ""}
                </p>
              </>
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
            {(() => {
              if (!selectedDate) {
                if (upcoming.length === 0 && needsReschedule.length === 0) {
                  return (
                    <CoreEmptyState icon={Calendar} title="Nenhuma reunião agendada">
                      As próximas reuniões dos clientes aparecem aqui.
                    </CoreEmptyState>
                  );
                }
                return (
                  <div className="space-y-5">
                    {needsReschedule.length > 0 ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-300">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Aguardando reagendamento · {needsReschedule.length}
                        </div>
                        <div className="space-y-3">
                          {needsReschedule
                            .slice(0, 10)
                            .map((m) => renderMeeting(m, true))}
                        </div>
                      </div>
                    ) : null}
                    {upcoming.length > 0 ? (
                      <div className="space-y-3">
                        {needsReschedule.length > 0 ? (
                          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                            <Calendar className="h-3.5 w-3.5" />
                            Próximas · {upcoming.length}
                          </div>
                        ) : null}
                        <div className="space-y-3">
                          {upcoming
                            .slice(0, 10)
                            .map((m) => renderMeeting(m, true))}
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              }

              const clienteCount = selectedDateMeetings.length;
              const blocksCount = selectedDateBlocks.length;
              const defaultTab =
                clienteCount === 0 && blocksCount > 0
                  ? "bloqueios"
                  : "cliente";
              const badgeCn = (active: boolean) =>
                cn(
                  "inline-flex items-center justify-center min-w-[1.25rem] h-5 px-1.5 rounded-full text-[10px] font-semibold",
                  active
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground",
                );

              const showStructuralBanner =
                selectedIsWeekend || selectedIsHoliday;
              // No escopo CS (consultor read-only) o override de feriado é do
              // CS — o consultor só visualiza, não libera.
              const canToggleOverride = selectedIsHoliday && !isCsReadOnlyScope;
              const overrideBusy =
                createOverride.isPending || deleteOverride.isPending;

              return (
                <Tabs
                  key={format(selectedDate, "yyyy-MM-dd")}
                  defaultValue={defaultTab}
                  className="flex flex-col h-full"
                >
                  {showStructuralBanner ? (
                    <div
                      className={cn(
                        "mb-3 flex shrink-0 items-start gap-2 rounded-lg border p-3 text-sm",
                        selectedMyOverride
                          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                          : "border-border bg-muted/40 text-muted-foreground",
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
                            ? "Clientes podem agendar com você neste dia."
                            : selectedIsWeekend
                              ? "Clientes não agendam no fim de semana."
                              : selectedHasAnyOverride
                                ? "Outro consultor liberou este feriado."
                                : "Clientes não agendam em feriado."}
                        </p>
                        {canToggleOverride ? (
                          <div className="mt-2">
                            {selectedMyOverride ? (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={overrideBusy}
                                onClick={() =>
                                  deleteOverride.mutate(selectedMyOverride.id)
                                }
                                className="h-7 text-xs gap-1.5"
                              >
                                <Lock className="h-3 w-3" />
                                Voltar a bloquear
                              </Button>
                            ) : (
                              <Button
                                variant="outline"
                                size="sm"
                                disabled={overrideBusy}
                                onClick={() =>
                                  createOverride.mutate(
                                    format(selectedDate, "yyyy-MM-dd"),
                                  )
                                }
                                className="h-7 text-xs gap-1.5"
                              >
                                <Sparkles className="h-3 w-3" />
                                Desbloquear
                              </Button>
                            )}
                          </div>
                        ) : null}
                      </div>
                    </div>
                  ) : null}

                  <TabsList className="grid w-full shrink-0 grid-cols-2">
                    <TabsTrigger value="cliente" className="gap-2">
                      Reuniões
                      <span className={badgeCn(clienteCount > 0)}>
                        {clienteCount}
                      </span>
                    </TabsTrigger>
                    <TabsTrigger value="bloqueios" className="gap-2">
                      Bloqueios
                      <span className={badgeCn(blocksCount > 0)}>
                        {blocksCount}
                      </span>
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent
                    value="cliente"
                    className="mt-3 flex-1 overflow-y-auto"
                  >
                    <div className="space-y-4">
                      {clienteCount === 0 ? (
                        <CoreEmptyState
                          icon={Calendar}
                          title="Nenhuma reunião neste dia"
                          className="py-8"
                        />
                      ) : (
                        <div className="space-y-3">
                          {selectedDateMeetings.map((m) =>
                            renderMeeting(m, false),
                          )}
                        </div>
                      )}

                      {selectedDateGcal.length > 0 ? (
                        <div className="space-y-2">
                          <div className="flex items-center gap-2 pt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-400">
                            <CalendarDays className="h-3.5 w-3.5" />
                            Google Agenda · {selectedDateGcal.length}
                          </div>
                          <div className="space-y-3">
                            {selectedDateGcal.map(renderGcalEvent)}
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </TabsContent>

                  <TabsContent
                    value="bloqueios"
                    className="mt-3 flex-1 overflow-y-auto"
                  >
                    {blocksCount === 0 ? (
                      <CoreEmptyState
                        icon={Lock}
                        title="Nenhum bloqueio neste dia"
                        className="py-8"
                      />
                    ) : (
                      <div className="space-y-3">
                        {selectedDateBlocks.map((block) => {
                          const consultantLabel =
                            block.consultant_id === user?.id
                              ? "Você"
                              : consultantNameById.get(block.consultant_id) ||
                                "Consultor";
                          return (
                            <div
                              key={block.id}
                              className="rounded-lg border border-dashed border-border bg-muted/40 p-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2">
                                  <Lock className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                                  <div>
                                    <p className="font-medium text-sm">
                                      {block.start_time.slice(0, 5)} –{" "}
                                      {block.end_time.slice(0, 5)}
                                    </p>
                                    <p className="text-xs text-muted-foreground mt-1">
                                      {selectedConsultant === "all" &&
                                        consultantLabel}
                                      {block.reason ? ` • ${block.reason}` : ""}
                                    </p>
                                  </div>
                                </div>
                                {canRemoveBlock(block) ? (
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="h-auto p-1 text-muted-foreground hover:text-destructive"
                                    disabled={deleteBlock.isPending}
                                    onClick={() => deleteBlock.mutate(block.id)}
                                    title="Remover bloqueio"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </TabsContent>
                </Tabs>
              );
            })()}
          </div>
        </section>
      </div>

      <CoreBlockTimeDialog
        open={blockDialogOpen}
        onOpenChange={setBlockDialogOpen}
        defaultDate={selectedDate}
      />

      {/* Detalhes — informação completa do card + ações */}
      <CoreMeetingDetailsDialog
        open={!!detailsTarget}
        onOpenChange={(open) => !open && setDetailsTarget(null)}
        meeting={detailsTarget}
        onReschedule={(meetingId) => setRescheduleTarget(meetingId)}
        onTransfer={(m) => setTransferTarget(m)}
        onDelete={(m) => setDeleteTarget(m)}
      />

      {/* Transferir — troca o host mantendo data/horário e link do Meet */}
      <CoreTransferMeetingDialog
        open={!!transferTarget}
        onOpenChange={(open) => !open && setTransferTarget(null)}
        meeting={transferTarget}
      />

      {/* Excluir — apaga a reunião e cancela o evento no Google Agenda.
          AlertDialog (e não um confirm no botão) porque é irreversível: a
          reunião some da agenda, inclusive de "Aguardando reagendamento". */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta reunião?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>
                  {deleteTarget?.company_name ?? "(sem empresa)"} ·{" "}
                  {deleteTarget
                    ? format(
                        parseISO(deleteTarget.session_date),
                        "dd/MM/yyyy",
                      )
                    : ""}{" "}
                  às {deleteTarget?.start_time.slice(0, 5)}
                </p>
                <p>
                  O evento é cancelado no Google Agenda — os participantes
                  recebem o aviso — e a reunião é apagada da agenda do CORE.
                  Não dá para desfazer. Se a ideia é só remarcar, use{" "}
                  <strong>Reagendar</strong>.
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMeeting.isPending}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteMeeting.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                // O AlertDialogAction fecha o dialog sozinho no clique; aqui a
                // gente segura para fechar só quando a exclusão terminar — e,
                // se falhar, o dialog continua aberto com o erro no toast.
                e.preventDefault();
                if (!deleteTarget) return;
                deleteMeeting.mutate(deleteTarget.id, {
                  onSuccess: () => {
                    setDeleteTarget(null);
                    setDetailsTarget(null);
                  },
                });
              }}
            >
              {deleteMeeting.isPending ? "Excluindo..." : "Excluir reunião"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Reagendar — navega para tela dedicada */}
      <AlertDialog
        open={!!rescheduleTarget}
        onOpenChange={(open) => !open && setRescheduleTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reagendar reunião?</AlertDialogTitle>
            <AlertDialogDescription>
              Você vai escolher um novo horário no pool do CS. A reunião
              atual será cancelada quando o novo evento for criado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (rescheduleTarget) {
                  navigate(`/core/agenda/reagendar/${rescheduleTarget}`);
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
