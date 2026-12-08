import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Handshake, Search, Edit3, PlusCircle, Building2, AlertCircle, Shield } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  useMatchProfiles,
  useStaffUpsertMatchProfile,
  useCompaniesWithoutMatchProfile,
  type CompanyWithoutMatchProfile,
} from "@/hooks/match";
import { MatchProfileEditor } from "@/components/match/MatchProfileEditor";
import type { MatchProfileFormData } from "@/components/match/types";
import { getMatchDisplayName } from "@/components/match/display-name";
import { formatBRL } from "@/lib/utils";
import type { BrlMatchProfileWithCompany } from "@/components/match/types";
import { MATCH_PROGRAMS, MATCH_PROGRAM_LABELS } from "@/components/match/types";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAuthContext } from "@/contexts/AuthContext";
import { ConfirmSaveDialog } from "@/components/shared/ConfirmSaveDialog";
import { SkeletonCards } from "@/components/shared/Skeletons";

const PROGRAM_ALL = "__all__";
const PROGRAM_NONE = "__none__";
const CS_ALL = "__all_cs__";
const CS_NONE = "__no_cs__";

type StatusFilter = "all" | "published" | "draft";

type EditingState =
  | { mode: "edit"; profile: BrlMatchProfileWithCompany }
  | { mode: "create"; company: CompanyWithoutMatchProfile };

