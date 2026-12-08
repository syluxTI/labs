import { BarChart3, Lightbulb } from "lucide-react";
import { CorePanel } from "@/components/core/ui/CorePanel";
import type { ClientMetrics } from "@/hooks/core/useCorePortfolio";
import {
  CICLOS_MATURIDADE,
  CICLO_LABELS,
  FASES_ORDEM,
  FASE_BG_COLORS,
  FASE_LABELS,
  PILARES,
  PILAR_LABELS,
  type Fase,
} from "@/lib/core-methodology";

interface BarItem {
  key: string;
  label: string;
  count: number;
  colorClass: string;
}

function BarList({
  items,
  total,
}: {
  items: BarItem[];
  total: number;
}) {
  const max = Math.max(1, ...items.map((i) => i.count));
  if (total === 0) {
    return (
      <p className="py-4 text-center text-sm text-muted-foreground">
        Sem dados ainda.
      </p>
    );
  }
  return (
    <div className="space-y-2.5">
      {items.map((item) => {
        const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
        return (
          <div key={item.key} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{item.label}</span>
              <span className="font-medium tabular-nums">
                {item.count}{" "}
                <span className="text-muted-foreground font-normal">({pct}%)</span>
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-secondary">
              <div
                className={`h-full rounded-full transition-all duration-500 ${item.colorClass}`}
                style={{ width: `${(item.count / max) * 100}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Distribuição da carteira por fase (funil clicável da jornada), ciclo de
 * maturidade e pilar principal. Conta clientes não encerrados.
 */
export default function PortfolioDistribution({
  clients,
  faseFilter,
  onSelectFase,
}: {
  clients: ClientMetrics[];
  /** Fase atualmente filtrada (ou null). */
  faseFilter: Fase | null;
  /** Clique numa etapa do funil → filtra a tabela por fase (toggle). */
  onSelectFase: (fase: Fase | null) => void;
}) {
  const inFlight = clients.filter((c) => c.status !== "completed");
  const total = inFlight.length;

  const faseCounts = FASES_ORDEM.map((f) => ({
    fase: f,
    count: inFlight.filter((c) => c.current_fase === f).length,
  }));
  const maxFase = Math.max(1, ...faseCounts.map((f) => f.count));

  // Insight automático: maior concentração numa fase.
  const top = [...faseCounts].sort((a, b) => b.count - a.count)[0];
  const topPct = total > 0 && top ? Math.round((top.count / total) * 100) : 0;
  const insight =
    total > 0 && topPct >= 60
      ? `${topPct}% da carteira em ${FASE_LABELS[top.fase]} — gargalo de ${
          top.fase === "imersao" ? "entrada" : "fluxo"
        }.`
      : null;

  const cicloColors: Record<string, string> = {
    organizacao_controle: "bg-sky-500",
    performance_eficiencia: "bg-amber-500",
    escala_sustentacao: "bg-emerald-500",
  };
  const cicloItems: BarItem[] = CICLOS_MATURIDADE.map((c) => ({
    key: c,
    label: CICLO_LABELS[c],
    count: inFlight.filter((x) => x.ciclo_maturidade === c).length,
    colorClass: cicloColors[c],
  }));

  const pilarColors: Record<string, string> = {
    gestao: "bg-violet-500",
    pessoas: "bg-blue-500",
    operacao: "bg-orange-500",
    receita: "bg-emerald-500",
  };
  const pilarItems: BarItem[] = PILARES.map((p) => ({
    key: p,
    label: PILAR_LABELS[p],
    count: inFlight.filter((c) => c.pilar_principal === p).length,
    colorClass: pilarColors[p],
  }));

  return (
    <CorePanel
      icon={BarChart3}
      title="Distribuição da carteira"
      description="Onde os clientes ativos estão na jornada CORE. Clique numa fase para filtrar."
      bodyClassName="space-y-6"
    >
        {/* Funil de fases — etapas clicáveis */}
        <div>
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Por fase (funil)
          </h3>
          {total === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              Sem clientes em andamento.
            </p>
          ) : (
            <div className="space-y-1.5">
              {faseCounts.map(({ fase, count }) => {
                const selected = faseFilter === fase;
                const dim = faseFilter !== null && !selected;
                return (
                  <button
                    key={fase}
                    type="button"
                    onClick={() => onSelectFase(selected ? null : fase)}
                    aria-pressed={selected}
                    className={`w-full group flex items-center gap-2 rounded-md px-1 py-0.5 transition-opacity ${
                      dim ? "opacity-40 hover:opacity-100" : "opacity-100"
                    }`}
                  >
                    <span className="w-28 shrink-0 text-left text-xs text-muted-foreground truncate">
                      {FASE_LABELS[fase]}
                    </span>
                    <span className="relative h-5 flex-1 overflow-hidden rounded bg-secondary">
                      <span
                        className={`absolute inset-y-0 left-0 rounded transition-all duration-500 ${FASE_BG_COLORS[fase]} ${
                          selected ? "ring-2 ring-primary ring-offset-1 ring-offset-card" : ""
                        }`}
                        style={{ width: `${Math.max((count / maxFase) * 100, count > 0 ? 6 : 0)}%` }}
                      />
                    </span>
                    <span className="w-6 shrink-0 text-right text-xs font-medium tabular-nums">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {insight ? (
            <div className="mt-3 flex items-start gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/[0.06] px-2.5 py-2 text-[11px] text-amber-300">
              <Lightbulb className="h-3.5 w-3.5 shrink-0 mt-0.5" aria-hidden />
              <span>{insight}</span>
            </div>
          ) : null}
        </div>

        <div>
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Por ciclo de maturidade
          </h3>
          <BarList items={cicloItems} total={total} />
        </div>
        <div>
          <h3 className="mb-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Por pilar principal
          </h3>
          <BarList items={pilarItems} total={total} />
        </div>
    </CorePanel>
  );
}
