import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import { Search, Shield, UserCheck, UserX, Trash2, Loader2, X, Pencil } from "lucide-react";
import { ConfirmSaveDialog } from "@/components/shared/ConfirmSaveDialog";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { supabase } from "@/integrations/supabase/client";
import {
  useMatchMembers,
  useToggleMatchAccess,
  useBulkMatchAccess,
  useUpdateMemberContact,
  useMemberContact,
  type BulkAction,
  type MatchMember,
} from "@/hooks/match";
import { useMatchProfiles } from "@/hooks/match/useMatchProfiles";
import {
  MATCH_PROGRAMS,
  MATCH_PROGRAM_LABELS,
  type MatchProgram,
} from "@/components/match/types";
import { AddMemberMenu } from "@/components/match/admin/AddMemberMenu";
import { SkeletonRows } from "@/components/shared/Skeletons";

// Lista standalone de membros com filtro de programa. Rota: /match/admin/membros.
// Admin-only (Navigate fora se !isAdmin). Toggle de acesso continua Match-scoped.

const PROGRAM_ALL = "__all__";
const PROGRAM_NONE = "__none__";

type StatusFilter = "all" | "active" | "inactive";

const CS_ALL = "__all_cs__";
const CS_NONE = "__no_cs__";

const BULK_LABELS: Record<BulkAction, { verb: string; cta: string; tone: "default" | "destructive" }> = {
  activate: { verb: "ativar", cta: "Ativar selecionados", tone: "default" },
  revoke: { verb: "desativar", cta: "Desativar selecionados", tone: "default" },
  remove: { verb: "remover", cta: "Remover do Match", tone: "destructive" },
};

