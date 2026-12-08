import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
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
import { Building2, Search, ArrowLeft, ChevronRight, Mail, Phone, Building } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { npsFromCounts } from "@/lib/nps";
import { AdminCarteiraClientePanel } from "@/components/admin/AdminCarteiraClientePanel";
import { formatBrPhoneDisplay } from "@/lib/br-phone";

interface StaffMember {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
  is_active: boolean;
  phone: string | null;
  bio: string | null;
  specialties: string[] | null;
}

interface CompanyAssignment {
  company_id: string;
  company_name: string;
  staff_id: string | null;
  date: string | null;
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

interface ConsultorCarteirasProps {
  hideHeader?: boolean;
  viewMode?: "cards" | "table";
  onCompanyClick?: (companyId: string) => void;
}

function getInitialsTwo(name: string | null) {
  return (name || "?")
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export default function ConsultorCarteiras({ hideHeader = false, viewMode = "cards", onCompanyClick }: ConsultorCarteirasProps = {}) {
  const { role } = useAuthContext();
  const isCS = role === "cs";

  // Drawer state: which staff member is selected
  const [selectedStaff, setSelectedStaff] = useState<StaffMember | null>(null);
  // Inner navigation: null = company list, string = company detail
  const [drawerCompanyId, setDrawerCompanyId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const handleOpenStaff = (member: StaffMember) => {
    setSelectedStaff(member);
    setDrawerCompanyId(null);
    setSearchTerm("");
  };

  const handleCloseDrawer = () => {
    setSelectedStaff(null);
    setDrawerCompanyId(null);
    setSearchTerm("");
  };

  const handleBackToList = () => {
    setDrawerCompanyId(null);
  };

  // Fetch staff for the relevant role
  const { data: staff = [] } = useQuery({
    queryKey: ["carteiras-staff", isCS ? "cs" : "consultant"],
    queryFn: async () => {
      const targetRole = isCS ? "cs" : "consultant";
      const { data: roles, error: rolesError } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("role", targetRole);
      if (rolesError) throw rolesError;

      const userIds = (roles || []).map((r) => r.user_id);
      if (userIds.length === 0) return [];

      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email, avatar_url, is_active, phone, bio, specialties")
        .in("id", userIds)
        .order("is_active", { ascending: false })
        .order("full_name");
      if (error) throw error;
      return (data || []).map((c) => ({ ...c, is_active: c.is_active ?? true })) as StaffMember[];
    },
  });

  // Fetch assignments
  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ["carteiras-assignments", isCS ? "cs" : "consultant"],
    queryFn: async () => {
      if (isCS) {
        const { data, error } = await supabase
          .from("company_team_members")
          .select("user_id, company_id, companies(id, name)")
          .eq("role", "cs");
        if (error) throw error;
        return (data || []).map((row) => ({
          company_id: row.company_id,
          company_name: (row.companies as any)?.name || "Empresa desconhecida",
          staff_id: row.user_id,
          date: null,
        })) as CompanyAssignment[];
      } else {
        const { data, error } = await supabase
          .from("consulting_sessions")
          .select("consultant_id, company_id, session_date, status, companies(id, name)");
        if (error) throw error;
        const today = new Date().toISOString().slice(0, 10);
        // Pass 1: collect all unique consultant+company pairs and their last past session date
        const companyMap = new Map<string, { row: any }>();
        const lastDateMap = new Map<string, string>();
        for (const row of data || []) {
          const key = `${row.consultant_id}:${row.company_id}`;
          if (!companyMap.has(key)) {
            companyMap.set(key, { row });
          }
          // Only consider past/completed sessions, not cancelled
          if (row.status === "cancelled") continue;
          if (row.session_date < today || row.status === "completed") {
            const existing = lastDateMap.get(key);
            if (!existing || row.session_date > existing) {
              lastDateMap.set(key, row.session_date);
            }
          }
        }
        // Pass 2: build result with the last session date
        const result: CompanyAssignment[] = [];
        for (const [key, { row }] of companyMap.entries()) {
          result.push({
            company_id: row.company_id,
            company_name: (row.companies as any)?.name || "Empresa desconhecida",
            staff_id: row.consultant_id,
            date: lastDateMap.get(key) || null,
          });
        }
        return result;
      }
    },
  });

  // NPS data (CS only)
  const assignedIds = assignments.map((a) => a.company_id);
  const { data: npsMap = new Map<string, { program_indication: number; consultoria: number | null }>() } = useQuery({
    queryKey: ["carteiras-nps", assignedIds],
    queryFn: async () => {
      if (assignedIds.length === 0) return new Map();
      const { data, error } = await supabase
        .schema('vanguard')
        .from("nps_surveys" as any)
        .select("company_id, program_indication, consultoria, created_at")
        .in("company_id", assignedIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      // Ordenado desc: a primeira linha de cada empresa é a survey mais recente.
      const map = new Map<string, { program_indication: number; consultoria: number | null }>();
      for (const row of (data || []) as any[]) {
        if (!map.has(row.company_id)) map.set(row.company_id, row);
      }
      return map;
    },
    enabled: isCS && assignedIds.length > 0,
  });

  // Group assignments by staff member
  const staffMap = new Map<string, CompanyAssignment[]>();
  for (const a of assignments) {
    if (!a.staff_id) continue;
    const list = staffMap.get(a.staff_id) || [];
    list.push(a);
    staffMap.set(a.staff_id, list);
  }

  const getNpsDotColor = (companyId: string) => {
    const nps = npsMap.get(companyId);
    if (!nps) return "bg-gray-300";
    if (nps.program_indication >= 9) return "bg-emerald-500";
    if (nps.program_indication >= 7) return "bg-blue-500";
    return "bg-red-500";
  };

  const getNpsSummary = (companies: CompanyAssignment[]) => {
    let promoters = 0, neutrals = 0, detractors = 0;
    for (const c of companies) {
      const nps = npsMap.get(c.company_id);
      if (!nps) continue;
      if (nps.program_indication >= 9) promoters++;
      else if (nps.program_indication >= 7) neutrals++;
      else detractors++;
    }
    const responded = promoters + neutrals + detractors;
    const score = npsFromCounts(promoters, detractors, responded);
    return { score, promoters, neutrals, detractors, responded };
  };

  // Selected staff's companies (for drawer)
  const selectedCompanies = selectedStaff ? (staffMap.get(selectedStaff.id) || []) : [];
  const sortedCompanies = [...selectedCompanies].sort((a, b) => {
    if (!a.date && !b.date) return 0;
    if (!a.date) return 1;
    if (!b.date) return -1;
    // Newest first
    return b.date.localeCompare(a.date);
  });
  const filteredCompanies = searchTerm
    ? sortedCompanies.filter((a) => a.company_name.toLowerCase().includes(searchTerm.toLowerCase()))
    : sortedCompanies;
  const selectedNpsSummary = isCS && selectedStaff ? getNpsSummary(selectedCompanies) : null;

  // Table-mode: flat directory of all team companies with Responsável column
  if (viewMode === "table") {
    const staffById = new Map(staff.map((s) => [s.id, s]));
    const flatRows = assignments
      .filter((a) => a.staff_id)
      .map((a) => ({
        company_id: a.company_id,
        company_name: a.company_name,
        staff: staffById.get(a.staff_id as string) || null,
        date: a.date,
      }));
    const q = searchTerm.toLowerCase();
    const filteredRows = (q
      ? flatRows.filter(
          (r) =>
            r.company_name.toLowerCase().includes(q) ||
            (r.staff?.full_name || "").toLowerCase().includes(q),
        )
      : flatRows
    ).sort((a, b) => a.company_name.localeCompare(b.company_name));

    return (
      <div className="space-y-4 animate-fade-in">
        {!hideHeader && (
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Carteiras</h1>
            <p className="text-muted-foreground">
              Diretório de empresas da equipe de {isCS ? "Customer Success" : "Consultoria"}
            </p>
          </div>
        )}

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar por empresa ou responsável..."
            className="pl-9"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>

        {isLoading ? (
          <Skeleton className="h-72 w-full rounded-lg" />
        ) : filteredRows.length === 0 ? (
          <Card>
            <div className="py-12 text-center">
              <Building2 className="h-10 w-10 mx-auto mb-3 text-muted-foreground/50" />
              <p className="text-sm text-muted-foreground">
                {searchTerm ? "Nenhuma empresa encontrada" : "Nenhuma empresa atribuída à equipe"}
              </p>
            </div>
          </Card>
        ) : (
          <div className="rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/40 hover:bg-muted/40">
                  <TableHead className="w-[42%]">Empresa</TableHead>
                  <TableHead>Responsável</TableHead>
                  {isCS && <TableHead>NPS</TableHead>}
                  <TableHead className="w-[40px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredRows.map((row) => (
                  <TableRow
                    key={`${row.staff?.id || "na"}-${row.company_id}`}
                    className="cursor-pointer"
                    onClick={() => onCompanyClick?.(row.company_id)}
                  >
                    <TableCell className="py-2.5">
                      <div className="flex items-center gap-3 min-w-0">
                        <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                        <span className="font-medium text-sm truncate">{row.company_name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="py-2.5">
                      {row.staff ? (
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar className="h-6 w-6 shrink-0">
                            <AvatarImage src={row.staff.avatar_url || undefined} />
                            <AvatarFallback className="text-[10px] font-semibold bg-primary/10 text-primary">
                              {getInitialsTwo(row.staff.full_name)}
                            </AvatarFallback>
                          </Avatar>
                          <span className="text-sm truncate">{row.staff.full_name}</span>
                        </div>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    {isCS && (
                      <TableCell className="py-2.5">
                        {(() => {
                          const nps = npsMap.get(row.company_id);
                          if (!nps) return <span className="text-sm text-muted-foreground">—</span>;
                          const dot =
                            nps.program_indication >= 9
                              ? "bg-emerald-500"
                              : nps.program_indication >= 7
                              ? "bg-blue-500"
                              : "bg-red-500";
                          return (
                            <div className="flex items-center gap-2">
                              <span className={cn("w-2 h-2 rounded-full shrink-0", dot)} />
                              <span className="text-sm tabular-nums">{nps.program_indication}</span>
                            </div>
                          );
                        })()}
                      </TableCell>
                    )}
                    <TableCell className="py-2.5 text-right">
                      <ChevronRight className="h-4 w-4 text-muted-foreground/50 ml-auto" />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        <div className="text-xs text-muted-foreground pl-1">
          {filteredRows.length} empresa{filteredRows.length !== 1 ? "s" : ""}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {!hideHeader && (
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Carteiras</h1>
          <p className="text-muted-foreground">
            Visualize as carteiras da equipe de {isCS ? "Customer Success" : "Consultoria"}
          </p>
        </div>
      )}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {staff.map((member) => {
            const companies = staffMap.get(member.id) || [];
            const isSelected = selectedStaff?.id === member.id;
            const npsSummary = isCS ? getNpsSummary(companies) : null;

            return (
              <Card
                key={member.id}
                className={cn(
                  "cursor-pointer transition-all duration-200 hover:shadow-md hover:border-primary/30 overflow-hidden",
                  !member.is_active && "opacity-60",
                  isSelected && "ring-2 ring-primary border-primary/40 shadow-md",
                )}
                onClick={() => handleOpenStaff(member)}
              >
                {/* Top section — avatar + name */}
                <div className="flex items-start gap-4 p-5 pb-4">
                  <Avatar className="h-14 w-14 border-2 border-border shrink-0">
                    <AvatarImage src={member.avatar_url || undefined} />
                    <AvatarFallback className="text-base font-bold bg-primary/10 text-primary">
                      {getInitials(member.full_name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-base truncate">
                        {member.full_name}
                      </h3>
                      {!member.is_active && (
                        <Badge variant="destructive" className="text-[10px] shrink-0">
                          Inativo
                        </Badge>
                      )}
                    </div>

                    {/* Contact info */}
                    <div className="mt-1.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Mail className="h-3 w-3 shrink-0" />
                        <span className="truncate">{member.email}</span>
                      </div>
                      {member.phone && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3 shrink-0" />
                          <span>{formatBrPhoneDisplay(member.phone)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <ChevronRight className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-1" />
                </div>

                {/* Specialties */}
                {member.specialties && member.specialties.length > 0 && (
                  <div className="px-5 pb-3 flex flex-wrap gap-1.5">
                    {member.specialties.slice(0, 3).map((s) => (
                      <Badge key={s} variant="outline" className="text-[10px] font-normal px-2 py-0.5">
                        {s}
                      </Badge>
                    ))}
                    {member.specialties.length > 3 && (
                      <Badge variant="outline" className="text-[10px] font-normal px-2 py-0.5 text-muted-foreground">
                        +{member.specialties.length - 3}
                      </Badge>
                    )}
                  </div>
                )}

                {/* Stats bar */}
                <div className="border-t bg-muted/30 px-5 py-3 flex items-center gap-4">
                  <div className="flex items-center gap-1.5 text-xs">
                    <Building className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="font-medium">{companies.length}</span>
                    <span className="text-muted-foreground">
                      {companies.length === 1 ? "empresa" : "empresas"}
                    </span>
                  </div>

                  {npsSummary && npsSummary.responded > 0 && (
                    <>
                      <span className="text-border">|</span>
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-muted-foreground">NPS</span>
                        <span className="font-bold">{npsSummary.score}</span>
                        <div className="flex items-center gap-1 ml-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                          <span className="text-[10px] text-emerald-700">{npsSummary.promoters}</span>
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 ml-0.5" />
                          <span className="text-[10px] text-blue-700">{npsSummary.neutrals}</span>
                          <span className="w-1.5 h-1.5 rounded-full bg-red-500 ml-0.5" />
                          <span className="text-[10px] text-red-700">{npsSummary.detractors}</span>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Staff drawer — company list / company detail */}
      <Sheet open={!!selectedStaff} onOpenChange={(open) => { if (!open) handleCloseDrawer(); }}>
        <SheetContent
          side="right"
          className={
            drawerCompanyId
              ? "w-[92vw] sm:w-auto sm:max-w-xl lg:max-w-2xl xl:max-w-3xl p-0 flex flex-col"
              : "w-full sm:max-w-lg p-0 flex flex-col"
          }
        >
          {/* Drawer shows company detail */}
          {drawerCompanyId ? (
            <>
              <div className="px-4 pt-4 pb-2 border-b shrink-0">
                <Button
                  variant="ghost"
                  size="sm"
                  className="gap-1.5 -ml-2 text-muted-foreground hover:text-foreground"
                  onClick={handleBackToList}
                >
                  <ArrowLeft className="h-4 w-4" />
                  Voltar
                </Button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <AdminCarteiraClientePanel
                  open={true}
                  onOpenChange={(open) => { if (!open) handleBackToList(); }}
                  companyId={drawerCompanyId}
                  readOnly
                  _embedded
                />
              </div>
            </>
          ) : (
            /* Drawer shows company list */
            <>
              <SheetHeader className="px-6 pt-6 pb-4 border-b shrink-0">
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
                  <Badge variant="secondary" className="tabular-nums shrink-0">
                    {selectedCompanies.length}
                  </Badge>
                </div>

                {/* NPS summary (CS only) */}
                {selectedNpsSummary && selectedNpsSummary.responded > 0 && (
                  <div className="flex items-center gap-3 mt-3 p-2.5 rounded-lg bg-muted/50 text-xs">
                    <span className="font-medium text-muted-foreground">NPS</span>
                    <span className="font-bold text-base leading-none">{selectedNpsSummary.score}</span>
                    <div className="flex items-center gap-2 ml-auto">
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="text-emerald-700">{selectedNpsSummary.promoters}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                        <span className="text-blue-700">{selectedNpsSummary.neutrals}</span>
                      </span>
                      <span className="flex items-center gap-1">
                        <span className="w-2 h-2 rounded-full bg-red-500" />
                        <span className="text-red-700">{selectedNpsSummary.detractors}</span>
                      </span>
                    </div>
                  </div>
                )}

                {/* Search bar */}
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

              {/* Company list */}
              <div className="flex-1 overflow-y-auto px-4 py-3">
                {selectedCompanies.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-center py-12">
                    <Building2 className="h-10 w-10 text-muted-foreground/30 mb-3" />
                    <p className="text-sm text-muted-foreground">
                      Nenhuma empresa atribuída
                    </p>
                  </div>
                ) : filteredCompanies.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-8">
                    Nenhuma empresa encontrada
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {filteredCompanies.map((a) => (
                      <button
                        key={a.company_id}
                        className="flex items-center gap-3 w-full p-3 rounded-lg border bg-card hover:bg-muted/50 hover:border-primary/30 transition-all text-left group"
                        onClick={() => {
                          if (onCompanyClick) {
                            onCompanyClick(a.company_id);
                            handleCloseDrawer();
                          } else {
                            setDrawerCompanyId(a.company_id);
                          }
                        }}
                      >
                        <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
                        <span className="text-sm font-medium truncate flex-1 group-hover:text-primary transition-colors">
                          {a.company_name}
                        </span>
                        {isCS && (
                          <span className={cn(
                            "w-2.5 h-2.5 rounded-full shrink-0",
                            getNpsDotColor(a.company_id),
                          )} />
                        )}
                        <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0 group-hover:text-primary/60 transition-colors" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
