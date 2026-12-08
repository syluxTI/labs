import { Check } from "lucide-react";
import { FASES_ORDEM, FASE_LABELS, type Fase } from "@/lib/core-methodology";
import type { PhaseState } from "@/hooks/core/useCoreJourneyProgress";
import { TOTAL_FASES, faseNumero } from "@/lib/core/journey";
import { cn } from "@/lib/utils";

interface JourneyStepperProps {
  phaseStates: Record<Fase, PhaseState>;
}

/**
 * As 6 fases do ciclo numa trilha horizontal: concluídas com check, a atual
 * destacada ("você está aqui"), as futuras apagadas com cadeado. É a
 * resposta visual para "onde estou e o que vem depois".
 *
 * A trilha é LEITURA — nenhum passo redireciona. Ela vive no cartão de
 * abertura do Mapa do CORE, a tela do cliente: ali as outras fases são
 * conduzidas pelo time BRL e estão fora do alcance dele
 * (`escopo-do-cliente.ts`), então o clique levaria a uma rota recusada. O
 * desenho já responde à pergunta toda — onde estou, o que falta.
 */
export function JourneyStepper({ phaseStates }: JourneyStepperProps) {
  const currentFase =
    FASES_ORDEM.find((f) => phaseStates[f] === "active") ?? null;
  const nextFase = currentFase
    ? (FASES_ORDEM[FASES_ORDEM.indexOf(currentFase) + 1] ?? null)
    : null;

  return (
    <>
      {/* Mobile: 6 fases não cabem lado a lado — vira barra segmentada com a
          fase atual por extenso (a trilha completa fica na sidebar). */}
      <div className="space-y-2.5 sm:hidden">
        <div className="flex gap-1" aria-hidden>
          {FASES_ORDEM.map((fase) => (
            <span
              key={fase}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                phaseStates[fase] === "completed" && "bg-primary",
                phaseStates[fase] === "active" && "bg-primary/45",
                phaseStates[fase] === "locked" && "bg-secondary",
              )}
            />
          ))}
        </div>
        {currentFase ? (
          <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs">
            <span className="text-muted-foreground">
              Fase {faseNumero(currentFase)} de {TOTAL_FASES} ·{" "}
              <span className="font-semibold text-primary">
                {FASE_LABELS[currentFase]}
              </span>
            </span>
            {nextFase ? (
              <span className="text-muted-foreground/70">
                Depois: {FASE_LABELS[nextFase]}
              </span>
            ) : null}
          </p>
        ) : null}
      </div>

      <nav aria-label="Jornada do ciclo CORE" className="hidden sm:block">
        <ol className="flex">
          {FASES_ORDEM.map((fase, idx) => {
            const state = phaseStates[fase];
            const reached = state !== "locked";
            const prevReached = idx > 0 && reached;

            const step = (
              <>
                {/* Conector com a fase anterior — preenchido quando esta já foi alcançada. */}
                {idx > 0 ? (
                  <span
                    aria-hidden
                    className={cn(
                      "absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2 rounded-full",
                      prevReached ? "bg-primary/60" : "bg-border",
                    )}
                  />
                ) : null}
                <span
                  className={cn(
                    "relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold tabular-nums transition-all",
                    state === "completed" &&
                      "bg-card text-primary ring-1 ring-primary/60",
                    state === "active" &&
                      "bg-primary text-primary-foreground shadow-[0_0_0_6px_hsl(var(--primary)/0.15)]",
                    state === "locked" &&
                      "border border-border bg-card text-muted-foreground/60",
                  )}
                >
                  {state === "completed" ? (
                    <Check className="h-4 w-4" strokeWidth={3} />
                  ) : (
                    idx + 1
                  )}
                </span>
                <span
                  className={cn(
                    "mt-2 block px-1 text-center text-xs leading-tight transition-colors",
                    state === "active" && "font-semibold text-foreground",
                    state === "completed" && "text-foreground/80",
                    state === "locked" && "text-muted-foreground/60",
                  )}
                >
                  {FASE_LABELS[fase]}
                </span>
                {state === "active" ? (
                  <span className="mt-1 block text-center text-[10px] font-semibold uppercase tracking-wider text-primary">
                    Você está aqui
                  </span>
                ) : null}
              </>
            );

            return (
              <li key={fase} className="relative flex-1">
                <div
                  className="relative flex flex-col items-center rounded-lg pt-0"
                  aria-current={state === "active" ? "step" : undefined}
                  title={
                    reached
                      ? undefined
                      : "Liberada quando a fase anterior for concluída"
                  }
                >
                  {step}
                </div>
              </li>
            );
          })}
        </ol>
      </nav>
    </>
  );
}
