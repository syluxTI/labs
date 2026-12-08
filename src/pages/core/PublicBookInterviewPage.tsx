import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { format, addDays, isValid, parseISO, startOfDay } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CheckCircle2, AlertTriangle, Info } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import {
  BookingCalendar,
  poolSlotsToAggregated,
} from "@/components/booking/BookingCalendar";
import type { AggregatedTimeSlot } from "@/hooks/useAggregatedAvailability";
import {
  LEADER_MIN_LEAD_TIME_HOURS,
  isSlotWithinLeadTime,
} from "@/lib/core/booking-rules";

interface BookingSlot {
  available_date: string;
  start_time: string;
  end_time: string;
}

interface BookingPayload {
  status:
    | "pending"
    | "consumed"
    | "expired"
    | "superseded"
    | "missing"
    | "needs_cs_assignment";
  contact_name: string | null;
  company_name: string;
  host_first_name: string;
  expires_at: string;
  slots: BookingSlot[];
}

/** "Link expira em 12 de out" — sem nota quando a data falta ou é inválida. */
function expiresNote(expiresAt: string | null | undefined): string | undefined {
  if (!expiresAt) return undefined;
  const d = parseISO(expiresAt);
  return isValid(d)
    ? `Link expira em ${format(d, "dd 'de' MMM", { locale: ptBR })}`
    : undefined;
}

/**
 * Public, token-only Core interview booking page. Lives outside the
 * authenticated app layout. The leader lands here via the email sent by
 * core-add-leader-contact and picks a slot from the CS pool through the
 * shared <BookingCalendar /> (the same component Vanguard's
 * /agendar-reuniao uses).
 */
