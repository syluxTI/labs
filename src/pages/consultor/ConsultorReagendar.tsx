import { useState, useMemo } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  Clock,
  User,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import {
  format,
  addMonths,
  subMonths,
  isSameDay,
  isSameMonth,
  startOfMonth,
  endOfMonth,
  eachDayOfInterval,
  getDay,
  isBefore,
  startOfDay,
} from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import {
  useAggregatedAvailability,
  type AggregatedTimeSlot,
} from "@/hooks/useAggregatedAvailability";

const sessionTypeLabels: Record<string, string> = {
  devolutiva: "Devolutiva",
  followup: "Follow-up",
  consultoria: "Consultoria",
  onboarding: "Onboarding",
};

type Step = "datetime" | "confirmation";

export default function ConsultorReagendar() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { sessionId } = useParams<{ sessionId: string }>();

  const [step, setStep] = useState<Step>("datetime");
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AggregatedTimeSlot | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [isScheduling, setIsScheduling] = useState(false);

  // Fetch original session details
  const { data: session, isLoading: loadingSession } = useQuery({
    queryKey: ["cs-reschedule-session", sessionId],
    queryFn: async () => {
      if (!sessionId) return null;
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select(
          `*, company:companies(id, name, trading_name), consultant:profiles!consulting_sessions_consultant_id_fkey(id, full_name, email, avatar_url)`
        )
        .eq("id", sessionId)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!sessionId,
  });

  const consultantId = session?.consultant_id;
  const companyId = session?.company_id;

  const { aggregatedDates, minDate, isLoading: loadingDates } = useAggregatedAvailability(
    null,
    { consultantId: consultantId || undefined, skipBuffer: true }
  );

  const isDateAvailable = (date: Date) =>
    aggregatedDates.some((d) => isSameDay(d.date, date));

  const selectedDateData = useMemo(
    () => aggregatedDates.find((d) => selectedDate && isSameDay(d.date, selectedDate)),
    [aggregatedDates, selectedDate]
  );

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    const startPadding = getDay(monthStart);
    return { days, startPadding };
  }, [currentMonth]);

  const handleSelectDate = (date: Date) => {
    const dateData = aggregatedDates.find((d) => isSameDay(d.date, date));
    if (dateData) {
      setSelectedDate(date);
      setSelectedSlot(null);
    }
  };

  const handleConfirmSchedule = async () => {
    if (!selectedDate || !selectedSlot || !consultantId || !session) return;

    setIsScheduling(true);
    try {
      const body: Record<string, unknown> = {
        session_date: format(selectedDate, "yyyy-MM-dd"),
        start_time: selectedSlot.time,
        end_time: selectedSlot.endTime,
        session_type: session.session_type,
        consultant_id: consultantId,
        kr_number: session.kr_number,
        cancel_session_id: session.id,
        company_id: companyId,
      };

      const response = await supabase.functions.invoke("assign-consultant", { body });
      if (response.error) throw response.error;

      queryClient.invalidateQueries({ queryKey: ["cs-agenda-sessions"] });
      queryClient.invalidateQueries({ queryKey: ["cs-reschedule-session"] });

      setStep("confirmation");

      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
        colors: ["#22c55e", "#10b981"],
      });
    } catch (error: any) {
      let message = "Erro ao reagendar reunião. Tente novamente.";
      try {
        if (error?.context?.json) {
          const body = await error.context.json();
          if (body?.error) message = body.error;
        } else if (error?.message && error.message !== "Edge Function returned a non-2xx status code") {
          message = error.message;
        }
      } catch {
        // fallback
      }
      toast.error(message);
    } finally {
      setIsScheduling(false);
    }
  };

  if (loadingSession) {
    return (
      <div className="space-y-6 p-6">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  if (!session) {
    return (
      <div className="p-6 text-center py-20">
        <p className="text-muted-foreground">Sessão não encontrada.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate("../agenda")}>
          Voltar à Agenda
        </Button>
      </div>
    );
  }

  const companyName = session.company?.trading_name || session.company?.name || "Empresa";
  const consultantName = session.consultant?.full_name || "Consultor";
  const isFinalMeeting = session.session_type === "followup" && session.kr_number === 6;

  return (
    <div className="space-y-6">
      <AnimatePresence mode="wait">
        {step === "datetime" && (
          <motion.div
            key="datetime"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="flex items-center justify-center min-h-[70vh]"
          >
            <Card className="w-full max-w-[1060px] shadow-sm border overflow-hidden rounded-xl">
              <div className="flex flex-col lg:flex-row">
                {/* Left sidebar */}
                <div className="lg:w-[260px] p-6 border-b lg:border-b-0 lg:border-r border-border shrink-0">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1 -ml-3 mb-5 text-muted-foreground hover:text-foreground"
                    onClick={() => navigate("../agenda")}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Voltar
                  </Button>

                  <div className="mb-6">
                    <p className="text-sm text-muted-foreground mb-0.5">{companyName}</p>
                    <h2 className="text-xl font-bold text-foreground leading-tight">
                      Reagendar Reunião
                    </h2>
                    <Badge variant="outline" className="mt-2">
                      {sessionTypeLabels[session.session_type] || session.session_type}
                      {session.kr_number && !isFinalMeeting && ` — KR ${session.kr_number}`}
                      {isFinalMeeting && " — Final"}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-2.5 mb-4 text-sm">
                    <User className="w-4 h-4 shrink-0 text-primary" />
                    <span>{consultantName}</span>
                  </div>

                  <div className="space-y-3 text-sm text-muted-foreground">
                    <div className="flex items-center gap-2.5">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>1 hora</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Video className="w-4 h-4 shrink-0" />
                      <span>Google Meet</span>
                    </div>
                  </div>
                </div>

                {/* Center — Calendar */}
                <div className="flex-1 p-5 lg:p-6 border-b lg:border-b-0 min-w-0">
                  {loadingDates ? (
                    <Skeleton className="h-80" />
                  ) : (
                    <>
                      <div className="flex items-center justify-between mb-6">
                        <h3 className="text-base font-semibold text-foreground">
                          <span className="capitalize">
                            {format(currentMonth, "MMMM", { locale: ptBR })}
                          </span>{" "}
                          <span className="text-muted-foreground font-normal">
                            {format(currentMonth, "yyyy")}
                          </span>
                        </h3>
                        <div className="flex items-center gap-0.5">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
                            onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                            disabled={isSameMonth(currentMonth, minDate || new Date())}
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
                            onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
                          >
                            <ChevronRight className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-7 mb-1">
                        {["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"].map((day) => (
                          <div
                            key={day}
                            className="text-center text-xs font-medium tracking-wider text-muted-foreground py-2 select-none"
                          >
                            {day}
                          </div>
                        ))}
                      </div>

                      <div className="grid grid-cols-7">
                        {Array.from({ length: calendarDays.startPadding }).map((_, i) => (
                          <div key={`pad-${i}`} className="h-12" />
                        ))}
                        {calendarDays.days.map((day, i) => {
                          const isAvailable = isDateAvailable(day);
                          const isSelected = selectedDate && isSameDay(day, selectedDate);
                          const isToday = isSameDay(day, new Date());
                          const isPast = isBefore(day, startOfDay(new Date()));

                          return (
                            <div key={i} className="flex items-center justify-center h-12">
                              <button
                                onClick={() => isAvailable && !isPast && handleSelectDate(day)}
                                disabled={!isAvailable || isPast}
                                className={cn(
                                  "relative w-10 h-10 rounded-lg text-sm transition-all flex items-center justify-center font-medium",
                                  (!isAvailable || isPast) &&
                                    "text-muted-foreground/40 cursor-default",
                                  isAvailable &&
                                    !isPast &&
                                    !isSelected &&
                                    "text-foreground cursor-pointer hover:bg-accent",
                                  isAvailable &&
                                    !isPast &&
                                    !isSelected &&
                                    !isToday &&
                                    "bg-accent/60",
                                  isSelected &&
                                    "bg-primary text-primary-foreground font-bold shadow-sm ring-2 ring-primary/30"
                                )}
                              >
                                {format(day, "d")}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>

                {/* Right — Time slots */}
                {selectedDate && (
                  <div className="lg:w-[220px] shrink-0 border-l border-border">
                    <div className="p-5 h-full">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="text-sm font-semibold text-foreground">
                          <span className="capitalize">
                            {format(selectedDate, "EEE", { locale: ptBR })}
                          </span>{" "}
                          <span className="text-muted-foreground font-normal">
                            {format(selectedDate, "d")}
                          </span>
                        </h3>
                      </div>

                      <div className="space-y-2 max-h-[360px] overflow-y-auto">
                        {selectedDateData ? (
                          selectedDateData.slots.map((slot, i) => (
                            <button
                              key={i}
                              onClick={() => setSelectedSlot(slot)}
                              disabled={!slot.available}
                              className={cn(
                                "w-full py-2.5 rounded-lg text-sm font-medium border transition-all text-center",
                                !slot.available &&
                                  "opacity-30 cursor-not-allowed border-border text-muted-foreground",
                                slot.available &&
                                  selectedSlot?.time !== slot.time &&
                                  "border-border text-foreground hover:border-primary hover:text-primary cursor-pointer bg-card",
                                selectedSlot?.time === slot.time &&
                                  "bg-primary text-primary-foreground border-primary shadow-sm"
                              )}
                            >
                              {slot.time}
                            </button>
                          ))
                        ) : (
                          <p className="text-xs text-muted-foreground text-center py-4">
                            Sem horários disponíveis
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Confirm bar */}
              <AnimatePresence>
                {selectedDate && selectedSlot && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="border-t border-border overflow-hidden"
                  >
                    <div className="px-6 py-4 flex items-center justify-between flex-wrap gap-4 bg-accent/30">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                          <CheckCircle2 className="w-4 h-4 text-primary" />
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Reagendamento selecionado</p>
                          <p className="text-sm font-semibold text-foreground capitalize">
                            {format(selectedDate, "EEEE, dd 'de' MMMM", { locale: ptBR })} às{" "}
                            {selectedSlot.time}
                          </p>
                        </div>
                      </div>
                      <Button
                        onClick={handleConfirmSchedule}
                        disabled={isScheduling}
                        className="gap-2"
                      >
                        {isScheduling ? "Reagendando..." : "Confirmar Reagendamento"}
                        <ArrowRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </Card>
          </motion.div>
        )}

        {/* Confirmation */}
        {step === "confirmation" && (
          <motion.div
            key="confirmation"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center min-h-[60vh] text-center"
          >
            <motion.div
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              transition={{ type: "spring", stiffness: 200 }}
              className="w-24 h-24 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex items-center justify-center mb-6 shadow-lg"
            >
              <CheckCircle2 className="w-14 h-14 text-white" />
            </motion.div>

            <h1 className="text-3xl font-bold mb-3 text-emerald-500">Reunião Reagendada!</h1>
            <p className="text-muted-foreground mb-2 max-w-md">
              A reunião de {companyName} foi reagendada com sucesso.
            </p>

            <Badge className="mb-8 bg-amber-500/20 text-amber-600 border-amber-500/30">
              <Clock className="w-3 h-3 mr-1" />
              Aguardando reunião
            </Badge>

            <Card className="max-w-md w-full mb-8 border-primary/20">
              <CardContent className="py-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-3">
                    <User className="w-5 h-5 text-primary" />
                    <div className="text-left">
                      <p className="text-xs text-muted-foreground">Consultor</p>
                      <p className="font-medium">{consultantName}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Calendar className="w-5 h-5 text-primary" />
                    <div className="text-left">
                      <p className="text-xs text-muted-foreground">Data</p>
                      <p className="font-medium">
                        {selectedDate &&
                          format(selectedDate, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-primary" />
                    <div className="text-left">
                      <p className="text-xs text-muted-foreground">Horário</p>
                      <p className="font-medium">
                        {selectedSlot?.time} - {selectedSlot?.endTime}
                      </p>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Button
              variant="outline"
              onClick={() => navigate("../agenda")}
              className="gap-2"
            >
              Voltar à Agenda
              <ArrowRight className="w-4 h-4" />
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
