/**
 * Seções extras renderizadas dentro de `MatrizDiagnosticoPanel` quando os
 * sinais §A4-§A7 estão preenchidos em `core.matriz_decisao`:
 *   - LeituraCombinadaBanner (§A4 tabela)
 *   - FiltroFinanceiroTable (§A4)
 *   - ImpactoBreakdown (§A5)
 *   - ViabilidadeBreakdown (§A6)
 *   - SustentacaoBreakdown (§A7)
 *
 * Cada um só renderiza se os dados existirem na matriz. Quando nada está
 * preenchido (estado pré-derive-signals), nenhum desses aparece.
 */
import { cn } from "@/lib/utils";
import { Chip } from "@/components/core/ui/dense";
import { AlertTriangle, CheckCircle2, XCircle } from "lucide-react";
import type { PilarJustificativa } from "@/lib/core/matriz-justificativa";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import type { MatrizDecisaoRow } from "@/hooks/core/useMatrizDecisao";
// Rótulos e tons vivem em um lugar só — ver `priorizacao-view`.
import {
  SUSTENTACAO_CHIP,
  VIABILIDADE_CHIP,
  impactoChip,
  type Tone,
} from "@/lib/core/priorizacao-view";
import { leituraCombinada } from "@/lib/core/diagnostico-documento";
import { TEXT_TONE } from "@/lib/core/dense-tones";
import type { SustentacaoClass, ViabilidadeClass } from "@/lib/core-matriz";

const PILAR_ORDER: Pilar[] = ["receita", "operacao", "pessoas", "gestao"];

// ─────────────────────── A4 — Leitura combinada Índice × Financeiro ───────────────────────

/**
 * Tom da leitura → classe. A REGRA (limiares e textos) vive em
 * `leituraCombinada`, no montador do documento, pra tela e PDF não divergirem;
 * aqui fica só a tradução do tom para Tailwind.
 */
const LEITURA_TONE_CLASS: Partial<Record<Tone, string>> = {
  green: "bg-emerald-500/10 text-emerald-300 ring-1 ring-emerald-500/30",
  amber: "bg-amber-500/10 text-amber-300 ring-1 ring-amber-500/40",
  red: "bg-destructive/15 text-destructive ring-1 ring-destructive/40",
  blue: "bg-blue-500/10 text-blue-300 ring-1 ring-blue-500/30",
};

