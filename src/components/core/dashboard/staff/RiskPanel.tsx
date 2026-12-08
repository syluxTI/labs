import { Link } from "react-router-dom";
import { ChevronRight, TriangleAlert } from "lucide-react";
import type { AlertKind, ClientMetrics } from "@/hooks/core/useCorePortfolio";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import cuboAnimado from "@/assets/Cubo CORE em movimento.gif";
import cuboMontado from "@/assets/cubo-frame-6.png";

// Severidade p/ ordenação (maior = mais urgente).
const ALERT_META: Record<
  AlertKind,
  { label: string; tone: Tone; severity: number }
> = {
  blocked: {
    label: "Tarefas bloqueadas",
    tone: "red",
    severity: 5,
  },
  behind_schedule: {
    label: "Atrasado",
    tone: "red",
    severity: 4,
  },
  critical_kpi: {
    label: "KPI crítico",
    tone: "orange",
    severity: 3,
  },
  low_nps: {
    label: "NPS baixo",
    tone: "amber",
    severity: 2,
  },
  stalled: {
    label: "Parado",
    tone: "neutral",
    severity: 1,
  },
};

const severityOf = (alerts: AlertKind[]) =>
  alerts.reduce((max, a) => Math.max(max, ALERT_META[a].severity), 0);

function daysStalled(c: ClientMetrics): number | null {
  if (!c.alerts.includes("stalled")) return null;
  if (!c.last_meeting_at) return null;
  const diff = Date.now() - new Date(c.last_meeting_at).getTime();
  return diff > 0 ? Math.floor(diff / (24 * 60 * 60 * 1000)) : null;
}

/**
 * Clientes que precisam de ação, ordenados por severidade. Estado vazio é
 * compacto e celebra o "tudo sob controle" com o cubo CORE montado.
 */
export default function RiskPanel({ clients }: { clients: ClientMetrics[] }) {
  const atRisk = clients
    .filter((c) => c.status !== "completed" && c.alerts.length > 0)
    .sort(
      (a, b) =>
        severityOf(b.alerts) - severityOf(a.alerts) ||
        b.alerts.length - a.alerts.length,
    );

  if (atRisk.length === 0) {
    return (
      <section className="flex items-center gap-3 rounded-xl border border-border bg-card px-5 py-4">
        <picture className="shrink-0">
          <source srcSet={cuboAnimado} media="(prefers-reduced-motion: no-preference)" />
          <img
            src={cuboMontado}
            alt="Cubo CORE montado"
            loading="lazy"
            className="h-10 w-10 object-contain"
          />
        </picture>
        <div className="min-w-0">
          <p className="text-sm font-medium">Tudo sob controle</p>
          <p className="text-xs text-muted-foreground">
            Nenhum cliente em risco no momento.
          </p>
        </div>
      </section>
    );
  }

  return (
    <CorePanel
      icon={TriangleAlert}
      iconClassName="text-amber-300"
      title={
        <>
          Precisam de atenção
          <Chip tone="red" className="tabular-nums">
            {atRisk.length}
          </Chip>
        </>
      }
      description="Ordenado por severidade — bloqueios, atrasos, KPIs críticos e parados."
    >
      <div className="divide-y divide-border">
        {atRisk.map((c) => {
          const stalled = daysStalled(c);
          return (
            <Link
              key={c.engagement_id}
              to={`/core/engagements/${c.engagement_id}`}
              className="group -mx-2 flex items-center gap-3 rounded-lg px-2 py-3 transition-colors hover:bg-muted/50"
            >
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">
                  {c.company_name ?? "(sem empresa)"}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {c.cs_name ? `CS: ${c.cs_name}` : "Sem CS responsável"}
                  {stalled !== null ? ` · parado há ${stalled} dias` : ""}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {[...c.alerts]
                    .sort((a, b) => ALERT_META[b].severity - ALERT_META[a].severity)
                    .map((a) => (
                      <Chip key={a} tone={ALERT_META[a].tone}>
                        {ALERT_META[a].label}
                      </Chip>
                    ))}
                </div>
              </div>
              <ChevronRight
                className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary"
                aria-hidden
              />
            </Link>
          );
        })}
      </div>
    </CorePanel>
  );
}
