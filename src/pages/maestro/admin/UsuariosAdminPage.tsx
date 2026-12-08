import { useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCopy,
  KeyRound,
  Loader2,
  Mail,
  Plus,
  Search,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { supabase } from '@/integrations/supabase/client';
import { fetchEffectiveAccess } from '@/lib/effective-access';
import { useToast } from '@/hooks/use-toast';
import {
  MaestroUserList,
  MaestroEditUserDialog,
  MaestroRevokeAccessDialog,
  MaestroUpgradeToPaidDialog,
  type MaestroUserRow,
} from '@/components/maestro/admin/MaestroUserList';

interface EventLite {
  id: string;
  name: string;
  slug: string;
}

const ORIGIN_FILTER_ALL = '__all__';
const ORIGIN_FILTER_PAID = '__paid__';

const ADMIN_USERS_QUERY_KEY = ['maestro-admin-users'] as const;

/**
 * Cross-event Maestro users page. Shows every user with active product_access
 * for Maestro, with origin badges resolved by cohort-extension membership:
 *  - row in `maestro.event_enrollments` → `event` (with that event's name)
 *  - row in `maestro.paid_subscriptions` → `paid` (Pago / Direto)
 *
 * Per-event drill-down lives at /maestro/admin/events/:eventId/usuarios; this
 * page is the global "find any user fast" view. Retentativa bônus is per
 * event and lives on each event's detail page, not here.
 */
export default function UsuariosAdminPage() {
  const navigate = useNavigate();
  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const [search, setSearch] = useState('');
  const [originFilter, setOriginFilter] = useState<string>(ORIGIN_FILTER_ALL);
  const [editing, setEditing] = useState<MaestroUserRow | null>(null);
  const [granting, setGranting] = useState(false);
  const [revoking, setRevoking] = useState<MaestroUserRow | null>(null);
  const [upgrading, setUpgrading] = useState<MaestroUserRow | null>(null);

  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: ADMIN_USERS_QUERY_KEY,
    queryFn: async (): Promise<MaestroUserRow[]> => {
      // 1. Acesso Maestro ativo — restringe a listagem (Fase 2 TI-390:
      //    consulta direta users_companies ⋈ company_entitlements).
      const accessRows = await fetchEffectiveAccess({ product: 'maestro' });
      const access = accessRows.map((a) => ({
        user_id: a.user_id,
        started_at: a.granted_at,
      }));
      const userIds = (access ?? []).map((a) => a.user_id);
      if (userIds.length === 0) return [];

      // 2. Profiles + cohort metadata + roles in parallel. BRL-223 Fase 2b:
      //    maestro.business_profiles foi quarentenada — pessoa vem de
      //    public.profiles e o nome da empresa de public.companies (via
      //    profiles.company_id); cohort segue determinado pela thin extension
      //    table (event_enrollments XOR paid_subscriptions).
      // Roles read from shared.user_roles_v2 scoped to product='maestro'.
      const [enrollmentsRes, paidRes, rolesRes, profilesRes] = await Promise.all([
        maestroClient
          .from('event_enrollments')
          .select('user_id, event_id')
          .in('user_id', userIds),
        maestroClient
          .from('paid_subscriptions')
          .select('user_id')
          .in('user_id', userIds),
        supabase
          .schema('shared')
          .from('user_roles_v2')
          .select('user_id, role')
          .eq('product', 'maestro')
          .in('user_id', userIds),
        supabase.from('profiles').select('id, full_name, email, phone, company_id').in('id', userIds),
      ]);
      if (enrollmentsRes.error) throw enrollmentsRes.error;
      if (paidRes.error) throw paidRes.error;
      if (rolesRes.error) throw rolesRes.error;
      if (profilesRes.error) throw profilesRes.error;

      // 3. Resolve event metadata + company names referenced by the profiles.
      const eventIds = Array.from(
        new Set((enrollmentsRes.data ?? []).map((e) => e.event_id)),
      );
      const companyIds = Array.from(
        new Set((profilesRes.data ?? []).map((p) => p.company_id).filter(Boolean)),
      ) as string[];
      const [eventsRes, companiesRes] = await Promise.all([
        eventIds.length
          ? maestroClient
              .from('enrollment_events')
              .select('id, name, slug')
              .in('id', eventIds)
          : Promise.resolve({ data: [] as EventLite[], error: null }),
        companyIds.length
          ? supabase.from('companies').select('id, name').in('id', companyIds)
          : Promise.resolve({ data: [] as Array<{ id: string; name: string | null }>, error: null }),
      ]);
      if (eventsRes.error) throw eventsRes.error;
      if (companiesRes.error) throw companiesRes.error;

      // 4. Compose.
      const companyById = new Map(
        (companiesRes.data ?? []).map((c) => [c.id, c.name ?? null]),
      );
      const enrollmentByUser = new Map(
        (enrollmentsRes.data ?? []).map((e) => [e.user_id, e.event_id]),
      );
      const paidUserIds = new Set((paidRes.data ?? []).map((p) => p.user_id));
      // v2 vocabulary: 'admin' stays 'admin', 'client' (the v2 replacement
      // for legacy 'student') maps back to 'student' for the MaestroUserRow
      // public type. Anything else (consultant/cs) wouldn't appear for the
      // maestro product but is filtered out defensively.
      const roleById = new Map<string, 'admin' | 'student'>();
      for (const r of rolesRes.data ?? []) {
        if (r.role === 'admin') roleById.set(r.user_id, 'admin');
        else if (r.role === 'client') roleById.set(r.user_id, 'student');
      }
      const profileById = new Map((profilesRes.data ?? []).map((p) => [p.id, p]));
      const eventById = new Map((eventsRes.data ?? []).map((e) => [e.id, e]));
      const accessByUser = new Map((access ?? []).map((a) => [a.user_id, a.started_at]));

      return userIds
        .map((id): MaestroUserRow | null => {
          const profile = profileById.get(id);
          const enrollmentEventId = enrollmentByUser.get(id) ?? null;
          const event = enrollmentEventId ? eventById.get(enrollmentEventId) : null;
          const isPaid = paidUserIds.has(id);

          const email = profile?.email ?? '';
          if (!email) return null;

          // Cohort: event takes precedence (XOR trigger guarantees mutual
          // exclusivity; if both flags somehow present, prefer event for
          // visibility — admin can investigate). Users with neither cohort
          // marker (likely Maestro admins with no enrollment) get skipped.
          let origin: MaestroUserRow['origin'];
          if (event) {
            origin = { kind: 'event', eventId: event.id, eventName: event.name, eventSlug: event.slug };
          } else if (enrollmentEventId) {
            origin = { kind: 'event', eventId: enrollmentEventId, eventName: '—', eventSlug: '' };
          } else if (isPaid) {
            origin = { kind: 'paid' };
          } else {
            return null;
          }

          return {
            user_id: id,
            email,
            full_name: profile?.full_name ?? null,
            phone: profile?.phone ?? null,
            company_name: profile?.company_id ? companyById.get(profile.company_id) ?? null : null,
            role: roleById.get(id) ?? null,
            granted_at: accessByUser.get(id) ?? '',
            origin,
          };
        })
        .filter((u): u is MaestroUserRow => u !== null)
        .sort((a, b) => (b.granted_at ?? '').localeCompare(a.granted_at ?? ''));
    },
    enabled: isMaestroAdmin,
  });

  // All known events — populates the filter dropdown so events with zero
  // users still appear (admin can switch to them while empty).
  const { data: allEvents = [] } = useQuery({
    queryKey: ['maestro-enrollment-events-list'],
    queryFn: async (): Promise<EventLite[]> => {
      const { data, error } = await maestroClient
        .from('enrollment_events')
        .select('id, name, slug')
        .order('created_at', { ascending: false });
      if (error) throw error;
      return data as EventLite[];
    },
    enabled: isMaestroAdmin,
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (originFilter === ORIGIN_FILTER_PAID && u.origin.kind !== 'paid') return false;
      if (
        originFilter !== ORIGIN_FILTER_ALL &&
        originFilter !== ORIGIN_FILTER_PAID &&
        (u.origin.kind !== 'event' || u.origin.eventId !== originFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        u.email.toLowerCase().includes(q) ||
        (u.full_name ?? '').toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q) ||
        (u.company_name ?? '').toLowerCase().includes(q)
      );
    });
  }, [users, search, originFilter]);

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
          <h2 className="text-3xl font-bold">Usuários</h2>
          <p className="text-muted-foreground mt-1 max-w-2xl">
            Visão global de todos os usuários do MaestroIA. Para gerenciar um evento específico
            (configuração + retentativa + lista de inscritos), abra-o em <strong>Eventos</strong>.
          </p>
        </div>
        <Button variant="secondary" className="gap-2 shrink-0" onClick={() => setGranting(true)}>
          <Plus className="w-4 h-4" />
          Conceder Maestro
        </Button>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, e-mail, telefone ou empresa…"
            className="pl-9"
          />
        </div>
        <Select value={originFilter} onValueChange={setOriginFilter}>
          <SelectTrigger className="w-[220px] shrink-0">
            <SelectValue placeholder="Filtrar por origem" />
          </SelectTrigger>
          <SelectContent className="maestro-theme dark">
            <SelectItem value={ORIGIN_FILTER_ALL}>Todos</SelectItem>
            <SelectItem value={ORIGIN_FILTER_PAID}>Pago / Direto</SelectItem>
            {allEvents.map((e) => (
              <SelectItem key={e.id} value={e.id}>
                Evento: {e.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {usersLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-muted/30 py-14 text-center">
          <Sparkles className="w-8 h-8 mx-auto text-primary/60 mb-3" />
          <p className="text-sm text-muted-foreground">
            {users.length === 0
              ? 'Nenhum usuário do Maestro ainda.'
              : 'Nenhum usuário corresponde à busca.'}
          </p>
        </div>
      ) : (
        <MaestroUserList
          users={filtered}
          onEdit={setEditing}
          onRevoke={setRevoking}
          onUpgrade={setUpgrading}
        />
      )}

      <MaestroEditUserDialog
        user={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        invalidateKeys={[ADMIN_USERS_QUERY_KEY]}
      />
      <GrantUserDialog open={granting} onOpenChange={setGranting} />
      <MaestroRevokeAccessDialog
        user={revoking}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
        invalidateKeys={[ADMIN_USERS_QUERY_KEY]}
      />
      <MaestroUpgradeToPaidDialog
        user={upgrading}
        onOpenChange={(open) => {
          if (!open) setUpgrading(null);
        }}
        invalidateKeys={[ADMIN_USERS_QUERY_KEY]}
      />
    </div>
  );
}

// ───────────── Grant Maestro to a paid user ─────────────

function GrantUserDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [magiclink, setMagiclink] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setEmail('');
      setFullName('');
      setMagiclink(null);
      setLinkCopied(false);
      setConflictMessage(null);
    }
  }, [open]);

  const grant = useMutation({
    mutationFn: async () => {
      setConflictMessage(null);
      const cleanEmail = email.trim().toLowerCase();
      const cleanName = fullName.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        throw new Error('Informe um e-mail válido.');
      }
      if (cleanName.length < 2) {
        throw new Error('Informe o nome completo do cliente.');
      }
      const { data, error } = await supabase.functions.invoke('maestro-admin-grant', {
        body: { email: cleanEmail, full_name: cleanName },
      });

      // Edge function returned an error response. The XOR violation comes
      // back as { code: 'ALREADY_EVENT_USER', error: '...' } with HTTP 409;
      // surface that inline so the admin knows what to do.
      const body = data as { error?: string; code?: string } | null;
      if (error || body?.error) {
        if (body?.code === 'ALREADY_EVENT_USER' && body.error) {
          setConflictMessage(body.error);
          return null;
        }
        const msg = body?.error ?? error?.message ?? 'Não foi possível conceder o acesso.';
        throw new Error(msg);
      }
      return data as {
        user_id: string;
        email: string;
        created: boolean;
        magiclink: string | null;
      };
    },
    onSuccess: (data) => {
      if (!data) return; // conflict already handled
      queryClient.invalidateQueries({ queryKey: ADMIN_USERS_QUERY_KEY });
      setMagiclink(data.magiclink);
      toast({
        title: data.created ? 'Acesso concedido — usuário criado.' : 'Acesso reconcedido.',
        description: data.magiclink
          ? 'Copie o link de acesso e compartilhe com o cliente.'
          : 'Usuário já tinha conta — peça que use a senha existente ou "Esqueci minha senha".',
      });
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao conceder acesso',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  const copyLink = async () => {
    if (!magiclink) return;
    try {
      await navigator.clipboard.writeText(magiclink);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 1800);
    } catch {
      toast({ variant: 'destructive', title: 'Não foi possível copiar — selecione manualmente.' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="maestro-theme dark">
        <DialogHeader>
          <DialogTitle>Conceder acesso ao Maestro</DialogTitle>
          <DialogDescription>
            Para clientes pagos / diretos. Cria a conta (se não existir), libera o produto e
            gera um link de acesso para você compartilhar.
          </DialogDescription>
        </DialogHeader>

        {magiclink ? (
          <div className="space-y-4 py-2">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 flex items-start gap-2 text-sm">
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
              <p className="text-foreground">
                Acesso liberado para <strong>{email}</strong>.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label className="flex items-center gap-1.5 text-xs">
                <KeyRound className="w-3 h-3" /> Link de acesso (válido por 1 hora)
              </Label>
              <div className="flex gap-2">
                <Input value={magiclink} readOnly className="font-mono text-xs" />
                <Button variant="outline" onClick={copyLink} className="gap-1.5 shrink-0">
                  {linkCopied ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <ClipboardCopy className="w-3.5 h-3.5" />
                      Copiar
                    </>
                  )}
                </Button>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Este link só aparece uma vez. Copie agora e envie ao cliente.
              </p>
            </div>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="grant-email" className="flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" /> E-mail
              </Label>
              <Input
                id="grant-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="cliente@empresa.com"
                disabled={grant.isPending}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="grant-name">Nome completo</Label>
              <Input
                id="grant-name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Maria Silva"
                disabled={grant.isPending}
              />
            </div>
            {conflictMessage && (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-3 text-sm text-foreground">
                {conflictMessage}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          {magiclink ? (
            <Button onClick={() => onOpenChange(false)}>Fechar</Button>
          ) : (
            <>
              <Button
                variant="ghost"
                onClick={() => onOpenChange(false)}
                disabled={grant.isPending}
              >
                Cancelar
              </Button>
              <Button onClick={() => grant.mutate()} disabled={grant.isPending}>
                {grant.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'Conceder acesso'
                )}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
