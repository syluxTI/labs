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
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Building2,
  Mail,
  MessageSquare,
  MessageSquareWarning,
  Phone,
  Users,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { CoreDesativarStaffDialog } from "@/components/core/CoreDesativarStaffDialog";
import { CorePoolToggles } from "@/components/core/CorePoolToggles";
import { formatBrPhoneDisplay } from "@/lib/br-phone";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  csId: string | null;
  /**
   * Produto cuja disponibilidade este painel gerencia. Cada tela mexe só no
   * próprio produto: a carteira do Vanguard toggla `is_active`; a Equipe do
   * CORE toggla `is_active_core`. Default "vanguard" (uso histórico).
   */
  product?: "vanguard" | "core";
}

interface CSDetail {
  id: string;
  full_name: string | null;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  bio: string | null;
  is_active: boolean;
  is_active_core: boolean;
  /** Exigido pelas RPCs de disponibilidade — sem ele a pessoa não gera slot. */
  google_calendar_connected: boolean;
  created_at: string | null;
}

interface CSStats {
  totalClients: number;
  totalMessages: number;
  unreadMessages: number;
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

export function AdminCSPanel({ open, onOpenChange, csId, product = "vanguard" }: Props) {
  const queryClient = useQueryClient();
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  const { data: csUser, isLoading } = useQuery({
    queryKey: ["admin-cs-detail", csId],
    queryFn: async () => {
      if (!csId) return null;
      const [profileRes, staffRes] = await Promise.all([
        supabase
          .from("profiles")
          .select("id, full_name, email, phone, avatar_url, bio, is_active, is_active_core, created_at")
          .eq("id", csId)
          .single(),
        supabase
          .from("staff_profiles")
          .select("google_calendar_connected")
          .eq("id", csId)
          .single(),
      ]);
      if (profileRes.error) throw profileRes.error;
      return {
        ...profileRes.data,
        google_calendar_connected: staffRes.data?.google_calendar_connected ?? false,
      } as CSDetail;
    },
    enabled: !!csId,
  });

  const { data: stats } = useQuery({
    queryKey: ["admin-cs-stats", csId],
    queryFn: async (): Promise<CSStats> => {
      if (!csId) return {} as CSStats;

      // Get companies assigned to this CS
      const { data: assignments, error: assignErr } = await supabase
        .from("company_team_members")
        .select("company_id")
        .eq("user_id", csId)
        .eq("role", "cs");
      if (assignErr) throw assignErr;

      const companyIds = (assignments || []).map((a) => a.company_id);

      let totalMessages = 0;
      let unreadMessages = 0;

      if (companyIds.length > 0) {
        // AdminCSPanel é da carteira Vanguard — filtra apenas mensagens
        // desse produto pra não contar chats do CORE da mesma company.
        const { count: msgCount } = await supabase
          .from("chat_messages")
          .select("id", { count: "exact", head: true })
          .in("company_id", companyIds)
          .eq("product", "vanguard");
        totalMessages = msgCount || 0;

        const { count: unreadCount } = await supabase
          .from("chat_messages")
          .select("id", { count: "exact", head: true })
          .in("company_id", companyIds)
          .eq("product", "vanguard")
          .eq("is_read", false)
          .eq("sender_type", "client");
        unreadMessages = unreadCount || 0;
      }

      return {
        totalClients: companyIds.length,
        totalMessages,
        unreadMessages,
      };
    },
    enabled: !!csId,
  });

  const { data: companies = [] } = useQuery({
    queryKey: ["admin-cs-companies", csId],
    queryFn: async () => {
      if (!csId) return [];
      const { data, error } = await supabase
        .from("company_team_members")
        .select("company_id, companies(id, name)")
        .eq("user_id", csId)
        .eq("role", "cs");
      if (error) throw error;
      return (data || [])
        .map((row) => ({
          id: row.company_id,
          name: (row.companies as any)?.name || "Empresa desconhecida",
        }))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    enabled: !!csId,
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
      queryClient.invalidateQueries({ queryKey: ["admin-cs-detail", csId] });
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-cs-staff"] });
      toast.success(
        variables.is_active
          ? "CS ativado"
          : "CS desativado — não receberá novas atribuições",
      );
    },
    onError: () => {
      toast.error("Erro ao atualizar status do CS");
    },
  });

  const handleToggleActive = (checked: boolean) => {
    if (!csUser) return;
    toggleActiveMutation.mutate({ id: csUser.id, is_active: checked });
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
      queryClient.invalidateQueries({ queryKey: ["admin-cs-detail", csId] });
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-cs-staff"] });
      queryClient.invalidateQueries({ queryKey: ["core-carteiras-staff"] });
      queryClient.invalidateQueries({ queryKey: ["consultant-options"] });
      queryClient.invalidateQueries({ queryKey: ["cs-options"] });
      setDeactivateOpen(false);
      toast.success(
        variables.is_active_core
          ? "CS ativo no CORE — visível na agenda e recebe reuniões"
          : "CS desativado no CORE — fora da agenda e de novos agendamentos",
      );
    },
    onError: () => {
      toast.error("Erro ao atualizar status no CORE");
    },
  });

  // Desativar exige transferir as reuniões futuras antes (gate no dialog);
  // reativar é direto.
  const handleToggleActiveCore = (checked: boolean) => {
    if (!csUser) return;
    if (!checked) {
      setDeactivateOpen(true);
      return;
    }
    toggleActiveCoreMutation.mutate({ id: csUser.id, is_active_core: checked });
  };

  const createdDate = csUser?.created_at
    ? new Date(csUser.created_at).toLocaleDateString("pt-BR", {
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
          <SheetTitle className="sr-only">Perfil do CS</SheetTitle>
        </SheetHeader>

        {isLoading || !csUser ? (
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
                <AvatarImage src={csUser.avatar_url || undefined} />
                <AvatarFallback className="text-lg font-semibold bg-primary/10 text-primary">
                  {getInitials(csUser.full_name || "?")}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-semibold truncate">{csUser.full_name}</h2>
                  {(product === "core" ? csUser.is_active_core : csUser.is_active) ? (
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
                  <span className="truncate">{csUser.email}</span>
                </div>
                {csUser.phone && (
                  <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    <Phone className="h-3.5 w-3.5" />
                    <span>{formatBrPhoneDisplay(csUser.phone)}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Bio */}
            {csUser.bio && (
              <p className="text-sm text-muted-foreground leading-relaxed">
                {csUser.bio}
              </p>
            )}

            {/* Disponibilidade no Vanguard (is_active) — só na carteira do Vanguard */}
            {product === "vanguard" && (
              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">Disponível para atribuições</p>
                  <p className="text-xs text-muted-foreground">
                    {csUser.is_active
                      ? "CS ativo no Vanguard — pode receber novos clientes"
                      : "CS desativado no Vanguard — não aparece na distribuição"}
                  </p>
                </div>
                <Switch
                  checked={csUser.is_active}
                  onCheckedChange={handleToggleActive}
                  disabled={toggleActiveMutation.isPending}
                />
              </div>
            )}

            {/* Ativação no CORE (is_active_core) — switch único: agenda +
                disponibilidade para novas reuniões/atribuições. Desativar
                passa pelo gate de transferência das reuniões futuras. */}
            {product === "core" && (
              <div className="flex items-center justify-between rounded-lg border p-4">
                <div className="space-y-0.5">
                  <p className="text-sm font-medium">Ativo no CORE</p>
                  <p className="text-xs text-muted-foreground">
                    {csUser.is_active_core
                      ? "Visível na agenda e disponível para receber reuniões"
                      : "Oculto da agenda e não recebe novos agendamentos"}
                  </p>
                </div>
                <Switch
                  checked={csUser.is_active_core}
                  onCheckedChange={handleToggleActiveCore}
                  disabled={toggleActiveCoreMutation.isPending}
                />
              </div>
            )}

            {/* Uma lista por tipo de reunião (core.cs_pool /
                core.diagnostico_pool). O componente se esconde sozinho
                quando a pessoa não está ativa no CORE. */}
            {product === "core" && (
              <CorePoolToggles
                staffId={csUser.id}
                isActiveCore={csUser.is_active_core}
                googleCalendarConnected={csUser.google_calendar_connected}
              />
            )}

            <Separator />

            {/* Stats */}
            <div>
              <h3 className="text-sm font-semibold mb-3">Resumo</h3>
              <div className="grid grid-cols-2 gap-2">
                <StatCard
                  icon={Users}
                  label="Clientes"
                  value={stats?.totalClients ?? 0}
                  color="bg-blue-100 text-blue-700"
                />
                <StatCard
                  icon={MessageSquare}
                  label="Mensagens"
                  value={stats?.totalMessages ?? 0}
                  color="bg-purple-100 text-purple-700"
                />
                <StatCard
                  icon={MessageSquareWarning}
                  label="Não Lidas"
                  value={stats?.unreadMessages ?? 0}
                  color="bg-amber-100 text-amber-700"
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
                  Nenhuma empresa atribuída a este CS.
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
      staffId={csUser?.id ?? null}
      staffName={csUser?.full_name ?? null}
      onConfirmDeactivate={() => {
        if (!csUser) return;
        toggleActiveCoreMutation.mutate({
          id: csUser.id,
          is_active_core: false,
        });
      }}
      isDeactivating={toggleActiveCoreMutation.isPending}
    />
    </>
  );
}
