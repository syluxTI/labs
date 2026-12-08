import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Building2,
  CalendarCheck,
  CalendarDays,
  FileText,
  Mail,
  Phone,
  Users,
  Clock,
  CheckCircle2,
  Briefcase,
  ArrowRightLeft,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CoreDesativarStaffDialog } from "@/components/core/CoreDesativarStaffDialog";
import { CorePoolToggles } from "@/components/core/CorePoolToggles";
import { TransferirAgendasDialog } from "@/components/admin/TransferirAgendasDialog";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  avisarResultadoGestor,
  useConsultoriaGestores,
  useDefinirGestorConsultoria,
} from "@/hooks/useConsultoriaGestores";
import { formatBrPhoneDisplay } from "@/lib/br-phone";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  consultantId: string | null;
  /**
   * Produto cuja disponibilidade este painel gerencia. Cada tela mexe só no
   * próprio produto: a carteira do Vanguard toggla `is_active`; a Equipe do
   * CORE toggla `is_active_core`. Default "vanguard" (uso histórico).
   */
  product?: "vanguard" | "core";
}

interface ConsultantDetail {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  bio: string | null;
  specialties: string[] | null;
  is_active: boolean;
  is_active_core: boolean;
  /** Exigido pelas RPCs de disponibilidade — sem ele a pessoa não gera slot. */
  google_calendar_connected: boolean;
  created_at: string | null;
}

interface ConsultantStats {
  totalCompanies: number;
  totalSessions: number;
  completedSessions: number;
  scheduledSessions: number;
  approvedDevolutivas: number;
  approvedExecutiveReports: number;
  approvedTimelines: number;
  publishedReports: number;
}

