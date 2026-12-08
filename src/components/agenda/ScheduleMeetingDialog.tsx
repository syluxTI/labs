import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format, parseISO } from "date-fns";
import { Check, ChevronsUpDown } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { captureError } from "@/lib/sentry";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { BookingCalendar } from "@/components/booking/BookingCalendar";
import {
  useAggregatedAvailability,
  type AggregatedTimeSlot,
} from "@/hooks/useAggregatedAvailability";
import { useConsultants, type ConsultingSession } from "@/hooks/useConsulting";
import { useCompaniesList } from "@/hooks/useCompaniesList";
import {
  CRONOGRAM_MEETINGS,
  buildCronogram,
  type CronogramMeeting,
} from "@/lib/cronogram";

const AUTO_CONSULTANT = "auto";

interface ScheduleMeetingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Chamado após criar a reunião com sucesso (para invalidar a agenda). */
  onScheduled?: () => void;
}

type Phase = "config" | "datetime";

/**
 * Diálogo da equipe (CS, consultor, admin) para marcar uma reunião do ciclo (devolutiva / KR / reunião
 * final) em nome de um cliente, direto pela Agenda — sem o cliente precisar
 * marcar primeiro. Reaproveita o mesmo fluxo de booking do cliente
 * (BookingCalendar + useAggregatedAvailability + edge function
 * `assign-consultant`), então a integração com a jornada (journey_status,
 * relatório de IA da devolutiva, convite de calendário com link Meet) acontece
 * automaticamente. Passa `lock_reschedule` para que a opção de reagendar do
 * cliente suma.
 */
