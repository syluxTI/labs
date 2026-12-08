import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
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
import {
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  User,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import type {
  AggregatedAvailableDate,
  AggregatedTimeSlot,
} from "@/hooks/useAggregatedAvailability";

export interface BookingCalendarProps {
  /** Top header — e.g. "Reunião de Acompanhamento", "Entrevista do Dono". */
  title: string;
  /** Above-the-title small label — usually the company / cycle name. */
  subtitle?: string;
  /** Pill next to the title (e.g. "KR 3" or "Onboarding"). */
  badge?: string;
  /** Optional host display (avatar+name) when the booking is pinned to a
   *  specific person. Leave undefined for pool bookings. */
  hostName?: string;
  /** Optional "deve ocorrer até X" hint under the title. */
  maxDateNote?: string;
  /**
   * Optional "as datas abrem em X" hint, under the title.
   *
   * Irmão do `maxDateNote` e não o mesmo campo: um limita o fim da janela, o
   * outro o começo, e a devolutiva usa só o segundo. Sem essa frase o cliente
   * abre o calendário, vê as primeiras semanas apagadas e lê como agenda
   * lotada.
   */
  minDateNote?: string;

  /** Back-button handler. If omitted, the back button is hidden. */
  onBack?: () => void;

  /** Loading state for the availability grid. */
  isLoading: boolean;
  /** Available dates with their slots, in the same shape as
   *  useAggregatedAvailability returns. */
  aggregatedDates: AggregatedAvailableDate[];
  /** Hard lower bound for month navigation. */
  minDate?: Date | null;

  selectedDate: Date | null;
  onSelectDate: (date: Date) => void;
  selectedSlot: AggregatedTimeSlot | null;
  onSelectSlot: (slot: AggregatedTimeSlot) => void;

  onConfirm: () => void;
  isConfirming: boolean;
  confirmLabel?: string;
  confirmingLabel?: string;

  /** Allows callers to render extra info under the host row (e.g. expiry). */
  sidebarExtra?: React.ReactNode;
}

/**
 * Vanguard's `/agendar-reuniao` calendar UI, lifted into a reusable
 * component. Used by:
 *   • Vanguard's follow-up KR booking (`/agendar-reuniao/:krNumber`)
 *   • Core's owner dono entrevista booking page
 *   • Core's public leader booking page (`/core/book/:token`)
 *
 * The component is controlled: caller owns selectedDate / selectedSlot /
 * confirming state and runs the actual submit. The component just
 * renders the calendar shell, slot list, and confirm bar.
 */
export function BookingCalendar({
  title,
  subtitle,
  badge,
  hostName,
  maxDateNote,
  minDateNote,
  onBack,
  isLoading,
  aggregatedDates,
  minDate,
  selectedDate,
  onSelectDate,
  selectedSlot,
  onSelectSlot,
  onConfirm,
  isConfirming,
  confirmLabel = "Confirmar Agendamento",
  confirmingLabel = "Agendando...",
  sidebarExtra,
}: BookingCalendarProps) {
  const [currentMonth, setCurrentMonth] = useState<Date>(() => minDate ?? new Date());

  // Re-anchor the calendar to minDate's month when it becomes known.
  const minDateStr = minDate ? format(minDate, "yyyy-MM-dd") : null;
  useEffect(() => {
    if (!minDate) return;
    const newMonth = startOfMonth(minDate);
    setCurrentMonth((prev) =>
      format(prev, "yyyy-MM") === format(newMonth, "yyyy-MM") ? prev : newMonth,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minDateStr]);

  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    return {
      days: eachDayOfInterval({ start: monthStart, end: monthEnd }),
      startPadding: getDay(monthStart),
    };
  }, [currentMonth]);

  const selectedDateData = useMemo(
    () =>
      aggregatedDates.find((d) => selectedDate && isSameDay(d.date, selectedDate)),
    [aggregatedDates, selectedDate],
  );

  const isDateAvailable = (date: Date) =>
    aggregatedDates.some((d) => isSameDay(d.date, date));

  return (
    <Card className="w-full max-w-[1060px] shadow-sm border overflow-hidden rounded-xl">
      <div className="flex flex-col lg:flex-row">
        {/* Left sidebar — info */}
        <div className="lg:w-[260px] p-6 border-b lg:border-b-0 lg:border-r border-border shrink-0">
          {onBack ? (
            <Button
              variant="ghost"
              size="sm"
              className="gap-1 -ml-3 mb-5 text-muted-foreground hover:text-foreground"
              onClick={onBack}
            >
              <ChevronLeft className="w-4 h-4" />
              Voltar
            </Button>
          ) : null}

          <div className="mb-6">
            {subtitle ? (
              <p className="text-sm text-muted-foreground mb-0.5">{subtitle}</p>
            ) : null}
            <h2 className="text-xl font-bold text-foreground leading-tight">
              {title}
            </h2>
            {badge ? (
              <Badge variant="outline" className="mt-2">
                {badge}
              </Badge>
            ) : null}
            {maxDateNote ? (
              <p className="text-xs text-muted-foreground mt-2">{maxDateNote}</p>
            ) : null}
            {minDateNote ? (
              <p className="text-xs text-muted-foreground mt-2">{minDateNote}</p>
            ) : null}
          </div>

          {hostName ? (
            <div className="flex items-center gap-2.5 mb-4 text-sm">
              <User className="w-4 h-4 shrink-0 text-primary" />
              <span>{hostName}</span>
            </div>
          ) : null}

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

          {sidebarExtra ? <div className="mt-6">{sidebarExtra}</div> : null}
        </div>

        {/* Center — Calendar */}
        <div className="flex-1 p-5 lg:p-6 border-b lg:border-b-0 min-w-0">
          {isLoading ? (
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
                    disabled={isSameMonth(currentMonth, minDate ?? new Date())}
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
                {["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].map((d) => (
                  <div
                    key={d}
                    className="text-center text-xs font-medium tracking-wider text-muted-foreground py-2 select-none"
                  >
                    {d}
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
                        onClick={() => {
                          if (isAvailable && !isPast) onSelectDate(day);
                        }}
                        disabled={!isAvailable || isPast}
                        className={cn(
                          "relative w-10 h-10 rounded-lg text-sm transition-all flex items-center justify-center font-medium",
                          (!isAvailable || isPast) &&
                            "text-muted-foreground/40 cursor-default",
                          isAvailable && !isPast && !isSelected &&
                            "text-foreground cursor-pointer hover:bg-accent",
                          isAvailable && !isPast && !isSelected && !isToday &&
                            "bg-accent/60",
                          isSelected &&
                            "bg-primary text-primary-foreground font-bold shadow-sm ring-2 ring-primary/30",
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
        {selectedDate ? (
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
                      onClick={() => onSelectSlot(slot)}
                      disabled={!slot.available}
                      className={cn(
                        "w-full py-2.5 rounded-lg text-sm font-medium border transition-all text-center",
                        !slot.available &&
                          "opacity-30 cursor-not-allowed border-border text-muted-foreground",
                        slot.available &&
                          selectedSlot?.time !== slot.time &&
                          "border-border text-foreground hover:border-primary hover:text-primary cursor-pointer bg-card",
                        selectedSlot?.time === slot.time &&
                          "bg-primary text-primary-foreground border-primary shadow-sm",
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
        ) : null}
      </div>

      <AnimatePresence>
        {selectedDate && selectedSlot ? (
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
                  <p className="text-xs text-muted-foreground">
                    Agendamento selecionado
                  </p>
                  <p className="text-sm font-semibold text-foreground capitalize">
                    {format(selectedDate, "EEEE, dd 'de' MMMM", { locale: ptBR })}{" "}
                    às {selectedSlot.time}
                  </p>
                </div>
              </div>
              <Button onClick={onConfirm} disabled={isConfirming} className="gap-2">
                {isConfirming ? confirmingLabel : confirmLabel}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </Card>
  );
}

/**
 * Adapter — turn raw {date, start, end} pool slots (from
 * core.compute_cs_pool_availability) into the AggregatedAvailableDate[]
 * shape this component expects. Use for the Core flows that bypass
 * Vanguard's useAggregatedAvailability hook.
 */
export function poolSlotsToAggregated(
  slots: ReadonlyArray<{
    available_date: string;
    start_time: string;
    end_time: string;
  }>,
): AggregatedAvailableDate[] {
  const byDate = new Map<string, AggregatedTimeSlot[]>();
  for (const s of slots) {
    const list = byDate.get(s.available_date) ?? [];
    list.push({
      time: s.start_time.slice(0, 5),
      endTime: s.end_time.slice(0, 5),
      available: true,
      consultantIds: [],
    });
    byDate.set(s.available_date, list);
  }
  const out: AggregatedAvailableDate[] = [];
  for (const [dateStr, list] of byDate) {
    out.push({
      date: new Date(`${dateStr}T00:00:00`),
      slots: list.sort((a, b) => a.time.localeCompare(b.time)),
    });
  }
  return out.sort((a, b) => a.date.getTime() - b.date.getTime());
}
