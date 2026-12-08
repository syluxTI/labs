import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Download,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Search,
  ShieldOff,
  Sparkles,
  Users,
} from 'lucide-react';
import * as XLSX from 'xlsx';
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
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { drawButton } from 'pdf-lib';

interface EnrollmentEventLite {
  id: string;
  name: string;
  slug: string;
}

interface AtlasUserRow {
  user_id: string;
  email: string;
  full_name: string | null;
  phone: string | null;
  // Fase 2c: a empresa mora em shared.companies; guardamos o id para poder
  // editar o nome dela junto com os dados da pessoa.
  company_id: string | null;
  company_name: string | null;
  role: 'admin' | 'student' | null;
  enrolled_at: string;
}

// PostgREST + Cloudflare cap query string length, so a `?user_id=in.(...)`
// list of UUIDs has to be batched.
const ID_CHUNK = 100;
function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}
async function fetchAllChunks<T>(ids: string[], runner: (slice: string[]) => Promise<T[]>): Promise<T[]> {
  if (ids.length === 0) return [];
  const slices = chunk(ids, ID_CHUNK);
  const results = await Promise.all(slices.map(runner));
  return results.flat();
}

/**
 * Per-event users page: lists everyone enrolled via a specific event with
 * edit + revoke actions per row. Sister route to the event detail page; tab
 * strip switches between Configuração and Usuários.
 */
