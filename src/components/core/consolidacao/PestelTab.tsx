/**
 * Aba 2 — Análise PESTEL: as 6 dimensões do macroambiente (ameaças ×
 * oportunidades, relevância, horizonte e controle) e o mapa consolidado.
 * Fonte: `pestel_completo_report`.
 */

import type { ReactNode } from "react";
import { Scale } from "lucide-react";
import { Chip, SectionTitle } from "@/components/core/ui/dense";
import { BORDER_TOP_TONE, FILL_TONE, TEXT_TONE } from "@/lib/core/dense-tones";
import { cn } from "@/lib/utils";
import type { PestelVM } from "@/lib/core/consolidacao-view";

const TH = "px-3.5 py-2 text-left text-[10px] font-semibold uppercase tracking-wide text-muted-foreground";
const TD = "px-3.5 py-2.5 align-middle text-[11.5px]";

function Relevancia({ nivel, tone }: { nivel: number; tone: PestelVM["dimensoes"][number]["tone"] }) {
  return (
    <div className="mt-1 flex gap-0.5" aria-hidden>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={cn("h-1 w-2.5 rounded-sm", n <= nivel ? FILL_TONE[tone] : "bg-border")} />
      ))}
    </div>
  );
}

export function PestelTab({
  pestel,
  empresa,
  isMock,
  empty,
}: {
  pestel: PestelVM | null;
  empresa: string;
  isMock: boolean;
  /** O que mostrar quando o relatório ainda não existe. */
  empty?: ReactNode;
}) {
  const trailing = isMock ? <Chip>Exemplo</Chip> : undefined;

  if (!pestel) {
    return (
      <div className="rounded-md border border-dashed border-border bg-muted/30 px-5 py-8 text-center">
        <p className="text-sm font-semibold">Análise PESTEL ainda não gerada</p>
        <p className="mx-auto mt-1.5 max-w-lg text-[13px] leading-relaxed text-muted-foreground">
          A leitura do ambiente externo — político, econômico, social, tecnológico, ecológico e legal — é gerada pela equipe BRL ao fim do ciclo, com a profundidade de quem passou meses dentro da empresa.
        </p>
        {empty ? <div className="mt-4 flex justify-center">{empty}</div> : null}
      </div>
    );
  }

  return (
    <div className="space-y-6 md:space-y-8">
      <section
        aria-label="Análise PESTEL"
        className="rounded-xl border border-border bg-gradient-to-b from-blue-500/[0.06] to-card px-5 py-6 md:px-7"
      >
        <p className="mb-2.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
          <span className="h-px w-5 bg-primary" aria-hidden />
          Fase 6 — Consolidação · Aba 2 de 3
        </p>
        <h2 className="text-xl font-bold leading-tight md:text-2xl">Análise PESTEL — {empresa}</h2>
        <p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-muted-foreground">
          {pestel.introducao ??
            "Mapeamento dos fatores macroambientais que influenciam o setor e o posicionamento da empresa. Cada dimensão é avaliada por tipo de impacto, grau de relevância, horizonte temporal e nível de controle da empresa sobre o fator."}
        </p>
      </section>

      <section className="space-y-3">
        <SectionTitle trailing={trailing}>As 6 Dimensões — Macroambiente</SectionTitle>
        <div className="flex flex-col gap-2.5">
          {pestel.dimensoes.map((d) => (
            <article
              key={d.id}
              aria-label={`PESTEL — ${d.label}`}
              className={cn("overflow-hidden rounded-xl border border-border border-t-[3px] bg-card", BORDER_TOP_TONE[d.tone])}
            >
              <div className="flex gap-5 border-b border-border px-5 pb-4 pt-5">
                <div className="w-14 shrink-0">
                  <p className={cn("font-mono text-[44px] font-extrabold leading-none", TEXT_TONE[d.tone])}>{d.letra}</p>
                  <p className={cn("mt-0.5 text-[10px] font-semibold uppercase tracking-wide opacity-70", TEXT_TONE[d.tone])}>
                    {d.label}
                  </p>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="mb-2 text-[14.5px] font-bold leading-snug">{d.titulo}</p>
                  <p className="text-[12px] leading-relaxed text-muted-foreground">{d.panorama}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <Chip tone={d.tipo.tone}>{d.tipo.label}</Chip>
                    {d.horizonte.label !== "—" ? <Chip>{d.horizonte.label}</Chip> : null}
                    {d.controle.label !== "—" ? <Chip>Controle: {d.controle.label}</Chip> : null}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2">
                <div className="border-b border-border px-5 py-4 md:border-b-0 md:border-r">
                  <p className="mb-2.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-destructive">
                    <span className="h-1.5 w-1.5 rounded-full bg-destructive" aria-hidden />
                    Ameaças identificadas
                  </p>
                  <ul className="space-y-2">
                    {d.ameacas.length === 0 ? (
                      <li className="text-[11.5px] italic text-muted-foreground/70">Nenhuma ameaça relevante mapeada.</li>
                    ) : (
                      d.ameacas.map((a, i) => (
                        <li key={i} className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                          <span aria-hidden>·</span>
                          <span>{a}</span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
                <div className="px-5 py-4">
                  <p className="mb-2.5 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-400">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
                    Oportunidades identificadas
                  </p>
                  <ul className="space-y-2">
                    {d.oportunidades.length === 0 ? (
                      <li className="text-[11.5px] italic text-muted-foreground/70">Nenhuma oportunidade relevante mapeada.</li>
                    ) : (
                      d.oportunidades.map((o, i) => (
                        <li key={i} className="flex items-start gap-1.5 text-[11.5px] leading-relaxed text-muted-foreground">
                          <span aria-hidden>·</span>
                          <span>{o}</span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 border-t border-border bg-muted/40 px-5 py-3.5 md:grid-cols-4">
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Relevância para o negócio</p>
                  <p className={cn("text-[12px] font-semibold", TEXT_TONE[d.relevancia.tone])}>{d.relevancia.label}</p>
                  <Relevancia nivel={d.relevancia.nivel} tone={d.relevancia.tone === "neutral" ? d.tone : d.relevancia.tone} />
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Tipo de impacto</p>
                  <p className={cn("text-[12px] font-semibold", TEXT_TONE[d.tipo.tone])}>{d.tipo.label}</p>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Horizonte</p>
                  <p className={cn("text-[12px] font-semibold", d.horizonte.tone === "neutral" ? "text-foreground" : TEXT_TONE[d.horizonte.tone])}>
                    {d.horizonte.label}
                  </p>
                </div>
                <div>
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">Controle da empresa</p>
                  <p className={cn("text-[12px] font-semibold", d.controle.tone === "neutral" ? "text-foreground" : TEXT_TONE[d.controle.tone])}>
                    {d.controle.label}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle trailing={trailing}>Mapa Consolidado — Impacto × Controle × Horizonte</SectionTitle>
        <div className="rounded-xl border border-primary/25 bg-primary/[0.04] px-5 py-5 md:px-6">
          <h3 className="mb-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-primary">
            <Scale className="h-4 w-4" aria-hidden />
            {pestel.sintese.titulo}
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-border">
                  <th className={TH}>Dimensão</th>
                  <th className={TH}>Tipo predominante</th>
                  <th className={TH}>Relevância</th>
                  <th className={TH}>Horizonte</th>
                  <th className={TH}>Controle interno</th>
                  <th className={TH}>Fator crítico</th>
                </tr>
              </thead>
              <tbody>
                {pestel.dimensoes.map((d) => (
                  <tr key={d.id} className="border-b border-border last:border-b-0">
                    <td className={cn(TD, "whitespace-nowrap")}>
                      <span className={cn("font-mono text-[13px] font-bold", TEXT_TONE[d.tone])}>{d.letra}</span>
                      <span className="ml-2">{d.label}</span>
                    </td>
                    <td className={cn(TD, TEXT_TONE[d.tipo.tone])}>{d.tipo.label}</td>
                    <td className={cn(TD, TEXT_TONE[d.relevancia.tone])}>{d.relevancia.label}</td>
                    <td className={cn(TD, d.horizonte.tone === "neutral" ? "text-muted-foreground" : TEXT_TONE[d.horizonte.tone])}>
                      {d.horizonte.label}
                    </td>
                    <td className={cn(TD, d.controle.tone === "neutral" ? "text-muted-foreground" : TEXT_TONE[d.controle.tone])}>
                      {d.controle.label}
                    </td>
                    <td className={cn(TD, "text-muted-foreground")}>{d.fatorCritico ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pestel.sintese.texto ? (
            <p className="mt-4 border-t border-border pt-4 text-[12.5px] leading-relaxed text-muted-foreground">
              {pestel.sintese.texto}
            </p>
          ) : null}
          {pestel.recomendacoes.length > 0 ? (
            <ul className="mt-3 space-y-1">
              {pestel.recomendacoes.map((r, i) => (
                <li key={i} className="flex items-start gap-1.5 text-[12px] leading-relaxed text-muted-foreground">
                  <span className="text-primary" aria-hidden>→</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        {pestel.fontes.length > 0 ? (
          <p className="text-[11px] text-muted-foreground/70">Fontes: {pestel.fontes.join(" · ")}</p>
        ) : null}
      </section>
    </div>
  );
}