export function LeituraCombinadaBanner({
  indiceCore,
  financeiroScore,
}: {
  indiceCore: number | null;
  financeiroScore: number | null;
}) {
  const variant = leituraCombinada(indiceCore, financeiroScore);
  if (!variant) return null;
  return (
    <div
      className={cn(
        "rounded-lg px-4 py-3",
        LEITURA_TONE_CLASS[variant.tone] ?? "bg-muted",
      )}
    >
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm font-semibold">{variant.label}</p>
          <p className="text-xs opacity-90">{variant.detail}</p>
        </div>
        <div className="text-xs font-mono opacity-90">
          Índice {indiceCore.toFixed(2)} · Financeiro {financeiroScore.toFixed(2)}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────── A4 — Filtro Financeiro ───────────────────────

export function FiltroFinanceiroTable({
  filtro,
}: {
  filtro: Record<Pilar, boolean> | undefined;
}) {
  if (!filtro || Object.keys(filtro).length === 0) return null;

  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        §A4 · Filtro financeiro por pilar
      </h3>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-xs">
          <thead className="bg-muted/40">
            <tr>
              <th className="text-left px-3 py-2 font-medium">Pilar</th>
              <th className="text-center px-3 py-2 font-medium">Qualificado?</th>
            </tr>
          </thead>
          <tbody>
            {PILAR_ORDER.map((p) => (
              <tr key={p} className="border-t border-border">
                <td className="px-3 py-2">{PILAR_LABELS[p]}</td>
                <td className="px-3 py-2 text-center">
                  {filtro[p] ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 inline" />
                  ) : (
                    <XCircle className="h-4 w-4 text-muted-foreground inline" />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground italic">
        Pilar qualifica se atende pelo menos 1 das 3 perguntas: impacta caixa? · comprime margem? · resolver libera receita?
      </p>
    </section>
  );
}

// ─────────────────────── A5 — Impacto por pilar ───────────────────────

const IMPACTO_LABELS = {
  impacto_receita: "Receita",
  impacto_entrega: "Entrega",
  dependencia_dono: "Dep. dono",
  efeito_dominio: "Ef. dominó",
} as const;

function MiniBar({ value, max = 5 }: { value: number; max?: number }) {
  const pct = Math.min(100, Math.max(0, (value / max) * 100));
  return (
    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
      <div
        className="h-full bg-primary transition-all"
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function impactoLeitura(total: number): { label: string; tone: string } {
  const { label, tone } = impactoChip(total);
  return { label, tone: TEXT_TONE[tone] };
}

/**
 * O argumento no fim do card: por que este pilar entrou (ou não) no ciclo.
 * Escrito pelo `core-derive-signals` citando as próprias notas acima.
 */
function JustificativaBloco({
  justificativa,
  proximoCiclo,
  desatualizada,
}: {
  justificativa: PilarJustificativa;
  proximoCiclo: number;
  desatualizada: boolean;
}) {
  return (
    <div className="mt-1 border-t border-border pt-3 text-[13px] leading-relaxed text-muted-foreground">
      {desatualizada ? (
        <p className="mb-2 flex items-start gap-1.5 text-[11px] italic text-amber-300">
          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
          <span>Análise anterior à última alteração da matriz.</span>
        </p>
      ) : null}
      <p>
        <strong className="font-semibold text-foreground">
          {justificativa.titulo}:
        </strong>{" "}
        {justificativa.texto}
        {justificativa.candidatoProximoCiclo ? (
          <span className="text-primary"> Candidato ao Ciclo {proximoCiclo}.</span>
        ) : null}
      </p>
    </div>
  );
}

export function ImpactoBreakdown({
  impacto,
  justificativas,
  proximoCiclo = 2,
  desatualizada = false,
}: {
  impacto: MatrizDecisaoRow["impacto_by_pilar"] | undefined;
  justificativas?: Partial<Record<Pilar, PilarJustificativa>>;
  /** Número do próximo ciclo, pro "Candidato ao Ciclo N". */
  proximoCiclo?: number;
  desatualizada?: boolean;
}) {
  const comImpacto = PILAR_ORDER.filter(
    (p) => impacto?.[p] !== null && impacto?.[p] !== undefined,
  );
  // Receita pausado não tem impacto calculado (decideMatriz pula o cálculo), então
  // some da grade — mas é justamente o card que o consultor precisa explicar em voz
  // alta. Entra sem barras, só com o motivo.
  const pausados = PILAR_ORDER.filter(
    (p) => !comImpacto.includes(p) && justificativas?.[p]?.papel === "pausado",
  );

  if (comImpacto.length === 0 && pausados.length === 0) return null;

  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        §A5 · Score de impacto por pilar (4-20)
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {comImpacto.map((pilar) => {
          const data = impacto![pilar]!;
          const { label, tone } = impactoLeitura(data.total);
          const comps = data.components ?? {};
          const just = justificativas?.[pilar];
          return (
            <div key={pilar} className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
                <div className="flex items-baseline justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {PILAR_LABELS[pilar]}
                  </p>
                  <div className="flex items-baseline gap-2">
                    <span className="text-2xl font-semibold tabular-nums">
                      {data.total}
                    </span>
                    <span className={cn("text-[10px] font-semibold uppercase", tone)}>
                      {label}
                    </span>
                  </div>
                </div>
                <ul className="space-y-1.5">
                  {(Object.keys(IMPACTO_LABELS) as Array<keyof typeof IMPACTO_LABELS>).map(
                    (key) => {
                      const v = (comps as Record<string, number | undefined>)[key];
                      if (v === undefined) return null;
                      return (
                        <li key={key} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-muted-foreground">
                              {IMPACTO_LABELS[key]}
                            </span>
                            <span className="tabular-nums font-medium">{v}</span>
                          </div>
                          <MiniBar value={v} />
                        </li>
                      );
                    },
                  )}
                </ul>
                {just ? (
                  <JustificativaBloco
                    justificativa={just}
                    proximoCiclo={proximoCiclo}
                    desatualizada={desatualizada}
                  />
                ) : null}
              </div>
          );
        })}

        {pausados.map((pilar) => {
          const just = justificativas![pilar]!;
          return (
            <div key={pilar} className="space-y-3 rounded-lg border border-dashed border-border p-4 opacity-70">
                <div className="flex items-baseline justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {PILAR_LABELS[pilar]}
                  </p>
                  <Chip tone="neutral">Pausado</Chip>
                </div>
                <JustificativaBloco
                  justificativa={just}
                  proximoCiclo={proximoCiclo}
                  desatualizada={desatualizada}
                />
              </div>
          );
        })}
      </div>
    </section>
  );
}

// ─────────────────────── A6 — Viabilidade ───────────────────────

const VIABILIDADE_LABELS = {
  clareza: "Clareza",
  acesso: "Acesso",
  decisao: "Decisão",
  execucao: "Execução",
  aderencia: "Aderência",
} as const;

/** Lê a classificação já persistida em vez de re-derivar do total. */
function viabilidadeClass(
  classification: string,
): { label: string; tone: string } {
  const chip = VIABILIDADE_CHIP[classification as ViabilidadeClass];
  return chip
    ? { label: chip.label, tone: TEXT_TONE[chip.tone] }
    : { label: classification, tone: TEXT_TONE.neutral };
}

export function ViabilidadeBreakdown({
  viabilidade,
}: {
  viabilidade: MatrizDecisaoRow["viabilidade"];
}) {
  if (!viabilidade) return null;
  const { label, tone } = viabilidadeClass(viabilidade.classification);
  // `components` só existe em linhas calculadas depois que as 5 notas passaram
  // a ser persistidas — linhas antigas trazem só total + classificação.
  const comps = viabilidade.components ?? null;

  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        §A6 · Viabilidade (5-25)
      </h3>
      <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
          <div className="flex items-baseline justify-end gap-2">
            <span className="text-2xl font-semibold tabular-nums">
              {viabilidade.total}
            </span>
            <span className={cn("text-[10px] font-semibold uppercase", tone)}>
              {label}
            </span>
          </div>

          {comps ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-1">
              {(
                Object.keys(VIABILIDADE_LABELS) as Array<
                  keyof typeof VIABILIDADE_LABELS
                >
              ).map((key) => {
                const v = comps[key];
                if (typeof v !== "number") return null;
                return (
                  <div key={key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">
                        {VIABILIDADE_LABELS[key]}
                      </span>
                      <span className="tabular-nums font-medium">
                        {v} <span className="text-muted-foreground">/ 5</span>
                      </span>
                    </div>
                    <MiniBar value={v} />
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground italic">
              O detalhamento por critério passa a aparecer no próximo recálculo
              da matriz deste ciclo.
            </p>
          )}
        </div>
    </section>
  );
}

// ─────────────────────── A7 — Sustentação ───────────────────────

/** Lê a classificação já persistida em vez de re-derivar do total. */
function sustentacaoClass(
  classification: string,
): { label: string; tone: string } {
  const chip = SUSTENTACAO_CHIP[classification as SustentacaoClass];
  return chip
    ? { label: chip.label, tone: TEXT_TONE[chip.tone] }
    : { label: classification, tone: TEXT_TONE.neutral };
}

export function SustentacaoBreakdown({
  sustentacao,
}: {
  sustentacao: MatrizDecisaoRow["sustentacao"];
}) {
  if (!sustentacao) return null;
  const { label, tone } = sustentacaoClass(sustentacao.classification);
  const blocks = [
    { key: "centralizacao", label: "Centralização", value: sustentacao.centralizacao },
    { key: "responsabilidade", label: "Responsabilidade", value: sustentacao.responsabilidade },
    {
      key: "capacidade_crescimento",
      label: "Capacidade de crescimento",
      value: sustentacao.capacidade_crescimento,
    },
  ];

  return (
    <section className="space-y-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        §A7 · Sustentação (15-75)
      </h3>
      <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-4">
          <div className="flex items-baseline justify-between">
            <p className="text-xs text-muted-foreground">
              Capacidade de sustentar crescimento
            </p>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-semibold tabular-nums">
                {sustentacao.total}
              </span>
              <span className={cn("text-[10px] font-semibold uppercase", tone)}>
                {label}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2">
            {blocks.map((b) => (
              <div key={b.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-muted-foreground">{b.label}</span>
                  <span className="tabular-nums font-medium">{b.value} <span className="text-muted-foreground">/ 25</span></span>
                </div>
                <MiniBar value={b.value} max={25} />
              </div>
            ))}
          </div>
          {sustentacao.total <= 25 && (
            <Chip tone="red" className="shrink whitespace-normal">
              TRAVA — sem crescimento até organizar
            </Chip>
          )}
        </div>
    </section>
  );
}