export default function PublicBookInterviewPage() {
  const { token } = useParams<{ token: string }>();
  const [payload, setPayload] = useState<BookingPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<AggregatedTimeSlot | null>(
    null,
  );
  const [submitting, setSubmitting] = useState(false);
  const [confirmation, setConfirmation] = useState<{
    session_date: string;
    start_time: string;
    end_time: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function fetchToken() {
      if (!token) {
        setError("Link inválido.");
        setLoading(false);
        return;
      }
      try {
        const { data, error: fnErr } = await supabase.functions.invoke(
          "core-get-booking",
          { body: { token } },
        );
        if (cancelled) return;
        if (fnErr) {
          setError(fnErr.message);
        } else if (data?.error) {
          setError(data.error);
        } else {
          setPayload(data as BookingPayload);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : String(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    fetchToken();
    return () => {
      cancelled = true;
    };
  }, [token]);

  // Regra do líder: só slots com ≥ 24h de antecedência. A edge function
  // já filtra, mas re-aplicamos no front pra cobrir cache/replay e evitar
  // que o usuário veja um horário que vai falhar no submit.
  const aggregatedDates = useMemo(() => {
    const nowMs = Date.now();
    const filtered = (payload?.slots ?? []).filter(
      (s) => !isSlotWithinLeadTime(s.available_date, s.start_time, nowMs),
    );
    return poolSlotsToAggregated(filtered);
  }, [payload?.slots]);

  const minDate = startOfDay(addDays(new Date(), 0));

  async function handleConfirm() {
    if (!token || !selectedDate || !selectedSlot) return;
    setSubmitting(true);
    try {
      const { data, error: fnErr } = await supabase.functions.invoke(
        "core-book-leader-interview",
        {
          body: {
            token,
            session_date: format(selectedDate, "yyyy-MM-dd"),
            start_time: selectedSlot.time,
            end_time: selectedSlot.endTime,
          },
        },
      );
      if (fnErr) throw new Error(fnErr.message);
      if (data?.error) throw new Error(data.error);
      setConfirmation({
        session_date: format(selectedDate, "yyyy-MM-dd"),
        start_time: selectedSlot.time,
        end_time: selectedSlot.endTime,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="core-theme min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-10 lg:py-16">
        <header className="mb-8 flex items-center gap-3">
          <span className="font-extrabold text-lg tracking-tight">BRL Labs</span>
          {/* Amarelo como fundo, não como texto: amarelo sobre branco não tem
              contraste (esta página usa o tema claro do CORE). */}
          <span className="rounded-md bg-primary px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-primary-foreground">
            CORE
          </span>
        </header>

        {loading ? (
          <Skeleton className="h-[420px] w-full rounded-xl" />
        ) : error && !payload ? (
          <StatusCard title="Algo deu errado" description={error} />
        ) : payload?.status === "missing" ? (
          <StatusCard
            title="Link inválido"
            description="Esse link de agendamento não foi encontrado. Verifique se você copiou a URL completa do email."
          />
        ) : payload?.status === "consumed" ? (
          <StatusCard
            title="Entrevista já agendada"
            description="Você já marcou sua entrevista nesse link. Verifique seu email para o convite com o horário e o link do Google Meet."
          />
        ) : payload?.status === "superseded" ? (
          <StatusCard
            title="Link substituído"
            description="Enviamos um link mais recente para o seu e-mail. Procure a mensagem mais nova da BRL Labs e use o botão de lá para marcar sua entrevista."
          />
        ) : payload?.status === "expired" ? (
          <StatusCard
            title="Link expirado"
            description="Esse link já não é válido. Peça um novo ao consultor para reagendar."
          />
        ) : payload?.status === "needs_cs_assignment" ? (
          <StatusCard
            title="Aguardando equipe BRL"
            description="Estamos vinculando um CS responsável ao seu processo. Assim que isso for concluído, você poderá marcar a entrevista por este link."
          />
        ) : confirmation ? (
          <SuccessCard
            companyName={payload?.company_name ?? ""}
            sessionDate={confirmation.session_date}
            startTime={confirmation.start_time}
          />
        ) : payload?.status !== "pending" ? (
          // Resposta vazia ou com status que a página não conhece: antes caía
          // no calendário e quebrava em `payload!`/`parseISO(undefined)`.
          <StatusCard
            title="Link indisponível"
            description="Não conseguimos abrir este agendamento agora. Tente novamente em instantes ou peça um novo link ao seu consultor."
          />
        ) : (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center justify-center"
          >
            <BookingCalendar
              title="Entrevista CORE"
              subtitle={payload.company_name}
              badge="Imersão"
              hostName={`Time CS — ${payload.host_first_name}`}
              maxDateNote={expiresNote(payload.expires_at)}
              isLoading={false}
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
              isConfirming={submitting}
              confirmLabel="Confirmar entrevista"
              confirmingLabel="Confirmando..."
              sidebarExtra={
                <div className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">
                    Marque com pelo menos {LEADER_MIN_LEAD_TIME_HOURS}h de
                    antecedência.
                  </p>
                  {error ? (
                    <p className="text-xs text-destructive">{error}</p>
                  ) : null}
                </div>
              }
            />
          </motion.div>
        )}
      </div>
    </div>
  );
}

function StatusCard({ title, description }: { title: string; description: string }) {
  return (
    <section className="max-w-xl rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Info className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
      </div>
    </section>
  );
}

function SuccessCard({
  companyName,
  sessionDate,
  startTime,
}: {
  companyName: string;
  sessionDate: string;
  startTime: string;
}) {
  const dt = new Date(`${sessionDate}T${startTime}`);
  return (
    <section className="max-w-xl space-y-5 rounded-xl border border-border bg-card p-6 shadow-sm">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
          <CheckCircle2 className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0 space-y-1.5">
          <h1 className="text-xl font-semibold tracking-tight">
            Entrevista marcada!
          </h1>
          <p className="text-sm text-muted-foreground">
            <span className="font-medium capitalize text-foreground">
              {format(dt, "EEEE, dd 'de' MMMM 'às' HH:mm", { locale: ptBR })}
            </span>{" "}
            — CORE / {companyName}.
          </p>
        </div>
      </div>
      <p className="text-sm leading-relaxed text-muted-foreground">
        Você receberá um convite por email com o link do Google Meet e a
        opção de adicionar ao seu calendário.
      </p>
      <div
        role="alert"
        className="flex items-start gap-3 rounded-lg border border-red-500/50 bg-red-500/10 p-4 text-red-700 dark:text-red-300"
      >
        <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" aria-hidden />
        <div className="space-y-1">
          <p className="text-sm font-semibold">
            Confira sua caixa de spam!
          </p>
          <p className="text-xs">
            O convite vai pelo Google Calendar e às vezes cai no spam ou em
            "Promoções". Se não encontrar na caixa de entrada em alguns
            minutos, verifique essas pastas antes de pedir reenvio.
          </p>
        </div>
      </div>
    </section>
  );
}
