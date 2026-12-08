/**
 * Matriz RACI — atividades críticas × participantes do engagement.
 *
 * As colunas são os participantes ativos (é assim que o editor grava as
 * atribuições); o alerta "Dono como A em x/n" só aparece quando o dono é
 * uma das colunas — o view-model nunca inventa esse número.
 */

import { AlertTriangle } from "lucide-react";
import { Chip } from "@/components/core/ui/dense";
import { TEXT_TONE } from "@/lib/core/dense-tones";
import { cn } from "@/lib/utils";
import type { RaciValor, RaciVM } from "@/lib/core/arquitetura-view";

const LETRA: Record<Exclude<RaciValor, "">, string> = {
  R: "text-destructive font-bold",
  A: "text-orange-400 font-bold",
  C: "text-blue-300 font-bold",
  I: "text-muted-foreground/50",
};

const LEGENDA: Array<{ v: Exclude<RaciValor, "">; label: string }> = [
  { v: "R", label: "Executa" },
  { v: "A", label: "Aprova" },
  { v: "C", label: "Consultado" },
  { v: "I", label: "Informado" },
];

const TH = "px-3 py-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground";

export function RaciMatrix({ raci, multiPilar }: { raci: RaciVM; multiPilar: boolean }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3">
        <ul className="flex flex-wrap gap-4" aria-label="Legenda">
          {LEGENDA.map((l) => (
            <li key={l.v} className="flex items-center gap-1.5 text-[11px]">
              <span className={cn("text-[13px]", LETRA[l.v])}>{l.v}</span>
              <span className="text-muted-foreground/80">{l.label}</span>
            </li>
          ))}
        </ul>
        {raci.alerta ? (
          <span className={cn("flex items-center gap-1.5 text-[11px]", TEXT_TONE[raci.alertaTone])}>
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            {raci.alerta}
          </span>
        ) : null}
      </div>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th className={cn(TH, "min-w-[200px] text-left")}>Processo / Atividade</th>
              {raci.colunas.map((c) => (
                <th key={c.key} className={cn(TH, "text-center")}>
                  <span className={c.isDono ? "text-primary" : undefined}>{c.label}</span>
                  {c.sub ? (
                    <span className="block text-[10px] font-normal normal-case tracking-normal text-muted-foreground/80">
                      {c.sub}
                    </span>
                  ) : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {raci.linhas.map((l, i) => (
              <tr key={`${l.pilar}-${i}`} className="border-b border-border last:border-b-0">
                <td className="px-3 py-2.5 text-[11.5px] font-medium">
                  <span className="flex flex-wrap items-center gap-2">
                    {l.atividade}
                    {multiPilar ? (
                      <Chip>{l.pilarLabel}</Chip>
                    ) : null}
                    {!l.valida ? (
                      <span className="text-[10px] font-normal text-amber-300" title="Precisa de exatamente 1 A">
                        sem aprovador único
                      </span>
                    ) : null}
                  </span>
                </td>
                {raci.colunas.map((c) => {
                  const v = l.celulas[c.key] ?? "";
                  return (
                    <td key={c.key} className="px-3 py-2.5 text-center text-[13px]">
                      {v ? <span className={LETRA[v]}>{v}</span> : <span className="text-border">—</span>}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="border-t border-border bg-muted/40 px-4 py-3 text-[11.5px] leading-relaxed text-muted-foreground">
        <strong className="text-foreground">Regras inegociáveis:</strong>{" "}
        {raci.regras.replace(/^Regras inegociáveis:\s*/, "")}
      </p>
    </div>
  );
}
