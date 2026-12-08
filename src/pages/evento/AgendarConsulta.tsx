import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  User,
} from 'lucide-react';
import maestroLogo from '@/assets/maestro-product-logo.png';
import lainePhoto from '@/assets/Laine Scarcela.jpeg';
import marciaPhoto from '@/assets/Marcia Barreira.jpeg';
import { SkeletonCards } from '@/components/shared/Skeletons';

// ── Slots ──

const SLOTS = [
  // Manhã: 9:00 – 12:00
  { time: '09:00', end: '09:20' },
  { time: '09:30', end: '09:50' },
  { time: '10:00', end: '10:20' },
  { time: '10:30', end: '10:50' },
  { time: '11:00', end: '11:20' },
  { time: '11:30', end: '11:50' },
  // Tarde: 14:00 – 17:00
  { time: '14:00', end: '14:20' },
  { time: '14:30', end: '14:50' },
  { time: '15:00', end: '15:20' },
  { time: '15:30', end: '15:50' },
  { time: '16:00', end: '16:20' },
  { time: '16:30', end: '16:50' },
  // Noite: 18:00 – 19:00
  { time: '18:00', end: '18:20' },
  { time: '18:30', end: '18:50' },
  { time: '19:00', end: '19:20' },
];

const REVENUE_BRACKETS = [
  'Até R$ 50 mil',
  'R$ 50 mil – R$ 150 mil',
  'Acima de R$ 150 mil',
];

const CONSULTANTS = [
  {
    id: 'laine' as const,
    name: 'Laine Scarcela',
    specialty: 'Comercial e Processos',
    description: 'Estratégias de vendas, pipeline e otimização de processos comerciais.',
    color: 'from-rose-500 to-red-600',
    avatar: lainePhoto,
  },
  {
    id: 'marcia' as const,
    name: 'Márcia Barreira',
    specialty: 'Finanças e Planejamento Estratégico',
    description: 'Gestão financeira, planejamento estratégico e indicadores de resultado.',
    color: 'from-violet-500 to-purple-600',
    avatar: marciaPhoto,
  },
];

// ── Schema ──

const schema = z.object({
  client_name: z.string().trim().min(2, 'Informe seu nome.'),
  company_name: z.string().trim().min(2, 'Informe o nome da empresa.'),
  monthly_revenue: z.string().optional().or(z.literal('')),
  client_email: z.string().trim().email('E-mail inválido.'),
  client_phone: z.string().trim().optional().or(z.literal('')),
  pain_point: z.string().trim().min(5, 'Conte um pouco sobre seu desafio.'),
});

type FormValues = z.infer<typeof schema>;

// ── Component ──

