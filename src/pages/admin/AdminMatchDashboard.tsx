import { useMemo, useState } from "react";
import { Navigate } from "react-router-dom";
import {
  Handshake,
  Shield,
  Search,
  UserCheck,
  UserX,
  Users,
  TrendingUp,
  Clock,
  Share2,
  Link2,
  List,
  Network,
} from "lucide-react";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ReferralsGraph } from "@/components/match/ReferralsGraph";
import { MatchesGraph } from "@/components/match/MatchesGraph";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useMatchMembers,
  useToggleMatchAccess,
  useMatchAdminStats,
  useReferralsList,
  useAdminMatchesList,
  useUpdateMatchStatus,
  type MatchMember,
  type ReferralRow,
  type MatchRow,
} from "@/hooks/match";
import { useMatchProfiles } from "@/hooks/match/useMatchProfiles";
import {
  MATCH_PROGRAM_LABELS,
  type MatchProgram,
} from "@/components/match/types";
import type { MatchInterestStatus } from "@/components/match/types";

// Painel admin do BRL Match.
//
// Rota: /match/admin. Acesso restrito a isAdmin (gate frontend +
// RLS server-side em shared.product_access via trigger
// trg_match_access_admin_only_pa).
//
// Estrutura:
//   - Header com identificação do produto + selo Admin + user logado
//   - Faixa de 5 cards de métricas (useMatchAdminStats)
//   - Tabs: Membros (padrão), Indicações, Matches
//
// O toggle de ativação é Match-scoped: altera shared.product_access[user,
// 'match'].revoked_at em vez de shared.profiles.is_active. Preserva
// Vanguard intacto, por decisão explícita do usuário (2026-05-24).

const STATUS_LABELS: Record<MatchInterestStatus, string> = {
  pending: "Solicitado",
  contacted: "Em conversa",
  mutual: "Conectado",
  dismissed: "Fechado",
};

const STATUS_VARIANT: Record<MatchInterestStatus, "default" | "outline" | "secondary"> = {
  pending: "outline",
  contacted: "secondary",
  mutual: "default",
  dismissed: "outline",
};

import { DashboardOverview } from "@/components/match/admin/DashboardOverview";

