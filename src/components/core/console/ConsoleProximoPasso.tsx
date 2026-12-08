/**
 * Banner "Próximo passo" — sempre visível no topo do console de cada
 * engagement, entre os chips de fase e o painel. Diz a próxima ação humana
 * que faz o ciclo avançar e leva até ela ALI MESMO (troca fase/aba do
 * console via `onNavigate`); ferramentas sem superfície embutida (atas)
 * navegam por link. Fase em dia mostra a variante verde.
 */
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Compass } from "lucide-react";

import { Button } from "@/components/ui/button";
import { CardAjuda } from "@/components/core/CardAjuda";
import { Chip } from "@/components/core/ui/dense";
import { FASE_LABELS, type Fase } from "@/lib/core-methodology";
import type {
  ConsoleNavTarget,
  ProximoPasso,
} from "@/lib/core/proximo-passo";

export function ConsoleProximoPasso({
  passo,
  fase,
  onNavigate,
}: {
  passo: ProximoPasso | null;
  fase: Fase | null;
  onNavigate: (target: ConsoleNavTarget) => void;
}) {
  if (!fase) return null;

  if (!passo) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-sm">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        <span className="min-w-0 text-muted-foreground">
          <strong className="font-semibold text-foreground">Fase em dia</strong>
          : nada pendente em {FASE_LABELS[fase]}. O avanço é automático quando
          o gate da fase é assinado.
        </span>
      </div>
    );
  }

  const cta = passo.target ? (
    <Button size="sm" onClick={() => onNavigate(passo.target!)}>
      Abrir
      <ArrowRight className="ml-1 h-4 w-4" />
    </Button>
  ) : passo.href ? (
    <Button size="sm" asChild>
      <Link to={passo.href}>
        Abrir
        <ArrowRight className="ml-1 h-4 w-4" />
      </Link>
    </Button>
  ) : null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary/[0.06] px-4 py-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Compass className="h-4 w-4" />
        </span>
        <div className="min-w-0 space-y-0.5 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
              Próximo passo · {FASE_LABELS[passo.target?.fase ?? fase]}
            </span>
            <CardAjuda id="proximo_passo" />
            {!passo.bloqueia ? (
              <Chip tone="neutral">Não bloqueia o avanço</Chip>
            ) : null}
          </div>
          <p className="font-medium">{passo.label}</p>
          {passo.detalhe ? (
            <p className="text-xs text-muted-foreground">{passo.detalhe}</p>
          ) : null}
        </div>
      </div>
      {cta}
    </div>
  );
}