function getInitials(name: string): string {
  return name
    .split(" ")
    .map((w) => w[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

function StatCard({
  icon: Icon,
  label,
  value,
  color,
}: {
  icon: React.ElementType;
  label: string;
  value: number | string;
  color?: string;
}) {
  return (
    <div className="flex items-center gap-3 rounded-lg border p-3">
      <div
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${color || "bg-primary/10 text-primary"}`}
      >
        <Icon className="h-4 w-4" />
      </div>
      <div className="min-w-0">
        <p className="text-lg font-semibold leading-none">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
    </div>
  );
}

export function AdminConsultantPanel({ open, onOpenChange, consultantId, product = "vanguard" }: Props) {
  const queryClient = useQueryClient();
  const [deactivateOpen, setDeactivateOpen] = useState(false);
  const [transferirOpen, setTransferirOpen] = useState(false);
  const { isAdmin } = useAuthContext();
  const gestores = useConsultoriaGestores();
  const definirGestor = useDefinirGestorConsultoria();
  const isGestor = !!consultantId && (gestores.data ?? []).includes(consultantId);

  const { data: consultant, isLoading } = useQuery({
    queryKey: ["admin-consultant-detail", consultantId],
    queryFn: async () => {
      if (!consultantId) return null;
      const [profileRes, staffRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, email, phone, avatar_url, is_active, is_active_core, created_at")
          .eq("id", consultantId)
          .single(),
        supabase
          .from("staff_profiles")
          .select("bio, specialties, google_calendar_connected")
          .eq("id", consultantId)
          .single(),
      ]);
      if (profileRes.error) throw profileRes.error;
      return {
        ...profileRes.data,
        bio: staffRes.data?.bio || null,
        specialties: staffRes.data?.specialties || null,
        google_calendar_connected: staffRes.data?.google_calendar_connected ?? false,
      } as ConsultantDetail;
    },
    enabled: !!consultantId,
  });

  const { data: stats } = useQuery({
    queryKey: ["admin-consultant-stats", consultantId],
    queryFn: async (): Promise<ConsultantStats> => {
      if (!consultantId) return {} as ConsultantStats;

      const { data: sessions, error } = await supabase
        .from("consulting_sessions")
        .select(
          "id, company_id, status, ai_report_status, executive_report_status, implementation_timeline_status, reports_published_at",
        )
        .eq("consultant_id", consultantId);
      if (error) throw error;

      const rows = sessions || [];
      const uniqueCompanies = new Set(rows.map((s) => s.company_id));

      return {
        totalCompanies: uniqueCompanies.size,
        totalSessions: rows.length,
        completedSessions: rows.filter((s) => s.status === "completed").length,
        scheduledSessions: rows.filter(
          (s) => s.status === "scheduled" || s.status === "confirmed",
        ).length,
        approvedDevolutivas: rows.filter(
          (s) => s.ai_report_status === "approved",
        ).length,
        approvedExecutiveReports: rows.filter(
          (s) => s.executive_report_status === "approved",
        ).length,
        approvedTimelines: rows.filter(
          (s) => s.implementation_timeline_status === "approved",
        ).length,
        publishedReports: rows.filter((s) => !!s.reports_published_at).length,
      };
    },
    enabled: !!consultantId,
  });

  const { data: companies = [] } = useQuery({
    queryKey: ["admin-consultant-companies", consultantId],
    queryFn: async () => {
      if (!consultantId) return [];
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("company_id, companies(id, name)")
        .eq("consultant_id", consultantId);
      if (error) throw error;

      const seen = new Set<string>();
      const result: { id: string; name: string }[] = [];
      for (const row of data || []) {
        if (seen.has(row.company_id)) continue;
        seen.add(row.company_id);
        result.push({
          id: row.company_id,
          name: (row.companies as any)?.name || "Empresa desconhecida",
        });
      }
      return result.sort((a, b) => a.name.localeCompare(b.name));
    },
    enabled: !!consultantId,
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, is_active }: { id: string; is_active: boolean }) => {
      const { error } = await supabase
        .from("profiles")
        .update({ is_active })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["admin-consultant-detail", consultantId] });
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-consultants"] });
      toast.success(
        variables.is_active
          ? "Consultor ativado"
          : "Consultor desativado — não receberá novas atribuições",
      );
    },
    onError: () => {
      toast.error("Erro ao atualizar status do consultor");
    },
  });

  const handleToggleActive = (checked: boolean) => {
    if (!consultant) return;
    toggleActiveMutation.mutate({ id: consultant.id, is_active: checked });
  };

  const toggleActiveCoreMutation = useMutation({
    mutationFn: async ({
      id,
      is_active_core,
    }: {
      id: string;
      is_active_core: boolean;
    }) => {
      const { error } = await supabase
        .from("profiles")
        .update({ is_active_core })
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ["admin-consultant-detail", consultantId] });
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-consultants"] });
      queryClient.invalidateQueries({ queryKey: ["core-carteiras-staff"] });
      queryClient.invalidateQueries({ queryKey: ["consultant-options"] });
      queryClient.invalidateQueries({ queryKey: ["cs-options"] });
      setDeactivateOpen(false);
      toast.success(
        variables.is_active_core
          ? "Consultor ativo no CORE — visível na agenda e recebe reuniões"
          : "Consultor desativado no CORE — fora da agenda e de novos agendamentos",
      );
    },
    onError: () => {
      toast.error("Erro ao atualizar status no CORE");
    },
  });

  // Desativar exige transferir as reuniões futuras antes (gate no dialog);
  // reativar é direto.
  const handleToggleActiveCore = (checked: boolean) => {
    if (!consultant) return;
    if (!checked) {
      setDeactivateOpen(true);
      return;
    }
    toggleActiveCoreMutation.mutate({ id: consultant.id, is_active_core: checked });
  };

  // Gestor(a) da consultoria: a edge function também põe/tira a pessoa das
  // reuniões futuras que já estão no Google (sem notificar os clientes).
  const handleToggleGestor = (checked: boolean) => {
    if (!consultant) return;
    definirGestor.mutate(
      { userId: consultant.id, gestor: checked },
      {
        onSuccess: (res) => avisarResultadoGestor(consultant.full_name ?? "A pessoa", checked, res),
        onError: (err) => toast.error(err.message || "Erro ao atualizar o(a) gestor(a) da consultoria"),
      },
    );
  };

  const createdDate = consultant?.created_at
    ? new Date(consultant.created_at).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      })
    : null;

  return (
    <>
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-md overflow-y-auto">
        <SheetHeader className="pb-0">
          <SheetTitle className="sr-only">Perfil do Consultor</SheetTitle>
        </SheetHeader>

        {isLoading || !consultant ? (
          <div className="space-y-4 pt-4">
            <div className="flex items-center gap-4">
              <Skeleton className="h-16 w-16 rounded-full" />
              <div className="space-y-2 flex-1">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-4 w-48" />
              </div>
            </div>
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <div className="space-y-6 pt-2">
            {/* Profile header */}
            <div className="flex items-start gap-4">
              <Avatar className="h-16 w-16 border-2 border-border">
                <AvatarImage src={consultant.avatar_url || undefined} />
                <AvatarFallback className="text-lg font-semibold bg-primary/10 text-primary">
                  {getInitials(consultant.full_name || "?")}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold truncate">{consultant.full_name}</h2>
                  {(product === "core" ? consultant.is_active_core : consultant.is_active) ? (
                    <Badge className="bg-emerald-100 text-emerald-700 border-emerald-200 text-[10px]">
                      Ativo
                    </Badge>
                  ) : (
                    <Badge variant="destructive" className="text-[10px]">
                      Inativo
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                  <Mail className="h-3.5 w-3.5" />
                  <span className="truncate">{consultant.email}</span>
                </div>
                {consultant.phone && (
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" />
                    <span>{formatBrPhoneDisplay(consultant.phone)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Bio */}
            {consultant.bio && (
              <p className="text-sm text-muted-foreground leading-relaxed">
                {consultant.bio}
              </p>
            )}

            {/* Specialties */}
            {consultant.specialties && consultant.specialties.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {consultant.specialties.map((s) => (
                  <Badge key={s} variant="secondary" className="text-xs">
                    {s}
                  </Badge>
                ))}
              </div>
            )}

            {/* Disponibilidade no Vanguard (is_active) — só na carteira do Vanguard */}
            {product === "vanguard" && (
              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">Disponível para atribuições</p>
                  <p className="text-xs text-muted-foreground">
                    {consultant.is_active
                      ? "Consultor ativo no Vanguard — pode receber novos clientes"
                      : "Consultor desativado no Vanguard — não aparece na distribuição"}
                  </p>
                </div>
                <Switch
                  checked={consultant.is_active}
                  onCheckedChange={handleToggleActive}
                  disabled={toggleActiveMutation.isPending}
                />
              </div>
            )}

            {/* Ativação no CORE (is_active_core) — switch único: agenda +
                disponibilidade para novas reuniões. Desativar passa pelo
                gate de transferência das reuniões futuras. */}
            {product === "core" && (
              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">Ativo no CORE</p>
                  <p className="text-xs text-muted-foreground">
                    {consultant.is_active_core
                      ? "Visível na agenda do CORE e com as reuniões ativas"
                      : "Oculto da agenda e não recebe novos agendamentos"}
                  </p>
                </div>
                <Switch
                  checked={consultant.is_active_core}
                  onCheckedChange={handleToggleActiveCore}
                  disabled={toggleActiveCoreMutation.isPending}
                />
              </div>
            )}

            {/* Uma lista por tipo de reunião (core.cs_pool /
                core.diagnostico_pool). Só faz sentido com o consultor ativo
                no CORE — o próprio componente se esconde sem isso. */}
            {product === "core" && (
              <CorePoolToggles
                staffId={consultant.id}
                isActiveCore={consultant.is_active_core}
                googleCalendarConnected={consultant.google_calendar_connected}
              />
            )}

            {/* Valem para os dois produtos — por isso aparecem nas duas carteiras. */}
            {isAdmin && (
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5 pr-4">
                    <p className="text-sm font-medium">Gestor(a) da consultoria</p>
                    <p className="text-xs text-muted-foreground">
                      {isGestor
                        ? "Recebe no Google Agenda todas as reuniões do Vanguard e do CORE e abre as agendas vendo a de todos"
                        : "Inclui a pessoa em todas as reuniões do Vanguard e do CORE, inclusive nas já marcadas"}
                    </p>
                  </div>
                  <Switch
                    aria-label="Gestor(a) da consultoria"
                    checked={isGestor}
                    onCheckedChange={handleToggleGestor}
                    disabled={definirGestor.isPending || gestores.isLoading}
                  />
                </div>
                <Button
                  variant="outline"
                  className="w-full"
                  onClick={() => setTransferirOpen(true)}
                >
                  <ArrowRightLeft className="mr-2 h-4 w-4" />
                  Transferir agendas futuras
                </Button>
              </div>
            )}

            <Separator />

            {/* Stats */}
            <div>
              <h3 className="text-sm font-semibold mb-3">Resumo</h3>
              <div className="grid grid-cols-2 gap-2">
                <StatCard
                  icon={Users}
                  label="Clientes"
                  value={stats?.totalCompanies ?? 0}
                  color="bg-blue-100 text-blue-700"
                />
                <StatCard
                  icon={CalendarDays}
                  label="Total Sessões"
                  value={stats?.totalSessions ?? 0}
                  color="bg-purple-100 text-purple-700"
                />
                <StatCard
                  icon={CalendarCheck}
                  label="Realizadas"
                  value={stats?.completedSessions ?? 0}
                  color="bg-emerald-100 text-emerald-700"
                />
                <StatCard
                  icon={Clock}
                  label="Agendadas"
                  value={stats?.scheduledSessions ?? 0}
                  color="bg-amber-100 text-amber-700"
                />
              </div>
            </div>

            {/* Reports stats */}
            <div>
              <h3 className="text-sm font-semibold mb-3">Relatórios</h3>
              <div className="grid grid-cols-2 gap-2">
                <StatCard
                  icon={FileText}
                  label="Devolutivas Aprovadas"
                  value={stats?.approvedDevolutivas ?? 0}
                  color="bg-emerald-100 text-emerald-700"
                />
                <StatCard
                  icon={Briefcase}
                  label="Exec. Aprovados"
                  value={stats?.approvedExecutiveReports ?? 0}
                  color="bg-emerald-100 text-emerald-700"
                />
                <StatCard
                  icon={CalendarCheck}
                  label="Cronogramas Aprovados"
                  value={stats?.approvedTimelines ?? 0}
                  color="bg-emerald-100 text-emerald-700"
                />
                <StatCard
                  icon={CheckCircle2}
                  label="Publicados"
                  value={stats?.publishedReports ?? 0}
                  color="bg-blue-100 text-blue-700"
                />
              </div>
            </div>

            <Separator />

            {/* Companies list */}
            <div>
              <h3 className="text-sm font-semibold mb-3">
                Empresas Atribuídas ({companies.length})
              </h3>
              {companies.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Nenhuma empresa atribuída a este consultor.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {companies.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-muted/50 transition-colors"
                    >
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      <span className="truncate">{c.name}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer info */}
            {createdDate && (
              <>
                <Separator />
                <p className="text-xs text-muted-foreground">
                  Cadastrado em {createdDate}
                </p>
              </>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
    <CoreDesativarStaffDialog
      open={deactivateOpen}
      onOpenChange={setDeactivateOpen}
      staffId={consultant?.id ?? null}
      staffName={consultant?.full_name ?? null}
      onConfirmDeactivate={() => {
        if (!consultant) return;
        toggleActiveCoreMutation.mutate({
          id: consultant.id,
          is_active_core: false,
        });
      }}
      isDeactivating={toggleActiveCoreMutation.isPending}
    />
    <TransferirAgendasDialog
      open={transferirOpen}
      onOpenChange={setTransferirOpen}
      from={consultant ? { id: consultant.id, name: consultant.full_name } : null}
    />
    </>
  );
}