export function ScheduleMeetingDialog({
  open,
  onOpenChange,
  onScheduled,
}: ScheduleMeetingDialogProps) {
  const [phase, setPhase] = useState<Phase>("config");
  const [companyId, setCompanyId] = useState<string>("");
  const [companyOpen, setCompanyOpen] = useState(false);
  const [meetingNumber, setMeetingNumber] = useState<number | null>(null);
  const [consultantId, setConsultantId] = useState<string>("");
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AggregatedTimeSlot | null>(null);
  const [isScheduling, setIsScheduling] = useState(false);

  const { data: companies = [] } = useCompaniesList();
  const { data: consultants = [] } = useConsultants();

  const selectedCompany = useMemo(
    () => companies.find((c) => c.id === companyId) ?? null,
    [companies, companyId],
  );
  const selectedMeeting = useMemo(
    () => CRONOGRAM_MEETINGS.find((m) => m.number === meetingNumber) ?? null,
    [meetingNumber],
  );
  const isDevolutiva = selectedMeeting?.sessionType === "devolutiva";

  // Consultor já vinculado à empresa (sessão de devolutiva mais recente),
  // mesma lógica do useAssignedConsultant porém parametrizada pela empresa.
  const { data: assignedConsultantId } = useQuery({
    queryKey: ["assigned-consultant-by-company", companyId],
    queryFn: async (): Promise<string | null> => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("consultant_id")
        .eq("company_id", companyId)
        .eq("session_type", "devolutiva")
        .in("status", ["scheduled", "confirmed", "completed"])
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data?.consultant_id ?? null;
    },
    enabled: !!companyId,
  });

  // Sessões do ciclo da empresa, para bloquear tipos já realizados/agendados
  // (BRL-192). Ordem asc por data é premissa do findSessionForMeeting.
  const { data: companySessions = [] } = useQuery({
    queryKey: ["company-cronogram-sessions", companyId],
    queryFn: async (): Promise<ConsultingSession[]> => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("id, status, session_type, kr_number, session_date, start_time")
        .eq("company_id", companyId)
        .order("session_date", { ascending: true });
      if (error) throw error;
      return (data || []) as ConsultingSession[];
    },
    enabled: !!companyId,
  });

  const cronogramByNumber = useMemo(() => {
    if (!companyId) return new Map<number, CronogramMeeting>();
    const items = buildCronogram(
      companySessions,
      selectedCompany?.journey_status ?? "",
    );
    return new Map(items.map((item) => [item.number, item]));
  }, [companyId, companySessions, selectedCompany?.journey_status]);

  /** Sufixo exibido quando a reunião já foi realizada/agendada; null = livre. */
  const meetingBlockLabel = (meetingNo: number): string | null => {
    const item = cronogramByNumber.get(meetingNo);
    if (!item) return null;
    const dateLabel = item.session
      ? format(parseISO(item.session.session_date), "dd/MM/yyyy")
      : null;
    if (item.status === "concluido") {
      return dateLabel ? `Já realizada em ${dateLabel}` : "Já realizada";
    }
    if (item.status === "agendado") {
      return dateLabel ? `Já agendada para ${dateLabel}` : "Já agendada";
    }
    return null;
  };

  // Se o tipo selecionado ficou bloqueado (ex.: trocou de cliente), limpa.
  useEffect(() => {
    if (meetingNumber != null && meetingBlockLabel(meetingNumber)) {
      setMeetingNumber(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cronogramByNumber, meetingNumber]);

  // Pré-seleciona o consultor da empresa quando muda a empresa/tipo.
  useEffect(() => {
    if (!companyId || !selectedMeeting) return;
    setConsultantId(assignedConsultantId ?? (isDevolutiva ? AUTO_CONSULTANT : ""));
  }, [companyId, assignedConsultantId, isDevolutiva, selectedMeeting]);

  const effectiveConsultantId =
    consultantId && consultantId !== AUTO_CONSULTANT ? consultantId : undefined;

  const { aggregatedDates, minDate, isLoading: loadingDates } =
    useAggregatedAvailability(null, {
      consultantId: effectiveConsultantId,
      skipBuffer: true,
    });

  const consultantName = consultants.find((c) => c.id === effectiveConsultantId)
    ?.full_name;

  const configValid =
    !!companyId &&
    !!selectedMeeting &&
    !meetingBlockLabel(selectedMeeting.number) &&
    (isDevolutiva ? consultantId !== "" : !!effectiveConsultantId);

  const resetState = () => {
    setPhase("config");
    setCompanyId("");
    setMeetingNumber(null);
    setConsultantId("");
    setSelectedDate(null);
    setSelectedSlot(null);
    setIsScheduling(false);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) resetState();
    onOpenChange(next);
  };

  const goToDatetime = () => {
    setSelectedDate(null);
    setSelectedSlot(null);
    setPhase("datetime");
  };

  const handleConfirm = async () => {
    if (!selectedDate || !selectedSlot || !selectedMeeting || !companyId) return;

    setIsScheduling(true);
    try {
      const body: Record<string, unknown> = {
        company_id: companyId,
        session_date: format(selectedDate, "yyyy-MM-dd"),
        start_time: selectedSlot.time,
        end_time: selectedSlot.endTime,
        session_type: selectedMeeting.sessionType,
        lock_reschedule: true,
      };
      if (effectiveConsultantId) body.consultant_id = effectiveConsultantId;
      if (selectedMeeting.sessionType === "followup" && selectedMeeting.krNumber) {
        body.kr_number = selectedMeeting.krNumber;
      }

      const response = await supabase.functions.invoke("assign-consultant", {
        body,
      });
      if (response.error) throw response.error;

      toast.success(
        `${selectedMeeting.title} marcada para ${selectedCompany?.trading_name || selectedCompany?.name}.`,
      );
      onScheduled?.();
      handleOpenChange(false);
    } catch (error: any) {
      captureError(error, {
        source: "ScheduleMeetingDialog",
        operation: "createSession",
      });
      let message = "Erro ao marcar reunião. Tente novamente.";
      try {
        if (error?.context?.json) {
          const errBody = await error.context.json();
          if (errBody?.error) message = errBody.error;
        } else if (
          error?.message &&
          error.message !== "Edge Function returned a non-2xx status code"
        ) {
          message = error.message;
        }
      } catch {
        // fallback message
      }
      toast.error(message);
    } finally {
      setIsScheduling(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-[1100px] w-[96vw] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nova reunião</DialogTitle>
          <DialogDescription>
            {phase === "config"
              ? "Marque uma reunião do ciclo para o cliente. O convite com o link é enviado automaticamente."
              : "Escolha a data e o horário disponíveis."}
          </DialogDescription>
        </DialogHeader>

        {phase === "config" ? (
          <div className="space-y-5 py-2">
            {/* Cliente */}
            <div className="space-y-2">
              <Label>Cliente</Label>
              <Popover open={companyOpen} onOpenChange={setCompanyOpen}>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    className="w-full justify-between font-normal"
                  >
                    {selectedCompany
                      ? selectedCompany.trading_name || selectedCompany.name
                      : "Selecione um cliente..."}
                    <ChevronsUpDown className="h-4 w-4 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="p-0 w-[--radix-popover-trigger-width]">
                  <Command>
                    <CommandInput placeholder="Buscar por nome ou CNPJ..." />
                    <CommandList>
                      <CommandEmpty>Nenhum cliente encontrado.</CommandEmpty>
                      <CommandGroup>
                        {companies.map((c) => (
                          <CommandItem
                            key={c.id}
                            value={`${c.name} ${c.trading_name ?? ""} ${c.cnpj ?? ""}`}
                            onSelect={() => {
                              setCompanyId(c.id);
                              setCompanyOpen(false);
                            }}
                          >
                            <Check
                              className={cn(
                                "h-4 w-4 mr-2",
                                companyId === c.id ? "opacity-100" : "opacity-0",
                              )}
                            />
                            <div className="flex flex-col">
                              <span>{c.trading_name || c.name}</span>
                              {c.cnpj ? (
                                <span className="text-xs text-muted-foreground">
                                  {c.cnpj}
                                </span>
                              ) : null}
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>

            {/* Tipo de reunião */}
            <div className="space-y-2">
              <Label>Tipo de reunião</Label>
              <Select
                value={meetingNumber != null ? String(meetingNumber) : ""}
                onValueChange={(v) => setMeetingNumber(Number(v))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o tipo..." />
                </SelectTrigger>
                <SelectContent>
                  {CRONOGRAM_MEETINGS.map((m) => {
                    const blockLabel = meetingBlockLabel(m.number);
                    return (
                      <SelectItem
                        key={m.number}
                        value={String(m.number)}
                        disabled={!!blockLabel}
                      >
                        {m.title}
                        {blockLabel ? (
                          <span className="ml-2 text-xs text-muted-foreground">
                            {blockLabel}
                          </span>
                        ) : null}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            {/* Consultor */}
            <div className="space-y-2">
              <Label>Consultor</Label>
              <Select
                value={consultantId}
                onValueChange={setConsultantId}
                disabled={!selectedMeeting}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o consultor..." />
                </SelectTrigger>
                <SelectContent>
                  {isDevolutiva ? (
                    <SelectItem value={AUTO_CONSULTANT}>
                      Automático (distribuir)
                    </SelectItem>
                  ) : null}
                  {consultants.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.full_name || c.email}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!isDevolutiva && selectedMeeting ? (
                <p className="text-xs text-muted-foreground">
                  Reuniões de acompanhamento exigem um consultor específico.
                </p>
              ) : null}
            </div>

            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => handleOpenChange(false)}
              >
                Cancelar
              </Button>
              <Button disabled={!configValid} onClick={goToDatetime}>
                Continuar
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 py-2">
            <BookingCalendar
              title={selectedMeeting?.title ?? "Reunião"}
              subtitle={
                selectedCompany?.trading_name || selectedCompany?.name || undefined
              }
              badge={
                selectedMeeting?.sessionType === "devolutiva"
                  ? "Devolutiva"
                  : selectedMeeting?.krNumber === 6
                    ? "Final"
                    : `KR ${selectedMeeting?.krNumber}`
              }
              hostName={consultantName ?? undefined}
              onBack={() => setPhase("config")}
              isLoading={loadingDates}
              aggregatedDates={aggregatedDates}
              minDate={minDate}
              selectedDate={selectedDate}
              onSelectDate={(d) => {
                setSelectedDate(d);
                setSelectedSlot(null);
              }}
              selectedSlot={selectedSlot}
              onSelectSlot={setSelectedSlot}
              onConfirm={handleConfirm}
              isConfirming={isScheduling}
              confirmLabel="Marcar reunião"
              confirmingLabel="Marcando..."
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
