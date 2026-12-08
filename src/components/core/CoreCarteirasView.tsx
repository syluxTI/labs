import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCoreEmpresas, type EmpresaSummary } from "@/hooks/core/useCoreEmpresas";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import {
  Building,
  Building2,
  ChevronRight,
  Mail,
  Phone,
  Search,
  UserCog,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import { AdminCSPanel } from "@/components/admin/AdminCSPanel";
import { AdminConsultantPanel } from "@/components/admin/AdminConsultantPanel";
import { useAllConsultantSpecialties } from "@/hooks/useConsultantSpecialties";
import { computeConsultantAttention } from "@/lib/core-consultant-attention";
import { formatBrPhoneDisplay } from "@/lib/br-phone";
import {
  ESPECIALIDADE_LABELS,
  pilaresDeEspecialidades,
  type Especialidade,
} from "@/lib/consultant-specialties";

interface StaffMember {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
  is_active_core: boolean;
  phone: string | null;
  specialties: string[] | null;
}

interface CompanyRef {
  company_id: string;
  company_name: string;
}

function getInitials(name: string | null) {
  return (name || "?")
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

/**
 * Carteiras do CORE agrupadas por staff — equivalente ao `AdminCarteiras`/
 * `AdminCarteirasCS` do Vanguard, mas com dados do CORE (`useCoreEmpresas`).
 *
 * - role="cs": empresas de cada CS = engagements onde ele é o `cs_user_id`
 *   (via `EmpresaSummary.staff_user_ids`).
 * - role="consultant": carteira por especialidade (BRL-208) — empresas cujo
 *   pilar priorizado do ciclo está nas especialidades do consultor
 *   (`shared.consultant_specialties`) ou com docs do pilar dele pendentes
 *   de revisão.
 *
 * Clicar numa empresa navega para o detalhe existente `/core/empresas/:id`.
 * O botão "Perfil" abre o painel admin (que traz o toggle de visibilidade no
 * CORE — `is_active_core`).
 */
export function CoreCarteirasView({ role }: { role: "cs" | "consultant" }) {
  const navigate = useNavigate();
  const { data: empresas = [], isLoading } = useCoreEmpresas();
  const { data: specialtiesByUser = new Map<string, Especialidade[]>() } =
    useAllConsultantSpecialties({ enabled: role === "consultant" });

  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [panelStaffId, setPanelStaffId] = useState<string | null>(null);

  const { data: staff = [] } = useQuery({
    queryKey: ["core-carteiras-staff", role] as const,
    queryFn: async (): Promise<StaffMember[]> => {
      const { data: roles, error: rolesError } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("role", role);
      if (rolesError) throw rolesError;
      const ids = (roles || []).map((r) => r.user_id);
      if (ids.length === 0) return [];

      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url, is_active_core, phone, specialties")
        .in("id", ids)
        .order("is_active_core", { ascending: false })
        .order("full_name");
      if (error) throw error;
      return ((data || []) as any[])
        .filter(
          (c) =>
            !c.email?.endsWith(".teste@vanguard.com.br") &&
            !c.email?.endsWith(".test@vanguard.com.br") &&
            !c.email?.startsWith("cs.teste@") &&
            !c.email?.startsWith("cs.test@"),
        )
        .map((c) => ({
          id: c.id,
          full_name: c.full_name ?? null,
          email: c.email ?? "",
          avatar_url: c.avatar_url ?? null,
          is_active_core: c.is_active_core ?? true,
          phone: c.phone ?? null,
          specialties: c.specialties ?? null,
        }));
    },
  });

  // Empresas por staff. CS → filtra por responsabilidade; consultor →
  // especialidade × pilar do ciclo + docs pendentes (BRL-208).
  const companiesFor = useMemo(() => {
    const toRef = (e: EmpresaSummary): CompanyRef => ({
      company_id: e.company_id,
      company_name: e.company_name ?? "Empresa sem nome",
    });
    return (staffId: string): CompanyRef[] => {
      if (role === "consultant") {
        const pilares = pilaresDeEspecialidades(
          specialtiesByUser.get(staffId) ?? [],
        );
        return empresas
          .filter(
            (e) =>
              computeConsultantAttention({
                pilares,
                pilarPrincipal: e.pilar_principal,
                pilarSecundario: e.pilar_secundario,
                pendingDocCountByPilar: e.pending_docs_by_pilar,
              }).isMine,
          )
          .map(toRef);
      }
      return empresas
        .filter((e) => e.staff_user_ids.includes(staffId))
        .map(toRef);
    };
  }, [empresas, role, specialtiesByUser]);

  const handleOpenStaff = (s: StaffMember) => {
    setSelectedStaff(s);
    setSearchTerm("");
  };

  const selectedCompanies = selectedStaff
    ? companiesFor(selectedStaff.id)
    : [];
  const filteredCompanies = searchTerm
    ? selectedCompanies.filter((c) =>
        c.company_name.toLowerCase().includes(searchTerm.toLowerCase()),
      )
    : selectedCompanies;

  const roleNoun = role === "cs" ? "CS" : "Consultor";

  return (
    <>
      {isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-40 w-full rounded-xl" />
          ))}
        </div>
      ) : staff.length === 0 ? (
        <CoreEmptyState
          icon={Users}
          title={`Nenhum ${roleNoun.toLowerCase()} encontrado`}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {staff.map((s) => {
            const companies = companiesFor(s.id);
            const isSelected = selectedStaff?.id === s.id;
            // Chips: consultor mostra as especialidades canônicas
            // (shared.consultant_specialties); CS mantém o campo
            // livre legado profiles.specialties (contexto Vanguard).
            const chips =
              role === "consultant"
                ? (specialtiesByUser.get(s.id) ?? []).map(
                    (e) => ESPECIALIDADE_LABELS[e],
                  )
                : s.specialties ?? [];
            return (
              <Card
                key={s.id}
                className={cn(
                  "cursor-pointer overflow-hidden rounded-xl transition-all duration-200 hover:border-primary/30 hover:shadow-md",
                  !s.is_active_core && "opacity-60",
                  isSelected && "ring-2 ring-primary border-primary/40 shadow-md",
                )}
                onClick={() => handleOpenStaff(s)}
              >
                <div className="flex items-start gap-4 p-5 pb-4">
                  <Avatar className="h-14 w-14 border-2 border-border shrink-0">
                    <AvatarImage src={s.avatar_url || undefined} />
                    <AvatarFallback className="text-base font-bold bg-primary/10 text-primary">
                      {getInitials(s.full_name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <h3 className="min-w-0 truncate text-base font-semibold">
                        {s.full_name}
                      </h3>
                      {!s.is_active_core && <Chip tone="red">Oculto no CORE</Chip>}
                    </div>
                    <div className="mt-1.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Mail className="h-3 w-3 shrink-0" />
                        <span className="truncate">{s.email}</span>
                      </div>
                      {s.phone && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3 shrink-0" />
                          <span>{formatBrPhoneDisplay(s.phone)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <ChevronRight className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-1" />
                </div>

                {chips.length > 0 && (
                  <div className="px-5 pb-3 flex flex-wrap gap-1.5">
                    {chips.slice(0, 3).map((sp) => (
                      <Chip key={sp}>{sp}</Chip>
                    ))}
                    {chips.length > 3 && <Chip>+{chips.length - 3}</Chip>}
                  </div>
                )}

                <div className="flex items-center gap-1.5 border-t border-border bg-muted/30 px-5 py-3 text-xs">
                  <Building className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="font-medium tabular-nums">{companies.length}</span>
                  <span className="text-muted-foreground">
                    {companies.length === 1 ? "empresa" : "empresas"}
                  </span>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Drawer — lista de empresas do staff selecionado */}
      <Sheet
        open={!!selectedStaff}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedStaff(null);
            setSearchTerm("");
          }
        }}
      >
        <SheetContent side="right" className="w-full sm:max-w-lg p-0 flex flex-col">
          <SheetHeader className="shrink-0 border-b border-border px-6 pb-4 pt-6">
            <div className="flex items-center gap-3">
              <Avatar className="h-12 w-12 border border-border shrink-0">
                <AvatarImage src={selectedStaff?.avatar_url || undefined} />
                <AvatarFallback className="text-sm font-semibold bg-primary/10 text-primary">
                  {getInitials(selectedStaff?.full_name || null)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <SheetTitle className="text-base truncate">
                  {selectedStaff?.full_name}
                </SheetTitle>
                <SheetDescription className="truncate">
                  {selectedStaff?.email}
                </SheetDescription>
              </div>
              {selectedStaff && (
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 shrink-0"
                  onClick={() => setPanelStaffId(selectedStaff.id)}
                  title="Ver perfil e disponibilidade no CORE"
                >
                  <UserCog className="h-3.5 w-3.5" />
                  Perfil
                </Button>
              )}
              <Badge variant="secondary" className="tabular-nums shrink-0">
                {selectedCompanies.length}
              </Badge>
            </div>

            {selectedCompanies.length >= 4 && (
              <div className="relative mt-3">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar empresa..."
                  className="pl-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            )}
          </SheetHeader>

          <div className="flex-1 overflow-y-auto px-4 py-3">
            {selectedCompanies.length === 0 ? (
              <CoreEmptyState icon={Building2} className="mx-2 my-4">
                {role === "consultant"
                  ? "Nenhuma empresa precisa da atenção deste consultor — verifique as especialidades de pilar no perfil."
                  : "Nenhuma empresa sob responsabilidade"}
              </CoreEmptyState>
            ) : filteredCompanies.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                Nenhuma empresa encontrada
              </p>
            ) : (
              <div className="space-y-1.5">
                {filteredCompanies.map((c) => (
                  <button
                    key={c.company_id}
                    className="group flex w-full items-center gap-3 rounded-lg border border-border bg-card p-3 text-left transition-all hover:border-primary/30 hover:bg-muted/50"
                    onClick={() => navigate(`/core/empresas/${c.company_id}`)}
                  >
                    <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium transition-colors group-hover:text-primary">
                      {c.company_name}
                    </span>
                    <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0 group-hover:text-primary/60 transition-colors" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      {/* Painel de perfil (perfil + toggle is_active_core) */}
      {role === "cs" ? (
        <AdminCSPanel
          open={!!panelStaffId}
          onOpenChange={(open) => {
            if (!open) setPanelStaffId(null);
          }}
          csId={panelStaffId}
          product="core"
        />
      ) : (
        <AdminConsultantPanel
          open={!!panelStaffId}
          onOpenChange={(open) => {
            if (!open) setPanelStaffId(null);
          }}
          consultantId={panelStaffId}
          product="core"
        />
      )}
    </>
  );
}
