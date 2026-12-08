/**
 * §A6 Viabilidade and §A7 Sustentação — the two headline score cards.
 *
 * Both read from the computed matriz. Viabilidade's five-criteria breakdown
 * only exists on cycles computed after the components started being
 * persisted, so `pills === null` renders placeholders instead of collapsing
 * the card.
 */

import { Chip, DenseCard, Meter, MicroLabel } from "@/components/core/ui/dense";
import { TEXT_TONE } from "@/lib/core/dense-tones";
import { cn } from "@/lib/utils";
import type { PriorizacaoViewModel } from "@/lib/core/priorizacao-view";

type Viabilidade = NonNullable<PriorizacaoViewModel["viabilidade"]>;
type Sustentacao = NonNullable<PriorizacaoViewModel["sustentacao"]>;

function Headline({
  total,
  min,
  max,
  tone,
  chipLabel,
  caption,
  isMock,
}: {
  total: number;
  min: number;
  max: number;
  tone: Viabilidade["headline"]["tone"];
  chipLabel: string;
  caption: string;
  isMock: boolean;
}) {
  return (
    <div className="mb-5 flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p
          className={cn(
            "text-5xl font-bold leading-none tracking-tight tabular-nums",
            TEXT_TONE[tone],
            isMock && "select-none",
          )}
          title={isMock ? "Valor de exemplo" : undefined}
        >
          {total}
          <span className="ml-1.5 text-lg font-medium text-muted-foreground/60">
            /{max}
          </span>
        </p>
        <p className="mt-2 text-[13px] text-muted-foreground">{caption}</p>
        <span className="sr-only">
          Faixa de {min} a {max}
        </span>
      </div>
      <Chip tone={tone}>{chipLabel}</Chip>
    </div>
  );
}

export function ViabilidadeCard({ data }: { data: Viabilidade }) {
  const isMock = data.source === "mock";
  const { headline, pills } = data;

  return (
    <DenseCard>
      <MicroLabel tone="yellow" className="mb-3">§A6 — Viabilidade ({headline.min}–{headline.max})</MicroLabel>
      <Headline
        total={headline.total}
        min={headline.min}
        max={headline.max}
        tone={headline.tone}
        chipLabel={headline.chipLabel}
        caption={headline.caption}
        isMock={isMock}
      />

      <div
        className={cn(
          "grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5",
          !pills && "opacity-50",
        )}
      >
        {(pills ?? PLACEHOLDER_PILLS).map((p) => (
          <div
            key={p.key}
            className="rounded-lg border border-border bg-muted px-2 py-3.5 text-center"
          >
            <p className="text-[11px] font-medium leading-tight text-muted-foreground">
              {p.label}
            </p>
            <p
              className={cn(
                "mt-1 text-3xl font-bold tabular-nums text-primary",
                isMock && "select-none",
              )}
              title={isMock ? "Valor de exemplo" : undefined}
            >
              {p.value ?? "—"}
            </p>
          </div>
        ))}
      </div>

      {!pills ? (
        <p className="mt-3 text-xs italic text-muted-foreground/80">
          O detalhamento por critério passa a aparecer no próximo recálculo
          da matriz deste ciclo.
        </p>
      ) : null}
    </DenseCard>
  );
}

/** Shown when the row predates the §A6 breakdown being persisted. */
const PLACEHOLDER_PILLS = [
  { key: "clareza", label: "Clareza", value: null },
  { key: "acesso", label: "Acesso", value: null },
  { key: "decisao", label: "Decisão", value: null },
  { key: "execucao", label: "Execução", value: null },
  { key: "aderencia", label: "Aderência", value: null },
] as const;

export function SustentacaoCard({ data }: { data: Sustentacao }) {
  const isMock = data.source === "mock";
  const { headline, bars } = data;

  return (
    <DenseCard>
      <MicroLabel tone="yellow" className="mb-3">§A7 — Sustentação ({headline.min}–{headline.max})</MicroLabel>
      <Headline
        total={headline.total}
        min={headline.min}
        max={headline.max}
        tone={headline.tone}
        chipLabel={headline.chipLabel}
        caption={headline.caption}
        isMock={isMock}
      />

      <div className="grid grid-cols-1 gap-4 pt-1 sm:grid-cols-3">
        {bars.map((b) => (
          <div key={b.key}>
            <MicroLabel className="mb-2">{b.label}</MicroLabel>
            <Meter
              value={b.value}
              max={b.max}
              tone={b.tone}
              label={`${b.label}: ${b.value} de ${b.max}`}
              className="mb-1"
            />
            <p
              className={cn(
                "text-sm font-semibold tabular-nums text-foreground",
                isMock && "select-none",
              )}
            >
              {b.value}/{b.max}
            </p>
          </div>
        ))}
      </div>
    </DenseCard>
  );
}
