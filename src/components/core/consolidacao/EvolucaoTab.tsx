/**
 * Aba 1 — Evolução: indicadores antes → agora, antes vs depois do ciclo,
 * score por pilar (início vs reaplicação), impacto cruzado e direcionamento.
 *
 * Tudo vem pronto do view-model; aqui é só layout. As barras de score só
 * desenham o "final" quando a reaplicação do checklist existe.
 */

import { ArrowRight } from "lucide-react";
import { Chip, Meter, MicroLabel, SectionTitle } from "@/components/core/ui/dense";
import { BORDER_TOP_TONE, FILL_TONE, SOFT_TONE, TEXT_TONE } from "@/lib/core/dense-tones";
import { cn } from "@/lib/utils";
import type { EvolucaoVM } from "@/lib/core/consolidacao-view";

const MAX_SCORE = 5;

export function EvolucaoTab({ evolucao, isMock }: { evolucao: EvolucaoVM; isMock: boolean }) {
  const trailing = isMock ? <Chip>Exemplo</Chip> : undefined;
  const { antesDepois, pilares } = evolucao;

  return (
    <div className="space-y-6 md:space-y-8">
      <section
        aria-label="Evolução do ciclo"
        className="rounded-xl border border-border bg-gradient-to-b from-emerald-500/[0.06] to-card px-5 py-6 md:px-7"
      >
        <p className="mb-2.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
          <span className="h-px w-5 bg-primary" aria-hidden />
          Fase 6 — Consolidação · Aba 1 de 2
        </p>
        <h2 className="text-xl font-bold leading-tight md:text-2xl">{evolucao.hero.titulo}</h2>
        <p className="mt-1.5 max-w-3xl text-[12.5px] leading-relaxed text-muted-foreground">
          {evolucao.hero.texto}
        </p>
      </section>

      {/* Indicadores em andamento */}
      <section className="space-y-4">
        <SectionTitle trailing={trailing}>
          Indicadores em andamento{evolucao.semanaLabel ? ` — ${evolucao.semanaLabel}` : ""}
        </SectionTitle>
        {evolucao.indicadores.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhuma medição de KPI registrada ainda — os indicadores aparecem aqui a partir das medições da Execução e do Controle.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {evolucao.indicadores.map((k) => (
              <article
                key={`${k.pilar}-${k.nome}`}
                aria-label={`Indicador — ${k.nome}`}
                className="rounded-lg border border-border bg-card px-3.5 py-3.5"
              >
                <p className="mb-1.5 text-[11px] font-medium text-muted-foreground">{k.nome}</p>
                <div className="mb-1 flex items-baseline gap-2">
                  {k.antes ? (
                    <span className="font-mono text-[13px] text-destructive/70 line-through">{k.antes}</span>
                  ) : null}
                  <span className="text-[11px] text-border" aria-hidden>→</span>
                  <span className={cn("font-mono text-lg font-bold", TEXT_TONE[k.tone])}>{k.atual ?? "—"}</span>
                </div>
                <p className="text-[10.5px] text-muted-foreground">
                  {k.meta ? `Meta: ${k.meta}` : "Meta a definir"}
                  {k.atingiu ? " ✓" : ""}
                </p>
                {k.progressoPct !== null ? (
                  <Meter
                    value={k.progressoPct}
                    max={100}
                    tone={k.tone}
                    label={`${k.nome}: ${k.progressoPct}% da meta`}
                    className="mt-1.5 h-1"
                  />
                ) : null}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Antes vs Depois */}
      <section className="space-y-3">
        <SectionTitle trailing={trailing}>Antes vs Depois — Métricas do Ciclo</SectionTitle>
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-border bg-border md:grid-cols-2">
          <div className="bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <p className="flex items-center gap-2 text-[12px] font-semibold">
                <span className="h-2 w-2 rounded-full bg-destructive" aria-hidden />
                {antesDepois.antesTitulo}
              </p>
              <Chip tone="red">Baseline</Chip>
            </div>
            <dl>
              {antesDepois.linhas.map((l, i) => (
                <div key={`${i}-${l.label}`} className="flex items-center justify-between gap-3 border-b border-border px-5 py-2.5 last:border-b-0">
                  <dt className="text-[11.5px] text-muted-foreground/80">{l.label}</dt>
                  <dd className={cn("font-mono text-[12px] font-semibold", TEXT_TONE[l.antesTone])}>{l.antes}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="bg-card">
            <div className="flex items-center justify-between border-b border-border px-5 py-3">
              <p className="flex items-center gap-2 text-[12px] font-semibold">
                <span className={cn("h-2 w-2 rounded-full", FILL_TONE[antesDepois.depoisChip.tone])} aria-hidden />
                {antesDepois.depoisTitulo}
              </p>
              <Chip tone={antesDepois.depoisChip.tone}>{antesDepois.depoisChip.label}</Chip>
            </div>
            <dl>
              {antesDepois.linhas.map((l, i) => (
                <div key={`${i}-${l.label}`} className="flex items-center justify-between gap-3 border-b border-border px-5 py-2.5 last:border-b-0">
                  <dt className="text-[11.5px] text-muted-foreground/80">{l.label}</dt>
                  <dd className={cn("font-mono text-[12px] font-semibold", TEXT_TONE[l.depoisTone])}>
                    {l.depois}
                    {l.delta ? (
                      <span className={cn("ml-1.5 text-[10px]", TEXT_TONE[l.deltaTone])}>{l.delta}</span>
                    ) : null}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        {evolucao.metas ? (
          <p className="flex items-start gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-[12px] text-emerald-400">
            <ArrowRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>{evolucao.metas}</span>
          </p>
        ) : null}
      </section>

      {/* Score por pilar */}
      <section className="space-y-3">
        <SectionTitle trailing={trailing}>Score de Evolução por Pilar (escala 0–5)</SectionTitle>
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-5 py-3">
            <span className="text-[12px] font-semibold">Maturidade estrutural — início vs reaplicação do checklist</span>
            <ul className="flex gap-4" aria-label="Legenda">
              <li className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground/80">
                <span className="h-1 w-2.5 rounded bg-destructive/50" aria-hidden />
                {evolucao.pilaresLegenda.inicio}
              </li>
              <li className="flex items-center gap-1.5 text-[10.5px] text-muted-foreground/80">
                <span className="h-1 w-2.5 rounded bg-emerald-500" aria-hidden />
                {evolucao.pilaresLegenda.final}
              </li>
            </ul>
          </div>
          <ul className="flex flex-col gap-4 px-5 py-5">
            {pilares.map((p) => {
              const inicioPct = p.inicio !== null ? (p.inicio / MAX_SCORE) * 100 : 0;
              const finalPct = p.final !== null ? (p.final / MAX_SCORE) * 100 : 0;
              return (
                // No celular: nome + notas numa linha, barra inteira embaixo.
                // Do `sm` em diante volta a ser uma linha só.
                <li
                  key={p.pilar}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3.5 gap-y-2 sm:flex"
                  aria-label={`Score — ${p.label}`}
                >
                  <div className="min-w-0 sm:w-24 sm:shrink-0">
                    <p className="text-[12px] font-semibold">{p.label}</p>
                    <p className={cn("text-[10px]", p.papelTone === "neutral" ? "text-muted-foreground/70" : TEXT_TONE[p.papelTone])}>
                      {p.papel}
                    </p>
                  </div>
                  <div className="col-span-2 row-start-2 sm:flex-1">
                    <div
                      className="relative h-2 overflow-hidden rounded-full bg-secondary"
                      role="img"
                      aria-label={`${p.label}: início ${p.inicio !== null ? p.inicio.toFixed(1) : "—"}, final ${p.final !== null ? p.final.toFixed(1) : "pendente"}`}
                    >
                      {p.inicio !== null ? (
                        <div className="absolute inset-y-0 left-0 rounded-full bg-destructive/40" style={{ width: `${inicioPct}%` }} />
                      ) : null}
                      {p.final !== null ? (
                        <div className="absolute inset-y-0 left-0 rounded-full bg-emerald-500" style={{ width: `${finalPct}%` }} />
                      ) : null}
                    </div>
                    <div className="mt-0.5 flex justify-between text-[9.5px] text-muted-foreground/60">
                      <span>0</span>
                      <span>{MAX_SCORE}</span>
                    </div>
                  </div>
                  <div className="col-start-2 row-start-1 flex items-center justify-end gap-2 sm:contents">
                    <div className="flex shrink-0 items-center justify-end gap-2 font-mono text-[11px] sm:w-36">
                      <span className="text-destructive/80">{p.inicio !== null ? p.inicio.toFixed(1) : "—"}</span>
                      <span className="text-muted-foreground/50" aria-hidden>→</span>
                      <span className={cn("text-[12px] font-semibold", p.final !== null ? "text-emerald-400" : "text-muted-foreground")}>
                        {p.final !== null ? p.final.toFixed(1) : "pendente"}
                      </span>
                    </div>
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{p.tag}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {/* Impacto cruzado */}
      {evolucao.impactoCruzado.colunas.length > 0 ? (
        <section className="space-y-3">
          <SectionTitle trailing={trailing}>{evolucao.impactoCruzado.titulo}</SectionTitle>
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {evolucao.impactoCruzado.colunas.map((c) => (
              <article
                key={c.pilar}
                aria-label={c.titulo ?? `${c.label} — efeito indireto`}
                className={cn("rounded-lg border border-border border-t-2 bg-card px-4 py-4", BORDER_TOP_TONE[c.tone])}
              >
                <MicroLabel tone={c.tone} className="mb-1.5">{c.label} — efeito indireto</MicroLabel>
                {c.titulo ? <p className="mb-1.5 text-[13px] font-semibold">{c.titulo}</p> : null}
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">{c.texto}</p>
              </article>
            ))}
          </div>
        </section>
      ) : null}

      {/* Direcionamento */}
      <section className="space-y-3">
        <SectionTitle trailing={trailing}>{evolucao.direcionamento.titulo}</SectionTitle>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
          {evolucao.direcionamento.cards.map((c) => (
            <article key={c.label} aria-label={c.label} className={cn("rounded-lg border px-4 py-4", SOFT_TONE[c.tone])}>
              <MicroLabel tone={c.tone} className="mb-1.5">{c.label}</MicroLabel>
              <p className="mb-1.5 text-[12.5px] font-semibold">{c.titulo}</p>
              {c.texto ? (
                <p className="text-[11.5px] leading-relaxed text-muted-foreground">{c.texto}</p>
              ) : null}
              {c.itens.length > 0 ? (
                <ul className="mt-2 space-y-1">
                  {c.itens.map((it, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11.5px] leading-snug text-muted-foreground">
                      <span className={cn("mt-px", TEXT_TONE[c.tone])} aria-hidden>→</span>
                      <span>{it}</span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
