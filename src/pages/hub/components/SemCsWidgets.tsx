import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Building2, CheckCircle2, Headset, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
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
import { CoreVincularStaffDialog } from "@/components/core/CoreVincularStaffDialog";
import SemCsDialog from "@/components/core/dashboard/staff/SemCsDialog";
import type { ClientMetrics } from "@/hooks/core/useCorePortfolio";
import { DashboardWidget } from "./DashboardWidget";

/** Quantas linhas mostrar inline antes de oferecer "Ver todos". */
const PREVIEW = 8;

/* ============================ shared UI ============================ */

function SemCsRow({
  company,
  subtitle,
  onAssign,
}: {
  company: string;
  subtitle: string | null;
  onAssign: () => void;
}) {
  return (
    <li className="flex items-center gap-2.5 rounded-md border border-border bg-muted/40 p-2.5">
      <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Building2 className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12.5px] font-medium text-foreground">{company}</div>
        {subtitle && (
          <div className="truncate text-[11px] text-muted-foreground">{subtitle}</div>
        )}
      </div>
      <Button size="sm" variant="outline" className="h-7 shrink-0 text-[12px]" onClick={onAssign}>
        <Headset className="mr-1.5 h-3.5 w-3.5" /> Atribuir CS
      </Button>
    </li>
  );
}

function EmptyState() {
  return (
    <div className="flex items-center gap-2 py-6 text-[13px] text-muted-foreground">
      <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
      Todos os clientes têm CS responsável.
    </div>
  );
}

/* ============================ CORE ============================ */

/**
 * Card "Sem CS responsável" da view CORE. Reusa o `CoreVincularStaffDialog`
 * (grava `engagements.cs_user_id`) por linha e o `SemCsDialog` para gestão em
 * massa. Como `useUpdateEngagementStaff` invalida `["core","portfolio"]`, a
 * lista encolhe sozinha após atribuir.
 */
export function CoreSemCsWidget({ clients }: { clients: ClientMetrics[] }) {
  const [assignTarget, setAssignTarget] = useState<ClientMetrics | null>(null);
  const [showAll, setShowAll] = useState(false);

  return (
    <DashboardWidget
      id="cs-core-semcs"
      title={`Sem CS responsável${clients.length ? ` · ${clients.length}` : ""}`}
      description="Clientes CORE aguardando um CS"
      wide
    >
      {clients.length === 0 ? (
        <EmptyState />
      ) : (
        <>
          <ul className="space-y-2">
            {clients.slice(0, PREVIEW).map((c) => (
              <SemCsRow
                key={c.engagement_id}
                company={c.company_name ?? "Empresa"}
                subtitle={c.owner_name ?? c.owner_email ?? null}
                onAssign={() => setAssignTarget(c)}
              />
            ))}
          </ul>
          {clients.length > PREVIEW && (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-3 text-[12px] font-medium text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
            >
              Ver todos os {clients.length}
            </button>
          )}
        </>
      )}

      {assignTarget && (
        <CoreVincularStaffDialog
          open={!!assignTarget}
          onOpenChange={(o) => {
            if (!o) setAssignTarget(null);
          }}
          engagementId={assignTarget.engagement_id}
          currentCSId={assignTarget.cs_user_id}
          companyName={assignTarget.company_name ?? undefined}
        />
      )}

      <SemCsDialog open={showAll} onOpenChange={setShowAll} clients={clients} />
    </DashboardWidget>
  );
}

/* ============================ Vanguard ============================ */

interface UnassignedCompany {
  id: string;
  name: string;
}

/**
 * Card "Sem CS responsável" da view Vanguard. "Sem CS" = empresa ativa sem
 * linha `role='cs'` em `company_team_members` (mesma definição de
 * `AdminCarteirasCS`). Atribuição é client-side (RLS já libera staff): upsert
 * em `company_team_members` + redireciona o chat para o novo CS.
 */
