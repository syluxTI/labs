/**
 * Aba 2 — Parecer Executivo: o fecho formal do ciclo. Resultado dos
 * indicadores, resolvido × pendente, leitura do consultor, recomendação
 * para o próximo ciclo, condição de risco e encerramento.
 * Fonte: `relatorio_final_report` + o artefato `direcionamento`.
 */

import type { ReactNode } from "react";
import { AlertTriangle, ArrowRight, Check, FileText, Pin } from "lucide-react";
import { Chip, MicroLabel, SectionTitle } from "@/components/core/ui/dense";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { TEXT_TONE } from "@/lib/core/dense-tones";
import { cn } from "@/lib/utils";
import type { ParecerVM } from "@/lib/core/consolidacao-view";

export function ParecerTab({
  parecer,
  isMock,
  empty,
}: {
  parecer: ParecerVM | null;
  isMock: boolean;
  empty?: ReactNode;
}) {
  const trailing = isMock ? <Chip>Exemplo</Chip> : undefined;

  if (!parecer) {
    return (
      <CoreEmptyState
        icon={FileText}
        title="Parecer Executivo ainda não gerado"
        action={empty ?? undefined}
      >
        O Relatório Final do ciclo — resultado dos indicadores, o que foi
        resolvido, a leitura do consultor e a recomendação para o próximo ciclo
        — é gerado e aprovado pela equipe BRL no fechamento.
      </CoreEmptyState>
    );
  }

  const { hero, status, resolvido, pendente, leitura, recomendacao, alerta, assinatura } = parecer;

  return (
    <div className="space-y-6 md:space-y-8">
      <section
        aria-label="Parecer executivo"
        className="rounded-xl border border-border bg-gradient-to-b from-primary/[0.05] to-card px-5 py-7 md:px-7"
      >
        <p className="mb-2.5 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-primary">
          <span className="h-px w-5 bg-primary" aria-hidden />
          Fase 6 — Consolidação · Aba 2 de 2
        </p>
        <h2 className="text-xl font-bold leading-tight md:text-2xl">{hero.titulo}</h2>
        <p className="mb-5 mt-1 text-[15px] text-muted-foreground">{hero.cliente}</p>
        <dl className="flex flex-wrap items-center gap-x-5 gap-y-3">
          {hero.meta.map((m, i) => (
            <div key={m.label} className="flex items-center gap-5">
              {i > 0 ? <span className="hidden h-8 w-px bg-border md:block" aria-hidden /> : null}
              <div>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{m.label}</dt>
                <dd className={cn("text-[12.5px] font-medium", m.tone === "neutral" ? "" : TEXT_TONE[m.tone])}>{m.valor}</dd>
              </div>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-3">
        <SectionTitle trailing={trailing}>Resultado dos Indicadores ao Fim do Ciclo</SectionTitle>
        {status.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            Sem KPIs com meta e medição para fechar o ciclo.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            {status.map((s, i) => (
              <div key={`${i}-${s.label}`} className="rounded-lg border border-border bg-card px-3 py-3.5 text-center">
                <p className="mb-1.5 text-[10.5px] font-medium leading-snug text-muted-foreground">{s.label}</p>
                <p className={cn("font-mono text-[17px] font-bold", TEXT_TONE[s.tone])}>{s.valor}</p>
                {s.meta ? <p className="mt-0.5 text-[10.5px] text-muted-foreground">{s.meta}</p> : null}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-3">
        <SectionTitle trailing={trailing}>O que foi resolvido e o que ficou pendente</SectionTitle>
        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          <article aria-label="Resolvido no ciclo" className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-4 py-3">
              <Check className="h-4 w-4 text-emerald-400" aria-hidden />
              <p className="min-w-0 text-[12px] font-semibold">Resolvido no ciclo</p>
              <Chip tone="green" className="ml-auto">{resolvido.length} {resolvido.length === 1 ? "item" : "itens"}</Chip>
            </div>
            <ul className="flex flex-col gap-1.5 px-4 py-4">
              {resolvido.map((r, i) => (
                <li key={i} className="flex items-start gap-2 rounded-md bg-emerald-500/[0.06] px-2.5 py-2 text-[12px] leading-relaxed text-muted-foreground">
                  <span className="text-emerald-400" aria-hidden>✓</span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </article>
          <article aria-label="Pendente — entrada para o próximo ciclo" className="overflow-hidden rounded-xl border border-border bg-card">
            <div className="flex items-center gap-2 border-b border-border bg-muted/40 px-4 py-3">
              <ArrowRight className="h-4 w-4 text-orange-400" aria-hidden />
              <p className="min-w-0 text-[12px] font-semibold">Pendente — entrada para o próximo ciclo</p>
              <Chip tone="orange" className="ml-auto">{pendente.length} {pendente.length === 1 ? "item" : "itens"}</Chip>
            </div>
            <ul className="flex flex-col gap-1.5 px-4 py-4">
              {pendente.map((p, i) => (
                <li key={i} className="flex items-start gap-2 rounded-md bg-orange-500/[0.06] px-2.5 py-2 text-[12px] leading-relaxed text-muted-foreground">
                  <span className="text-orange-400" aria-hidden>→</span>
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </article>
        </div>
      </section>

      <section className="space-y-3">
        <SectionTitle trailing={trailing}>Leitura do Consultor</SectionTitle>
        <article aria-label="Leitura do consultor" className="overflow-hidden rounded-xl border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-5 py-3.5">
            <span className="text-[12px] font-semibold">Análise qualitativa · Consultor responsável pelo ciclo</span>
            {parecer.leituraMeta ? <Chip>{parecer.leituraMeta}</Chip> : null}
          </div>
          <div className="flex flex-col gap-4 px-6 py-6">
            {leitura.map((p, i) => (
              <p key={i} className="text-[13px] leading-[1.85] text-muted-foreground">{p}</p>
            ))}
          </div>
        </article>
      </section>

      {recomendacao ? (
        <section className="space-y-3">
          <SectionTitle trailing={trailing}>Recomendação Formal — Próximo Ciclo</SectionTitle>
          <div className="rounded-xl border border-primary/25 bg-primary/[0.04] px-5 py-5 md:px-6">
            <h3 className="mb-4 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-primary">
              <Pin className="h-4 w-4" aria-hidden />
              Direcionamento estratégico para o próximo ciclo
            </h3>
            <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
              <div>
                <MicroLabel tone="yellow" className="mb-1.5">Pilares candidatos</MicroLabel>
                {recomendacao.pilaresCandidatos ? (
                  <>
                    <p className="mb-1.5 text-[13px] font-semibold leading-snug">{recomendacao.pilaresCandidatos.titulo}</p>
                    <p className="text-[12px] leading-relaxed text-muted-foreground">{recomendacao.pilaresCandidatos.texto}</p>
                  </>
                ) : (
                  <p className="text-[12px] text-muted-foreground">A definir no Direcionamento.</p>
                )}
              </div>
              <div>
                <MicroLabel tone="blue" className="mb-1.5">Critério de entrada no próximo ciclo</MicroLabel>
                <p className="mb-1.5 text-[13px] font-semibold leading-snug">O que precisa estar mantido antes de iniciar</p>
                <ul className="space-y-1">
                  {recomendacao.criteriosEntrada.map((c, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11.5px] leading-snug text-muted-foreground">
                      <span className="text-primary" aria-hidden>→</span>
                      <span>{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <div>
                <MicroLabel tone="green" className="mb-1.5">O que o próximo ciclo não deve tentar resolver</MicroLabel>
                <p className="mb-1.5 text-[13px] font-semibold leading-snug">Fora do escopo — por ora</p>
                {recomendacao.foraDoEscopo.length === 0 ? (
                  <p className="text-[12px] text-muted-foreground">Sem exclusões registradas.</p>
                ) : (
                  <ul className="space-y-1">
                    {recomendacao.foraDoEscopo.map((c, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[11.5px] leading-snug text-muted-foreground">
                        <span className="text-primary" aria-hidden>→</span>
                        <span>{c}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {alerta ? (
        <section aria-label="Condição de risco" className="rounded-xl border border-destructive/30 bg-destructive/[0.06] px-5 py-4">
          <p className="mb-2 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.08em] text-destructive">
            <AlertTriangle className="h-4 w-4" aria-hidden />
            Condição de risco — o que pode comprometer o próximo ciclo
          </p>
          <p className="text-[12.5px] leading-relaxed text-muted-foreground">{alerta}</p>
        </section>
      ) : null}

      <section className="space-y-3">
        <SectionTitle trailing={trailing}>Encerramento Formal do Ciclo</SectionTitle>
        <article aria-label="Encerramento formal" className="rounded-xl border border-border bg-card px-6 py-6">
          <div className="mb-5 flex flex-col gap-5 border-b border-border pb-5 md:flex-row md:items-start md:justify-between">
            <div className="flex-1">
              <MicroLabel className="mb-2">Posicionamento do consultor ao encerrar o ciclo</MicroLabel>
              {assinatura.posicionamento ? (
                <blockquote className="border-l-[3px] border-primary pl-4 text-[12.5px] italic leading-[1.8] text-muted-foreground">
                  "{assinatura.posicionamento}"
                </blockquote>
              ) : (
                <p className="text-[12px] text-muted-foreground">Sem posicionamento registrado.</p>
              )}
            </div>
            <div className="shrink-0 md:text-right">
              <MicroLabel className="mb-1.5">Responsável pelo ciclo</MicroLabel>
              <p className="text-[14px] font-bold">{assinatura.consultor}</p>
              <p className="mb-2.5 text-[11.5px] text-muted-foreground">{assinatura.pilares}</p>
              <span className="mb-1.5 block h-px w-36 bg-border md:ml-auto" aria-hidden />
              <Chip tone={assinatura.encerrado ? "green" : "amber"}>
                {assinatura.encerrado ? "Ciclo encerrado" : "Ciclo em andamento"}
              </Chip>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-4 md:grid-cols-4">
            {[
              { label: "Cliente", valor: assinatura.cliente },
              { label: "Responsável cliente", valor: assinatura.responsavelCliente },
              { label: "Data de encerramento", valor: assinatura.dataEncerramento },
              { label: "Próxima etapa", valor: assinatura.proximaEtapa, tone: "yellow" as const },
            ].map((f) => (
              <div key={f.label}>
                <dt className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">{f.label}</dt>
                <dd className={cn("text-[12px] font-medium", f.tone ? TEXT_TONE[f.tone] : "")}>{f.valor}</dd>
              </div>
            ))}
          </dl>
        </article>
      </section>
    </div>
  );
}