export default function AdminMatchMembers() {
  const { isAdmin } = useAuthContext();
  const members = useMatchMembers();
  const profiles = useMatchProfiles({ staffMode: true });
  const toggle = useToggleMatchAccess();
  const bulk = useBulkMatchAccess();

  const [search, setSearch] = useState("");
  const [programFilter, setProgramFilter] = useState<string>(PROGRAM_ALL);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [csFilter, setCsFilter] = useState<string>(CS_ALL);

  // Carrega cs_responsavel pra cada membro (via company_contacts.custom_fields
  // filtrado por email — match.profiles → shared.profiles.email). 1 query única
  // pelas ~N empresas dos members.
  const memberCompanyIds = useMemo(
    () => Array.from(new Set((members.data ?? []).map((m) => m.company_id).filter((id): id is string => !!id))),
    [members.data],
  );
  const csByCompany = useQuery({
    queryKey: ["match-members-cs", memberCompanyIds],
    enabled: memberCompanyIds.length > 0,
    queryFn: async (): Promise<Map<string, string | null>> => {
      const { data } = await supabase
        .from("company_contacts")
        .select("company_id, custom_fields, is_primary")
        .in("company_id", memberCompanyIds);
      const map = new Map<string, string | null>();
      // Prefere is_primary; senão pega o primeiro
      for (const row of (data ?? []) as { company_id: string; custom_fields: Record<string, unknown> | null; is_primary: boolean | null }[]) {
        const existing = map.get(row.company_id);
        const cs = (row.custom_fields as Record<string, unknown> | null)?.cs_responsavel;
        const csStr = typeof cs === "string" ? cs : null;
        if (existing === undefined || (row.is_primary && csStr)) {
          map.set(row.company_id, csStr);
        }
      }
      return map;
    },
    staleTime: 60_000,
  });

  // Lista única de CS responsáveis pro dropdown (extraída dos dados)
  const csOptions = useMemo(() => {
    const set = new Set<string>();
    for (const cs of csByCompany.data?.values() ?? []) {
      if (cs && cs.trim()) set.add(cs.trim());
    }
    return Array.from(set).sort();
  }, [csByCompany.data]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmingActivate, setConfirmingActivate] = useState<MatchMember | null>(null);
  const [confirmingRevoke, setConfirmingRevoke] = useState<MatchMember | null>(null);
  const [confirmingBulk, setConfirmingBulk] = useState<BulkAction | null>(null);
  const [editingContact, setEditingContact] = useState<MatchMember | null>(null);

  // Enriquece member com program + avatar do match.profiles (1 row por company)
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
      const cs = m.company_id ? csByCompany.data?.get(m.company_id) ?? null : null;
      return {
        ...m,
        program: extra?.program ?? null,
        avatar: extra?.image ?? null,
        cs_responsavel: cs,
      };
    });
    return enriched.filter((m) => {
      if (statusFilter === "active" && m.revoked_at) return false;
      if (statusFilter === "inactive" && !m.revoked_at) return false;
      if (programFilter !== PROGRAM_ALL) {
        if (programFilter === PROGRAM_NONE) {
          if (m.program) return false;
        } else if (m.program !== programFilter) {
          return false;
        }
      }
      if (csFilter !== CS_ALL) {
        if (csFilter === CS_NONE) {
          if (m.cs_responsavel) return false;
        } else if (m.cs_responsavel !== csFilter) {
          return false;
        }
      }
      if (!q) return true;
      const hay = [m.full_name, m.email, m.company_name, m.cs_responsavel]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [members.data, enrichedMap, csByCompany.data, search, programFilter, statusFilter, csFilter]);

  // Limpa seleção quando os filtros mudam (evita IDs órfãos selecionados).
  const visibleIds = useMemo(() => new Set(rows.map((r) => r.user_id)), [rows]);
  const selectedVisible = useMemo(
    () => [...selected].filter((id) => visibleIds.has(id)),
    [selected, visibleIds],
  );
  const allVisibleSelected = rows.length > 0 && selectedVisible.length === rows.length;
  const someVisibleSelected = selectedVisible.length > 0 && !allVisibleSelected;

  const toggleOne = (id: string, checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  const toggleAll = (checked: boolean) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) for (const id of visibleIds) next.add(id);
      else for (const id of visibleIds) next.delete(id);
      return next;
    });
  const clearSelection = () => setSelected(new Set());

  const runBulk = async (action: BulkAction) => {
    if (selectedVisible.length === 0) return;
    await bulk.mutateAsync({ action, userIds: selectedVisible });
    clearSelection();
    setConfirmingBulk(null);
  };

  const stats = useMemo(() => {
    const active = rows.filter((m) => !m.revoked_at).length;
    return { total: rows.length, active, pending: rows.length - active };
  }, [rows]);

  const loading = members.isLoading || profiles.isLoading;

  if (!isAdmin) {
    return <Navigate to="/match/admin" replace />;
  }

  return (
    <TooltipProvider delayDuration={200}>
    <div className="container mx-auto p-4 sm:p-6 space-y-6 max-w-full overflow-x-hidden">
      <header className="flex items-center gap-3 flex-wrap">
        <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-[#93000E] to-[#b8001a] flex items-center justify-center shadow shrink-0">
          <Shield className="w-6 h-6 text-white" strokeWidth={2.25} />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold">Membros</h1>
            <Badge variant="secondary" className="gap-1">
              <Shield className="w-3 h-3" />
              Admin
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Lista completa por programa. Toggle altera o acesso ao Match.
          </p>
        </div>
        <AddMemberMenu />
      </header>

      <div className="grid grid-cols-3 gap-3 max-w-md">
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              No filtro
            </p>
            <p className="text-xl font-semibold">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Ativos
            </p>
            <p className="text-xl font-semibold text-emerald-600">{stats.active}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
              Pendentes
            </p>
            <p className="text-xl font-semibold text-muted-foreground">{stats.pending}</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 max-w-5xl flex-wrap">
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="active">Ativos</SelectItem>
            <SelectItem value="inactive">Inativos</SelectItem>
          </SelectContent>
        </Select>
        <Select value={programFilter} onValueChange={setProgramFilter}>
          <SelectTrigger className="w-full sm:w-52">
            <SelectValue placeholder="Todos os programas" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={PROGRAM_ALL}>Todos os programas</SelectItem>
            {MATCH_PROGRAMS.map((p) => (
              <SelectItem key={p} value={p}>
                {MATCH_PROGRAM_LABELS[p]}
              </SelectItem>
            ))}
            <SelectItem value={PROGRAM_NONE}>Não classificado</SelectItem>
          </SelectContent>
        </Select>
        <Select value={csFilter} onValueChange={setCsFilter}>
          <SelectTrigger className="w-full sm:w-52" disabled={csByCompany.isLoading}>
            <SelectValue placeholder={csByCompany.isLoading ? "Carregando…" : "Todos os CS"} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={CS_ALL}>Todos os CS</SelectItem>
            {csOptions.map((cs) => (
              <SelectItem key={cs} value={cs}>
                {cs}
              </SelectItem>
            ))}
            <SelectItem value={CS_NONE}>Sem CS atribuído</SelectItem>
          </SelectContent>
        </Select>
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Buscar nome, email, empresa ou CS..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {selectedVisible.length > 0 && (
        <div className="flex items-center justify-between gap-3 flex-wrap rounded-md border border-[#93000E]/30 bg-[#93000E]/5 px-3 py-2">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium">
              {selectedVisible.length} selecionado{selectedVisible.length === 1 ? "" : "s"}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={clearSelection}
              className="h-7 gap-1 text-muted-foreground"
            >
              <X className="w-3.5 h-3.5" /> Limpar
            </Button>
          </div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmingBulk("activate")}
              disabled={bulk.isPending}
              className="gap-1.5 bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-900"
            >
              <UserCheck className="w-3.5 h-3.5" /> Ativar
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmingBulk("revoke")}
              disabled={bulk.isPending}
              className="gap-1.5"
            >
              <UserX className="w-3.5 h-3.5" /> Desativar
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setConfirmingBulk("remove")}
              disabled={bulk.isPending}
              className="gap-1.5 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/50"
            >
              <Trash2 className="w-3.5 h-3.5" /> Remover do Match
            </Button>
          </div>
        </div>
      )}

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
              {search || programFilter !== PROGRAM_ALL
                ? "Nenhum membro corresponde aos filtros."
                : "Nenhum membro com acesso ao Match."}
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">
                    <Checkbox
                      checked={
                        allVisibleSelected
                          ? true
                          : someVisibleSelected
                            ? "indeterminate"
                            : false
                      }
                      onCheckedChange={(v) => toggleAll(!!v)}
                      aria-label="Selecionar todos visíveis"
                    />
                  </TableHead>
                  <TableHead>Membro</TableHead>
                  <TableHead>Programa</TableHead>
                  <TableHead>CS</TableHead>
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
                  const isSelected = selected.has(m.user_id);
                  return (
                    <TableRow
                      key={m.user_id}
                      data-state={isSelected ? "selected" : undefined}
                    >
                      <TableCell className="w-10">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(v) => toggleOne(m.user_id, !!v)}
                          aria-label={`Selecionar ${m.full_name ?? m.email ?? m.user_id}`}
                        />
                      </TableCell>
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
                        {m.cs_responsavel ? (
                          <span className="text-sm">{m.cs_responsavel}</span>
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
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1 justify-end">
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() => setEditingContact(m)}
                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                aria-label="Editar contato"
                              >
                                <Pencil className="w-4 h-4" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>Editar contato do cliente</TooltipContent>
                          </Tooltip>
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                onClick={() =>
                                  active ? setConfirmingRevoke(m) : setConfirmingActivate(m)
                                }
                                disabled={toggle.isPending}
                                className={
                                  active
                                    ? "h-8 w-8 text-muted-foreground hover:text-destructive"
                                    : "h-8 w-8 text-emerald-700 hover:text-emerald-800"
                                }
                                aria-label={active ? "Desativar" : "Ativar"}
                              >
                                {active ? (
                                  <UserX className="w-4 h-4" />
                                ) : (
                                  <UserCheck className="w-4 h-4" />
                                )}
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>
                              {active ? "Desativar Match" : "Ativar Match"}
                            </TooltipContent>
                          </Tooltip>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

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

      {editingContact && (
        <EditContactDialog
          member={editingContact}
          onClose={() => setEditingContact(null)}
        />
      )}

      <AlertDialog
        open={!!confirmingBulk}
        onOpenChange={(open) => !open && setConfirmingBulk(null)}
      >
        <AlertDialogContent>
          {confirmingBulk && (
            <>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  {BULK_LABELS[confirmingBulk].cta} ({selectedVisible.length})?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  {confirmingBulk === "remove" ? (
                    <>
                      Vai <strong>deletar</strong> o entitlement Match das empresas de{" "}
                      <strong>{selectedVisible.length}</strong> membro(s). Pra trazer de volta, CS
                      precisa fazer "Liberar Match" de novo em <code>/hub#cadastros</code>.
                      Perfis Match e dados ficam intactos.
                    </>
                  ) : (
                    <>
                      Vai {BULK_LABELS[confirmingBulk].verb} <strong>{selectedVisible.length}</strong>{" "}
                      membro(s) do Match. Reversível.
                    </>
                  )}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel disabled={bulk.isPending}>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => runBulk(confirmingBulk)}
                  disabled={bulk.isPending}
                  className={
                    BULK_LABELS[confirmingBulk].tone === "destructive"
                      ? "bg-destructive hover:bg-destructive/90"
                      : confirmingBulk === "activate"
                        ? "bg-emerald-600 hover:bg-emerald-700"
                        : ""
                  }
                >
                  {bulk.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {BULK_LABELS[confirmingBulk].cta}
                </AlertDialogAction>
              </AlertDialogFooter>
            </>
          )}
        </AlertDialogContent>
      </AlertDialog>
    </div>
    </TooltipProvider>
  );
}

