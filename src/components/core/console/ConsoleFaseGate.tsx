/**
 * "O que falta para liberar esta fase" — mostrado no lugar do conteúdo quando
 * o consultor abre uma fase que o ciclo ainda não alcançou.
 *
 * A ordem da metodologia é real: o Diagnóstico só faz sentido depois das
 * entrevistas extraídas e dos documentos pontuados pelo consultor. Em vez de
 * abrir um painel meio vazio (matriz sem notas, auditoria sem documentos),
 * este card diz exatamente o que está pendente e leva até lá.
 *
 * Vocabulário neutro (muted + Lock), não os tokens vermelhos de
 * `status: 'blocked'` — no CORE aqueles significam "tarefa em risco".
 */
import { Link } from "react-router-dom";
import { ArrowRight, CheckCircle2, Circle, Lock } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { usePhaseQuests, type PhaseQuest } from "@/hooks/core/usePhaseQuests";
import { computeFaseGate } from "@/lib/core/fase-gate";
import {
  questConsoleTarget,
  type ConsoleNavTarget,
} from "@/lib/core/proximo-passo";
import { FASE_LABELS, type Fase } from "@/lib/core-methodology";

export function ConsoleFaseGate({
  engagementId,
  targetFase,
  currentFase,
  onSelectFase,
  onNavigate,
}: {
  engagementId: string;
  targetFase: Fase;
  currentFase: Fase | null;
  onSelectFase: (f: Fase) => void;
  /**
   * Navegação in-place do console: quest com superfície embutida abre ali
   * mesmo (fase + aba) em vez de ir para o portal do cliente.
   */
  onNavigate?: (target: ConsoleNavTarget) => void;
}) {
  const { quests, isLoading } = usePhaseQuests(engagementId);

  if (isLoading) return <Skeleton className="h-40 w-full" />;

  const gate = computeFaseGate(targetFase, currentFase, quests);
  const { blockingFase } = gate;

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-lg border border-dashed border-border bg-muted/30 p-4">
        <Lock className="h-4 w-4 mt-0.5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 space-y-1">
          <p className="text-sm font-medium">Fase ainda não liberada</p>
          <p className="text-sm text-muted-foreground">
            {blockingFase
              ? `Conclua a fase ${FASE_LABELS[blockingFase]} para liberar o ${FASE_LABELS[targetFase]}.`
              : `O ciclo ainda não alcançou a fase ${FASE_LABELS[targetFase]}.`}
          </p>
        </div>
      </div>

      {gate.blocks.map((block) => (
        <div key={block.fase} className="space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Falta na {FASE_LABELS[block.fase]}
          </p>
          <ul className="space-y-1">
            {block.quests.map((q) => (
              <QuestRow
                key={q.id}
                quest={q}
                fase={block.fase}
                engagementId={engagementId}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </div>
      ))}

      {gate.informational.length > 0 ? (
        <div className="space-y-2 border-t border-border pt-4">
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Acompanhamento (não trava o avanço)
          </p>
          <ul className="space-y-1">
            {gate.informational.map((q) => (
              <QuestRow
                key={q.id}
                quest={q}
                fase={blockingFase ?? targetFase}
                engagementId={engagementId}
                onNavigate={onNavigate}
              />
            ))}
          </ul>
        </div>
      ) : null}

      {blockingFase ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => onSelectFase(blockingFase)}
        >
          Abrir {FASE_LABELS[blockingFase]}
        </Button>
      ) : null}
    </div>
  );
}

function QuestRow({
  quest,
  fase,
  engagementId,
  onNavigate,
}: {
  quest: PhaseQuest;
  fase: Fase;
  engagementId: string;
  onNavigate?: (target: ConsoleNavTarget) => void;
}) {
  const conteudo = (
    <>
      {quest.done ? (
        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
      ) : (
        <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />
      )}
      <span className="min-w-0 flex-1 truncate">{quest.label}</span>
      {quest.progress ? (
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {quest.progress.done}/{quest.progress.total}
        </span>
      ) : null}
      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary" />
    </>
  );
  const rowClass =
    "group flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm transition-colors hover:bg-muted/60";

  // Quest com superfície no console abre ali mesmo; as demais (ex.: termo)
  // continuam indo para o portal do cliente.
  const target = onNavigate ? questConsoleTarget(fase, quest.id) : null;
  if (target && onNavigate) {
    return (
      <li>
        <button
          type="button"
          onClick={() => onNavigate(target)}
          className={`w-full text-left ${rowClass}`}
        >
          {conteudo}
        </button>
      </li>
    );
  }

  return (
    <li>
      <Link
        to={`/core/engagements/${engagementId}${quest.route}`}
        className={rowClass}
      >
        {conteudo}
      </Link>
    </li>
  );
}
