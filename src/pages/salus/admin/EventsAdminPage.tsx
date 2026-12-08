import { useState } from 'react';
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
import { useSalusRole } from '@/hooks/salus/useSalusRole';
import { salusClient } from '@/integrations/supabase/salus-client';
import { useToast } from '@/hooks/use-toast';
import type { SalusEnrollmentEvent } from '@/integrations/supabase/salus-types';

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

/**
 * Pulso events list. Each card shows name, status, attendee count, copy link,
 * and a "Gerenciar evento →" action that drills into the detail page.
 * Mirrors /maestro/admin/events with the Pulso-specific bits stripped (no
 * venue picker or retry-bonus toggle — Pulso events are link + code only).
 */
export default function EventsAdminPage() {
  const navigate = useNavigate();
  const { isSalusAdmin, isLoading: roleLoading } = useSalusRole();
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: events = [], isLoading: eventsLoading } = useQuery({
    queryKey: ['salus-enrollment-events'],
    queryFn: async () => {
      const { data, error } = await salusClient
        .from('enrollment_events')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as SalusEnrollmentEvent[];
    },
    enabled: isSalusAdmin,
  });

  if (roleLoading)
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (!isSalusAdmin) return <Navigate to="/pulso" replace />;

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/pulso')} className="gap-2">
          <ArrowLeft className="w-4 h-4" /> Voltar
        </Button>
      </div>

      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h2 className="text-3xl font-bold">Eventos</h2>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            Cada evento tem um link de acesso e um código. Clique em{' '}
            <strong>Gerenciar evento</strong> para editar e ver participantes.
          </p>
        </div>
        <Button variant="secondary" className="gap-2 shrink-0" onClick={() => setDialogOpen(true)}>
          <Plus className="w-4 h-4" /> Novo evento
        </Button>
      </div>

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
            <EventCard key={e.id} event={e} />
          ))}
        </ul>
      )}

      <CreateEventDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </div>
  );
}

function EventCard({ event }: { event: SalusEnrollmentEvent }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [confirmDisable, setConfirmDisable] = useState(false);
  const attendeeUrl = `${window.location.origin}/pulso/acesso/${event.slug}`;

  const { data: attendeeCount = 0, isLoading: countLoading } = useQuery({
    queryKey: ['salus-event-attendee-count', event.id],
    queryFn: async (): Promise<number> => {
      const { count, error } = await salusClient
        .from('event_enrollments')
        .select('user_id', { count: 'exact', head: true })
        .eq('event_id', event.id);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const disableEvent = useMutation({
    mutationFn: async (): Promise<number> => {
      const { data: revokedCount, error: revokeErr } = await salusClient.rpc(
        'revoke_event_users_access',
        { p_event_id: event.id },
      );
      if (revokeErr) throw revokeErr;
      const { error: updateErr } = await salusClient
        .from('enrollment_events')
        .update({ active: false })
        .eq('id', event.id);
      if (updateErr) throw updateErr;
      return (revokedCount as number | null) ?? 0;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['salus-enrollment-events'] });
      queryClient.invalidateQueries({ queryKey: ['salus-event-attendee-count', event.id] });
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

  const enableEvent = useMutation({
    mutationFn: async (): Promise<number> => {
      const { data: restoredCount, error: restoreErr } = await salusClient.rpc(
        'restore_event_users_access',
        { p_event_id: event.id },
      );
      if (restoreErr) throw restoreErr;
      const { error: updateErr } = await salusClient
        .from('enrollment_events')
        .update({ active: true })
        .eq('id', event.id);
      if (updateErr) throw updateErr;
      return (restoredCount as number | null) ?? 0;
    },
    onSuccess: (count) => {
      queryClient.invalidateQueries({ queryKey: ['salus-enrollment-events'] });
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
              <span
                className="inline-flex items-center gap-1 rounded-full bg-muted border border-border px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground"
                title="Participantes inscritos por este evento"
              >
                <Users className="w-3.5 h-3.5" />
                {countLoading ? '…' : attendeeCount} inscritos
              </span>
            </div>
            <p className="mt-1.5 text-sm text-muted-foreground font-mono">
              /pulso/acesso/<span className="text-foreground">{event.slug}</span>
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
            onClick={() => navigate(`/pulso/admin/events/${event.id}`)}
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
        <AlertDialogContent className="salus-theme dark">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-destructive" />
              Desativar {event.name}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              O evento fica pausado (link de acesso para de funcionar) e o acesso ao Pulso é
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
      const { error } = await salusClient.from('enrollment_events').insert({
        name: name.trim(),
        slug: finalSlug,
        access_code: accessCode.trim(),
        active: true,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['salus-enrollment-events'] });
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
      <DialogContent className="salus-theme dark">
        <DialogHeader>
          <DialogTitle>Novo evento</DialogTitle>
          <DialogDescription>
            Um evento gera um link e um código de acesso únicos. O nome e o slug aparecem
            na URL de credenciamento.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="event-name">Nome do evento</Label>
            <Input
              id="event-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex: Pulso Focus · Turma 1"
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
              placeholder="salus-focus-turma-1"
            />
            <p className="text-xs text-muted-foreground">
              Aparece na URL: <code>/pulso/acesso/{previewSlug || '…'}</code>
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
