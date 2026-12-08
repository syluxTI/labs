import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  ClipboardCopy,
  KeyRound,
  Loader2,
  Pencil,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
import { useAtlasRole } from '@/hooks/atlas/useAtlasRole';
import { atlasClient } from '@/integrations/supabase/atlas-client';
import { useToast } from '@/hooks/use-toast';
import type { AtlasEnrollmentEvent } from '@/integrations/supabase/atlas-types';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function randomCode(len = 6) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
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
 * Atlas event detail / configuration page — rename, regenerate code, toggle
 * active (revoke/restore access), and delete. Mirrors the Maestro version
 * with venue + retry-bonus + tab strip removed (Atlas events are link + code
 * only for now).
 */
export default function EventDetailPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isAtlasAdmin, isLoading: roleLoading } = useAtlasRole();

  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [confirmRegenCode, setConfirmRegenCode] = useState(false);

  const { data: event, isLoading: eventLoading } = useQuery({
    queryKey: ['atlas-enrollment-event', eventId],
    enabled: !!eventId && isAtlasAdmin,
    queryFn: async (): Promise<AtlasEnrollmentEvent | null> => {
      const { data, error } = await atlasClient
        .from('enrollment_events')
        .select('*')
        .eq('id', eventId!)
        .maybeSingle();
      if (error) throw error;
      return (data as AtlasEnrollmentEvent | null) ?? null;
    },
  });

  const { data: attendeeCount = 0 } = useQuery({
    queryKey: ['atlas-event-attendee-count', eventId],
    enabled: !!eventId && isAtlasAdmin,
    queryFn: async (): Promise<number> => {
      const { count, error } = await atlasClient
        .from('event_enrollments')
        .select('user_id', { count: 'exact', head: true })
        .eq('event_id', eventId!);
      if (error) throw error;
      return count ?? 0;
    },
  });

  const toggleActive = useMutation({
    mutationFn: async (active: boolean) => {
      if (!event) throw new Error('Evento não carregado.');
      const rpcName = active ? 'restore_event_users_access' : 'revoke_event_users_access';
      const { error: rpcErr } = await atlasClient.rpc(rpcName, { p_event_id: event.id });
      if (rpcErr) throw rpcErr;
      const { error } = await atlasClient
        .from('enrollment_events')
        .update({ active })
        .eq('id', event.id);
      if (error) throw error;
    },
    onSuccess: (_data, active) => {
      queryClient.invalidateQueries({ queryKey: ['atlas-enrollment-event', eventId] });
      queryClient.invalidateQueries({ queryKey: ['atlas-enrollment-events'] });
      toast({ title: active ? 'Evento reativado.' : 'Evento desativado.' });
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao alternar acesso',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  const renameEvent = useMutation({
    mutationFn: async (newName: string) => {
      if (!event) throw new Error('Evento não carregado.');
      const trimmed = newName.trim();
      if (!trimmed) throw new Error('Informe um nome.');
      if (trimmed.length > 200) throw new Error('Nome muito longo (máx. 200 caracteres).');
      if (trimmed === event.name) return;
      const { error } = await atlasClient
        .from('enrollment_events')
        .update({ name: trimmed })
        .eq('id', event.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['atlas-enrollment-event', eventId] });
      queryClient.invalidateQueries({ queryKey: ['atlas-enrollment-events'] });
      toast({ title: 'Nome atualizado.' });
      setEditingName(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao renomear',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  const regenerateCode = useMutation({
    mutationFn: async () => {
      if (!event) throw new Error('Evento não carregado.');
      const newCode = randomCode();
      const { error } = await atlasClient
        .from('enrollment_events')
        .update({ access_code: newCode })
        .eq('id', event.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['atlas-enrollment-event', eventId] });
      queryClient.invalidateQueries({ queryKey: ['atlas-enrollment-events'] });
      toast({ title: 'Novo código gerado.' });
      setConfirmRegenCode(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao gerar novo código',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  useEffect(() => {
    if (editingName) setNameDraft(event?.name ?? '');
  }, [editingName, event?.name]);

  const deleteEvent = useMutation({
    mutationFn: async () => {
      if (!event) throw new Error('Evento não carregado.');
      const { error } = await atlasClient.from('enrollment_events').delete().eq('id', event.id);
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['atlas-enrollment-events'] });
      toast({ title: 'Evento excluído.' });
      navigate('/atlas/admin/events');
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao excluir',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  if (roleLoading || eventLoading)
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (!isAtlasAdmin) return <Navigate to="/atlas" replace />;
  if (!event)
    return (
      <div className="max-w-3xl mx-auto py-12 text-center">
        <p className="text-muted-foreground">Evento não encontrado.</p>
        <Button variant="outline" className="mt-4 gap-2" onClick={() => navigate('/atlas/admin/events')}>
          <ArrowLeft className="w-4 h-4" />
          Voltar para a lista
        </Button>
      </div>
    );

  const attendeeUrl = `${window.location.origin}/atlas/acesso/${event.slug}`;

  const copy = async () => {
    if (await copyText(attendeeUrl)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/atlas/admin/events')} className="gap-2">
          <ArrowLeft className="w-4 h-4" /> Eventos
        </Button>
      </div>

      <div className="space-y-4">
        <div>
          {editingName ? (
            <div className="flex items-center gap-2 max-w-2xl">
              <Input
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    renameEvent.mutate(nameDraft);
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    setEditingName(false);
                  }
                }}
                className="text-2xl font-bold h-12"
                placeholder="Nome do evento"
                disabled={renameEvent.isPending}
                autoFocus
              />
              <Button
                size="sm"
                onClick={() => renameEvent.mutate(nameDraft)}
                disabled={renameEvent.isPending || !nameDraft.trim()}
                className="gap-1.5"
              >
                {renameEvent.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                Salvar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditingName(false)}
                disabled={renameEvent.isPending}
                className="gap-1.5"
              >
                <X className="w-4 h-4" />
                Cancelar
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-3 flex-wrap">
              <h2 className="text-3xl font-bold">{event.name}</h2>
              <Button
                variant="ghost"
                size="sm"
                className="gap-1.5 text-muted-foreground"
                onClick={() => setEditingName(true)}
                aria-label="Renomear evento"
              >
                <Pencil className="w-3.5 h-3.5" />
                Renomear
              </Button>
            </div>
          )}
          <p className="text-xs text-muted-foreground font-mono mt-1">
            /atlas/acesso/<span className="text-foreground">{event.slug}</span>
          </p>
        </div>

        <div className="flex border-b border-border">
          <span className="px-4 py-2 text-sm font-semibold border-b-2 border-primary -mb-px text-foreground">
            Configuração
          </span>
          <Link
            to={`/atlas/admin/events/${event.id}/usuarios`}
            className="px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground inline-flex items-center gap-2"
          >
            <Users className="w-3.5 h-3.5" />
            Usuários ({attendeeCount}) →
          </Link>
        </div>
      </div>

      <section className="rounded-xl border border-border bg-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Ticket className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-semibold">Link e código de acesso</h3>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-muted/50 border border-border h-10 px-3">
          <code className="flex-1 text-xs font-mono truncate text-foreground">{attendeeUrl}</code>
          <Button variant="outline" size="sm" className="gap-1.5 shrink-0 h-7" onClick={copy}>
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-500" /> Copiado
              </>
            ) : (
              <>
                <ClipboardCopy className="w-3.5 h-3.5" /> Copiar
              </>
            )}
          </Button>
        </div>
        <div className="flex items-center gap-2 rounded-lg bg-muted/50 border border-border h-10 px-3">
          <KeyRound className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          <span className="text-xs text-muted-foreground shrink-0">Código:</span>
          <code className="flex-1 text-sm font-mono font-semibold text-foreground tracking-wider">
            {event.access_code}
          </code>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 shrink-0 h-7"
            onClick={() => setConfirmRegenCode(true)}
            disabled={regenerateCode.isPending}
            aria-label="Gerar novo código de acesso"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Gerar novo
          </Button>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-5 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2">
            {event.active ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-500">
                <ShieldCheck className="w-3 h-3" /> Acesso aberto
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-muted border border-border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                <ShieldOff className="w-3 h-3" /> Pausado
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Pausar fecha o link de inscrição e revoga o acesso dos participantes já inscritos.
            Reativar restaura o acesso automaticamente (admins não são afetados em nenhum caso).
          </p>
        </div>
        <Switch
          checked={event.active}
          disabled={toggleActive.isPending}
          onCheckedChange={(v) => toggleActive.mutate(v)}
        />
      </section>

      <section className="rounded-xl border border-destructive/30 bg-destructive/5 p-5 flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Excluir evento</h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-xl">
            Remove o evento permanentemente <strong>e revoga o acesso de todos os
            participantes</strong> (exceto admins). As contas continuam existindo, mas
            não conseguem mais entrar no Atlas.
          </p>
        </div>
        <Button
          variant="outline"
          className="gap-2 text-destructive hover:bg-destructive/10 border-destructive/30 shrink-0"
          onClick={() => setConfirmDelete(true)}
          disabled={deleteEvent.isPending}
        >
          <Trash2 className="w-4 h-4" />
          Excluir evento
        </Button>
      </section>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent className="atlas-theme dark">
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir {event.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove o evento e seu link de acesso, e <strong>revoga o acesso ao Atlas
              de todos os {attendeeCount} participante{attendeeCount === 1 ? '' : 's'}</strong>{' '}
              inscrito{attendeeCount === 1 ? '' : 's'} (exceto admins). As contas e os dados
              dos participantes ficam preservados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteEvent.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteEvent.isPending}
              onClick={(e) => {
                e.preventDefault();
                deleteEvent.mutate();
              }}
            >
              {deleteEvent.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Excluir'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={confirmRegenCode} onOpenChange={setConfirmRegenCode}>
        <AlertDialogContent className="atlas-theme dark">
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-500" />
              Gerar novo código de acesso?
            </AlertDialogTitle>
            <AlertDialogDescription>
              O código atual <code className="font-mono font-semibold text-foreground">{event.access_code}</code>{' '}
              deixa de funcionar imediatamente. Quem ainda não se inscreveu vai precisar do
              novo código. O link <code className="font-mono">/atlas/acesso/{event.slug}</code>{' '}
              permanece o mesmo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={regenerateCode.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              disabled={regenerateCode.isPending}
              onClick={(e) => {
                e.preventDefault();
                regenerateCode.mutate();
              }}
            >
              {regenerateCode.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                'Gerar novo código'
              )}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
