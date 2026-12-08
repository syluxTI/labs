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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Building2, ArrowRightLeft, ArrowLeft, ChevronRight, Mail, Phone, Building, Search, UserCog } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { AdminCarteiraClientePanel } from "@/components/admin/AdminCarteiraClientePanel";
import { AdminConsultantPanel } from "@/components/admin/AdminConsultantPanel";
import { AdminCarteirasCS } from "@/components/admin/AdminCarteirasCS";
import { ResponsabilidadesPendentesAviso } from "@/components/admin/ResponsabilidadesPendentesAviso";
import { formatBrPhoneDisplay } from "@/lib/br-phone";

interface Consultant {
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
  consultant_id: string | null;
}

interface SessionSlot {
  session_date: string;
  start_time: string;
  end_time: string;
}

interface ExistingSessionSlot extends SessionSlot {
  company_name?: string;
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

/** Returns a conflict error message if any moving session overlaps an existing one, or null. */
export function findSessionConflict(
  movingSessions: SessionSlot[],
  existingSessions: ExistingSessionSlot[],
): string | null {
  for (const moving of movingSessions) {
    for (const existing of existingSessions) {
      if (
        moving.session_date === existing.session_date &&
        moving.start_time < existing.end_time &&
        moving.end_time > existing.start_time
      ) {
        const companyName = existing.company_name || "outra empresa";
        return (
          `Conflito de horário em ${moving.session_date}: ` +
          `sessão ${moving.start_time}–${moving.end_time} sobrepõe com ` +
          `${existing.start_time}–${existing.end_time} (${companyName})`
        );
      }
    }
  }
  return null;
}

export default function AdminCarteiras() {
  const queryClient = useQueryClient();
  const [transferCompany, setTransferCompany] = useState<CompanyAssignment | null>(null);
  const [targetConsultantId, setTargetConsultantId] = useState("");
  const [panelCompanyId, setPanelCompanyId] = useState<string | null>(null);
  const [panelConsultantId, setPanelConsultantId] = useState<string | null>(null);

  // Drawer state
  const [selectedConsultant, setSelectedConsultant] = useState<Consultant | null>(null);
  const [drawerCompanyId, setDrawerCompanyId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const handleOpenConsultant = (consultant: Consultant) => {
    setSelectedConsultant(consultant);
    setDrawerCompanyId(null);
    setSearchTerm("");
  };

  const handleCloseDrawer = () => {
    setSelectedConsultant(null);
    setDrawerCompanyId(null);
    setSearchTerm("");
  };

  const handleBackToList = () => {
    setDrawerCompanyId(null);
  };

  // Fetch all consultants (from shared.user_roles_v2 → profiles)
  const { data: consultants = [] } = useQuery({
    queryKey: ["admin-carteiras-consultants"],
    queryFn: async () => {
      const { data: roles, error: rolesError } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("role", "consultant");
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
      return (data || []).map((c) => ({ ...c, is_active: c.is_active ?? true })) as Consultant[];
    },
  });

  // Fetch consultant↔company assignments from consulting_sessions (source of truth)
  const { data: assignments = [], isLoading } = useQuery({
    queryKey: ["admin-carteiras-assignments"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("consultant_id, company_id, companies(id, name)");
      if (error) throw error;
      // Deduplicate: one entry per (consultant_id, company_id)
      const seen = new Set<string>();
      const result: CompanyAssignment[] = [];
      for (const row of data || []) {
        const key = `${row.consultant_id}:${row.company_id}`;
        if (seen.has(key)) continue;
        seen.add(key);
        result.push({
          company_id: row.company_id,
          company_name: (row.companies as any)?.name || "Empresa desconhecida",
          consultant_id: row.consultant_id,
        });
      }
      return result;
    },
  });

  // Fetch all companies to find unassigned ones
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

  // Group assignments by consultant (keyed by consultants.id). Sessão sem
  // consultor (host excluído da equipe) não conta como carteira — a empresa
  // volta para "sem consultor".
  const assignedCompanyIds = new Set(
    assignments.filter((a) => !!a.consultant_id).map((a) => a.company_id),
  );
  const unassignedCompanies = allCompanies.filter((c) => !assignedCompanyIds.has(c.id));

  const consultantMap = new Map<string, CompanyAssignment[]>();
  for (const a of assignments) {
    if (!a.consultant_id) continue;
    const list = consultantMap.get(a.consultant_id) || [];
    list.push(a);
    consultantMap.set(a.consultant_id, list);
  }

  // Transfer mutation — reassigns consulting_sessions from old to new consultant
  const transferMutation = useMutation({
    mutationFn: async ({
      companyId,
      oldConsultantId,
      newConsultantId,
    }: {
      companyId: string;
      oldConsultantId: string | null;
      newConsultantId: string;
    }) => {
      // 1. Fetch sessions being transferred (only scheduled/confirmed, not past)
      let sessionsQuery = supabase
        .from("consulting_sessions")
        .select("id, session_date, start_time, end_time")
        .eq("company_id", companyId)
        .in("status", ["scheduled", "confirmed"]);
      if (oldConsultantId) {
        sessionsQuery = sessionsQuery.eq("consultant_id", oldConsultantId);
      }
      const { data: movingSessions, error: fetchErr } = await sessionsQuery;
      if (fetchErr) throw fetchErr;

      // 2. Check for overlaps with the target consultant's existing sessions
      if (movingSessions && movingSessions.length > 0) {
        const dates = [...new Set(movingSessions.map((s) => s.session_date))];
        const { data: targetSessions, error: targetErr } = await supabase
          .from("consulting_sessions")
          .select("session_date, start_time, end_time, companies(name)")
          .eq("consultant_id", newConsultantId)
          .in("status", ["scheduled", "confirmed"])
          .in("session_date", dates);
        if (targetErr) throw targetErr;

        if (targetSessions && targetSessions.length > 0) {
          const existingSlots = targetSessions.map((s) => ({
            ...s,
            company_name: (s.companies as any)?.name,
          }));
          const conflict = findSessionConflict(movingSessions, existingSlots);
          if (conflict) throw new Error(conflict);
        }
      }

      // 3. Delete old Google Calendar events before reassignment (non-blocking, best-effort)
      if (movingSessions && movingSessions.length > 0) {
        await Promise.allSettled(
          movingSessions.map((session) =>
            supabase.functions.invoke("delete-calendar-event", {
              body: { session_id: session.id },
            })
          )
        );
      }

      // 4. No conflicts — proceed with transfer
      let updateQuery = supabase
        .from("consulting_sessions")
        .update({ consultant_id: newConsultantId })
        .eq("company_id", companyId);
      if (oldConsultantId) {
        updateQuery = updateQuery.eq("consultant_id", oldConsultantId);
      }
      const { error } = await updateQuery;
      if (error) throw error;

      // 5. Create new Google Calendar events on the new consultant's calendar (non-blocking)
      if (movingSessions && movingSessions.length > 0) {
        for (const session of movingSessions) {
          supabase.functions.invoke("create-calendar-event", {
            body: { session_id: session.id },
          }).catch(() => {});
        }
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-assignments"] });
      toast.success("Empresa transferida com sucesso!");
      handleCloseTransferDialog();
    },
    onError: (error) => {
      toast.error("Erro ao transferir: " + error.message);
    },
  });

  const handleCloseTransferDialog = () => {
    setTransferCompany(null);
    setTargetConsultantId("");
  };

  const handleTransfer = () => {
    if (!transferCompany || !targetConsultantId) return;
    transferMutation.mutate({
      companyId: transferCompany.company_id,
      oldConsultantId: transferCompany.consultant_id,
      newConsultantId: targetConsultantId,
    });
  };

  const openTransfer = (assignment: CompanyAssignment) => {
    setTransferCompany(assignment);
    setTargetConsultantId("");
  };

  const openTransferUnassigned = (company: { id: string; name: string }) => {
    setTransferCompany({
      company_id: company.id,
      company_name: company.name,
      consultant_id: null,
    });
    setTargetConsultantId("");
  };

  // Selected consultant's companies (for drawer)
  const selectedCompanies = selectedConsultant ? (consultantMap.get(selectedConsultant.id) || []) : [];
  const filteredCompanies = searchTerm
    ? selectedCompanies.filter((a) => a.company_name.toLowerCase().includes(searchTerm.toLowerCase()))
    : selectedCompanies;

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Carteiras</h1>
        <p className="text-muted-foreground">
          Visualize e transfira empresas entre equipes
        </p>
      </div>

      {/* Quem saiu (sem papel ou inativo) e ainda responde por empresas. A
          página só abre para admin/diretor — o mesmo gate das RPCs. */}
      <ResponsabilidadesPendentesAviso enabled />

      <Tabs defaultValue="consultores">
        <TabsList>
          <TabsTrigger value="consultores">Consultores</TabsTrigger>
          <TabsTrigger value="cs">Customer Success</TabsTrigger>
        </TabsList>

        <TabsContent value="consultores" className="mt-4">
      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-48 w-full rounded-xl" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {/* Consultant cards */}
          {consultants.map((consultant) => {
            const companies = consultantMap.get(consultant.id) || [];
            const isSelected = selectedConsultant?.id === consultant.id;

            return (
              <Card
                key={consultant.id}
                className={cn(
                  "cursor-pointer transition-all duration-200 hover:shadow-md hover:border-primary/30 overflow-hidden",
                  !consultant.is_active && "opacity-60",
                  isSelected && "ring-2 ring-primary border-primary/40 shadow-md",
                )}
                onClick={() => handleOpenConsultant(consultant)}
              >
                {/* Top section — avatar + name */}
                <div className="flex items-start gap-4 p-5 pb-4">
                  <Avatar className="h-14 w-14 border-2 border-border shrink-0">
                    <AvatarImage src={consultant.avatar_url || undefined} />
                    <AvatarFallback className="text-base font-bold bg-primary/10 text-primary">
                      {getInitials(consultant.full_name)}
                    </AvatarFallback>
                  </Avatar>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-base truncate">
                        {consultant.full_name}
                      </h3>
                      {!consultant.is_active && (
                        <Badge variant="destructive" className="text-[10px] shrink-0">
                          Inativo
                        </Badge>
                      )}
                    </div>

                    {/* Contact info */}
                    <div className="mt-1.5 space-y-1">
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Mail className="h-3 w-3 shrink-0" />
                        <span className="truncate">{consultant.email}</span>
                      </div>
                      {consultant.phone && (
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Phone className="h-3 w-3 shrink-0" />
                          <span>{formatBrPhoneDisplay(consultant.phone)}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <ChevronRight className="h-5 w-5 text-muted-foreground/40 shrink-0 mt-1" />
                </div>

                {/* Specialties */}
                {consultant.specialties && consultant.specialties.length > 0 && (
                  <div className="px-5 pb-3 flex flex-wrap gap-1.5">
                    {consultant.specialties.slice(0, 3).map((s) => (
                      <Badge key={s} variant="outline" className="text-[10px] font-normal px-2 py-0.5">
                        {s}
                      </Badge>
                    ))}
                    {consultant.specialties.length > 3 && (
                      <Badge variant="outline" className="text-[10px] font-normal px-2 py-0.5 text-muted-foreground">
                        +{consultant.specialties.length - 3}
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
                </div>
              </Card>
            );
          })}

          {/* Unassigned companies card */}
          {unassignedCompanies.length > 0 && (
            <Card className="border-dashed cursor-pointer transition-all duration-200 hover:shadow-md overflow-hidden"
              onClick={() => {
                setSelectedConsultant({
                  id: "__unassigned__",
                  full_name: "Sem Consultor",
                  email: "Empresas sem consultor atribuído",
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
                  <h3 className="font-semibold text-base">Sem Consultor</h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Empresas sem consultor atribuído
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
        </TabsContent>

        <TabsContent value="cs" className="mt-4">
          <AdminCarteirasCS />
        </TabsContent>
      </Tabs>

      {/* Consultant drawer — company list / company detail */}
      <Sheet open={!!selectedConsultant} onOpenChange={(open) => { if (!open) handleCloseDrawer(); }}>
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
                  {selectedConsultant?.id === "__unassigned__" ? (
                    <div className="h-12 w-12 rounded-full bg-muted flex items-center justify-center shrink-0">
                      <Building2 className="w-5 h-5 text-muted-foreground" />
                    </div>
                  ) : (
                    <Avatar className="h-12 w-12 border border-border shrink-0">
                      <AvatarImage src={selectedConsultant?.avatar_url || undefined} />
                      <AvatarFallback className="text-sm font-semibold bg-primary/10 text-primary">
                        {getInitials(selectedConsultant?.full_name || null)}
                      </AvatarFallback>
                    </Avatar>
                  )}
                  <div className="min-w-0 flex-1">
                    <SheetTitle className="text-base truncate">
                      {selectedConsultant?.full_name}
                    </SheetTitle>
                    <SheetDescription className="truncate">
                      {selectedConsultant?.email}
                    </SheetDescription>
                  </div>
                  {selectedConsultant && selectedConsultant.id !== "__unassigned__" && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="gap-1.5 shrink-0"
                      onClick={() => setPanelConsultantId(selectedConsultant.id)}
                      title="Ver perfil e ativar/desativar consultor"
                    >
                      <UserCog className="h-3.5 w-3.5" />
                      Perfil
                    </Button>
                  )}
                  <Badge variant="secondary" className="tabular-nums shrink-0">
                    {selectedConsultant?.id === "__unassigned__"
                      ? unassignedCompanies.length
                      : selectedCompanies.length}
                  </Badge>
                </div>

                {/* Search bar */}
                {((selectedConsultant?.id === "__unassigned__" ? unassignedCompanies.length : selectedCompanies.length) >= 4) && (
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
                {selectedConsultant?.id === "__unassigned__" ? (
                  /* Unassigned companies list */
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
                              title="Atribuir consultor"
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
              Mova <strong>{transferCompany?.company_name}</strong> para outro consultor.
              As sessões de consultoria também serão reatribuídas.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <p className="text-sm font-medium">Consultor atual</p>
              <p className="text-sm text-muted-foreground">
                {transferCompany?.consultant_id
                  ? consultants.find((c) => c.id === transferCompany.consultant_id)?.full_name || "Desconhecido"
                  : "Nenhum"}
              </p>
            </div>

            <div className="space-y-2">
              <p className="text-sm font-medium">Novo consultor</p>
              <Select
                value={targetConsultantId}
                onValueChange={setTargetConsultantId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um consultor..." />
                </SelectTrigger>
                <SelectContent>
                  {consultants
                    .filter(
                      (c) => c.id !== transferCompany?.consultant_id
                    )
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
              disabled={!targetConsultantId || transferMutation.isPending}
            >
              {transferMutation.isPending ? "Transferindo..." : "Transferir"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Consultant detail drawer */}
      <AdminConsultantPanel
        open={!!panelConsultantId}
        onOpenChange={(open) => { if (!open) setPanelConsultantId(null); }}
        consultantId={panelConsultantId}
      />
    </div>
  );
}
