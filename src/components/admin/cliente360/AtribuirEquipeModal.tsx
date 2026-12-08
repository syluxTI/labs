import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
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
import { ArrowRightLeft, Loader2 } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { findSessionConflict } from "@/pages/admin/AdminCarteiras";

interface AtribuirEquipeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  companyId: string;
  companyName: string;
  /** The role to swap (e.g. "consultant", "cs") */
  swapRole: string;
  /** Current user_id assigned to this role (if any) */
  currentUserId?: string;
}

interface StaffMember {
  id: string;
  full_name: string | null;
  email: string;
  avatar_url: string | null;
}

const ROLE_LABELS: Record<string, string> = {
  consultant: "Consultor",
  cs: "Customer Success",
  commercial: "Comercial",
  director: "Diretor",
  support: "Suporte",
};

export function AtribuirEquipeModal({
  open,
  onOpenChange,
  companyId,
  companyName,
  swapRole,
  currentUserId,
}: AtribuirEquipeModalProps) {
  const queryClient = useQueryClient();
  const [selectedUserId, setSelectedUserId] = useState<string>("");

  // Reset selection when modal opens
  useEffect(() => {
    if (open) setSelectedUserId("");
  }, [open]);

  // Fetch staff members that have this role
  const { data: availableStaff = [], isLoading: loadingStaff } = useQuery({
    queryKey: ['staff-for-role', swapRole],
    queryFn: async () => {
      const { data: roleData, error: roleError } = await supabase
        .schema('shared')
        .from('user_roles_v2')
        .select('user_id')
        .eq('role', swapRole);

      if (roleError) throw roleError;

      const userIds = roleData.map(r => r.user_id);
      if (userIds.length === 0) return [];

      const { data: profiles, error: profileError } = await supabase
        .from('profiles')
        .select('id, full_name, email, avatar_url')
        .in('id', userIds);

      if (profileError) throw profileError;

      return (profiles || []) as StaffMember[];
    },
    enabled: open && !!swapRole,
  });

  // Consultant swap: sessions + calendar + team_members
  const consultantSwap = useMutation({
    mutationFn: async (newConsultantId: string) => {
      // 1. Fetch scheduled/confirmed sessions
      let sessionsQuery = supabase
        .from("consulting_sessions")
        .select("id, session_date, start_time, end_time")
        .eq("company_id", companyId)
        .in("status", ["scheduled", "confirmed"]);
      if (currentUserId) {
        sessionsQuery = sessionsQuery.eq("consultant_id", currentUserId);
      }
      const { data: movingSessions, error: fetchErr } = await sessionsQuery;
      if (fetchErr) throw fetchErr;

      // 2. Check for conflicts with new consultant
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

      // 3. Delete old Google Calendar events
      if (movingSessions && movingSessions.length > 0) {
        await Promise.allSettled(
          movingSessions.map((session) =>
            supabase.functions.invoke("delete-calendar-event", {
              body: { session_id: session.id },
            })
          )
        );
      }

      // 4. Update consulting_sessions.consultant_id
      let updateQuery = supabase
        .from("consulting_sessions")
        .update({ consultant_id: newConsultantId })
        .eq("company_id", companyId);
      if (currentUserId) {
        updateQuery = updateQuery.eq("consultant_id", currentUserId);
      }
      const { error } = await updateQuery;
      if (error) throw error;

      // 5. Create new Google Calendar events (non-blocking)
      if (movingSessions && movingSessions.length > 0) {
        for (const session of movingSessions) {
          supabase.functions.invoke("create-calendar-event", {
            body: { session_id: session.id },
          }).catch(() => {});
        }
      }

      // 6. Update company_team_members — é o que o card "Equipe Responsável"
      // lê; sem checar o erro, uma recusa aqui mostrava "alterado com sucesso"
      // com o card ainda apontando o consultor antigo.
      const { error: delErr } = await supabase
        .from("company_team_members")
        .delete()
        .eq("company_id", companyId)
        .eq("role", "consultant");
      if (delErr) throw delErr;

      const { error: upsertErr } = await supabase
        .from("company_team_members")
        .upsert(
          { company_id: companyId, user_id: newConsultantId, role: "consultant", is_primary: true },
          { onConflict: "company_id,user_id,role" },
        );
      if (upsertErr) throw upsertErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-team", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-details", companyId] });
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-assignments"] });
      toast.success("Consultor alterado com sucesso!");
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error("Erro ao alterar: " + error.message);
    },
  });

  // CS swap: team_members + chat routing
  const csSwap = useMutation({
    mutationFn: async (newCSId: string) => {
      // 1. Delete old CS assignment
      if (currentUserId) {
        const { error: delErr } = await supabase
          .from("company_team_members")
          .delete()
          .eq("company_id", companyId)
          .eq("user_id", currentUserId)
          .eq("role", "cs");
        if (delErr) throw delErr;
      }

      // 2. Upsert new CS assignment
      const { error: insertErr } = await supabase
        .from("company_team_members")
        .upsert(
          { company_id: companyId, user_id: newCSId, role: "cs", is_primary: true },
          { onConflict: "company_id,user_id,role" },
        );
      if (insertErr) throw insertErr;

      // 3. Update chat routing
      const { error: chatErr } = await supabase
        .from("companies")
        .update({ chat_recipient_user_id: newCSId })
        .eq("id", companyId);
      if (chatErr) throw chatErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["company-team", companyId] });
      queryClient.invalidateQueries({ queryKey: ["company-details", companyId] });
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-cs-assignments"] });
      queryClient.invalidateQueries({ queryKey: ["admin-cs-stats"] });
      toast.success("CS alterado com sucesso!");
      onOpenChange(false);
    },
    onError: (error) => {
      toast.error("Erro ao alterar: " + error.message);
    },
  });

  const handleConfirm = () => {
    if (!selectedUserId) return;
    if (swapRole === "consultant") {
      consultantSwap.mutate(selectedUserId);
    } else if (swapRole === "cs") {
      csSwap.mutate(selectedUserId);
    } else {
      // Generic fallback for other roles — just swap in company_team_members
      (async () => {
        await supabase
          .from("company_team_members")
          .delete()
          .eq("company_id", companyId)
          .eq("role", swapRole);

        const { error } = await supabase
          .from("company_team_members")
          .upsert(
            { company_id: companyId, user_id: selectedUserId, role: swapRole, is_primary: true },
            { onConflict: "company_id,user_id,role" },
          );
        if (error) {
          toast.error("Erro ao alterar responsável");
          return;
        }
        queryClient.invalidateQueries({ queryKey: ["company-team", companyId] });
        toast.success("Responsável alterado com sucesso!");
        onOpenChange(false);
      })();
    }
  };

  const isPending = consultantSwap.isPending || csSwap.isPending;

  // Exclude the current person from the list
  const filteredStaff = availableStaff.filter(s => s.id !== currentUserId);

  const roleLabel = ROLE_LABELS[swapRole] || swapRole;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Alterar {roleLabel}</DialogTitle>
          <DialogDescription>
            Trocar o {roleLabel.toLowerCase()} responsável por <strong>{companyName}</strong>
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div>
            <Label className="text-xs text-muted-foreground">Novo {roleLabel}</Label>
            <Select value={selectedUserId} onValueChange={setSelectedUserId}>
              <SelectTrigger className="mt-1">
                <SelectValue placeholder="Selecione..." />
              </SelectTrigger>
              <SelectContent>
                {loadingStaff ? (
                  <div className="p-2">
                    <Skeleton className="h-8 w-full" />
                  </div>
                ) : filteredStaff.length === 0 ? (
                  <div className="p-2 text-sm text-muted-foreground">
                    Nenhum {roleLabel.toLowerCase()} disponível
                  </div>
                ) : (
                  filteredStaff.map((staff) => (
                    <SelectItem key={staff.id} value={staff.id}>
                      <div className="flex items-center gap-2">
                        <Avatar className="h-5 w-5">
                          <AvatarImage src={staff.avatar_url || undefined} />
                          <AvatarFallback className="text-[10px]">
                            {(staff.full_name || staff.email).substring(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        {staff.full_name || staff.email}
                      </div>
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={isPending}>
            Cancelar
          </Button>
          <Button
            onClick={handleConfirm}
            disabled={!selectedUserId || isPending}
            className="gap-1.5"
          >
            {isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ArrowRightLeft className="w-4 h-4" />
            )}
            Confirmar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
