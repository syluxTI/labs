import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Download, Loader2, Search, Sparkles, Users } from 'lucide-react';
import * as XLSX from 'xlsx';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { supabase } from '@/integrations/supabase/client';
import { fetchEffectiveAccess } from '@/lib/effective-access';
import {
  MaestroUserList,
  MaestroEditUserDialog,
  MaestroRevokeAccessDialog,
  MaestroUpgradeToPaidDialog,
  type MaestroUserRow,
} from '@/components/maestro/admin/MaestroUserList';
import { formatBrPhoneDisplay } from '@/lib/br-phone';

interface EnrollmentEventLite {
  id: string;
  name: string;
  slug: string;
}

// PostgREST + Cloudflare cap query string length, so a `?user_id=in.(...)`
// list of UUIDs has to be batched. 100 UUIDs is ~3.7 KB — well under any
// upstream limit and large enough that round-trips stay cheap.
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
 * Per-event users page: lists everyone enrolled via a specific event. Sister
 * route to `/maestro/admin/events/:eventId` (Configuração tab); both are
 * scoped to the same event id.
 */
export default function EventUsuariosPage() {
  const { eventId } = useParams<{ eventId: string }>();
  const navigate = useNavigate();
  const { isMaestroAdmin, isLoading: roleLoading } = useMaestroRole();
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<MaestroUserRow | null>(null);
  const [revoking, setRevoking] = useState<MaestroUserRow | null>(null);
  const [upgrading, setUpgrading] = useState<MaestroUserRow | null>(null);

  const { data: event } = useQuery({
    queryKey: ['maestro-enrollment-event', eventId],
    enabled: !!eventId && isMaestroAdmin,
    queryFn: async (): Promise<EnrollmentEventLite | null> => {
      const { data, error } = await maestroClient
        .from('enrollment_events')
        .select('id, name, slug')
        .eq('id', eventId!)
        .maybeSingle();
      if (error) throw error;
      return (data as EnrollmentEventLite | null) ?? null;
    },
  });

  const eventUsersKey = useMemo(() => ['maestro-event-users', eventId] as const, [eventId]);

  const { data: users = [], isLoading: usersLoading } = useQuery({
    queryKey: eventUsersKey,
    enabled: !!eventId && isMaestroAdmin,
    queryFn: async (): Promise<MaestroUserRow[]> => {
      // 1. event_enrollments scoped to this event — bounded by the event size,
      //    so this is the correct anchor query (a global product_access scan
      //    silently truncates at PostgREST's max-rows limit on large cohorts).
      const { data: enrollments, error: enrErr } = await maestroClient
        .from('event_enrollments')
        .select('user_id, enrolled_at')
        .eq('event_id', eventId!);
      if (enrErr) throw enrErr;
      const enrolledIds = (enrollments ?? []).map((e) => e.user_id);
      if (enrolledIds.length === 0) return [];

      // 2. Side-tables enriched in chunks. PostgREST `?user_id=in.(uuid,...)`
      //    URLs grow ~37 chars/UUID, so a 415-attendee event blows past
      //    Cloudflare's URL caps. Chunking keeps every request well-formed.
      //    BRL-223 Fase 2b: maestro.business_profiles foi quarentenada —
      //    pessoa vem de public.profiles e o nome da empresa de
      //    public.companies (via profiles.company_id).
      const [profileRows, roleRows, accessRows] = await Promise.all([
        fetchAllChunks(enrolledIds, async (slice) => {
          const { data, error } = await supabase
            .from('profiles')
            .select('id, full_name, email, phone, company_id')
            .in('id', slice);
          if (error) throw error;
          return data ?? [];
        }),
        fetchAllChunks(enrolledIds, async (slice) => {
          const { data, error } = await supabase
            .schema('shared')
            .from('user_roles_v2')
            .select('user_id, role')
            .eq('product', 'maestro')
            .in('user_id', slice);
          if (error) throw error;
          return data ?? [];
        }),
        // Fase 2 TI-390: acesso efetivo por consulta direta users_companies ⋈
        // company_entitlements — só linhas ativas; ausência = revogado.
        fetchEffectiveAccess({ userIds: enrolledIds, product: 'maestro' }).then(
          (rows) =>
            rows.map((r) => ({
              user_id: r.user_id,
              started_at: r.granted_at,
              status: 'active',
            })),
        ),
      ]);

      const profileById = new Map(profileRows.map((p) => [p.id, p]));

      // 3. Nomes de empresa (public.companies) para os company_id presentes.
      const companyIds = Array.from(
        new Set(profileRows.map((p) => p.company_id).filter(Boolean)),
      ) as string[];
      const companyRows = await fetchAllChunks(companyIds, async (slice) => {
        const { data, error } = await supabase
          .from('companies')
          .select('id, name')
          .in('id', slice);
        if (error) throw error;
        return data ?? [];
      });
      const companyById = new Map(companyRows.map((c) => [c.id, c.name ?? null]));
      // v2 'client' is the new home of legacy 'student'; map it back for the
      // MaestroUserRow public type.
      const roleById = new Map<string, 'admin' | 'student'>();
      for (const r of roleRows) {
        if (r.role === 'admin') roleById.set(r.user_id, 'admin');
        else if (r.role === 'client') roleById.set(r.user_id, 'student');
      }
      // Prefer the active entitlement row when both active and revoked rows
      // exist for the same user (rare, but possible after a revoke + re-grant).
      const activeAccessByUser = new Map<string, string>();
      for (const row of accessRows) {
        if (row.status !== 'active') continue;
        activeAccessByUser.set(row.user_id, row.started_at);
      }
      const enrolledAtByUser = new Map(
        (enrollments ?? []).map((e) => [e.user_id, e.enrolled_at]),
      );

      return enrolledIds
        .map((userId): MaestroUserRow | null => {
          const profile = profileById.get(userId);
          const email = profile?.email ?? '';
          if (!email) return null;
          return {
            user_id: userId,
            email,
            full_name: profile?.full_name ?? null,
            phone: profile?.phone ?? null,
            company_name: profile?.company_id ? companyById.get(profile.company_id) ?? null : null,
            role: roleById.get(userId) ?? null,
            // Fall back to the enrollment timestamp so revoked/never-granted
            // attendees still sort sensibly and aren't filtered out.
            granted_at:
              activeAccessByUser.get(userId) ?? enrolledAtByUser.get(userId) ?? '',
            origin: event
              ? { kind: 'event', eventId: event.id, eventName: event.name, eventSlug: event.slug }
              : { kind: 'event', eventId: eventId!, eventName: '—', eventSlug: '' },
          };
        })
        .filter((u): u is MaestroUserRow => u !== null)
        .sort((a, b) => (b.granted_at ?? '').localeCompare(a.granted_at ?? ''));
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
  if (!isMaestroAdmin) return <Navigate to="/maestro" replace />;

  const invalidateKeys = [eventUsersKey, ['maestro-admin-users'] as const] as const;

  const exportXlsx = () => {
    if (filtered.length === 0) return;
    const rows = filtered.map((u) => ({
      'Nome completo': u.full_name ?? '',
      'E-mail': u.email,
      'Telefone': formatBrPhoneDisplay(u.phone),
      'Empresa': u.company_name ?? '',
      'Papel': u.role ?? '',
      'Data de acesso': u.granted_at ? new Date(u.granted_at).toISOString() : '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 28 }, { wch: 32 }, { wch: 18 }, { wch: 28 }, { wch: 12 }, { wch: 22 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Usuários');
    const slug = event?.slug ?? 'evento';
    const stamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `usuarios-${slug}-${stamp}.xlsx`);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="sm" onClick={() => navigate('/maestro/admin/events')} className="gap-2">
          <ArrowLeft className="w-4 h-4" /> Eventos
        </Button>
      </div>

      <div className="space-y-4">
        <div>
          <h2 className="text-3xl font-bold flex items-center gap-3">
            {event?.name ?? '…'}
          </h2>
          {event && (
            <p className="text-xs text-muted-foreground font-mono mt-1">
              /maestro/acesso/<span className="text-foreground">{event.slug}</span>
            </p>
          )}
        </div>

        <div className="flex border-b border-border">
          <Link
            to={`/maestro/admin/events/${eventId}`}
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
          title={
            search
              ? `Exportar ${filtered.length} usuário(s) filtrado(s) para .xlsx`
              : `Exportar ${users.length} usuário(s) para .xlsx`
          }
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
        // Internal scroll keeps the header/tabs/search anchored — large
        // events (300+ enrollees) otherwise force whole-page scrolling.
        // Each row carries its own card styling, so the wrapper stays bare.
        <div className="max-h-[65vh] overflow-y-auto pr-2">
          <MaestroUserList
            users={filtered}
            onEdit={setEditing}
            onRevoke={setRevoking}
            onUpgrade={setUpgrading}
          />
        </div>
      )}

      <MaestroEditUserDialog
        user={editing}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        invalidateKeys={invalidateKeys}
      />
      <MaestroRevokeAccessDialog
        user={revoking}
        onOpenChange={(open) => {
          if (!open) setRevoking(null);
        }}
        invalidateKeys={invalidateKeys}
      />
      <MaestroUpgradeToPaidDialog
        user={upgrading}
        onOpenChange={(open) => {
          if (!open) setUpgrading(null);
        }}
        invalidateKeys={invalidateKeys}
      />
    </div>
  );
}