export default function AdminMatchDashboard() {
  const { isAdmin } = useAuthContext();

  if (!isAdmin) {
    return <Navigate to="/match" replace />;
  }

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-8 max-w-6xl">
      <DashboardOverview />

      {/* Detalhes operacionais (preservados pra acesso rápido) */}
      <div className="pt-2 border-t" style={{ borderColor: "var(--match-border)" }}>
        <p
          className="font-sora text-xs uppercase tracking-wider mb-3 mt-4 font-bold"
          style={{ color: "var(--match-grey-medium)", letterSpacing: "0.08em" }}
        >
          Detalhes operacionais
        </p>
        <Tabs defaultValue="indicacoes" className="w-full">
          <TabsList>
            <TabsTrigger value="indicacoes">Indicações</TabsTrigger>
            <TabsTrigger value="matches">Matches</TabsTrigger>
          </TabsList>
          <TabsContent value="indicacoes" className="mt-4">
            <ReferralsTab />
          </TabsContent>
          <TabsContent value="matches" className="mt-4">
            <MatchesTab />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

// ============================================================================
// Header
// ============================================================================

function DashboardHeader({
  profile,
  email,
}: {
  profile: { full_name?: string | null; avatar_url?: string | null } | null;
  email: string | null;
}) {
  const name = profile?.full_name ?? email ?? "Admin";
  const initials = (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("");

  return (
    <header className="flex items-center justify-between gap-3 flex-wrap">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-[#93000E] to-[#b8001a] flex items-center justify-center shadow shrink-0">
          <Handshake className="w-6 h-6 text-white" strokeWidth={2.25} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold">Painel admin</h1>
            <Badge variant="secondary" className="gap-1">
              <Shield className="w-3 h-3" />
              Admin
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Painel de gestão do produto BRL Match.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <div className="text-right hidden sm:block">
          <p className="text-sm font-medium truncate max-w-[180px]">{name}</p>
          <p className="text-xs text-muted-foreground">Admin</p>
        </div>
        <Avatar className="h-9 w-9">
          <AvatarImage src={profile?.avatar_url ?? undefined} alt={name} />
          <AvatarFallback>{initials || "?"}</AvatarFallback>
        </Avatar>
      </div>
    </header>
  );
}

// ============================================================================
// Métricas
// ============================================================================

function MetricsRow() {
  const stats = useMatchAdminStats();
  const d = stats.data;

  const items: Array<{
    label: string;
    value: string;
    sub?: string;
    icon: typeof Users;
  }> = [
    {
      label: "Membros ativos",
      value: d ? String(d.activeMembers) : "—",
      icon: Users,
    },
    {
      label: "Clientes Produtos pagantes",
      value: d ? `${d.externalPaidActive} / ${d.externalPaidGoal}` : "— / 80",
      sub: "meta do programa",
      icon: TrendingUp,
    },
    {
      label: "Pendentes",
      value: d ? String(d.pending) : "—",
      sub: "aguardando ativação",
      icon: Clock,
    },
    {
      label: "Indicações",
      value: d ? String(d.referralsTotal) : "—",
      sub: d ? `${d.referralsConverted} conv.` : undefined,
      icon: Share2,
    },
    {
      label: "Matches no mês",
      value: d ? String(d.matchesThisMonth) : "—",
      icon: Link2,
    },
  ];

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
      {items.map((m) => {
        const Icon = m.icon;
        return (
          <Card key={m.label}>
            <CardContent className="p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                  {m.label}
                </p>
                <Icon className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
              {stats.isLoading ? (
                <Skeleton className="h-7 w-16" />
              ) : (
                <p className="text-2xl font-semibold leading-tight">{m.value}</p>
              )}
              {m.sub && (
                <p className="text-[11px] text-muted-foreground">{m.sub}</p>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}

// ============================================================================
// Tab: Membros
// ============================================================================

function MembersTab() {
  const members = useMatchMembers();
  const profiles = useMatchProfiles({ staffMode: true });
  const toggle = useToggleMatchAccess();
  const [search, setSearch] = useState("");
  const [confirmingActivate, setConfirmingActivate] = useState<MatchMember | null>(null);
  const [confirmingRevoke, setConfirmingRevoke] = useState<MatchMember | null>(null);

  // Enriquece o member com program + featured_image_url do match.profiles (1 row
  // por company). Programa de cliente Match-scoped: lê de match.profiles.program.
  const enrichedMap = useMemo(() => {
    const map = new Map<string, { program: MatchProgram | null; image: string | null }>();
    for (const p of profiles.data ?? []) {
      map.set(p.company_id, {
        program: (p.program as MatchProgram | null) ?? null,
        image: p.featured_image_url ?? null,
      });
    }
    return map;
  }, [profiles.data]);

  const rows = useMemo(() => {
    const list = members.data ?? [];
    const q = search.trim().toLowerCase();
    const enriched = list.map((m) => {
      const extra = m.company_id ? enrichedMap.get(m.company_id) : null;
      return {
        ...m,
        program: extra?.program ?? null,
        avatar: extra?.image ?? null,
      };
    });
    if (!q) return enriched;
    return enriched.filter((m) => {
      const hay = [
        m.full_name,
        m.email,
        m.company_name,
        m.program ? MATCH_PROGRAM_LABELS[m.program] : null,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [members.data, enrichedMap, search]);

  const loading = members.isLoading || profiles.isLoading;

  return (
    <div className="space-y-3">
      <div className="relative max-w-md">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
        <Input
          placeholder="Buscar nome, empresa ou programa..."
          className="pl-9"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : rows.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              {search ? "Nenhum membro encontrado." : "Nenhum membro com acesso ao Match."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Membro</TableHead>
                  <TableHead>Programa</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Ação</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => {
                  const active = !m.revoked_at;
                  const initials = (m.full_name || m.email || "?")
                    .split(" ")
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((s) => s[0]?.toUpperCase())
                    .join("");
                  return (
                    <TableRow key={m.user_id}>
                      <TableCell>
                        <div className="flex items-center gap-3 min-w-0">
                          <Avatar className="h-8 w-8 shrink-0">
                            <AvatarImage src={m.avatar ?? undefined} alt={m.full_name ?? ""} />
                            <AvatarFallback>{initials || "?"}</AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">
                              {m.full_name || m.email || "(sem nome)"}
                            </p>
                            {m.company_name && (
                              <p className="text-xs text-muted-foreground truncate">
                                {m.company_name}
                              </p>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        {m.program ? (
                          <Badge variant="outline">{MATCH_PROGRAM_LABELS[m.program]}</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={active ? "default" : "outline"}
                          className={
                            active ? "bg-emerald-600 hover:bg-emerald-600 text-white" : ""
                          }
                        >
                          {active ? "Ativo" : "Pendente"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          type="button"
                          variant={active ? "outline" : "default"}
                          size="sm"
                          onClick={() =>
                            active ? setConfirmingRevoke(m) : setConfirmingActivate(m)
                          }
                          disabled={toggle.isPending}
                          className={active ? "gap-1.5" : "gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"}
                        >
                          {active ? (
                            <>
                              <UserX className="w-4 h-4" /> Desativar
                            </>
                          ) : (
                            <>
                              <UserCheck className="w-4 h-4" /> Ativar
                            </>
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Confirma ativação — protege o tier pago de liberação acidental */}
      <AlertDialog
        open={!!confirmingActivate}
        onOpenChange={(open) => !open && setConfirmingActivate(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirmar que o pagamento foi recebido?</AlertDialogTitle>
            <AlertDialogDescription>
              Ativar liberará acesso ao Match para{" "}
              <span className="font-medium">
                {confirmingActivate?.full_name || confirmingActivate?.email}
              </span>
              {confirmingActivate?.company_name && (
                <> ({confirmingActivate.company_name})</>
              )}
              . Só confirme se o pagamento já foi confirmado fora da plataforma.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!confirmingActivate) return;
                await toggle.mutateAsync({
                  userId: confirmingActivate.user_id,
                  revoke: false,
                });
                setConfirmingActivate(null);
              }}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              Pagamento confirmado, ativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!confirmingRevoke}
        onOpenChange={(open) => !open && setConfirmingRevoke(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Desativar acesso de {confirmingRevoke?.full_name || confirmingRevoke?.email}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              O membro perde acesso ao Match imediatamente. O perfil dele continua salvo
              e pode ser reativado depois.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={async () => {
                if (!confirmingRevoke) return;
                await toggle.mutateAsync({
                  userId: confirmingRevoke.user_id,
                  revoke: true,
                });
                setConfirmingRevoke(null);
              }}
              className="bg-destructive hover:bg-destructive/90"
            >
              Desativar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

// ============================================================================
// Tab: Indicações
// ============================================================================

function ReferralsTab() {
  const list = useReferralsList();
  const [view, setView] = useState<"list" | "graph">("list");
  const rows = list.data ?? [];

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <ToggleGroup
          type="single"
          value={view}
          onValueChange={(v) => v && setView(v as "list" | "graph")}
          variant="outline"
          size="sm"
          aria-label="Modo de visualização"
        >
          <ToggleGroupItem value="list" aria-label="Lista" className="gap-1.5">
            <List className="w-3.5 h-3.5" />
            Lista
          </ToggleGroupItem>
          <ToggleGroupItem value="graph" aria-label="Grafo" className="gap-1.5">
            <Network className="w-3.5 h-3.5" />
            Grafo
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <Card>
        <CardContent className="p-0">
          {list.isLoading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : view === "graph" ? (
            <div className="p-4">
              <ReferralsGraph referrals={rows} />
            </div>
          ) : rows.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              Nenhuma indicação registrada ainda.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Quem indicou</TableHead>
                  <TableHead>Indicado</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Data</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <ReferralRowView key={r.id} r={r} />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function ReferralRowView({ r }: { r: ReferralRow }) {
  return (
    <TableRow>
      <TableCell>
        <p className="text-sm font-medium">{r.referrer_name || "(sem nome)"}</p>
        <p className="text-xs text-muted-foreground">{r.referral_code}</p>
      </TableCell>
      <TableCell>
        {r.invited_name ? (
          <p className="text-sm font-medium">{r.invited_name}</p>
        ) : r.invited_email ? (
          <p className="text-sm text-muted-foreground">{r.invited_email}</p>
        ) : (
          <span className="text-xs text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <Badge
          variant={r.status === "joined" ? "default" : "outline"}
          className={r.status === "joined" ? "bg-emerald-600 hover:bg-emerald-600 text-white" : ""}
        >
          {r.status === "joined" ? "Convertido" : "Pendente"}
        </Badge>
      </TableCell>
      <TableCell className="text-sm text-muted-foreground">
        {new Date(r.joined_at ?? r.created_at).toLocaleDateString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          year: "numeric",
        })}
      </TableCell>
    </TableRow>
  );
}

// ============================================================================
// Tab: Matches
// ============================================================================

function MatchesTab() {
  const list = useAdminMatchesList();
  const update = useUpdateMatchStatus();
  const [view, setView] = useState<"list" | "graph">("list");
  const rows = list.data ?? [];

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <ToggleGroup
          type="single"
          value={view}
          onValueChange={(v) => v && setView(v as "list" | "graph")}
          variant="outline"
          size="sm"
          aria-label="Modo de visualização"
        >
          <ToggleGroupItem value="list" aria-label="Lista" className="gap-1.5">
            <List className="w-3.5 h-3.5" />
            Lista
          </ToggleGroupItem>
          <ToggleGroupItem value="graph" aria-label="Grafo" className="gap-1.5">
            <Network className="w-3.5 h-3.5" />
            Grafo
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
      <Card>
        <CardContent className="p-0">
          {list.isLoading ? (
            <div className="p-4 space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : view === "graph" ? (
            <div className="p-4">
              <MatchesGraph matches={rows} />
            </div>
          ) : rows.length === 0 ? (
            <p className="p-4 text-sm text-muted-foreground">
              Nenhum match registrado ainda.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Conexão</TableHead>
                  <TableHead>Sobre</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((m) => (
                  <MatchRowView
                    key={m.id}
                    m={m}
                    onChange={(status) => update.mutate({ id: m.id, status })}
                    disabled={update.isPending}
                  />
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function MatchRowView({
  m,
  onChange,
  disabled,
}: {
  m: MatchRow;
  onChange: (status: MatchInterestStatus) => void;
  disabled: boolean;
}) {
  return (
    <TableRow>
      <TableCell>
        <p className="text-sm">
          <span className="font-medium">{m.from_company_name || "(empresa)"}</span>
          <span className="text-muted-foreground"> → </span>
          <span className="font-medium">{m.to_company_name || "(empresa)"}</span>
        </p>
        <p className="text-[11px] text-muted-foreground">
          {new Date(m.created_at).toLocaleString("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </p>
      </TableCell>
      <TableCell>
        {m.listing_name ? (
          <p className="text-sm truncate max-w-xs">{m.listing_name}</p>
        ) : (
          <span className="text-xs text-muted-foreground italic">
            Match no perfil inteiro
          </span>
        )}
      </TableCell>
      <TableCell>
        <div className="flex items-center gap-2">
          <Badge variant={STATUS_VARIANT[m.status]}>{STATUS_LABELS[m.status]}</Badge>
          <Select
            value={m.status}
            onValueChange={(v) => onChange(v as MatchInterestStatus)}
            disabled={disabled}
          >
            <SelectTrigger className="h-7 w-36 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="pending">Solicitado</SelectItem>
              <SelectItem value="contacted">Em conversa</SelectItem>
              <SelectItem value="mutual">Conectado</SelectItem>
              <SelectItem value="dismissed">Fechado</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </TableCell>
    </TableRow>
  );
}
