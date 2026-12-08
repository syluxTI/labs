import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { 
  Trophy, 
  Sparkles, 
  Calendar, 
  Clock, 
  User,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  PartyPopper,
  Video
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import { format, addMonths, subMonths, isSameDay, isSameMonth, startOfMonth, endOfMonth, eachDayOfInterval, getDay, isBefore, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { captureError } from "@/lib/sentry";
import { supabase } from "@/integrations/supabase/client";
import { type Consultant } from "@/hooks/useConsulting";
import { useAggregatedAvailability, type AggregatedTimeSlot } from "@/hooks/useAggregatedAvailability";
import { useUserDiagnosticSession } from "@/hooks/useDiagnosticFlow";
import { useAuthContext } from "@/contexts/AuthContext";

type Step = 'celebration' | 'datetime' | 'confirmation';

export default function AgendarDevolutiva() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  // Vem do botão "Reagendar" do cronograma (MeetingsOverview).
  const isReschedule = searchParams.get('reschedule') === 'true';
  const { profile, company } = useAuthContext();
  const { session: diagnosticSession } = useUserDiagnosticSession();

  const [step, setStep] = useState<Step>(isReschedule ? 'datetime' : 'celebration');
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AggregatedTimeSlot | null>(null);
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [assignedConsultant, setAssignedConsultant] = useState<Consultant | null>(null);
  const [isScheduling, setIsScheduling] = useState(false);

  // Verificar se já existe sessão agendada
  const { data: existingSession, isLoading: loadingExistingSession } = useQuery({
    queryKey: ['existing-devolutiva', company?.id],
    queryFn: async () => {
      if (!company?.id) return null;

      const { data } = await supabase
        .from('consulting_sessions')
        .select(`*, consultant:profiles!consulting_sessions_consultant_id_fkey(id, full_name, email, avatar_url)`)
        .eq('company_id', company.id)
        .eq('session_type', 'devolutiva')
        .in('status', ['scheduled', 'confirmed'])
        // limit(1): com duas devolutivas ativas (legado do reagendamento que
        // duplicava) o maybeSingle sozinho dava erro e a tela achava que não havia sessão.
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      return data;
    },
    enabled: !!company?.id,
  });

  // No reagendamento a sessão (e o relatório de IA dela) continua com o mesmo
  // consultor — o calendário mostra só a agenda dele.
  const rescheduleConsultantId = isReschedule ? existingSession?.consultant_id : undefined;
  const { aggregatedDates, minDate, isLoading: loadingAvailability } = useAggregatedAvailability(
    diagnosticSession?.completed_at ? new Date(diagnosticSession.completed_at) : new Date(),
    rescheduleConsultantId ? { consultantId: rescheduleConsultantId } : undefined,
  );
  // Sem esperar a sessão, o reagendamento piscaria a agenda de todos os consultores.
  const loadingDates = loadingAvailability || (isReschedule && loadingExistingSession);

  // Se já tem sessão agendada, mostrar tela de aguardando — exceto quando o
  // cliente veio justamente reagendar essa sessão.
  useEffect(() => {
    if (existingSession && step !== 'confirmation' && !isReschedule) {
      setStep('confirmation');
      if (existingSession.session_date) {
        setSelectedDate(new Date(existingSession.session_date + 'T00:00:00'));
      }
      if (existingSession.start_time && existingSession.end_time) {
        setSelectedSlot({
          time: existingSession.start_time.slice(0, 5),
          endTime: existingSession.end_time.slice(0, 5),
          available: true,
          consultantIds: [existingSession.consultant_id],
        });
      }
      if (existingSession.consultant) {
        setAssignedConsultant(existingSession.consultant);
      }
    }
  }, [existingSession, step, isReschedule]);

  // Confetti na celebração
  useEffect(() => {
    if (step === 'celebration') {
      const duration = 5000;
      const animationEnd = Date.now() + duration;
      const colors = ["#22c55e", "#10b981", "#14b8a6", "#06b6d4", "#f97316", "#fbbf24"];

      confetti({
        particleCount: 150,
        spread: 120,
        origin: { y: 0.5, x: 0.5 },
        colors,
        scalar: 1.3,
      });

      const interval = setInterval(() => {
        if (Date.now() > animationEnd) {
          clearInterval(interval);
          return;
        }
        confetti({
          particleCount: 40,
          spread: 100,
          origin: { x: Math.random(), y: Math.random() * 0.5 },
          colors,
        });
      }, 300);

      return () => clearInterval(interval);
    }
  }, [step]);

  // Quando o cliente demora para agendar e minDate (= Insight 360° + 15 dias)
  // já passou, abrimos o calendário no mês corrente em vez de um mês passado
  // vazio — caso contrário a tela aparece "tudo bloqueado" até clicar
  // "próximo" várias vezes.
  const minDateStr = minDate ? format(minDate, 'yyyy-MM-dd') : null;
  const effectiveMinMonth = useMemo(() => {
    if (!minDate) return startOfMonth(new Date());
    const today = startOfDay(new Date());
    return startOfMonth(isBefore(minDate, today) ? today : minDate);
  }, [minDateStr]);
  useEffect(() => {
    setCurrentMonth(prev => {
      if (format(prev, 'yyyy-MM') !== format(effectiveMinMonth, 'yyyy-MM')) {
        return effectiveMinMonth;
      }
      return prev;
    });
  }, [effectiveMinMonth]);

  const selectedDateData = useMemo(() => 
    aggregatedDates.find(d => selectedDate && isSameDay(d.date, selectedDate)),
    [aggregatedDates, selectedDate]
  );

  // Dias do calendário — mês atual + início do próximo mês (estilo Cal.com contínuo)
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
    const startPadding = getDay(monthStart); // 0=Dom

    return { days, startPadding };
  }, [currentMonth]);

  const handleSelectDate = (date: Date) => {
    const dateData = aggregatedDates.find(d => isSameDay(d.date, date));
    if (dateData) {
      setSelectedDate(date);
      setSelectedSlot(null);
    }
  };

  const handleConfirmSchedule = async () => {
    if (!selectedDate || !selectedSlot) return;

    setIsScheduling(true);
    try {
      const { data: { session: authSession } } = await supabase.auth.getSession();
      
      const body: Record<string, unknown> = {
        session_date: format(selectedDate, 'yyyy-MM-dd'),
        start_time: selectedSlot.time,
        end_time: selectedSlot.endTime,
        session_type: 'devolutiva',
      };
      // Reagendamento move a sessão existente (mesma row, mesmo relatório) em
      // vez de criar uma segunda devolutiva.
      if (isReschedule && existingSession?.id) {
        body.cancel_session_id = existingSession.id;
      }

      const response = await supabase.functions.invoke('assign-consultant', { body });

      if (response.error) {
        // Preserve the original error (which may have context with the response body)
        throw response.error;
      }

      const { session, consultant } = response.data;
      setAssignedConsultant(consultant || null);
      setStep('confirmation');

      if (isReschedule) {
        queryClient.invalidateQueries({ queryKey: ['existing-devolutiva'] });
        queryClient.invalidateQueries({ queryKey: ['company-sessions'] });
        queryClient.invalidateQueries({ queryKey: ['rescheduled-session-keys'] });
        queryClient.invalidateQueries({ queryKey: ['devolutiva-status'] });
      }
      
      // Confetti de confirmação
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 },
        colors: ["#22c55e", "#10b981"],
      });

      // O assign-consultant já cria o evento no Google Calendar (server-side) e
      // devolve a sessão com meeting_url preenchido. NÃO chamar
      // create-calendar-event de novo aqui — era isso que gerava um segundo
      // convite duplicado (com outro link do Meet) para cada devolutiva.
      if (session?.meeting_url) {
        toast.success('Link do Google Meet criado com sucesso!');
      }
    } catch (error: any) {
      // Triage edge-function failures into user-flow vs real bug:
      // - 4xx (capacity full, slot conflict, missing input) = expected UX state
      //   → toast the server-supplied error message, do NOT report to Sentry
      // - 5xx / network / unknown = real bug → captureError with status + body
      //   so Sentry actually shows what failed (instead of the opaque
      //   "non-2xx status code" we were getting).
      const ctx: Response | undefined = error?.context instanceof Response ? error.context : undefined;
      const status = ctx?.status;
      let body: unknown = undefined;
      if (ctx) {
        try {
          body = await ctx.clone().json();
        } catch {
          try { body = await ctx.clone().text(); } catch { /* ignore */ }
        }
      }
      const serverMessage = (body && typeof body === 'object' && body !== null && 'error' in body)
        ? String((body as { error: unknown }).error ?? '')
        : '';

      const isUserFacing = typeof status === 'number' && status >= 400 && status < 500;
      if (!isUserFacing) {
        captureError(error, {
          source: 'AgendarDevolutiva',
          operation: 'createSession',
          extra: { status, body },
        });
      }

      const message = serverMessage
        || (error?.message && error.message !== 'Edge Function returned a non-2xx status code'
          ? error.message
          : 'Erro ao agendar sessão. Tente novamente.');
      toast.error(message);
    } finally {
      setIsScheduling(false);
    }
  };

  const isDateAvailable = (date: Date) => 
    aggregatedDates.some(d => isSameDay(d.date, date));

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <AnimatePresence mode="wait">
          {/* Step 1: Celebração */}
          {step === 'celebration' && (
            <motion.div
              key="celebration"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="flex flex-col items-center justify-center min-h-[70vh] text-center"
            >
              {/* Badge */}
              <motion.div
                initial={{ scale: 0, rotate: -180 }}
                animate={{ scale: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 150, delay: 0.2, damping: 15 }}
                className="relative mb-8"
              >
                <div className="absolute inset-0 rounded-full bg-gradient-to-br from-emerald-500/50 to-teal-500/50 blur-2xl scale-150" />
                <div className="relative w-36 h-36 rounded-full bg-gradient-to-br from-emerald-400 via-emerald-500 to-teal-600 flex items-center justify-center shadow-2xl">
                  <Trophy className="w-20 h-20 text-white drop-shadow-lg" />
                </div>
                <motion.div
                  animate={{ y: [-5, 5, -5], rotate: [0, 10, 0] }}
                  transition={{ repeat: Infinity, duration: 2 }}
                  className="absolute -top-3 -right-3"
                >
                  <Sparkles className="w-10 h-10 text-amber-400" />
                </motion.div>
                <motion.div
                  animate={{ y: [5, -5, 5], rotate: [0, -10, 0] }}
                  transition={{ repeat: Infinity, duration: 2.5 }}
                  className="absolute -bottom-3 -left-3"
                >
                  <PartyPopper className="w-8 h-8 text-primary" />
                </motion.div>
              </motion.div>

              <motion.h1
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.4 }}
                className="text-3xl md:text-4xl font-bold mb-4"
              >
                Recebemos suas respostas!
              </motion.h1>

              {diagnosticSession?.status === 'completed' ? (
                <>
                  <motion.p
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                    className="text-lg text-muted-foreground mb-3 max-w-md"
                  >
                    Sua análise estratégica foi <strong className="text-foreground">concluída</strong>!
                  </motion.p>

                  <motion.p
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.6 }}
                    className="text-muted-foreground max-w-md"
                  >
                    Agora você pode agendar sua reunião de devolutiva com nosso time de consultoria.
                  </motion.p>

                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.9 }}
                    className="mt-10 flex gap-3"
                  >
                    <Button
                      size="lg"
                      onClick={() => setStep('datetime')}
                      className="gap-2"
                    >
                      <Calendar className="w-4 h-4" />
                      Agendar Devolutiva
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </motion.div>
                </>
              ) : (
                <>
                  <motion.p
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.5 }}
                    className="text-lg text-muted-foreground mb-3 max-w-md"
                  >
                    Elas estão em fase de <strong className="text-foreground">análise estratégica</strong>.
                  </motion.p>

                  <motion.p
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.6 }}
                    className="text-muted-foreground max-w-md"
                  >
                    Em breve você poderá agendar sua reunião de devolutiva diretamente por aqui.
                  </motion.p>

                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.9 }}
                    className="mt-10"
                  >
                    <Button
                      variant="outline"
                      size="lg"
                      onClick={() => navigate("/")}
                      className="gap-2"
                    >
                      Voltar ao Dashboard
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </motion.div>
                </>
              )}
            </motion.div>
          )}

          {/* Step 2: Escolher Data/Hora — Cal.com faithful */}
          {step === 'datetime' && (
            <motion.div
              key="datetime"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex items-center justify-center min-h-[70vh]"
            >
              <Card className="w-full max-w-[1060px] shadow-sm border overflow-hidden rounded-xl">
                <div className="flex flex-col lg:flex-row">
                  
                  {/* Left sidebar — info */}
                  <div className="lg:w-[260px] p-6 border-b lg:border-b-0 lg:border-r border-border shrink-0">
                    <Button variant="ghost" size="sm" className="gap-1 -ml-3 mb-5 text-muted-foreground hover:text-foreground" onClick={() => (isReschedule ? navigate('/vanguard/consultorias') : setStep('celebration'))}>
                      <ChevronLeft className="w-4 h-4" />
                      Voltar
                    </Button>

                    <div className="mb-6">
                      <p className="text-sm text-muted-foreground mb-0.5">
                        {company?.trading_name || company?.name || 'Sua empresa'}
                      </p>
                      <h2 className="text-xl font-bold text-foreground leading-tight">
                        {isReschedule ? 'Reagendar Devolutiva' : 'Sessão de Devolutiva'}
                      </h2>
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
                        {/* Month header */}
                        <div className="flex items-center justify-between mb-6">
                          <h3 className="text-base font-semibold text-foreground">
                            <span className="capitalize">{format(currentMonth, "MMMM", { locale: ptBR })}</span>
                            {' '}
                            <span className="text-muted-foreground font-normal">{format(currentMonth, "yyyy")}</span>
                          </h3>
                          <div className="flex items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
                              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
                              disabled={isSameMonth(currentMonth, effectiveMinMonth)}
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

                        {/* Weekday headers */}
                        <div className="grid grid-cols-7 mb-1">
                          {['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((day) => (
                            <div key={day} className="text-center text-xs font-medium tracking-wider text-muted-foreground py-2 select-none">
                              {day}
                            </div>
                          ))}
                        </div>

                        {/* Day grid — current month */}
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
                                    (!isAvailable || isPast) && "text-muted-foreground/40 cursor-default",
                                    isAvailable && !isPast && !isSelected && "text-foreground cursor-pointer hover:bg-accent",
                                    isAvailable && !isPast && !isSelected && !isToday && "bg-accent/60",
                                    isSelected && "bg-primary text-primary-foreground font-bold shadow-sm ring-2 ring-primary/30"
                                  )}
                                >
                                  {format(day, 'd')}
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
                              <span className="capitalize">{format(selectedDate, "EEE", { locale: ptBR })}</span>
                              {' '}
                              <span className="text-muted-foreground font-normal">{format(selectedDate, "d")}</span>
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
                                    !slot.available && "opacity-30 cursor-not-allowed border-border text-muted-foreground",
                                    slot.available && selectedSlot?.time !== slot.time && "border-border text-foreground hover:border-primary hover:text-primary cursor-pointer bg-card",
                                    selectedSlot?.time === slot.time && "bg-primary text-primary-foreground border-primary shadow-sm"
                                  )}
                                >
                                  {slot.time}
                                </button>
                              ))
                            ) : (
                              <p className="text-xs text-muted-foreground text-center py-4">Sem horários disponíveis</p>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                </div>

                {/* Confirm bar — inside card */}
                <AnimatePresence>
                  {selectedDate && selectedSlot && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      className="border-t border-border overflow-hidden"
                    >
                      <div className="px-6 py-4 flex items-center justify-between flex-wrap gap-4 bg-accent/30">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-primary/10 flex items-center justify-center">
                            <CheckCircle2 className="w-4 h-4 text-primary" />
                          </div>
                          <div>
                            <p className="text-xs text-muted-foreground">Agendamento selecionado</p>
                            <p className="text-sm font-semibold text-foreground capitalize">
                              {format(selectedDate, "EEEE, dd 'de' MMMM", { locale: ptBR })} às {selectedSlot.time}
                            </p>
                          </div>
                        </div>
                        <Button
                          onClick={handleConfirmSchedule}
                          disabled={isScheduling}
                          className="gap-2"
                        >
                          {isReschedule
                            ? (isScheduling ? "Reagendando..." : "Confirmar Reagendamento")
                            : (isScheduling ? "Agendando..." : "Confirmar Agendamento")}
                          <ArrowRight className="w-4 h-4" />
                        </Button>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </Card>
            </motion.div>
          )}

          {/* Step 3: Confirmação - Aguardando sessão */}
          {step === 'confirmation' && (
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

              <h1 className="text-3xl font-bold mb-3 text-emerald-500">
                {isReschedule ? 'Devolutiva Reagendada!' : 'Devolutiva Agendada!'}
              </h1>

              <p className="text-muted-foreground mb-2 max-w-md">
                Sua sessão de devolutiva está confirmada. Aguarde a data marcada para receber insights valiosos sobre seu negócio.
              </p>

              <Badge className="mb-8 bg-amber-500/20 text-amber-600 border-amber-500/30">
                <Clock className="w-3 h-3 mr-1" />
                Aguardando sessão
              </Badge>

              <Card className="max-w-md w-full mb-8 border-primary/20">
                <CardContent className="py-6">
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <User className="w-5 h-5 text-primary" />
                      <div className="text-left">
                        <p className="text-xs text-muted-foreground">Consultor</p>
                        <p className="font-medium">
                          {existingSession?.consultant?.full_name || assignedConsultant?.full_name || 'Será definido automaticamente'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Calendar className="w-5 h-5 text-primary" />
                      <div className="text-left">
                        <p className="text-xs text-muted-foreground">Data</p>
                        <p className="font-medium">
                          {selectedDate && format(selectedDate, "EEEE, dd 'de' MMMM 'de' yyyy", { locale: ptBR })}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <Clock className="w-5 h-5 text-primary" />
                      <div className="text-left">
                        <p className="text-xs text-muted-foreground">Horário</p>
                        <p className="font-medium">{selectedSlot?.time} - {selectedSlot?.endTime}</p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Dicas de preparação */}
              <Card className="max-w-md w-full">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-muted-foreground">
                    Prepare-se para sua sessão
                  </CardTitle>
                </CardHeader>
                <CardContent className="pt-0">
                  <ul className="text-sm text-muted-foreground space-y-2">
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                      <span>Reserve um ambiente calmo e sem interrupções</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                      <span>Prepare dúvidas sobre os resultados do Insight 360°</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                      <span>Tenha papel e caneta para anotar insights</span>
                    </li>
                  </ul>
                </CardContent>
              </Card>

              {existingSession?.meeting_url && (
                <Button 
                  className="mt-6 gap-2 bg-gradient-to-r from-primary to-amber-500"
                  onClick={() => window.open(existingSession.meeting_url, '_blank')}
                >
                  <Video className="w-4 h-4" />
                  Entrar na Reunião
                </Button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
