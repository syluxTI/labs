import { useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ChevronRight,
  ClipboardCopy,
  Loader2,
  Plus,
  Radio,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Ticket,
  Users,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useToast } from '@/hooks/use-toast';
import type { MaestroEnrollmentEvent } from '@/integrations/supabase/maestro-types';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCode(len = 6) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

function slugify(input: string) {
  return input
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

// Clipboard API is blocked outside secure contexts (non-HTTPS + non-localhost).
async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = value;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}

interface EventConfigRow {
  id: string;
  venue_name: string;
  latitude: number;
  longitude: number;
  radius_meters: number;
}

/**
 * Events list page. Each event card is a thin row with: name, status badges,
 * attendee count, copy-link, and a "Gerenciar evento →" action that drills
 * into `/maestro/admin/events/:eventId` (the detail page) — venue config,
 * retentativa toggle, and users sub-route all live there.
 */
export default function EventsAdminPage() {
  const navigate = useNavigate();
  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ['maestro-enrollment-events'],
    queryFn: async () => {
      const { data, error } = await maestroClient
        .from('enrollment_events')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as MaestroEnrollmentEvent[];
    },
    enabled: isMaestroAdmin,
  });

  const { data: eventConfig } = useQuery({
    queryKey: ['maestro-event-config'],
    queryFn: async () => {
      const { data, error } = await maestroClient
        .from('event_config')
        .select('id, venue_name, latitude, longitude, radius_meters')
        .limit(1)
        .single();
      if (error) throw error;
      return data as EventConfigRow;
    },
    enabled: isMaestroAdmin,
  });

  const activeCheckInEventId = useMemo(() => {
    if (!eventConfig) return null;
    return (
      events.find(
        (e) =>
          e.latitude != null &&
          e.longitude != null &&
          Math.abs((e.latitude ?? 0) - eventConfig.latitude) < 1e-5 &&
          Math.abs((e.longitude ?? 0) - eventConfig.longitude) < 1e-5 &&
          (e.venue_name ?? '') === (eventConfig.venue_name ?? ''),
      )?.id ?? null
    );
  }, [events, eventConfig]);

  if (roleLoading)
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (!isMaestroAdmin) return <Navigate to="/maestro" replace />;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/maestro')} className="gap-2">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Button>
      </div>

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-3xl font-bold">Eventos</h2>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            Cada evento tem um link de acesso, um local de check-in e seu próprio controle de
            retentativa bônus. Clique em <strong>Gerenciar evento</strong> para configurar e ver
            os usuários inscritos.
          </p>
        </div>
        <Button variant="secondary" className="gap-2 shrink-0" onClick={() => setDialogOpen(true)}>
          <Plus className="w-4 h-4" /> Novo evento
        </Button>
      </div>

      {eventConfig && activeCheckInEventId === null && (eventConfig.venue_name ?? '').trim() && (
        <div className="flex items-start gap-3 rounded-lg border border-amber-500/40 bg-amber-500/5 p-4">
          <div className="mt-0.5 shrink-0 rounded-full bg-amber-500/15 p-2">
            <Radio className="w-4 h-4 text-amber-500" />
          </div>
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold text-foreground">Check-in ativo em um local avulso</p>
            <p className="text-muted-foreground mt-0.5">
              O local <span className="font-mono text-foreground">{eventConfig.venue_name}</span>{' '}
              está configurado mas não está ligado a nenhum evento abaixo. Abra um evento e ative
              o check-in lá para vincular.
            </p>
          </div>
        </div>
      )}

      {eventsLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 py-14 text-center">
          <Sparkles className="w-8 h-8 mx-auto text-primary/60 mb-3" />
          <p className="text-sm text-muted-foreground">
            Nenhum evento criado. Clique em <strong>Novo evento</strong> para gerar o primeiro.
          </p>
        </div>
      ) : (
        <ul className="space-y-3">
          {events.map((e) => (
            <EventCard
              key={e.id}
              event={e}
              isCheckInActive={activeCheckInEventId === e.id}
            />
          ))}
        </ul>
      )}

      <CreateEventDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}

// ───────────── Event card (list item) ─────────────

