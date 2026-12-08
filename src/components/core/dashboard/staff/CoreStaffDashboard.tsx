import { useMemo, useState } from "react";
import { LayoutDashboard } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useCorePortfolio, type ClientMetrics } from "@/hooks/core/useCorePortfolio";
import { clientsToCsv, downloadCsv } from "@/lib/export-csv";
import DashboardFilters from "./DashboardFilters";
import { ALL, type FilterState } from "./filters";
import PortfolioKpis from "./PortfolioKpis";
import PortfolioDistribution from "./PortfolioDistribution";
import TimeAgenda from "./TimeAgenda";
import RiskPanel from "./RiskPanel";
import ClientsTable from "./ClientsTable";
import type { Fase } from "@/lib/core-methodology";

const EMPTY_CLIENTS: ClientMetrics[] = [];

/** Saudação conforme o horário local. */
function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

const INITIAL_FILTERS: FilterState = {
  cs: ALL,
  fase: ALL,
  ciclo: ALL,
  period: 30,
  search: "",
};

/**
 * Dashboard analítico do staff no CORE. `cs/fase/ciclo/search` filtram o
 * conjunto de clientes (KPIs, distribuição, carga, risco, tabela);
 * `period` é só a janela de comparação dos KPIs (delta/sparkline).
 */
export default function CoreStaffDashboard({
  firstName,
  hideGreeting = false,
}: {
  firstName: string | null;
  /** Esconde a saudação/título — usado quando embutido no Hub (que já tem a sua). */
  hideGreeting?: boolean;
}) {
  const { data, isLoading } = useCorePortfolio();
  const [filters, setFilters] = useState<FilterState>(INITIAL_FILTERS);

  const clients = data?.clients ?? EMPTY_CLIENTS;
  const csOptions = data?.csOptions ?? [];
  const trends = data?.trends ?? [];

  const patch = (p: Partial<FilterState>) => setFilters((f) => ({ ...f, ...p }));

  const filtered = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return clients.filter((c) => {
      if (filters.cs !== ALL && c.cs_user_id !== filters.cs) return false;
      if (filters.fase !== ALL && c.current_fase !== filters.fase) return false;
      if (filters.ciclo !== ALL && c.ciclo_maturidade !== filters.ciclo) return false;
      if (q) {
        const hay = `${c.company_name ?? ""} ${c.owner_name ?? ""} ${c.cs_name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [clients, filters]);

  // Sparkline/delta só quando nenhum filtro de conjunto está ativo (senão o
  // valor filtrado divergiria da série global do portfólio).
  const showTrends =
    filters.cs === ALL &&
    filters.fase === ALL &&
    filters.ciclo === ALL &&
    !filters.search.trim();

  const handleExport = () => {
    downloadCsv("clientes-core.csv", clientsToCsv(filtered));
  };

  const filtersBar = (
    <DashboardFilters
      filters={filters}
      csOptions={csOptions}
      onChange={patch}
      onExport={handleExport}
    />
  );

  return (
    <div className={hideGreeting ? "space-y-6" : "space-y-8"}>
      {hideGreeting ? (
        // Embutido no Hub (que já tem saudação): só a barra de filtros.
        filtersBar
      ) : (
        <section className="relative overflow-hidden rounded-2xl border border-border bg-card">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,hsl(var(--primary)/0.13),transparent_60%)]"
          />
          <div className="relative space-y-6 p-6 md:p-8">
            <div className="min-w-0 space-y-2">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden />
                Dashboard CORE
              </p>
              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {greeting()}
                {firstName ? `, ${firstName.split(" ")[0]}` : ""}
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                Visão analítica da carteira: quem está em cada fase, quem
                precisa de atenção e a agenda do time.
              </p>
            </div>
            {filtersBar}
          </div>
        </section>
      )}

      {isLoading ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-28 w-full rounded-xl" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Skeleton className="h-80 w-full rounded-xl" />
            <Skeleton className="h-80 w-full rounded-xl" />
          </div>
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      ) : (
        <>
          <PortfolioKpis
            clients={filtered}
            trends={trends}
            periodDays={filters.period}
            showTrends={showTrends}
          />
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <PortfolioDistribution
              clients={filtered}
              faseFilter={filters.fase === ALL ? null : (filters.fase as Fase)}
              onSelectFase={(f) => patch({ fase: f ?? ALL })}
            />
            <TimeAgenda clients={filtered} />
          </div>
          <RiskPanel clients={filtered} />
          <ClientsTable clients={filtered} />
        </>
      )}
    </div>
  );
}