export default function AgendarConsulta() {

  // Step 0 = email gate, steps 1-3 = original flow
  const [step, setStep] = useState(0);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [gateEmail, setGateEmail] = useState('');
  const [gateError, setGateError] = useState<string | null>(null);
  const [gateLoading, setGateLoading] = useState(false);
  const [consultant, setConsultant] = useState<'laine' | 'marcia' | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<typeof SLOTS[number] | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors },
    setValue,
    getValues,
    trigger,
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      client_name: '',
      company_name: '',
      monthly_revenue: '',
      client_email: '',
      client_phone: '',
      pain_point: '',
    },
  });

  // Fetch event days
  const { data: eventDays = [], isLoading: diasCarregando } = useQuery({
    queryKey: ['event-consultation-days'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('event_consultation_days')
        .select('*')
        .order('event_date');
      if (error) throw error;
      return data;
    },
  });

  // Fetch booked slots for selected consultant + date
  const { data: bookedSlots = [], refetch: refetchSlots } = useQuery({
    queryKey: ['event-booked-slots', consultant, selectedDate],
    queryFn: async () => {
      if (!consultant || !selectedDate) return [];
      const { data, error } = await supabase
        .from('event_consultation_bookings')
        .select('start_time')
        .eq('consultant', consultant)
        .eq('event_date', selectedDate);
      if (error) throw error;
      return (data || []).map((r) => (r.start_time as string)?.slice(0, 5));
    },
    enabled: !!consultant && !!selectedDate,
  });

  const availableSlots = SLOTS.filter(
    (s) => !bookedSlots.includes(s.time),
  );

  // Reset slot when date or consultant changes
  useEffect(() => {
    setSelectedSlot(null);
  }, [selectedDate, consultant]);

  const verifyEmail = async () => {
    const email = gateEmail.trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setGateError('Informe um e-mail válido.');
      return;
    }
    setGateLoading(true);
    setGateError(null);
    try {
      // Fetch attendee profile (returns null if not registered)
      const { data: attendee } = await supabase.rpc('get_maestro_attendee', { input_email: email });
      if (!attendee) {
        setGateError('Este e-mail não está registrado no evento. Faça seu cadastro primeiro.');
        setGateLoading(false);
        return;
      }
      // Check if already booked
      const { count } = await supabase
        .from('event_consultation_bookings')
        .select('id', { count: 'exact', head: true })
        .eq('client_email', email);
      if (count && count > 0) {
        setGateError('Você já possui uma consulta agendada neste evento.');
        setGateLoading(false);
        return;
      }
      // Pre-fill form with attendee data
      setVerifiedEmail(email);
      setValue('client_email', email);
      setValue('client_name', attendee.full_name || '');
      setValue('company_name', attendee.company_name || '');
      setValue('client_phone', attendee.phone || '');
      // Map revenue from attendee profile to closest bracket
      const rev = attendee.current_monthly_revenue;
      if (rev !== null && rev !== undefined) {
        if (rev <= 50000) setValue('monthly_revenue', REVENUE_BRACKETS[0]);
        else if (rev <= 150000) setValue('monthly_revenue', REVENUE_BRACKETS[1]);
        else setValue('monthly_revenue', REVENUE_BRACKETS[2]);
      }
      setStep(1);
    } catch {
      setGateError('Erro ao verificar. Tente novamente.');
    } finally {
      setGateLoading(false);
    }
  };

  const goToStep2 = async () => {
    const valid = await trigger('pain_point');
    if (valid) setStep(2);
  };

  const goToStep3 = () => {
    if (consultant) setStep(3);
  };

  const onSubmit = async (values: FormValues) => {
    if (!consultant || !selectedDate || !selectedSlot) return;
    setSubmitting(true);
    setServerError(null);

    try {
      // Final duplicate check by email (already verified at gate, but guard against race)
      const { count } = await supabase
        .from('event_consultation_bookings')
        .select('id', { count: 'exact', head: true })
        .eq('client_email', values.client_email.trim().toLowerCase());

      if (count && count > 0) {
        setServerError('Você já possui uma consulta agendada neste evento.');
        return;
      }

      const { error } = await supabase
        .from('event_consultation_bookings')
        .insert({
          consultant,
          event_date: selectedDate,
          start_time: selectedSlot.time,
          end_time: selectedSlot.end,
          client_name: values.client_name.trim(),
          company_name: values.company_name.trim(),
          monthly_revenue: values.monthly_revenue,
          client_email: values.client_email.trim().toLowerCase(),
          client_phone: values.client_phone.trim(),
          pain_point: values.pain_point?.trim() || null,
        });

      if (error) {
        if (error.code === '23505') {
          setServerError('Este horário acabou de ser reservado. Escolha outro.');
          refetchSlots();
          return;
        }
        throw error;
      }

      setDone(true);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : 'Erro ao agendar. Tente novamente.');
    } finally {
      setSubmitting(false);
    }
  };

  const consultantInfo = CONSULTANTS.find((c) => c.id === consultant);

  if (done) {
    return (
      <Shell>
        <div className="text-center space-y-4 py-12">
          <div className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-emerald-400" />
          </div>
          <h2 className="text-2xl font-bold">Consulta Agendada!</h2>
          <p className="text-muted-foreground max-w-md mx-auto">
            Sua consulta com <strong>{consultantInfo?.name}</strong> está confirmada para{' '}
            <strong>{eventDays.find((d) => d.event_date === selectedDate)?.label || selectedDate}</strong> às{' '}
            <strong>{selectedSlot?.time}</strong>.
          </p>
          <p className="text-sm text-muted-foreground">
            Não se esqueça — 20 minutos para transformar seu negócio.
          </p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      {/* Step 0: Email gate */}
      {step === 0 && (
        <div className="max-w-md mx-auto space-y-6">
          <div className="text-center mb-4">
            <h2 className="text-xl font-bold">Verifique seu e-mail</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Informe o e-mail que você cadastrou no MaestroIA.
            </p>
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); verifyEmail(); }}
            className="space-y-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="gate_email">E-mail</Label>
              <Input
                id="gate_email"
                type="email"
                value={gateEmail}
                onChange={(e) => setGateEmail(e.target.value)}
                placeholder="seu@email.com"
                autoFocus
              />
            </div>

            {gateError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-3 py-2 text-sm flex items-start gap-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <div>
                  <p>{gateError}</p>
                  {gateError.includes('não está registrado') && (
                    <a
                      href="/maestro/acesso/maestroia-credenciamento"
                      className="text-primary underline text-xs mt-1 inline-block"
                    >
                      Fazer cadastro no MaestroIA
                    </a>
                  )}
                </div>
              </div>
            )}

            <Button type="submit" disabled={gateLoading || !gateEmail.trim()} className="w-full h-12 text-base gap-2">
              {gateLoading ? (
                <><Loader2 className="w-4 h-4 animate-spin" />Verificando…</>
              ) : (
                <>Continuar <ArrowRight className="w-4 h-4" /></>
              )}
            </Button>
          </form>
        </div>
      )}

      {/* Steps indicator (shown only for steps 1-3) */}
      {step >= 1 && (
        <div className="flex items-center justify-center gap-2 mb-8">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex items-center gap-2">
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-colors ${
                  step === s
                    ? 'bg-primary text-primary-foreground'
                    : step > s
                      ? 'bg-emerald-500/20 text-emerald-400'
                      : 'bg-muted text-muted-foreground'
                }`}
              >
                {step > s ? <CheckCircle2 className="w-4 h-4" /> : s}
              </div>
              {s < 3 && <div className={`w-8 h-0.5 ${step > s ? 'bg-emerald-500/40' : 'bg-border'}`} />}
            </div>
          ))}
        </div>
      )}

      {/* Step 1: Pain point (other data pre-filled from attendee profile) */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="text-center mb-6">
            <h2 className="text-xl font-bold">Quase lá, {getValues('client_name')?.split(' ')[0]}!</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Seus dados foram carregados automaticamente.
            </p>
          </div>

          <div className="space-y-4 max-w-md mx-auto">
            <FieldBox label="Faturamento mensal" required>
              <Select
                value={getValues('monthly_revenue') || undefined}
                onValueChange={(v) => setValue('monthly_revenue', v, { shouldValidate: true })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  {REVENUE_BRACKETS.map((b) => (
                    <SelectItem key={b} value={b}>{b}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FieldBox>

            <FieldBox label="Nos conte sua dor" htmlFor="pain_point" required error={errors.pain_point?.message}>
              <Textarea id="pain_point" {...register('pain_point')} rows={4} className="resize-none" placeholder="Qual o principal desafio do seu negócio hoje?" />
            </FieldBox>

            <Button onClick={goToStep2} className="w-full gap-2 mt-2">
              Continuar <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Step 2: Choose consultant */}
      {step === 2 && (
        <div className="space-y-6">
          <div className="text-center mb-6">
            <h2 className="text-xl font-bold">Escolha sua consultora</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Com quem você quer conversar?
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-lg mx-auto">
            {CONSULTANTS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setConsultant(c.id)}
                className={`text-left rounded-xl border-2 p-5 transition-all ${
                  consultant === c.id
                    ? 'border-primary bg-primary/10'
                    : 'border-border hover:border-primary/50'
                }`}
              >
                <div className={`w-20 h-20 rounded-full overflow-hidden border-2 mb-3 ${
                  consultant === c.id ? 'border-primary' : 'border-border'
                }`}>
                  <img
                    src={c.avatar}
                    alt={c.name}
                    className={`w-full h-full object-cover object-top scale-[1.8] translate-y-[20%] ${c.id === 'laine' ? '-translate-x-[8%]' : ''}`}
                  />
                </div>
                <h3 className="font-bold text-lg">{c.name}</h3>
                <p className="text-xs font-semibold text-primary uppercase tracking-wider mt-1">
                  {c.specialty}
                </p>
                <p className="text-sm text-muted-foreground mt-2">{c.description}</p>
              </button>
            ))}
          </div>

          <div className="flex justify-center gap-3 pt-2">
            <Button variant="outline" onClick={() => setStep(1)} className="gap-2">
              <ArrowLeft className="w-4 h-4" /> Voltar
            </Button>
            <Button onClick={goToStep3} disabled={!consultant} className="gap-2">
              Continuar <ArrowRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Step 3: Choose date & slot */}
      {step === 3 && (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="text-center mb-6">
            <h2 className="text-xl font-bold">Escolha o horário</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Consulta de 20 min com <strong>{consultantInfo?.name}</strong>
            </p>
          </div>

          {/* Date selection */}
          <div className="max-w-md mx-auto space-y-4">
            <Label className="text-sm font-semibold flex items-center gap-2">
              <CalendarDays className="w-4 h-4 text-primary" /> Dia do evento
            </Label>
            <div className="grid grid-cols-3 gap-2">
              {diasCarregando && (
                <SkeletonCards
                  count={3}
                  columns={3}
                  cardClassName="h-[62px]"
                  className="col-span-3 grid-cols-3 gap-2"
                  label="Carregando os dias do evento"
                />
              )}
              {eventDays.map((day) => (
                <button
                  key={day.event_date}
                  type="button"
                  onClick={() => setSelectedDate(day.event_date)}
                  className={`rounded-lg border-2 p-3 text-center transition-all ${
                    selectedDate === day.event_date
                      ? 'border-primary bg-primary/10'
                      : 'border-border hover:border-primary/50'
                  }`}
                >
                  <p className="text-sm font-bold">{day.label || day.event_date}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Time slots */}
          {selectedDate && (
            <div className="max-w-md mx-auto space-y-4">
              <Label className="text-sm font-semibold flex items-center gap-2">
                <Clock className="w-4 h-4 text-primary" /> Horário disponível
              </Label>
              {availableSlots.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Sem horários disponíveis neste dia. Tente outro dia.
                </p>
              ) : (
                <div className="grid grid-cols-4 gap-2">
                  {SLOTS.map((slot) => {
                    const booked = bookedSlots.includes(slot.time);
                    const selected = selectedSlot?.time === slot.time;
                    return (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={booked}
                        onClick={() => setSelectedSlot(slot)}
                        className={`rounded-lg border-2 py-2.5 text-center text-sm font-mono font-bold transition-all ${
                          booked
                            ? 'border-border bg-muted/50 text-muted-foreground line-through cursor-not-allowed opacity-50'
                            : selected
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border hover:border-primary/50'
                        }`}
                      >
                        {slot.time}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {serverError && (
            <div className="max-w-md mx-auto rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-4 py-3 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <div className="flex justify-center gap-3 pt-2">
            <Button type="button" variant="outline" onClick={() => setStep(2)} className="gap-2">
              <ArrowLeft className="w-4 h-4" /> Voltar
            </Button>
            <Button
              type="submit"
              disabled={!selectedSlot || submitting}
              className="gap-2"
            >
              {submitting ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Agendando...</>
              ) : (
                <>Confirmar Consulta <CheckCircle2 className="w-4 h-4" /></>
              )}
            </Button>
          </div>
        </form>
      )}
    </Shell>
  );
}

// ── Layout shell ──

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="maestro-theme dark min-h-screen bg-background text-foreground">
      <div className="max-w-2xl mx-auto px-4 py-8">
        <header className="text-center mb-8">
          <img src={maestroLogo} alt="MaestroIA" className="h-10 w-auto object-contain mx-auto" />
          <p className="mt-4 text-[11px] font-bold uppercase tracking-[0.25em] text-primary">
            Evento Presencial
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-black tracking-tight">
            Agende o seu horário
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            20 minutos com uma especialista para acelerar seu negócio.
          </p>
        </header>
        {children}
      </div>
    </div>
  );
}

// ── Field wrapper ──

function FieldBox({
  label,
  htmlFor,
  required,
  error,
  children,
}: {
  label: string;
  htmlFor?: string;
  required?: boolean;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor} className="text-sm font-medium">
        {label}
        {required && <span className="text-primary ml-1">*</span>}
      </Label>
      {children}
      {error && (
        <p className="text-xs text-destructive flex items-center gap-1.5">
          <AlertCircle className="w-3 h-3" />
          {error}
        </p>
      )}
    </div>
  );
}