function EventCard({
  event,
  isCheckInActive,
}: {
  event: MaestroEnrollmentEvent;
  isCheckInActive: boolean;
}) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const attendeeUrl = `${window.location.origin}/maestro/acesso/${event.slug}`;

  // Cheap headcount for the chip (HEAD-only request — no rows transferred).
  const { data: attendeeCount = 0, isLoading: countLoading } = useQuery({
    queryKey: ['maestro-event-attendee-count', event.id],
    queryFn: async (): Promise<number> => {
      const { count, error } = await maestroClient
        .from('event_enrollments')
        .select('user_id', { count: 'exact', head: true })
        .eq('event_id', event.id);
      if (error) throw error;
      return count ?? 0;
    },
  });

  // Disabling = revoke every attendee's access AND set active=false. Admins
  // (maestro.user_roles.role='admin') are skipped server-side by the RPC.
  const disableEvent = useMutation({
    mutationFn: async (): Promise<number> => {
      const { data: revokedCount, error: revokeErr } = await maestroClient.rpc(
        'revoke_event_users_access' as never,
        { p_event_id: event.id } as never,
      );
      if (revokeErr) throw revokeErr;
      const { error: updateErr } = await maestroClient
        .from('enrollment_events')
        .update({ active: false })
        .eq('id', event.id);
      if (updateErr) throw updateErr;
      return (revokedCount as number | null) ?? 0;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['maestro-enrollment-events'] });
      queryClient.invalidateQueries({ queryKey: ['maestro-event-attendee-count', event.id] });
      toast({
        title: 'Evento desativado.',
        description: count === 0
          ? 'Nenhum participante para revogar.'
          : `Acesso revogado de ${count} participante${count === 1 ? '' : 's'}.`,
      });
      setConfirmDisable(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao desativar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  // Re-enabling an event reopens its registration link AND restores access
  // for every user whose role was revoked when it was disabled (mirror of
  // disableEvent). Admins keep their admin role thanks to ON CONFLICT.
  const enableEvent = useMutation({
    mutationFn: async (): Promise<number> => {
      const { data: restoredCount, error: restoreErr } = await maestroClient.rpc(
        'restore_event_users_access' as never,
        { p_event_id: event.id } as never,
      );
      if (restoreErr) throw restoreErr;
      const { error: updateErr } = await maestroClient
        .from('enrollment_events')
        .update({ active: true })
        .eq('id', event.id);
      if (updateErr) throw updateErr;
      return (restoredCount as number | null) ?? 0;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['maestro-enrollment-events'] });
      toast({
        title: 'Evento reativado.',
        description: count === 0
          ? 'Nenhum participante para restaurar.'
          : `Acesso restaurado para ${count} participante${count === 1 ? '' : 's'}.`,
      });
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao reativar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  const copy = async () => {
    if (await copyText(attendeeUrl)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <li className="rounded-xl border border-border bg-card overflow-hidden">
      <div className="p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-xl font-semibold text-foreground truncate">{event.name}</h3>
              {event.active ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-500">
                  <ShieldCheck className="w-3.5 h-3.5" /> Acesso aberto
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted border border-border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  <ShieldOff className="w-3.5 h-3.5" /> Pausado
                </span>
              )}
              {isCheckInActive && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 border border-primary/30 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                  <Radio className="w-3.5 h-3.5" /> Check-in ativo
                </span>
              )}
              <span
                className="inline-flex items-center gap-1 rounded-full bg-muted border border-border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                title="Participantes inscritos por este evento"
              >
                <Users className="w-3.5 h-3.5" />
                {countLoading ? '…' : attendeeCount} inscritos
              </span>
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground font-mono">
              /maestro/acesso/<span className="text-foreground">{event.slug}</span>
              &nbsp;·&nbsp;código <span className="text-foreground">{event.access_code}</span>
            </p>
          </div>
        </div>

        <div className="grid gap-2 md:grid-cols-2 md:items-stretch">
          <div className="flex items-center gap-2 rounded-lg bg-muted/50 border border-border h-11 px-3">
            <Ticket className="w-4 h-4 text-muted-foreground shrink-0" />
            <code className="flex-1 text-sm font-mono truncate text-foreground">{attendeeUrl}</code>
            <Button variant="outline" size="sm" className="gap-1.5 shrink-0 h-8 text-sm" onClick={copy}>
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-500" /> Copiado
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-4 h-4" /> Copiar
                </>
              )}
            </Button>
          </div>

          <Button
            variant="default"
            className="gap-2 justify-between h-11 text-sm"
            onClick={() => navigate(`/maestro/admin/events/${event.id}`)}
            aria-label={`Gerenciar evento ${event.name}`}
          >
            <span>Gerenciar evento</span>
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="border-t border-border px-6 py-3 flex items-center justify-between gap-3 flex-wrap bg-muted/30">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">
            {event.active ? 'Evento ativo' : 'Evento desativado'}
          </p>
          <p className="text-xs text-muted-foreground">
            {event.active
              ? `Desativar revoga o acesso de ${countLoading ? '…' : attendeeCount} participante${attendeeCount === 1 ? '' : 's'} (exceto admins).`
              : `Reativar restaura o acesso dos ${countLoading ? '…' : attendeeCount} participante${attendeeCount === 1 ? '' : 's'}.`}
          </p>
        </div>
        <Switch
          checked={event.active}
          disabled={disableEvent.isPending || enableEvent.isPending}
          onCheckedChange={(next) => {
            if (next) {
              enableEvent.mutate();
            } else {
              setConfirmDisable(true);
            }
          }}
          aria-label={event.active ? 'Desativar evento' : 'Ativar evento'}
        />
      </div>

      <AlertDialog open={confirmDisable} onOpenChange={setConfirmDisable}>
        <AlertDialogContent className="maestro-theme dark">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-destructive" />
              Desativar {event.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              O evento fica pausado (link de acesso para de funcionar) e o acesso ao Maestro é
              revogado de <strong>{attendeeCount} participante{attendeeCount === 1 ? '' : 's'}</strong>.
              As contas e os dados ficam preservados — reativar o evento depois restaura o
              acesso automaticamente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={disableEvent.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={disableEvent.isPending}
              onClick={(e) => {
                e.preventDefault();
                disableEvent.mutate();
              }}
            >
              {disableEvent.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Desativar evento'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </li>
  );
}

// ───────────── Create dialog ─────────────

function CreateEventDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [accessCode, setAccessCode] = useState(() => randomCode());
  const [slugTouched, setSlugTouched] = useState(false);

  const reset = () => {
    setName('');
    setSlug('');
    setAccessCode(randomCode());
    setSlugTouched(false);
  };

  const create = useMutation({
    mutationFn: async () => {
      const finalSlug = (slugTouched ? slug : slugify(name)).trim();
      if (!name.trim()) throw new Error('Informe o nome do evento.');
      if (!/^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]$/.test(finalSlug)) {
        throw new Error('Slug inválido — use letras minúsculas, números e hífens.');
      }
      if (accessCode.trim().length < 4) throw new Error('Código muito curto.');
      const { error } = await maestroClient.from('enrollment_events').insert({
        name: name.trim(),
        slug: finalSlug,
        access_code: accessCode.trim(),
        active: true,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['maestro-enrollment-events'] });
      toast({ title: 'Evento criado.' });
      reset();
      onOpenChange(false);
    },
    onError: (err) => {
      toast({
        variant: 'destructive',
        title: 'Não foi possível criar o evento',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      });
    },
  });

  const previewSlug = slugTouched ? slug : slugify(name);

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset();
        onOpenChange(v);
      }}
    >
      <DialogContent className="maestro-theme dark">
        <DialogHeader>
          <DialogTitle>Novo evento</DialogTitle>
          <DialogDescription>
            Um evento gera um link de acesso único. Você define o local (mapa) depois, na página
            de configuração do evento.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="event-name">Nome do evento</Label>
            <Input
              id="event-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Lab Vanguard · Manual 1"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="event-slug">Slug da URL</Label>
            <Input
              id="event-slug"
              value={previewSlug}
              onChange={(e) => {
                setSlug(e.target.value);
                setSlugTouched(true);
              }}
              placeholder="lab-vanguard-manual-1"
            />
            <p className="text-xs text-muted-foreground">
              Aparece na URL: <code>/maestro/acesso/{previewSlug || '…'}</code>
            </p>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="event-code">Código de acesso</Label>
            <div className="flex gap-2">
              <Input
                id="event-code"
                value={accessCode}
                onChange={(e) => setAccessCode(e.target.value.toUpperCase())}
                className="font-mono"
              />
              <Button
                type="button"
                variant="outline"
                onClick={() => setAccessCode(randomCode())}
                className="gap-1.5 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Gerar
              </Button>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={create.isPending}>
            Cancelar
          </Button>
          <Button onClick={() => create.mutate()} disabled={create.isPending}>
            {create.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Criar evento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