export default function EventUsuariosPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { isAtlasAdmin, isLoading: roleLoading } = useAtlasRole();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<AtlasUserRow | null>(null);
  const [revoking, setRevoking] = useState<AtlasUserRow | null>(null);

  const { data: event } = useQuery({
    queryKey: ['atlas-enrollment-event', eventId],
    enabled: !!eventId && isAtlasAdmin,
    queryFn: async (): Promise<EnrollmentEventLite | null> => {
      const { data, error } = await atlasClient
        .from('enrollment_events')
        .select('id, name, slug')
        .eq('id', eventId!)
        .maybeSingle();
      if (error) throw error;
      return (data as EnrollmentEventLite | null) ?? null;
    },
  });

  const eventUsersKey = useMemo(() => ['atlas-event-users', eventId] as const, [eventId]);

  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: eventUsersKey,
    enabled: !!eventId && isAtlasAdmin,
    queryFn: async (): Promise<AtlasUserRow[]> => {
      const { data: enrollments, error: enrErr } = await atlasClient
        .from('event_enrollments')
        .select('user_id, enrolled_at')
        .eq('event_id', eventId!);
      if (enrErr) throw enrErr;
      const enrolledIds = (enrollments ?? []).map((e) => e.user_id);
      if (enrolledIds.length === 0) return [];

      const [businessRows, roleRows] = await Promise.all([
        // Fase 2c: pessoa e empresa vêm do shared. O nome da empresa mora em
        // shared.companies, alcançado pelo profiles.company_id.
        fetchAllChunks(enrolledIds, async (slice) => {
          // Fase 3 TI-390: company_id é sintetizado na VIEW public.profiles
          // (primeira pertença em users_companies); o nome da empresa é
          // buscado à parte (sem embed — a view não tem FK).
          const { data, error } = await supabase
            .from('profiles')
            .select('id, full_name, email, phone, company_id')
            .in('id', slice);
          if (error) throw error;
          const rows = (data ?? []) as Array<{
            id: string; full_name: string | null; email: string | null;
            phone: string | null; company_id: string | null;
          }>;
          const cids = Array.from(new Set(rows.map((p) => p.company_id).filter(Boolean))) as string[];
          const nameById = new Map<string, string>();
          if (cids.length > 0) {
            const { data: comps } = await supabase
              .from('companies')
              .select('id, name')
              .in('id', cids);
            for (const c of comps ?? []) nameById.set(c.id as string, c.name as string);
          }
          return rows.map((p) => ({
            user_id: p.id,
            full_name: p.full_name,
            email: p.email,
            phone: p.phone,
            company_id: p.company_id,
            company_name: p.company_id ? nameById.get(p.company_id) ?? null : null,
          }));
        }),
        fetchAllChunks(enrolledIds, async (slice) => {
          const { data, error } = await supabase
            .schema('shared')
            .from('user_roles_v2')
            .select('user_id, role')
            .eq('product', 'atlas')
            .in('user_id', slice);
          if (error) throw error;
          return data ?? [];
        
        }),
      ]);

      const businessById = new Map(businessRows.map((b) => [b.user_id, b]));
      const roleById = new Map<string, 'admin' | 'student'>();
      for (const r of roleRows) {
        if (r.role === 'admin') roleById.set(r.user_id, 'admin');
        else if (r.role === 'client') roleById.set(r.user_id, 'student');
      }
      const enrolledAtByUser = new Map(
        (enrollments ?? []).map((e) => [e.user_id, e.enrolled_at]),
      );

      return enrolledIds
        .map((userId): AtlasUserRow | null => {
          const business = businessById.get(userId);
          if (!business?.email) return null;
          return {
            user_id: userId,
            email: business.email,
            full_name: business.full_name ?? null,
            phone: business.phone ?? null,
            company_id: business.company_id ?? null,
            company_name: business.company_name ?? null,
            role: roleById.get(userId) ?? null,
            enrolled_at: enrolledAtByUser.get(userId) ?? '',
          };
        })
        .filter((u): u is AtlasUserRow => u !== null)
        .sort((a, b) => (b.enrolled_at ?? '').localeCompare(a.enrolled_at ?? ''));
    },
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.email.toLowerCase().includes(q) ||
        (u.full_name ?? '').toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q) ||
        (u.company_name ?? '').toLowerCase().includes(q),
    );
  }, [users, search]);

  if (roleLoading)
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  if (!isAtlasAdmin) return <Navigate to="/atlas" replace />;

  const exportXlsx = () => {
    if (filtered.length === 0) return;
    const rows = filtered.map((u) => ({
      'Nome completo': u.full_name ?? '',
      'E-mail': u.email,
      'Telefone': u.phone ?? '',
      'Empresa': u.company_name ?? '',
      'Papel': u.role ?? '',
      'Inscrito em': u.enrolled_at ? new Date(u.enrolled_at).toISOString() : '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 28 }, { wch: 32 }, { wch: 18 }, { wch: 28 }, { wch: 12 }, { wch: 22 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Usuários');
    const slug = event?.slug ?? 'evento';
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `usuarios-atlas-${slug}-${stamp}.xlsx`);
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
          <h2 className="text-3xl font-bold flex items-center gap-3">{event?.name ?? '…'}</h2>
          {event && (
            <p className="text-xs text-muted-foreground font-mono mt-1">
              /atlas/acesso/<span className="text-foreground">{event.slug}</span>
            </p>
          )}
        </div>

        <div className="flex border-b border-border">
          <Link
            to={`/atlas/admin/events/${eventId}`}
            className="px-4 py-2 text-sm font-semibold text-muted-foreground hover:text-foreground inline-flex items-center gap-2"
          >
            ← Configuração
          </Link>
          <span className="px-4 py-2 text-sm font-semibold border-b-2 border-primary -mb-px text-foreground inline-flex items-center gap-2">
            <Users className="w-3.5 h-3.5" />
            Usuários ({usersLoading ? '…' : users.length})
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, e-mail, telefone ou empresa…"
            className="pl-9"
          />
        </div>
        <Button
          variant="outline"
          size="default"
          onClick={exportXlsx}
          disabled={filtered.length === 0 || usersLoading}
          className="gap-2 shrink-0"
        >
          <Download className="w-4 h-4" />
          Exportar XLS
        </Button>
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
              ? 'Ninguém se inscreveu por este evento ainda. Compartilhe o link de acesso.'
              : 'Nenhum usuário corresponde à busca.'}
          </p>
        </div>
      ) : (
        <div className="max-h-[65vh] overflow-y-auto pr-2">
          <UserList users={filtered} onEdit={setEditing} onRevoke={setRevoking} />
        </div>
      )}

      <EditUserDialog
        user={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        invalidateKey={eventUsersKey}
      />
      <RevokeAccessDialog
        user={revoking}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
        invalidateKey={eventUsersKey}
      />
    </div>
  );
}

