import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useAdminSubscriptions,
  useMaestroDocCounts,
  useMaestroKpiBaseline,
} from "@/hooks/maestro/useAdminSubscriptions";
import { CreditCard, Crown, Briefcase, FileText, BookOpen } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { DashboardWidget } from "../../components/DashboardWidget";
import { KpiCard } from "../../components/KpiCard";

const MAESTRO_RED = "#E63534";
const PRO_GOLD = "#E6BE29";

/** Cor da barra por plano (PRO premium / Business / outros). */
function planColor(code: string): string {
  if (code === "pro") return PRO_GOLD;
  if (code === "business") return MAESTRO_RED;
  return "#888888";
}

export function MaestroSubTab() {
  const navigate = useNavigate();
  const { role } = useAuthContext();
  const isAdminOrDirector = role === "admin" || role === "director";
  const { data, isLoading } = useAdminSubscriptions(isAdminOrDirector);
  const { data: docs, isLoading: docsLoading } = useMaestroDocCounts(isAdminOrDirector);
  const { data: baseline } = useMaestroKpiBaseline(isAdminOrDirector);

  // Variação vs 30 dias atrás — null enquanto o baseline não chegou (o card
  // mostra o fallback) e nunca bloqueia o valor principal.
  const delta = (current: number | null | undefined, previous: number | undefined) =>
    current == null || previous === undefined ? null : current - previous;

  const stats = useMemo(() => {
    const rows = data || [];
    const activeRows = rows.filter((r) => r.subscription?.status === "active");
    const pro = activeRows.filter((r) => r.subscription?.plan_code === "pro").length;
    const business = activeRows.filter((r) => r.subscription?.plan_code === "business").length;

    // Distribuição por plano entre as assinaturas ativas.
    const byPlan = new Map<string, { name: string; code: string; count: number }>();
    for (const r of activeRows) {
      const code = r.subscription?.plan_code || "outro";
      const name = r.subscription?.plan_name || code;
      const cur = byPlan.get(code) ?? { name, code, count: 0 };
      cur.count += 1;
      byPlan.set(code, cur);
    }
    const planDist = Array.from(byPlan.values()).sort((a, b) => b.count - a.count);

    return {
      total: rows.length,
      active: activeRows.length,
      pro,
      business,
      planDist,
      recent: [...rows]
        .sort((a, b) => (b.granted_at ?? "").localeCompare(a.granted_at ?? ""))
        .slice(0, 6),
    };
  }, [data]);

  function formatDate(iso: string | null): string {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  }

  return (
    <div className="space-y-5">
      {/* KPIs do Maestro */}
      <DashboardWidget
        id="maestro-banner"
        title="Maestro IA"
        description="Assinaturas e planos do produto Maestro"
        wide
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <KpiCard
            label="Assinaturas ativas"
            value={stats.active}
            change={delta(stats.active, baseline?.active)}
            previousValue={baseline?.active}
            accentColor={MAESTRO_RED}
            isLoading={isLoading}
            icon={<CreditCard className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="Clientes plano PRO"
            value={stats.pro}
            change={delta(stats.pro, baseline?.pro)}
            previousValue={baseline?.pro}
            accentColor={PRO_GOLD}
            isLoading={isLoading}
            icon={<Crown className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="Clientes plano Business"
            value={stats.business}
            change={delta(stats.business, baseline?.business)}
            previousValue={baseline?.business}
            accentColor={MAESTRO_RED}
            isLoading={isLoading}
            icon={<Briefcase className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="Planejamentos (PDF)"
            value={docs?.planejamento ?? null}
            change={delta(docs?.planejamento, baseline?.planejamento)}
            previousValue={baseline?.planejamento}
            accentColor="#22C55E"
            isLoading={docsLoading}
            icon={<FileText className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="Playbooks (PDF)"
            value={docs?.playbook ?? null}
            change={delta(docs?.playbook, baseline?.playbook)}
            previousValue={baseline?.playbook}
            accentColor="#5EC3E6"
            isLoading={docsLoading}
            icon={<BookOpen className="h-3.5 w-3.5 text-muted-foreground" />}
          />
        </div>
      </DashboardWidget>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Distribuição por plano */}
        <DashboardWidget
          id="maestro-planos"
          title="Distribuição por plano"
          description="Assinaturas ativas por plano"
        >
          {isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-7 w-full bg-muted" />
              ))}
            </div>
          ) : stats.planDist.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhuma assinatura ativa.</p>
          ) : (
            <div className="space-y-3">
              {stats.planDist.map((p) => {
                const pct = stats.active > 0 ? Math.round((p.count / stats.active) * 100) : 0;
                return (
                  <div key={p.code} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="capitalize text-muted-foreground">{p.name}</span>
                      <span className="font-medium tabular-nums text-foreground">
                        {p.count}{" "}
                        <span className="font-normal text-muted-foreground">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${pct}%`, background: planColor(p.code) }}
                      />
                    </div>
                  </div>
                );
              })}
              <p className="pt-1 text-[11px] text-muted-foreground">
                {stats.active} assinatura(s) ativa(s) · {stats.total} cadastrado(s)
              </p>
            </div>
          )}
        </DashboardWidget>

        {/* Assinantes recentes */}
        <DashboardWidget
          id="maestro-recent"
          title="Assinantes recentes"
          description="Últimas concessões de acesso ao Maestro IA"
        >
          {isLoading ? (
            <div className="space-y-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-10 w-full bg-muted" />
              ))}
            </div>
          ) : stats.recent.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nenhum assinante encontrado.</p>
          ) : (
            <ul className="divide-y divide-border">
              {stats.recent.map((r) => {
                const status = r.subscription?.status;
                const statusLabel =
                  status === "active" ? "Ativo" : status === "past_due" ? "Em atraso" : "Sem plano";
                const statusColor =
                  status === "active"
                    ? "border-[#22C55E]/40 text-[#22C55E]"
                    : status === "past_due"
                      ? "border-[#F59E0B]/40 text-[#F59E0B]"
                      : "border-border text-muted-foreground";
                return (
                  <li key={r.user_id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[12px] font-medium text-foreground">
                        {r.full_name || r.email}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        {r.email}
                        {r.subscription?.plan_name ? ` · ${r.subscription.plan_name}` : ""}
                      </div>
                    </div>
                    <div className="flex flex-shrink-0 items-center gap-2">
                      <span className="text-[10px] text-muted-foreground">
                        {formatDate(r.granted_at)}
                      </span>
                      <Badge variant="outline" className={`text-[10px] ${statusColor}`}>
                        {statusLabel}
                      </Badge>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="mt-3 text-right">
            <button
              type="button"
              onClick={() => navigate("/maestro/admin/assinaturas")}
              className="text-[11px] text-primary hover:underline"
            >
              Ver todas as assinaturas →
            </button>
          </div>
        </DashboardWidget>
      </div>
    </div>
  );
}