export function VanguardSemCsWidget() {
  const [assignTarget, setAssignTarget] = useState<UnassignedCompany | null>(null);

  const { data: unassigned = [] } = useQuery({
    queryKey: ["cs-vanguard-sem-cs"],
    queryFn: async (): Promise<UnassignedCompany[]> => {
      const [companiesRes, assignmentsRes] = await Promise.all([
        supabase
          .from("companies")
          .select("id, name")
          .eq("is_active", true)
          .order("name"),
        supabase.from("company_team_members").select("company_id").eq("role", "cs"),
      ]);
      if (companiesRes.error) throw companiesRes.error;
      if (assignmentsRes.error) throw assignmentsRes.error;

      const assignedIds = new Set((assignmentsRes.data ?? []).map((a) => a.company_id));
      return (companiesRes.data ?? []).filter((c) => !assignedIds.has(c.id));
    },
  });

  return (
    <DashboardWidget
      id="cs-vg-semcs"
      title={`Sem CS responsável${unassigned.length ? ` · ${unassigned.length}` : ""}`}
      description="Empresas Vanguard sem CS atribuído"
      wide
    >
      {unassigned.length === 0 ? (
        <EmptyState />
      ) : (
        <ul className="space-y-2">
          {unassigned.slice(0, PREVIEW).map((c) => (
            <SemCsRow
              key={c.id}
              company={c.name}
              subtitle={null}
              onAssign={() => setAssignTarget(c)}
            />
          ))}
          {unassigned.length > PREVIEW && (
            <li className="pt-1 text-[11px] text-muted-foreground">
              e mais {unassigned.length - PREVIEW}…
            </li>
          )}
        </ul>
      )}

      <VanguardVincularCsDialog
        company={assignTarget}
        onOpenChange={(o) => {
          if (!o) setAssignTarget(null);
        }}
      />
    </DashboardWidget>
  );
}

interface CsStaffOption {
  id: string;
  full_name: string | null;
  email: string;
}

/** Dialog para escolher e atribuir um CS a uma empresa Vanguard órfã. */
function VanguardVincularCsDialog({
  company,
  onOpenChange,
}: {
  company: UnassignedCompany | null;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [targetCSId, setTargetCSId] = useState("");
  const open = !!company;

  // Lista de CS via user_roles_v2 (padrão Vanguard) → profiles ativos.
  const { data: csStaff = [] } = useQuery({
    queryKey: ["cs-vanguard-staff-options"],
    enabled: open,
    queryFn: async (): Promise<CsStaffOption[]> => {
      const { data: roles, error: rolesErr } = await supabase
        .schema("shared")
        .from("user_roles_v2")
        .select("user_id")
        .eq("role", "cs");
      if (rolesErr) throw rolesErr;
      const ids = (roles ?? []).map((r) => r.user_id);
      if (ids.length === 0) return [];

      const { data, error } = await supabase
        .from("profiles")
        .select("id, full_name, email")
        .in("id", ids)
        .eq("is_active", true)
        .order("full_name");
      if (error) throw error;
      return (data ?? []) as CsStaffOption[];
    },
  });

  const assign = useMutation({
    mutationFn: async ({ companyId, csId }: { companyId: string; csId: string }) => {
      const { error: insertErr } = await supabase.from("company_team_members").upsert(
        { company_id: companyId, user_id: csId, role: "cs", is_primary: true },
        { onConflict: "company_id,user_id,role" },
      );
      if (insertErr) throw insertErr;

      // Definir o chat_recipient é best-effort: o `useChatMessages` já faz
      // fallback para o membro `is_primary` (gravado acima), então o chat já
      // roteia pro novo CS. Não bloqueamos a atribuição se a empresa tem CNPJ
      // legado fora do formato (constraint companies_cnpj_format_chk, NOT VALID,
      // revalidada em qualquer UPDATE da linha).
      const { error: chatErr } = await supabase
        .from("companies")
        .update({ chat_recipient_user_id: csId })
        .eq("id", companyId);
      if (chatErr) {
        console.warn("chat_recipient_user_id não atualizado (fallback cobre):", chatErr.message);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cs-vanguard-sem-cs"] });
      queryClient.invalidateQueries({ queryKey: ["cs-companies"] });
      queryClient.invalidateQueries({ queryKey: ["admin-carteiras-cs-assignments"] });
      toast.success("CS atribuído com sucesso!");
      handleClose();
    },
    onError: (error: Error) => {
      toast.error("Erro ao atribuir CS: " + error.message);
    },
  });

  function handleClose() {
    setTargetCSId("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={(o) => (o ? null : handleClose())}>
      <DialogContent className="core-theme dark sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Headset className="h-5 w-5" />
            Atribuir CS responsável
          </DialogTitle>
          <DialogDescription>
            Escolha o CS que vai cuidar de <strong>{company?.name}</strong>. Ele passará a
            ver a empresa na carteira e a receber o chat do cliente.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 py-4">
          <p className="text-sm font-medium">CS responsável</p>
          <Select value={targetCSId} onValueChange={setTargetCSId}>
            <SelectTrigger>
              <SelectValue placeholder="Selecione um CS..." />
            </SelectTrigger>
            {/* Select também é portal no <body> — precisa do tema explícito, como o DialogContent acima. */}
            <SelectContent className="core-theme dark">
              {csStaff.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.full_name || c.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} disabled={assign.isPending}>
            Cancelar
          </Button>
          <Button
            onClick={() =>
              company && targetCSId && assign.mutate({ companyId: company.id, csId: targetCSId })
            }
            disabled={!targetCSId || assign.isPending}
          >
            {assign.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
            Atribuir
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