export default function AdminMatchProfiles() {
  const profiles = useMatchProfiles({ staffMode: true });
  const companiesWithout = useCompaniesWithoutMatchProfile();
  const upsert = useStaffUpsertMatchProfile();

  const { isAdmin } = useAuthContext();
  const [search, setSearch] = useState("");
  const [programFilter, setProgramFilter] = useState<string>(PROGRAM_ALL);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [csFilter, setCsFilter] = useState<string>(CS_ALL);
  const [editing, setEditing] = useState<EditingState | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingProfileData, setPendingProfileData] = useState<MatchProfileFormData | null>(null);

  // Carrega cs_responsavel por company (mesma lógica de AdminMatchMembers)
  const profileCompanyIds = useMemo(
    () =>
      Array.from(
        new Set((profiles.data ?? []).map((p) => p.company_id).filter((id): id is string => !!id)),
      ),
    [profiles.data],
  );
  const csByCompany = useQuery({
    queryKey: ["match-profiles-cs", profileCompanyIds],
    enabled: profileCompanyIds.length > 0,
    queryFn: async (): Promise<Map<string, string | null>> => {
      const { data } = await supabase
        .from("company_contacts")
        .select("company_id, custom_fields, is_primary")
        .in("company_id", profileCompanyIds);
      const map = new Map<string, string | null>();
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

  const csOptions = useMemo(() => {
    const set = new Set<string>();
    for (const cs of csByCompany.data?.values() ?? []) {
      if (cs && cs.trim()) set.add(cs.trim());
    }
    return Array.from(set).sort();
  }, [csByCompany.data]);

  const filtered = useMemo(() => {
    const list = profiles.data ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((p) => {
      // Status (Publicado / Rascunho)
      if (statusFilter === "published" && !p.is_published) return false;
      if (statusFilter === "draft" && p.is_published) return false;
      // Programa (admin-only — non-admins see all)
      if (isAdmin && programFilter !== PROGRAM_ALL) {
        if (programFilter === PROGRAM_NONE) {
          if (p.program) return false;
        } else if (p.program !== programFilter) {
          return false;
        }
      }
      // CS responsável (admin-only)
      const cs = csByCompany.data?.get(p.company_id) ?? null;
      if (isAdmin && csFilter !== CS_ALL) {
        if (csFilter === CS_NONE) {
          if (cs) return false;
        } else if (cs !== csFilter) {
          return false;
        }
      }
      if (!q) return true;
      const haystack = [
        p.display_name,
        p.company?.trading_name,
        p.company?.name,
        p.company?.segment,
        p.industry?.name,
        p.place_ra,
        p.google_place_name,
        p.google_place_address,
        p.pitch,
        cs,
        ...p.products.flatMap((pr) => [
          pr.name,
          pr.description,
          pr.price != null ? String(pr.price) : null,
        ]),
        ...p.tags.map((t) => t.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [profiles.data, csByCompany.data, search, programFilter, statusFilter, csFilter, isAdmin]);

  const stats = useMemo(() => {
    const list = profiles.data ?? [];
    const published = list.filter((p) => p.is_published).length;
    return { total: list.length, published, draft: list.length - published };
  }, [profiles.data]);

  const editingTitle = (() => {
    if (!editing) return "";
    if (editing.mode === "edit") {
      return getMatchDisplayName(editing.profile);
    }
    return editing.company.trading_name || editing.company.name || "Empresa";
  })();

  const editingCompanyId =
    editing?.mode === "edit" ? editing.profile.company_id : editing?.company.id;

  return (
    <div className="container mx-auto p-4 sm:p-6 space-y-6">
      <header className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-lg bg-gradient-to-br from-[#93000E] to-[#b8001a] flex items-center justify-center shadow">
          <Handshake className="w-6 h-6 text-white" strokeWidth={2.25} />
        </div>
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold">Empresas</h1>
            <Badge variant="secondary" className="gap-1">
              <Shield className="w-3 h-3" />
              Admin
            </Badge>
          </div>
          <p className="text-sm text-muted-foreground">
            Edite os perfis de networking de qualquer empresa.
          </p>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Total</p>
            <p className="text-2xl font-semibold">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Publicados</p>
            <p className="text-2xl font-semibold text-emerald-600">{stats.published}</p>
          </CardContent>
        </Card>
        <Card className={stats.draft > 0 ? "bg-[#686868]/10 border-[#686868]/30" : ""}>
          <CardContent className="p-4">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Rascunhos</p>
            <div className="flex items-center gap-2">
              <p className={`text-2xl font-semibold ${stats.draft > 0 ? "text-[#686868] dark:text-[#9a9a9a]" : ""}`}>
                {stats.draft}
              </p>
              {stats.draft > 0 && (
                <AlertCircle className="w-4 h-4 text-[#686868] dark:text-[#9a9a9a]" />
              )}
            </div>
            {stats.draft > 0 && (
              <p className="text-[11px] text-[#686868]/90 dark:text-[#9a9a9a]/90 mt-1">
                Aguardando validação do CS
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Empresas sem perfil ainda */}
      {!companiesWithout.isLoading && (companiesWithout.data?.length ?? 0) > 0 && (
        <Card className="border-dashed border-[#93000E]/30 bg-[#93000E]/5">
          <CardContent className="p-5 space-y-4">
            <div className="flex items-start gap-3">
              <Building2 className="w-5 h-5 text-[#93000E] mt-0.5 shrink-0" />
              <div className="flex-1">
                <h2 className="font-semibold">
                  Empresas sem perfil ainda ({companiesWithout.data?.length})
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Empresas ativas que ainda não têm um perfil no BRL Match. Clique em
                  "Criar perfil" pra começar.
                </p>
              </div>
            </div>
            <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {(companiesWithout.data ?? []).map((c) => (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-md border border-border bg-background"
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium truncate">
                      {c.trading_name || c.name}
                    </p>
                    {c.segment && (
                      <p className="text-xs text-muted-foreground truncate">{c.segment}</p>
                    )}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 shrink-0"
                    onClick={() => setEditing({ mode: "create", company: c })}
                  >
                    <PlusCircle className="w-3.5 h-3.5" />
                    Criar perfil
                  </Button>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-col sm:flex-row gap-2 max-w-5xl flex-wrap">
        <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
          <SelectTrigger className="w-full sm:w-36">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos</SelectItem>
            <SelectItem value="published">Publicados</SelectItem>
            <SelectItem value="draft">Rascunhos</SelectItem>
          </SelectContent>
        </Select>
        {isAdmin && (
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
        )}
        {isAdmin && (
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
        )}
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Buscar nome, empresa, segmento ou CS..."
            className="pl-9"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {profiles.isLoading ? (
        <SkeletonCards count={6} columns={3} cardClassName="h-52" />
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum perfil encontrado.</p>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((p) => (
            <Card
              key={p.id}
              className={!p.is_published ? "border-[#686868]/40" : ""}
            >
              <CardContent className="p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-md bg-muted flex items-center justify-center overflow-hidden shrink-0">
                    {p.company?.logo_url ? (
                      <img src={p.company.logo_url} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <span className="font-semibold text-muted-foreground">
                        {getMatchDisplayName(p).charAt(0)}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">
                      {getMatchDisplayName(p)}
                    </p>
                    {p.is_published ? (
                      <Badge className="bg-emerald-600 hover:bg-emerald-600">Publicado</Badge>
                    ) : (
                      <Badge className="bg-[#686868] hover:bg-[#686868] text-white gap-1">
                        <AlertCircle className="w-3 h-3" />
                        Rascunho
                      </Badge>
                    )}
                  </div>
                </div>
                {!p.is_published && (
                  <p className="text-xs text-[#686868] dark:text-[#9a9a9a]">
                    Pendente de validação — não aparece pra clientes ainda
                  </p>
                )}
                {p.products.length > 0 && (
                  <p className="text-xs font-medium text-[#93000E] line-clamp-1">
                    {p.products[0].name}
                    {p.products.length > 1 && (
                      <span className="text-muted-foreground font-normal">
                        {" "}+{p.products.length - 1}
                      </span>
                    )}
                  </p>
                )}
                {p.pitch && (
                  <p className="text-xs text-muted-foreground line-clamp-2">{p.pitch}</p>
                )}
                {p.products[0]?.price != null && (
                  <p className="text-xs text-muted-foreground">{formatBRL(p.products[0].price)}</p>
                )}
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full gap-2"
                  onClick={() => setEditing({ mode: "edit", profile: p })}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  Editar
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editing?.mode === "create" ? "Criar perfil — " : "Editar — "}
              {editingTitle}
            </DialogTitle>
          </DialogHeader>
          {editing && editingCompanyId && (
            <MatchProfileEditor
              initial={editing.mode === "edit" ? editing.profile : null}
              companyId={editingCompanyId}
              isSubmitting={upsert.isPending}
              previewCompany={
                editing.mode === "edit"
                  ? editing.profile.company ?? undefined
                  : {
                      id: editing.company.id,
                      name: editing.company.name,
                      trading_name: editing.company.trading_name,
                      segment: editing.company.segment,
                      logo_url: editing.company.logo_url,
                    }
              }
              onSubmit={(data) => {
                setPendingProfileData(data);
                setConfirmOpen(true);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmSaveDialog
        open={confirmOpen}
        onOpenChange={(o) => !upsert.isPending && setConfirmOpen(o)}
        entityType="perfil"
        entityName={editingTitle || undefined}
        onConfirm={async () => {
          if (!pendingProfileData || !editingCompanyId) return;
          await upsert.mutateAsync({ ...pendingProfileData, company_id: editingCompanyId });
          setConfirmOpen(false);
          setPendingProfileData(null);
          setEditing(null);
        }}
        saving={upsert.isPending}
      />
    </div>
  );
}
