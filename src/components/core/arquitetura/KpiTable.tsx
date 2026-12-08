/**
 * KPIs Ativos — tabela densa: KPI · Pilar · Fórmula · Meta · Baseline ·
 * Atual · Frequência · Responsável. Baseline e atual saem das medições
 * (`core.kpi_measurements`) quando a ficha não os traz.
 */

import { Chip } from "@/components/core/ui/dense";
import { TEXT_TONE } from "@/lib/core/dense-tones";
import { cn } from "@/lib/utils";
import type { KpiTableVM } from "@/lib/core/arquitetura-view";

const TH = "px-3.5 py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground";
const TD = "px-3.5 py-2.5 align-middle text-[11.5px] text-muted-foreground";

export function KpiTable({ kpis }: { kpis: KpiTableVM }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3">
        <span className="text-[12px] font-semibold">{kpis.resumo}</span>
        {kpis.chipLabel ? <Chip tone={kpis.chipTone}>{kpis.chipLabel}</Chip> : null}
      </div>
      {kpis.rows.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">
          Nenhum KPI definido ainda — a ficha de KPIs de cada pilar é preenchida no editor da Arquitetura.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/40">
                <th className={TH}>KPI</th>
                <th className={TH}>Pilar</th>
                <th className={TH}>Fórmula</th>
                <th className={TH}>Meta</th>
                <th className={TH}>Baseline</th>
                <th className={TH}>Atual</th>
                <th className={TH}>Frequência</th>
                <th className={TH}>Responsável</th>
              </tr>
            </thead>
            <tbody>
              {kpis.rows.map((r) => (
                <tr key={`${r.pilar}-${r.nome}`} className="border-b border-border last:border-b-0">
                  <td className={cn(TD, "font-medium text-foreground")}>{r.nome}</td>
                  <td className={TD}>
                    <Chip tone={r.pilarTone}>
                      {r.pilarLabel}
                    </Chip>
                  </td>
                  <td className={cn(TD, "font-mono text-[10.5px] text-muted-foreground/80")}>
                    {r.formula ?? "—"}
                  </td>
                  <td className={cn(TD, "font-mono font-semibold text-emerald-400")}>{r.meta ?? "—"}</td>
                  <td className={cn(TD, "font-mono text-destructive")}>{r.baseline ?? "—"}</td>
                  <td className={cn(TD, "font-mono font-semibold", TEXT_TONE[r.atualTone])}>
                    {r.atual ?? "—"}
                  </td>
                  <td className={TD}>{r.frequencia ?? "—"}</td>
                  <td className={TD}>{r.responsavel ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