// ============================================================================
// Dialog: editar dados de contato do cliente (NÃO o perfil Match dele)
// ============================================================================
// Dois blocos: PESSOAL (shared.profiles) e COMERCIAL (match.profiles). Email
// do login fica read-only (mudar quebra auth).

function EditContactDialog({
  member,
  onClose,
}: {
  member: MatchMember;
  onClose: () => void;
}) {
  const snapshot = useMemberContact({ user_id: member.user_id, company_id: member.company_id });
  const update = useUpdateMemberContact();

  const [fullName, setFullName] = useState("");
  const [personalPhone, setPersonalPhone] = useState("");
  const [bizDisplayName, setBizDisplayName] = useState("");
  const [bizEmail, setBizEmail] = useState("");
  const [bizPhone, setBizPhone] = useState("");

  // Quando o snapshot chega, populamos os state — não usamos defaultValue
  // pra que o usuário possa editar livremente sem que o fetch sobrescreva.
  // useEffect com snapshot.data como dep, mas só na 1ª carga (controlado por
  // um flag "hydrated").
  const [hydrated, setHydrated] = useState(false);
  if (!hydrated && snapshot.data) {
    setFullName(snapshot.data.full_name ?? "");
    setPersonalPhone(snapshot.data.personal_phone ?? "");
    setBizDisplayName(snapshot.data.business_display_name ?? "");
    setBizEmail(snapshot.data.business_email ?? "");
    setBizPhone(snapshot.data.business_phone ?? "");
    setHydrated(true);
  }

  const original = snapshot.data;
  const dirty = hydrated && original && (
    fullName.trim() !== (original.full_name ?? "").trim() ||
    personalPhone.trim() !== (original.personal_phone ?? "").trim() ||
    bizDisplayName.trim() !== (original.business_display_name ?? "").trim() ||
    bizEmail.trim() !== (original.business_email ?? "").trim() ||
    bizPhone.trim() !== (original.business_phone ?? "").trim()
  );

  const [confirmOpen, setConfirmOpen] = useState(false);

  const changedFields: string[] = [];
  if (original) {
    if (fullName.trim() !== (original.full_name ?? "").trim()) changedFields.push("Nome completo");
    if (personalPhone.trim() !== (original.personal_phone ?? "").trim()) changedFields.push("Telefone pessoal");
    if (bizDisplayName.trim() !== (original.business_display_name ?? "").trim()) changedFields.push("Nome comercial (Match)");
    if (bizEmail.trim() !== (original.business_email ?? "").trim()) changedFields.push("Email comercial (Match)");
    if (bizPhone.trim() !== (original.business_phone ?? "").trim()) changedFields.push("Telefone comercial (Match)");
  }

  const handleSave = async () => {
    if (!original) return;
    await update.mutateAsync({
      userId: member.user_id,
      companyId: member.company_id,
      full_name: fullName.trim() !== (original.full_name ?? "").trim()
        ? fullName.trim() || null
        : undefined,
      personal_phone: personalPhone.trim() !== (original.personal_phone ?? "").trim()
        ? personalPhone.trim() || null
        : undefined,
      business_display_name: bizDisplayName.trim() !== (original.business_display_name ?? "").trim()
        ? bizDisplayName.trim() || null
        : undefined,
      business_email: bizEmail.trim() !== (original.business_email ?? "").trim()
        ? bizEmail.trim() || null
        : undefined,
      business_phone: bizPhone.trim() !== (original.business_phone ?? "").trim()
        ? bizPhone.trim() || null
        : undefined,
    });
    setConfirmOpen(false);
    onClose();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Editar contato do cliente</DialogTitle>
          <DialogDescription>
            Dados pessoais (cadastro/login) e comerciais (perfil Match público).
            Email de login é fixo. Pra editar foto/produtos/tags do perfil Match,
            use <code>/match/admin/perfis</code>.
          </DialogDescription>
        </DialogHeader>

        {snapshot.isLoading ? (
          <SkeletonRows rows={5} rowClassName="h-14" label="Carregando contatos" />
        ) : (
          <div className="space-y-5 py-2">
            {/* PESSOAL */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Pessoal · cadastro/login
              </h3>
              <div>
                <Label htmlFor="m_name">Nome completo</Label>
                <Input
                  id="m_name"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="m_email">Email (login)</Label>
                <Input
                  id="m_email"
                  value={member.email ?? ""}
                  readOnly
                  disabled
                  className="bg-muted/40 cursor-not-allowed"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Mudar quebra o login. Use fluxo dedicado se precisar trocar.
                </p>
              </div>
              <div>
                <Label htmlFor="m_phone">Telefone pessoal</Label>
                <Input
                  id="m_phone"
                  value={personalPhone}
                  onChange={(e) => setPersonalPhone(e.target.value)}
                  placeholder="+5511999991234"
                  inputMode="tel"
                />
              </div>
            </section>

            {/* COMERCIAL (Match) */}
            <section className="space-y-3 border-t pt-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Comercial · perfil público no Match
              </h3>
              {!member.company_id && (
                <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1.5">
                  Membro sem empresa vinculada — só dá pra editar o lado pessoal.
                  Vincule uma empresa em <code>/admin/empresas</code> pra ativar os campos
                  comerciais.
                </p>
              )}
              <div>
                <Label htmlFor="m_biz_name">Nome de exibição da empresa</Label>
                <Input
                  id="m_biz_name"
                  value={bizDisplayName}
                  onChange={(e) => setBizDisplayName(e.target.value)}
                  disabled={!member.company_id}
                  placeholder={member.company_name ?? "—"}
                />
              </div>
              <div>
                <Label htmlFor="m_biz_email">Email comercial</Label>
                <Input
                  id="m_biz_email"
                  type="email"
                  value={bizEmail}
                  onChange={(e) => setBizEmail(e.target.value)}
                  disabled={!member.company_id}
                  placeholder="contato@empresa.com"
                />
              </div>
              <div>
                <Label htmlFor="m_biz_phone">WhatsApp comercial</Label>
                <Input
                  id="m_biz_phone"
                  value={bizPhone}
                  onChange={(e) => setBizPhone(e.target.value)}
                  disabled={!member.company_id}
                  placeholder="+5511988887777"
                  inputMode="tel"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Este é o telefone que outros membros veem quando dão match no perfil dele.
                </p>
              </div>
            </section>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={update.isPending}>
            Cancelar
          </Button>
          <Button
            onClick={() => setConfirmOpen(true)}
            disabled={!dirty || update.isPending || snapshot.isLoading}
            className="bg-[#93000E] hover:bg-[#7a000b] text-white"
          >
            {update.isPending && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
      <ConfirmSaveDialog
        open={confirmOpen}
        onOpenChange={(o) => !update.isPending && setConfirmOpen(o)}
        entityType="membro"
        entityName={fullName.trim() || member.email || undefined}
        changedFields={changedFields}
        onConfirm={handleSave}
        saving={update.isPending}
      />
    </Dialog>
  );
}
