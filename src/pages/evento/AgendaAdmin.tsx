import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Loader2,
  Lock,
  MessageSquareText,
  Trash2,
  User,
  UserX,
  X,
} from 'lucide-react';
import maestroLogo from '@/assets/maestro-product-logo.png';

const ADMIN_PASSWORD = 'brl2026';

const CONSULTANTS = [
  { id: 'laine', name: 'Laine Scarcela', specialty: 'Comercial e Processos' },
  { id: 'marcia', name: 'Márcia Barreira', specialty: 'Finanças e Planejamento Estratégico' },
];

const STATUS_CONFIG = {
  pendente: { label: 'Pendente', bg: 'bg-amber-500/15 text-amber-400', icon: null },
  realizada: { label: 'Realizada', bg: 'bg-emerald-500/15 text-emerald-400', icon: Check },
  faltou: { label: 'Faltou', bg: 'bg-rose-500/15 text-rose-400', icon: UserX },
} as const;

type BookingStatus = keyof typeof STATUS_CONFIG;

export default function AgendaAdmin() {
  const [password, setPassword] = useState('');
  const [authenticated, setAuthenticated] = useState(false);
  const [authError, setAuthError] = useState(false);
  const [filterConsultant, setFilterConsultant] = useState<string>('all');
  const [filterDate, setFilterDate] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const queryClient = useQueryClient();

  const handleAuth = () => {
    if (password === ADMIN_PASSWORD) {
      setAuthenticated(true);
      setAuthError(false);
    } else {
      setAuthError(true);
    }
  };

  const { data: eventDays = [] } = useQuery({
    queryKey: ['event-consultation-days-admin'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('event_consultation_days')
        .select('*')
        .order('event_date');
      if (error) throw error;
      return data;
    },
    enabled: authenticated,
  });

  const { data: bookings = [], isLoading } = useQuery({
    queryKey: ['event-consultation-bookings-admin'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('event_consultation_bookings')
        .select('*')
        .order('event_date')
        .order('start_time');
      if (error) throw error;
      return data;
    },
    enabled: authenticated,
    refetchInterval: 15000,
  });

  const filteredBookings = bookings
    .filter((b) => {
      if (filterConsultant !== 'all' && b.consultant !== filterConsultant) return false;
      if (filterDate !== 'all' && b.event_date !== filterDate) return false;
      return true;
    })
    .sort((a, b) => {
      if (a.event_date !== b.event_date) return a.event_date < b.event_date ? -1 : 1;
      return (a.start_time || '').localeCompare(b.start_time || '');
    });

  // Group bookings by event_date
  const groupedByDay = filteredBookings.reduce<Record<string, typeof filteredBookings>>((acc, b) => {
    (acc[b.event_date] ??= []).push(b);
    return acc;
  }, {});

  const sortedDates = Object.keys(groupedByDay).sort();

  const updateStatus = async (id: string, status: BookingStatus) => {
    setUpdatingId(id);
    await supabase
      .from('event_consultation_bookings')
      .update({ status })
      .eq('id', id);
    await queryClient.invalidateQueries({ queryKey: ['event-consultation-bookings-admin'] });
    setUpdatingId(null);
  };

  const saveNotes = async (id: string) => {
    setSavingNoteId(id);
    await supabase
      .from('event_consultation_bookings')
      .update({ consultant_notes: editingNotes[id] ?? '' })
      .eq('id', id);
    await queryClient.invalidateQueries({ queryKey: ['event-consultation-bookings-admin'] });
    setSavingNoteId(null);
  };

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const deleteBooking = async (id: string) => {
    if (!confirm('Tem certeza que deseja remover este agendamento?')) return;
    setDeletingId(id);
    await supabase.from('event_consultation_bookings').delete().eq('id', id);
    await queryClient.invalidateQueries({ queryKey: ['event-consultation-bookings-admin'] });
    setDeletingId(null);
    setExpandedId(null);
  };

  if (!authenticated) {
    return (
      <Shell>
        <div className="max-w-sm mx-auto space-y-4 py-12">
          <div className="w-14 h-14 rounded-full bg-primary/15 flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6 text-primary" />
          </div>
          <h2 className="text-xl font-bold text-center">Acesso restrito</h2>
          <p className="text-sm text-muted-foreground text-center">
            Informe a senha para ver a agenda das consultoras.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleAuth();
            }}
            className="space-y-3"
          >
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Senha"
              className="text-center"
              autoFocus
            />
            {authError && (
              <p className="text-xs text-destructive text-center">Senha incorreta.</p>
            )}
            <Button type="submit" className="w-full">
              Entrar
            </Button>
          </form>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="space-y-6">
        {/* Filters */}
        <div className="flex flex-wrap gap-3 items-center">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-muted-foreground" />
            <select
              value={filterConsultant}
              onChange={(e) => setFilterConsultant(e.target.value)}
              className="rounded-md border border-border bg-card px-3 py-1.5 text-sm"
            >
              <option value="all">Todas</option>
              {CONSULTANTS.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-muted-foreground" />
            <select
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="rounded-md border border-border bg-card px-3 py-1.5 text-sm"
            >
              <option value="all">Todos os dias</option>
              {eventDays.map((d) => (
                <option key={d.event_date} value={d.event_date}>
                  {d.label || d.event_date}
                </option>
              ))}
            </select>
          </div>
          <span className="text-sm text-muted-foreground ml-auto">
            {filteredBookings.length} agendamento{filteredBookings.length !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Tables grouped by day */}
        {isLoading ? (
          <div className="flex justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">
            <CalendarDays className="w-10 h-10 mx-auto mb-3 opacity-40" />
            <p>Nenhum agendamento encontrado.</p>
          </div>
        ) : (
          <div className="space-y-8">
            {sortedDates.map((date) => {
              const dayBookings = groupedByDay[date];
              const dayLabel = eventDays.find((d) => d.event_date === date)?.label || date;

              return (
                <div key={date}>
                  <div className="flex items-center gap-2 mb-3">
                    <CalendarDays className="w-4 h-4 text-primary" />
                    <h3 className="text-base font-bold text-foreground">{dayLabel}</h3>
                    <span className="text-xs text-muted-foreground">({dayBookings.length} agendamento{dayBookings.length !== 1 ? 's' : ''})</span>
                  </div>
                  <div className="rounded-xl border border-border overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Horário</TableHead>
                          <TableHead>Consultora</TableHead>
                          <TableHead>Cliente</TableHead>
                          <TableHead>Empresa</TableHead>
                          <TableHead>Faturamento</TableHead>
                          <TableHead>Contato</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead className="w-10" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {dayBookings.map((b) => {
                          const consultantName = CONSULTANTS.find((c) => c.id === b.consultant)?.name || b.consultant;
                          const status = (b.status || 'pendente') as BookingStatus;
                          const statusCfg = STATUS_CONFIG[status];
                          const isExpanded = expandedId === b.id;
                          const isUpdating = updatingId === b.id;

                          return (
                            <>
                              <TableRow key={b.id} className="group">
                                <TableCell>
                                  <p className="font-mono font-bold">{b.start_time?.slice(0, 5)}</p>
                                </TableCell>
                                <TableCell>
                                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                    b.consultant === 'laine'
                                      ? 'bg-rose-500/15 text-rose-400'
                                      : 'bg-violet-500/15 text-violet-400'
                                  }`}>
                                    {consultantName}
                                  </span>
                                </TableCell>
                                <TableCell className="font-medium">{b.client_name}</TableCell>
                                <TableCell>{b.company_name}</TableCell>
                                <TableCell className="text-sm">{b.monthly_revenue}</TableCell>
                                <TableCell>
                                  <div className="text-xs">
                                    <p>{b.client_email}</p>
                                    <p className="text-muted-foreground">{b.client_phone}</p>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  {isUpdating ? (
                                    <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                                  ) : (
                                    <div className="flex items-center gap-1.5">
                                      <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusCfg.bg}`}>
                                        {statusCfg.label}
                                      </span>
                                      <div className="flex gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                        <button
                                          type="button"
                                          title="Marcar como realizada"
                                          onClick={() => updateStatus(b.id, 'realizada')}
                                          className="w-6 h-6 rounded flex items-center justify-center hover:bg-emerald-500/20 text-emerald-400 transition-colors"
                                        >
                                          <Check className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          title="Marcar como faltou"
                                          onClick={() => updateStatus(b.id, 'faltou')}
                                          className="w-6 h-6 rounded flex items-center justify-center hover:bg-rose-500/20 text-rose-400 transition-colors"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                        {status !== 'pendente' && (
                                          <button
                                            type="button"
                                            title="Voltar para pendente"
                                            onClick={() => updateStatus(b.id, 'pendente')}
                                            className="w-6 h-6 rounded flex items-center justify-center hover:bg-amber-500/20 text-amber-400 transition-colors"
                                          >
                                            <span className="text-[10px] font-bold">P</span>
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <button
                                    type="button"
                                    onClick={() => setExpandedId(isExpanded ? null : b.id)}
                                    className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-muted transition-colors text-muted-foreground"
                                    title="Ver dor do cliente"
                                  >
                                    {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                  </button>
                                </TableCell>
                              </TableRow>
                              {isExpanded && (
                                <TableRow key={`${b.id}-details`}>
                                  <TableCell colSpan={8}>
                                    <div className="space-y-4 py-2 px-2">
                                      {/* Pain point */}
                                      <div className="flex items-start gap-2">
                                        <MessageSquareText className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                                        <div>
                                          <p className="text-[10px] font-bold uppercase tracking-widest text-primary mb-1">Dor do cliente</p>
                                          <p className="text-sm text-foreground/85 leading-relaxed">
                                            {b.pain_point || <span className="text-muted-foreground italic">Não informado</span>}
                                          </p>
                                        </div>
                                      </div>
                                      {/* Consultant notes */}
                                      <div className="space-y-2">
                                        <p className="text-[10px] font-bold uppercase tracking-widest text-muted-foreground">Anotações da consultora</p>
                                        <Textarea
                                          value={editingNotes[b.id] ?? b.consultant_notes ?? ''}
                                          onChange={(e) => setEditingNotes((prev) => ({ ...prev, [b.id]: e.target.value }))}
                                          rows={3}
                                          className="resize-none text-sm"
                                          placeholder="Escreva suas observações sobre o cliente..."
                                        />
                                        <div className="flex items-center gap-2">
                                          <Button
                                            size="sm"
                                            onClick={() => saveNotes(b.id)}
                                            disabled={savingNoteId === b.id}
                                            className="gap-1.5"
                                          >
                                            {savingNoteId === b.id ? (
                                              <><Loader2 className="w-3 h-3 animate-spin" />Salvando…</>
                                            ) : (
                                              <><Check className="w-3 h-3" />Salvar</>
                                            )}
                                          </Button>
                                          <Button
                                            size="sm"
                                            variant="destructive"
                                            onClick={() => deleteBooking(b.id)}
                                            disabled={deletingId === b.id}
                                            className="gap-1.5"
                                          >
                                            {deletingId === b.id ? (
                                              <><Loader2 className="w-3 h-3 animate-spin" />Removendo…</>
                                            ) : (
                                              <><Trash2 className="w-3 h-3" />Remover</>
                                            )}
                                          </Button>
                                        </div>
                                      </div>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              )}
                            </>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="maestro-theme dark min-h-screen bg-background text-foreground">
      <div className="max-w-5xl mx-auto px-4 py-8">
        <header className="flex items-center gap-4 mb-8">
          <img src={maestroLogo} alt="MaestroIA" className="h-8 w-auto object-contain" />
          <div>
            <h1 className="text-xl font-bold">Agenda de Consultas</h1>
            <p className="text-xs text-muted-foreground">Visão das consultoras — atualiza a cada 15s</p>
          </div>
        </header>
        {children}
      </div>
    </div>
  );
}
