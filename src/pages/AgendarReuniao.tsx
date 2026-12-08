import { useState, useEffect } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Calendar, CheckCircle2, Clock, User, Video, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import confetti from "canvas-confetti";
import { format, addMonths, addDays, isBefore, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { captureError } from "@/lib/sentry";
import { supabase } from "@/integrations/supabase/client";
import { useAggregatedAvailability, type AggregatedTimeSlot } from "@/hooks/useAggregatedAvailability";
import { useAssignedConsultant } from "@/hooks/useAssignedConsultant";
import { useOkrStartDate } from "@/hooks/useOkrStartDate";
import { useAuthContext } from "@/contexts/AuthContext";
import { BookingCalendar } from "@/components/booking/BookingCalendar";

type Step = 'datetime' | 'confirmation';

export default function AgendarReuniao() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isReschedule = searchParams.get('reschedule') === 'true';
  const { krNumber: krParam } = useParams<{ krNumber: string }>();
  const krNumber = parseInt(krParam || "1", 10);
  const { company } = useAuthContext();
  const queryClient = useQueryClient();
  const { consultantId, consultant: preAssigned, isLoading: loadingConsultant } = useAssignedConsultant();

  const [step, setStep] = useState<Step>('datetime');
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AggregatedTimeSlot | null>(null);
  const [isScheduling, setIsScheduling] = useState(false);

  // Deadline for meeting date cap (2 months for KRs, 1 month for final)
  const isFinalMeeting = krNumber === 6;
  const { data: okrStartDate } = useOkrStartDate(company?.id, isFinalMeeting ? 5 : krNumber);

  // For final meeting, query when final_meeting_pending_schedule was set
  const { data: finalPhaseStart } = useQuery({
    queryKey: ['final-phase-start', company?.id],
    queryFn: async () => {
      const { data } = await supabase
        .from('company_timeline_events')
        .select('created_at, metadata')
        .eq('company_id', company!.id)
        .eq('event_type', 'journey_status_change')
        .order('created_at', { ascending: false });
      const event = (data || []).find((e) => (e.metadata as any)?.new_status === 'final_meeting_pending_schedule');
      return event ? new Date(event.created_at) : null;
    },
    enabled: !!company?.id && isFinalMeeting,
  });

  const okrMaxDate = isFinalMeeting
    ? (finalPhaseStart ? addMonths(finalPhaseStart, 1) : undefined)
    : (okrStartDate ? addMonths(okrStartDate, 2) : undefined);

  // Espelha o fallback de computeBookingMaxDate: com o prazo vencido, o
  // calendário abre a janela padrão — a nota não pode exibir um teto passado.
  const okrDeadlineExpired = okrMaxDate
    ? isBefore(startOfDay(okrMaxDate), startOfDay(addDays(new Date(), 1)))
    : false;

  const { aggregatedDates, minDate, isLoading: loadingDates } = useAggregatedAvailability(
    null,
    { consultantId: consultantId || undefined, skipBuffer: true, maxDate: okrMaxDate }
  );

  // Check for existing scheduled KR meeting
  const { data: existingSession, isLoading: loadingExisting } = useQuery({
    queryKey: ['existing-kr-meeting', company?.id, krNumber],
    queryFn: async () => {
      if (!company?.id) return null;

      const { data } = await supabase
        .from('consulting_sessions')
        .select(`*, consultant:profiles!consulting_sessions_consultant_id_fkey(id, full_name, email, avatar_url)`)
        .eq('company_id', company.id)
        .eq('session_type', 'followup')
        .eq('kr_number', krNumber)
        .in('status', ['scheduled', 'confirmed'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      return data;
    },
    enabled: !!company?.id,
  });

  // If already scheduled and NOT rescheduling, skip to confirmation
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
    }
  }, [existingSession, step, isReschedule]);

  const handleSelectDate = (date: Date) => {
    setSelectedDate(date);
    setSelectedSlot(null);
  };

  const handleConfirmSchedule = async () => {
    if (!selectedDate || !selectedSlot || !consultantId) return;

    setIsScheduling(true);
    try {
      const body: Record<string, unknown> = {
        session_date: format(selectedDate, 'yyyy-MM-dd'),
        start_time: selectedSlot.time,
        end_time: selectedSlot.endTime,
        session_type: 'followup',
        consultant_id: consultantId,
        kr_number: krNumber,
      };

      // When rescheduling, pass the old session ID so the edge function cancels it
      if (isReschedule && existingSession?.id) {
        body.cancel_session_id = existingSession.id;
      }

      const response = await supabase.functions.invoke('assign-consultant', {
        body,
      });

      if (response.error) throw response.error;

      // Invalidate queries so Consultorias picks up the change
      if (isReschedule) {
        queryClient.invalidateQueries({ queryKey: ['cancelled-session-counts'] });
        queryClient.invalidateQueries({ queryKey: ['company-sessions'] });
        queryClient.invalidateQueries({ queryKey: ['existing-kr-meeting'] });
      }

      setStep('confirmation');

      confetti({
        particleCount: 80,
        spread: 60,
        origin: { y: 0.6 },
        colors: ["#22c55e", "#10b981"],
      });
    } catch (error: any) {
      captureError(error, { source: 'AgendarReuniao', operation: 'createSession' });
      let message = 'Erro ao agendar reunião. Tente novamente.';
      try {
        if (error?.context?.json) {
          const body = await error.context.json();
          if (body?.error) message = body.error;
        } else if (error?.message && error.message !== 'Edge Function returned a non-2xx status code') {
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

  const isLoading = loadingConsultant || loadingExisting;

  if (isLoading) {
    return (
      <div className="min-h-screen py-8 px-4">
        <div className="max-w-4xl mx-auto">
          <Skeleton className="h-10 w-64 mb-4" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (!consultantId) {
    return (
      <div className="min-h-screen py-8 px-4">
        <div className="max-w-4xl mx-auto text-center py-20">
          <p className="text-muted-foreground">Nenhum consultor atribuído. Entre em contato com o suporte.</p>
          <Button variant="outline" className="mt-4" onClick={() => navigate("/vanguard/planejamento")}>
            Voltar ao Planejamento
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <AnimatePresence mode="wait">
          {/* Step 1: Date/Time Selection */}
          {step === 'datetime' && (
            <motion.div
              key="datetime"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="flex items-center justify-center min-h-[70vh]"
            >
              <BookingCalendar
                title={
                  isReschedule
                    ? "Reagendar Reunião"
                    : isFinalMeeting
                      ? "Reunião Final"
                      : "Reunião de Acompanhamento"
                }
                subtitle={company?.trading_name || company?.name || "Sua empresa"}
                badge={isFinalMeeting ? "Final" : `KR ${krNumber}`}
                hostName={preAssigned?.full_name ?? undefined}
                maxDateNote={
                  okrMaxDate
                    ? okrDeadlineExpired
                      ? `O prazo original (${format(okrMaxDate, "dd/MM/yyyy")}) já passou — agende o quanto antes`
                      : `Reunião deve ocorrer até ${format(okrMaxDate, "dd/MM/yyyy")}`
                    : undefined
                }
                onBack={() =>
                  navigate(
                    isReschedule
                      ? "/vanguard/consultorias"
                      : "/vanguard/planejamento",
                  )
                }
                isLoading={loadingDates}
                aggregatedDates={aggregatedDates}
                minDate={minDate}
                selectedDate={selectedDate}
                onSelectDate={handleSelectDate}
                selectedSlot={selectedSlot}
                onSelectSlot={setSelectedSlot}
                onConfirm={handleConfirmSchedule}
                isConfirming={isScheduling}
                confirmLabel={
                  isReschedule ? "Confirmar Reagendamento" : "Confirmar Agendamento"
                }
                confirmingLabel={isReschedule ? "Reagendando..." : "Agendando..."}
              />
            </motion.div>
          )}

          {/* Step 2: Confirmation */}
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
                {isReschedule ? "Reunião Reagendada!" : "Reunião Agendada!"}
              </h1>

              <p className="text-muted-foreground mb-2 max-w-md">
                {isReschedule
                  ? "Sua reunião foi reagendada com sucesso."
                  : isFinalMeeting
                    ? "Sua reunião final está confirmada."
                    : `Sua reunião de acompanhamento do KR ${krNumber} está confirmada.`}
              </p>

              {existingSession?.auto_scheduled && (
                <Badge variant="outline" className="mb-2 text-xs text-muted-foreground">
                  Agendada automaticamente pelo sistema
                </Badge>
              )}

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
                        <p className="font-medium">
                          {existingSession?.consultant?.full_name || preAssigned?.full_name || 'Consultor'}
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

              <Button variant="outline" onClick={() => navigate(isReschedule ? "/vanguard/consultorias" : "/vanguard/planejamento")} className="gap-2">
                {isReschedule ? "Voltar às Consultorias" : "Voltar ao Planejamento"}
                <ArrowRight className="w-4 h-4" />
              </Button>

              {existingSession?.meeting_url && (
                <Button
                  className="mt-4 gap-2 bg-gradient-to-r from-primary to-amber-500"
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
