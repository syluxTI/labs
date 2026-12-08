import { Link } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  Circle,
  Hourglass,
  PartyPopper,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { FASE_LABELS, type Fase } from "@/lib/core-methodology";
import { usePhaseQuests, type PhaseQuest } from "@/hooks/core/usePhaseQuests";
import {
  FASE_ICONS,
  FASE_RESUMO,
  TOTAL_FASES,
  faseHref,
  faseNumero,
} from "@/lib/core/journey";
import { cn } from "@/lib/utils";

/**
 * Etapas que dependem do time BRL (validação, relatórios, entrevistas
 * conduzidas pelo CS). O cliente vê o andamento, mas não há o que clicar:
 * as rotas delas levam às ferramentas do consultor.
 */
const TEAM_QUESTS = new Set([
  "entrevista_lideres",
  "documentos_validados",
  "diagnostico_estrutural",
  "mapa_decisao",
  "plano_16_semanas",
  "execucao_concluida",
  "relatorio_final",
]);

/**
 * Rótulos na voz do cliente ("sua entrevista", não "entrevista do dono").
 * O que não estiver aqui usa o rótulo canônico de `FASE_QUESTS`.
 */
const CLIENT_LABEL: Record<string, string> = {
  entrevista: "Sua entrevista",
  lideres: "Cadastrar líderes",
  entrevista_lideres: "Entrevistas com os líderes",
  documentos: "Enviar documentos",
};

const questLabel = (q: PhaseQuest) => CLIENT_LABEL[q.id] ?? q.label;

interface NextStepCardProps {
  engagementId: string;
  currentFase: Fase | null;
  /** Staff pode abrir qualquer etapa (inclusive as ferramentas do time). */
  isStaff: boolean;
  /**
   * Fases que este usuário opera. Fora delas o card mostra só o cabeçalho
   * da fase — em que ponto o ciclo está, sem checklist nem ação (caso do
   * cliente, em qualquer fase, e do líder antes da Execução).
   */
  navigableFases?: readonly Fase[];
}

/**
 * "Seu próximo passo" — o checklist da fase atual e UM botão com a próxima
 * ação. Responde à pergunta que o cliente tem ao entrar: "o que eu faço
 * agora?". Quando a bola está com o time BRL, diz isso com todas as letras.
 */
export function NextStepCard({
  engagementId,
  currentFase,
  isStaff,
  navigableFases,
}: NextStepCardProps) {
  const { quests, isLoading } = usePhaseQuests(engagementId);

  if (!currentFase) {
    return (
      <section className="rounded-xl border border-dashed border-border bg-card p-6 text-sm text-muted-foreground">
        O ciclo ainda não foi iniciado. Assim que o time BRL abrir a jornada,
        seus próximos passos aparecem aqui.
      </section>
    );
  }

  const Icon = FASE_ICONS[currentFase];
  const faseQuests = quests[currentFase] ?? [];
  const canNavigate = navigableFases
    ? navigableFases.includes(currentFase)
    : true;

  const cabecalho = (
    <div
      className={cn(
        "flex items-start gap-4 p-5 md:p-6",
        canNavigate && "border-b border-border",
      )}
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Seu próximo passo · Fase {faseNumero(currentFase)} de {TOTAL_FASES}
        </p>
        <h2 className="mt-1 text-lg font-semibold leading-snug">
          {FASE_LABELS[currentFase]}
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
          {FASE_RESUMO[currentFase]}
        </p>
      </div>
    </div>
  );

  // Fase que este usuário não opera: o checklist é do dono e do time BRL e
  // não há nada para ele clicar — o card só diz onde o ciclo está.
  if (!canNavigate) {
    return (
      <section className="h-full rounded-xl border border-border bg-card">
        {cabecalho}
      </section>
    );
  }

  const isClientQuest = (q: PhaseQuest) => !TEAM_QUESTS.has(q.id);
  const canOpenQuest = (q: PhaseQuest) => isStaff || isClientQuest(q);

  const gating = faseQuests.filter((q) => !q.displayOnly);
  const doneCount = gating.filter((q) => q.done).length;
  const allDone = gating.length > 0 && doneCount === gating.length;
  const nextQuest = faseQuests.find(
    (q) => !q.done && !q.displayOnly && canOpenQuest(q),
  );
  const waitingOnTeam =
    !allDone && !nextQuest && faseQuests.some((q) => !q.done);

  return (
    <section className="flex h-full flex-col rounded-xl border border-border bg-card">
      {cabecalho}

      <div className="flex-1 p-3 md:p-4">
        {isLoading ? (
          <div className="space-y-2 p-2">
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-2/3" />
          </div>
        ) : faseQuests.length === 0 ? null : (
          <ul className="space-y-0.5">
            {faseQuests.map((q) => {
              const isNext = nextQuest?.id === q.id;
              const openable = !q.done && canOpenQuest(q);
              const row = (
                <>
                  {q.done ? (
                    <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-emerald-400" />
                  ) : isNext ? (
                    <span className="relative flex h-[18px] w-[18px] shrink-0 items-center justify-center">
                      <span className="absolute inset-0 rounded-full border-2 border-primary" />
                      <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                    </span>
                  ) : (
                    <Circle className="h-[18px] w-[18px] shrink-0 text-muted-foreground/40" />
                  )}
                  <span
                    className={cn(
                      "flex-1 text-sm",
                      q.done && "text-muted-foreground line-through decoration-muted-foreground/40",
                      isNext && "font-medium text-foreground",
                    )}
                  >
                    {questLabel(q)}
                  </span>
                  {q.progress ? (
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {q.progress.done}/{q.progress.total}
                    </span>
                  ) : null}
                  {!q.done && !isClientQuest(q) ? (
                    <span className="rounded-md border border-border bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      Time BRL
                    </span>
                  ) : null}
                  {openable ? (
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary" />
                  ) : null}
                </>
              );
              const rowClass = cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2.5",
                isNext && "bg-primary/[0.06]",
              );
              return (
                <li key={q.id}>
                  {openable ? (
                    <Link
                      to={`/core/engagements/${engagementId}${q.route}`}
                      className={cn(rowClass, "transition-colors hover:bg-muted/60")}
                    >
                      {row}
                    </Link>
                  ) : (
                    <div className={rowClass}>{row}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4 md:px-6">
        {allDone ? (
          <p className="flex items-center gap-2 text-sm text-emerald-400">
            <PartyPopper className="h-4 w-4" />
            Tudo pronto nesta fase — a próxima é liberada automaticamente.
          </p>
        ) : waitingOnTeam ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Hourglass className="h-4 w-4 shrink-0 text-primary" />
            Agora é com o time BRL. Você será avisado quando houver algo novo.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {gating.length > 0
              ? `${doneCount} de ${gating.length} etapas concluídas`
              : null}
          </p>
        )}

        {nextQuest ? (
          <Button asChild>
            <Link to={`/core/engagements/${engagementId}${nextQuest.route}`}>
              Continuar: {questLabel(nextQuest)}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        ) : (
          <Button asChild variant="outline">
            <Link to={faseHref(engagementId, currentFase)}>
              Abrir {FASE_LABELS[currentFase]}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}
