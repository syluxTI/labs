import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Building2, ArrowRightLeft, ArrowLeft, ChevronRight, Mail, Phone, Building, Search, UserCog } from "lucide-react";
import { cn } from "@/lib/utils";
import { npsFromCounts } from "@/lib/nps";
import { formatBrPhoneDisplay } from "@/lib/br-phone";
import { toast } from "sonner";
import { AdminCarteiraClientePanel } from "@/components/admin/AdminCarteiraClientePanel";
import { AdminCSPanel } from "@/components/admin/AdminCSPanel";

interface CSStaff {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
  is_active: boolean;
  phone: string | null;
  bio: string | null;
  specialties: string[] | null;
}

interface CSCompanyAssignment {
  company_id: string;
  company_name: string;
  cs_user_id: string | null;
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

export function AdminCarteirasCS() {
  const queryClient = useQueryClient();
  const [transferCompany, setTransferCompany] = useState<CSCompanyAssignment | null>(null);
  const [targetCSId, setTargetCSId] = useState("");

  // Drawer state
  const [selectedCS, setSelectedCS] = useState<CSStaff | null>(null);
  const [drawerCompanyId, setDrawerCompanyId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [panelCSId, setPanelCSId] = useState<string | null>(null);

  const handleOpenCS = (cs: CSStaff) => {
    setSelectedCS(cs);
    setDrawerCompanyId(null);
    setSearchTerm("");
  };

  const handleCloseDrawer = () => {
    setSelectedCS(null);
    setDrawerCompanyId(null);
    setSearchTerm("");
  };

  const handleBackToList = () => {
    setDrawerCompanyId(null);
  };

  // Fetch all CS staff (from shared.user_roles_v2 → profiles)
  const { data: csStaff = [] } = useQuery({
    queryKey: ["admin-carteiras-cs-staff"],
    queryFn: async () => {
      const { data: roles, error: rolesError } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("role", "cs");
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
      return (data || []).map((c) => ({ ...c, is_active: c.is_active ?? true })) as CSStaff[];
    },
  });

  // Fetch CS↔company assignments from company_team_members
  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ["admin-carteiras-cs-assignments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_team_members")
        .select("user_id, company_id, companies(id, name)")
        .eq("role", "cs");
      if (error) throw error;
      return (data || []).map((row) => ({
        company_id: row.company_id,
        company_name: (row.companies as any)?.name || "Empresa desconhecida",
        cs_user_id: row.user_id,
      })) as CSCompanyAssignment[];
    },
  });

  // Batch fetch NPS surveys for all assigned companies
  const assignedIds = assignments.map((a) => a.company_id);
  const { data: npsMap = new Map<string, { program_indication: number; consultoria: number | null }>() } = useQuery({
    queryKey: ["admin-carteiras-cs-nps", assignedIds],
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
    enabled: assignedIds.length > 0,
  });

  // Fetch all active companies (for unassigned detection)
  const { data: allCompanies = [] } = useQuery({
    queryKey: ["admin-carteiras-companies"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, name")
        .eq("is_active", true)
        .order("name");
      if (error) throw error;
      return data || [];
    },
  });

  // Group assignments by CS user
  const assignedCompanyIds = new Set(assignments.map((a) => a.company_id));
  const unassignedCompanies = allCompanies.filter((c) => !assignedCompanyIds.has(c.id));

  const csMap = new Map<string, CSCompanyAssignment[]>();
  for (const a of assignments) {
    if (!a.cs_user_id) continue;
    const list = csMap.get(a.cs_user_id) || [];
    list.push(a);
    csMap.set(a.cs_user_id, list);
  }

  // Transfer mutation — moves a company from one CS to another via company_team_members
  const transferMutation = useMutation({
    mutationFn: async ({
      companyId,
      oldCSId,
      newCSId,
    }: {
      companyId: string;
      oldCSId: string | null;
      newCSId: string;
    }) => {
      if (oldCSId) {
        const { error: delErr } = await supabase
          .from("company_team_members")
          .delete()
          .eq("company_id", companyId)
          .eq("user_id", oldCSId)
          .eq("role", "cs");
        if (delErr) throw delErr;
      }

      const { error: insertErr } = await supabase
        .from("company_team_members")
        .upsert(
          {
            company_id: companyId,
            user_id: newCSId,
            role: "cs",
            is_primary: true,
          },
          { onConflict: "company_id,user_id,role" },
        );
      if (insertErr) throw insertErr;

      const { error: chatErr } = await supabase
        .from("companies")
        .update({ chat_recipient_user_id: newCSId })
        .eq("id", companyId);
      if (chatErr) throw chatErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-cs-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["admin-cs-stats"] });
      queryClient.invalidateQueries({ queryKey: ["admin-cs-companies"] });
      toast.success("Empresa transferida com sucesso!");
      handleCloseTransferDialog();
    },
    onError: (error) => {
      toast.error("Erro ao transferir: " + error.message);
    },
  });

  const handleCloseTransferDialog = () => {
    setTransferCompany(null);
    setTargetCSId("");
  };

  const handleTransfer = () => {
    if (!transferCompany || !targetCSId) return;
    transferMutation.mutate({
      companyId: transferCompany.company_id,
      oldCSId: transferCompany.cs_user_id,
      newCSId: targetCSId,
    });
  };

  const openTransfer = (assignment: CSCompanyAssignment) => {
    setTransferCompany(assignment);
    setTargetCSId("");
  };

  const openTransferUnassigned = (company: { id: string; name: string }) => {
    setTransferCompany({
      company_id: company.id,
      company_name: company.name,
      cs_user_id: null,
    });
    setTargetCSId("");
  };

  const getCSNpsSummary = (csCompanies: CSCompanyAssignment[]) => {
    let promoters = 0, neutrals = 0, detractors = 0;
    for (const c of csCompanies) {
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

  const getNpsDotColor = (companyId: string) => {
    const nps = npsMap.get(companyId);
    if (!nps) return "bg-gray-300";
    if (nps.program_indication >= 9) return "bg-emerald-500";
    if (nps.program_indication >= 7) return "bg-blue-500";
    return "bg-red-500";
  };

  // Selected CS's companies (for drawer)
  const selectedCompanies = selectedCS ? (csMap.get(selectedCS.id) || []) : [];
  const filteredCompanies = searchTerm
    ? selectedCompanies.filter((a) => a.company_name.toLowerCase().includes(searchTerm.toLowerCase()))
    : selectedCompanies;

  return (
    <>
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {/* CS staff cards */}
          {csStaff.map((cs) => {
            const companies = csMap.get(cs.id) || [];
            const isSelected = selectedCS?.id === cs.id;
            const npsSummary = getCSNpsSummary(companies);

            return (
              <Card
                key={cs.id}
                className={cn(
                  "cursor-pointer transition-all duration-200 hover:shadow-md hover:border-primary/30 overflow-hidden",
                  !cs.is_active && "opacity-60",
                  isSelected && "ring-2 ring-primary border-primary/40 shadow-md",
                )}
                onClick={() => handleOpenCS(cs)}
              >
                {/* Top section — avatar + name */}
                <div className="flex items-start gap-4 p-5 pb-4">
                  <Avatar className="h-14 w-14 border-2 border-border shrink-0">
                    <AvatarImage src={cs.avatar_url || undefined} />
                    <AvatarFallback className="text-base font-bold bg-primary/10 text-primary">
                      {getInitials(cs.full_name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-base truncate">
                        {cs.full_name}
                      </h3>
                      {!cs.is_active && (
                        <Badge variant="destructive" className="text-[10px] shrink-0">
                          Inativo
                        </Badge>
                      )}
                    </div>

                    {/* Contact info */}
                    <div className="mt-1.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Mail className="h-3 w-3 shrink-0" />
                        <span className="truncate">{cs.email}</span>
                      </div>
                      {cs.phone && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3 shrink-0" />
                          <span>{formatBrPhoneDisplay(cs.phone)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <ChevronRight className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-1" />
                </div>

                {/* Specialties */}
                {cs.specialties && cs.specialties.length > 0 && (
                  <div className="px-5 pb-3 flex flex-wrap gap-1.5">
                    {cs.specialties.slice(0, 3).map((s) => (
                      <Badge key={s} variant="outline" className="text-[10px] font-normal px-2 py-0.5">
                        {s}
                      </Badge>
                    ))}
                    {cs.specialties.length > 3 && (
                      <Badge variant="outline" className="text-[10px] font-normal px-2 py-0.5 text-muted-foreground">
                        +{cs.specialties.length - 3}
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

                  {npsSummary.responded > 0 && (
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

          {/* Unassigned companies card */}
          {unassignedCompanies.length > 0 && (
            <Card className="border-dashed cursor-pointer transition-all duration-200 hover:shadow-md overflow-hidden"
              onClick={() => {
                setSelectedCS({
                  id: "__unassigned__",
                  full_name: "Sem CS",
                  email: "Empresas sem CS atribuído",
                  avatar_url: null,
                  is_active: true,
                  phone: null,
                  bio: null,
                  specialties: null,
                });
                setDrawerCompanyId(null);
                setSearchTerm("");
              }}
            >
              <div className="flex items-start gap-4 p-5 pb-4">
                <div className="h-14 w-14 rounded-full bg-muted flex items-center justify-center shrink-0">
                  <Building2 className="w-6 h-6 text-muted-foreground" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-semibold text-base">Sem CS</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Empresas sem CS atribuído
                  </p>
                </div>
                <ChevronRight className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-1" />
              </div>
              <div className="border-t bg-muted/30 px-5 py-3 flex items-center gap-4">
                <div className="flex items-center gap-1.5 text-xs">
                  <Building className="h-3.5 w-3.5 text-muted-foreground" />
                  <Badge variant="destructive" className="text-xs">{unassignedCompanies.length}</Badge>
                  <span className="text-muted-foreground">
                    {unassignedCompanies.length === 1 ? "empresa" : "empresas"}
                  </span>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* CS drawer — company list / company detail */}
      <Sheet open={!!selectedCS} onOpenChange={(open) => { if (!open) handleCloseDrawer(); }}>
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
                  _embedded
                />
              </div>
            </>
          ) : (
            /* Drawer shows company list */
            <>
              <SheetHeader className="px-6 pt-6 pb-4 border-b shrink-0">
                <div className="flex items-center gap-3">
                  {selectedCS?.id === "__unassigned__" ? (
                    <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5 text-muted-foreground" />
                    </div>
                  ) : (
                    <Avatar className="h-12 w-12 border border-border shrink-0">
                      <AvatarImage src={selectedCS?.avatar_url || undefined} />
                      <AvatarFallback className="text-sm font-semibold bg-primary/10 text-primary">
                        {getInitials(selectedCS?.full_name || null)}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div className="min-w-0 flex-1">
                    <SheetTitle className="text-base truncate">
                      {selectedCS?.full_name}
                    </SheetTitle>
                    <SheetDescription className="truncate">
                      {selectedCS?.email}
                    </SheetDescription>
                  </div>
                  {selectedCS && selectedCS.id !== "__unassigned__" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 shrink-0"
                      onClick={() => setPanelCSId(selectedCS.id)}
                      title="Ver perfil e ativar/desativar CS"
                    >
                      <UserCog className="h-3.5 w-3.5" />
                      Perfil
                    </Button>
                  )}
                  <Badge variant="secondary" className="tabular-nums shrink-0">
                    {selectedCS?.id === "__unassigned__"
                      ? unassignedCompanies.length
                      : selectedCompanies.length}
                  </Badge>
                </div>

                {/* NPS summary */}
                {selectedCS && selectedCS.id !== "__unassigned__" && (() => {
                  const summary = getCSNpsSummary(selectedCompanies);
                  if (summary.responded === 0) return null;
                  return (
                    <div className="flex items-center gap-3 mt-3 p-2.5 rounded-lg bg-muted/50 text-xs">
                      <span className="font-medium text-muted-foreground">NPS</span>
                      <span className="font-bold text-base leading-none">{summary.score}</span>
                      <div className="flex items-center gap-2 ml-auto">
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-emerald-500" />
                          <span className="text-emerald-700">{summary.promoters}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-blue-500" />
                          <span className="text-blue-700">{summary.neutrals}</span>
                        </span>
                        <span className="flex items-center gap-1">
                          <span className="w-2 h-2 rounded-full bg-red-500" />
                          <span className="text-red-700">{summary.detractors}</span>
                        </span>
                      </div>
                    </div>
                  );
                })()}

                {/* Search bar */}
                {((selectedCS?.id === "__unassigned__" ? unassignedCompanies.length : selectedCompanies.length) >= 4) && (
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
                {selectedCS?.id === "__unassigned__" ? (
                  (() => {
                    const filtered = searchTerm
                      ? unassignedCompanies.filter((c) => c.name.toLowerCase().includes(searchTerm.toLowerCase()))
                      : unassignedCompanies;
                    return filtered.length === 0 ? (
                      <p className="text-sm text-muted-foreground text-center py-8">
                        Nenhuma empresa encontrada
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {filtered.map((c) => (
                          <div
                            key={c.id}
                            className="flex items-center gap-3 w-full p-3 rounded-lg border bg-card hover:bg-muted/50 hover:border-primary/30 transition-all group"
                          >
                            <button
                              className="flex items-center gap-3 flex-1 text-left min-w-0"
                              onClick={() => setDrawerCompanyId(c.id)}
                            >
                              <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
                              <span className="text-sm font-medium truncate flex-1 group-hover:text-primary transition-colors">
                                {c.name}
                              </span>
                            </button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                              onClick={(e) => { e.stopPropagation(); openTransferUnassigned(c); }}
                              title="Atribuir CS"
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                            </Button>
                            <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0 group-hover:text-primary/60 transition-colors" />
                          </div>
                        ))}
                      </div>
                    );
                  })()
                ) : selectedCompanies.length === 0 ? (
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
                      <div
                        key={a.company_id}
                        className="flex items-center gap-3 w-full p-3 rounded-lg border bg-card hover:bg-muted/50 hover:border-primary/30 transition-all group"
                      >
                        <button
                          className="flex items-center gap-3 flex-1 text-left min-w-0"
                          onClick={() => setDrawerCompanyId(a.company_id)}
                        >
                          <Building2 className="w-4 h-4 text-muted-foreground shrink-0" />
                          <span className="text-sm font-medium truncate flex-1 group-hover:text-primary transition-colors">
                            {a.company_name}
                          </span>
                          <span className={cn(
                            "w-2.5 h-2.5 rounded-full shrink-0",
                            getNpsDotColor(a.company_id),
                          )} />
                        </button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity"
                          onClick={(e) => { e.stopPropagation(); openTransfer(a); }}
                          title="Transferir empresa"
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                        </Button>
                        <ChevronRight className="h-4 w-4 text-muted-foreground/40 shrink-0 group-hover:text-primary/60 transition-colors" />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      {/* Transfer Dialog */}
      <Dialog open={!!transferCompany} onOpenChange={() => handleCloseTransferDialog()}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ArrowRightLeft className="w-5 h-5" />
              Transferir Empresa
            </DialogTitle>
            <DialogDescription>
              Mova <strong>{transferCompany?.company_name}</strong> para outro CS.
              O chat será redirecionado para o novo responsável.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <p className="text-sm font-medium">CS atual</p>
              <p className="text-sm text-muted-foreground">
                {transferCompany?.cs_user_id
                  ? csStaff.find((c) => c.id === transferCompany.cs_user_id)?.full_name || "Desconhecido"
                  : "Nenhum"}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Novo CS</p>
              <Select value={targetCSId} onValueChange={setTargetCSId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um CS..." />
                </SelectTrigger>
                <SelectContent>
                  {csStaff
                    .filter((c) => c.id !== transferCompany?.cs_user_id)
                    .map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.full_name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={handleCloseTransferDialog}>
              Cancelar
            </Button>
            <Button
              onClick={handleTransfer}
              disabled={!targetCSId || transferMutation.isPending}
            >
              {transferMutation.isPending ? "Transferindo..." : "Transferir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CS detail drawer */}
      <AdminCSPanel
        open={!!panelCSId}
        onOpenChange={(open) => { if (!open) setPanelCSId(null); }}
        csId={panelCSId}
      />
    </>
  );
}