function UserList({
  users,
  onEdit,
  onRevoke,
}: {
  users: AtlasUserRow[];
  onEdit: (u: AtlasUserRow) => void;
  onRevoke: (u: AtlasUserRow) => void;
}) {
  return (
    <ul className="space-y-2">
      {users.map((u) => (
        <li
          key={u.user_id}
          className="rounded-lg border border-border bg-card p-4 flex items-center gap-4 flex-wrap"
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="font-semibold text-foreground truncate">
                {u.full_name || <span className="text-muted-foreground italic">Sem nome</span>}
              </p>
              {u.role === 'admin' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-primary/15 border border-primary/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                  Admin
                </span>
              )}
              {u.role === null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-muted border border-border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  Acesso revogado
                </span>
              )}
            </div>
            <div className="mt-1 flex items-center gap-4 flex-wrap text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3 h-3" /> {u.email}
              </span>
              {u.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" /> {u.phone}
                </span>
              )}
              {u.company_name && (
                <span className="inline-flex items-center gap-1 truncate">
                  · {u.company_name}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button variant="outline" size="sm" className="gap-1.5 h-8" onClick={() => onEdit(u)}>
              <Pencil className="w-3.5 h-3.5" /> Editar
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 h-8 text-destructive hover:bg-destructive/10 border-destructive/30"
              onClick={() => onRevoke(u)}
              disabled={u.role === 'admin' || u.role === null}
              title={u.role === 'admin' ? 'Admins não podem ter o acesso revogado por aqui.' : undefined}
            >
              <ShieldOff className="w-3.5 h-3.5" /> Revogar
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}

function EditUserDialog({
  user,
  onOpenChange,
  invalidateKey,
}: {
  user: AtlasUserRow | null;
  onOpenChange: (open: boolean) => void;
  invalidateKey: readonly unknown[];
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [companyName, setCompanyName] = useState('');

  const open = !!user;

  // Re-seed fields when dialog opens for a new user.
  useMemo(() => {
    if (user) {
      setFullName(user.full_name ?? '');
      setPhone(user.phone ?? '');
      setCompanyName(user.company_name ?? '');
    }
  }, [user]);

  const save = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sem usuário.');
      // Fase 2c: pessoa em shared.profiles, nome da empresa em shared.companies.
      const { error } = await supabase
        .schema('shared')
        .from('profiles')
        .update({
          full_name: fullName.trim() || null,
          phone: phone.trim() || null,
        })
        .eq('id', user.user_id);
      if (error) throw error;

      const nextCompanyName = companyName.trim() || null;
      if (user.company_id && nextCompanyName) {
        const { error: compErr } = await supabase
          .schema('shared')
          .from('companies')
          .update({ name: nextCompanyName })
          .eq('id', user.company_id);
        if (compErr) throw compErr;
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: invalidateKey });
      toast({ title: 'Dados atualizados.' });
      onOpenChange(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao salvar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="atlas-theme dark">
        <DialogHeader>
          <DialogTitle>Editar dados do usuário</DialogTitle>
          <DialogDescription>
            Atualiza o cadastro em <code>shared.profiles + shared.companies</code>. O e-mail (login) não
            pode ser editado por aqui.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="edit-email">E-mail (somente leitura)</Label>
            <Input id="edit-email" value={user?.email ?? ''} readOnly disabled />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-name">Nome completo</Label>
            <Input
              id="edit-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Nome completo"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-phone">WhatsApp</Label>
            <Input
              id="edit-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(11) 90000-0000"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="edit-company">Empresa</Label>
            <Input
              id="edit-company"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              placeholder="Nome da empresa"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={save.isPending}>
            Cancelar
          </Button>
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            {save.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Salvar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RevokeAccessDialog({
  user,
  onOpenChange,
  invalidateKey,
}: {
  user: AtlasUserRow | null;
  onOpenChange: (open: boolean) => void;
  invalidateKey: readonly unknown[];
}) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const open = !!user;

  const revoke = useMutation({
    mutationFn: async () => {
      if (!user) throw new Error('Sem usuário.');
      const { error } = await atlasClient.rpc('revoke_user_access', { p_user_id: user.user_id });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: invalidateKey });
      toast({ title: 'Acesso revogado.' });
      onOpenChange(false);
    },
    onError: (err) =>
      toast({
        variant: 'destructive',
        title: 'Erro ao revogar',
        description: err instanceof Error ? err.message : 'Tente novamente.',
      }),
  });

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="atlas-theme dark">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-destructive" />
            Revogar acesso de {user?.full_name || user?.email}?
          </AlertDialogTitle>
          <AlertDialogDescription>
            O acesso ao Atlas será revogado imediatamente. A conta e os dados ficam preservados;
            só o login para de funcionar até que um admin reative o evento ou conceda acesso
            manualmente.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={revoke.isPending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            disabled={revoke.isPending}
            onClick={(e) => {
              e.preventDefault();
              revoke.mutate();
            }}
          >
            {revoke.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Revogar acesso'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
