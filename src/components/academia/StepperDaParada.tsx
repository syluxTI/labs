import { Fragment } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

const SUAVE = [0.16, 1, 0.3, 1] as [number, number, number, number];

export interface PassoDaParada {
  id: string;
  feito: boolean;
}

interface StepperDaParadaProps {
  passos: PassoDaParada[];
  atualId: string;
  minutagem?: string | null;
  className?: string;
}

export function StepperDaParada({ passos, atualId, minutagem, className }: StepperDaParadaProps) {
  const semMovimento = !!useReducedMotion();
  const indiceAtual = Math.max(0, passos.findIndex((p) => p.id === atualId));
  const feitos = passos.filter((p) => p.feito).length;

  return (
    <section
      aria-label={`Perguntas desta parada: ${indiceAtual + 1} de ${passos.length}`}
      className={cn("academia-vidro rounded-xl px-4 py-3 sm:px-5", className)}
    >
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          {minutagem ? `Parada aos ${minutagem}` : "Perguntas desta parada"}
        </span>
        <span className="text-xs tabular-nums text-muted-foreground">
          <span className="font-semibold text-foreground">{indiceAtual + 1}</span> de {passos.length}
          {feitos > 0 && <span className="text-brl-primary"> · {feitos} {feitos === 1 ? "respondida" : "respondidas"}</span>}
        </span>
      </div>

      <ol className="flex items-center">
        {passos.map((passo, i) => {
          const atual = passo.id === atualId;
          const estado: EstadoDoPasso = passo.feito ? "feito" : atual ? "atual" : "pendente";
          return (
            <Fragment key={passo.id}>
              {i > 0 && <Conector preenchido={passos[i - 1].feito} semMovimento={semMovimento} />}
              <li className="relative flex shrink-0 items-center justify-center">
                <No numero={i + 1} estado={estado} semMovimento={semMovimento} />
              </li>
            </Fragment>
          );
        })}
      </ol>
    </section>
  );
}

type EstadoDoPasso = "feito" | "atual" | "pendente";

function No({ numero, estado, semMovimento }: { numero: number; estado: EstadoDoPasso; semMovimento: boolean }) {
  const feito = estado === "feito";
  const atual = estado === "atual";
  return (
    <motion.span
      aria-current={atual ? "step" : undefined}
      className={cn(
        "relative flex h-9 w-9 items-center justify-center rounded-full text-sm font-semibold tabular-nums transition-colors",
        feito && "bg-brl-primary text-white shadow-[0_6px_16px_-8px_hsl(var(--brl-primary)/0.8)]",
        atual && "border-2 border-brl-primary bg-background text-brl-primary",
        !feito && !atual && "border border-border bg-background text-muted-foreground",
      )}
      initial={false}
      animate={{ scale: atual ? 1.08 : 1 }}
      transition={{ duration: 0.5, ease: SUAVE }}
    >
      {atual && !semMovimento && (
        <motion.span
          aria-hidden
          className="pointer-events-none absolute -inset-1.5 rounded-full border-2 border-brl-primary/60"
          animate={{ scale: [1, 1.45], opacity: [0.7, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      {feito ? (
        <motion.svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth={3}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
          initial={semMovimento ? false : { scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.45, ease: SUAVE }}
        >
          <motion.path
            d="M5 12.5l4.2 4.2L19 7"
            initial={semMovimento ? false : { pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.5, delay: 0.1, ease: SUAVE }}
          />
        </motion.svg>
      ) : (
        numero
      )}
      <span className="sr-only">
        {feito ? `Pergunta ${numero}, respondida` : atual ? `Pergunta ${numero}, atual` : `Pergunta ${numero}`}
      </span>
    </motion.span>
  );
}

function Conector({ preenchido, semMovimento }: { preenchido: boolean; semMovimento: boolean }) {
  return (
    <span aria-hidden className="relative mx-2 h-1 min-w-6 flex-1 overflow-hidden rounded-full bg-border">
      <motion.span
        className="absolute inset-0 origin-left rounded-full bg-brl-primary"
        initial={false}
        animate={{ scaleX: preenchido ? 1 : 0 }}
        transition={semMovimento ? { duration: 0 } : { duration: 0.6, ease: SUAVE }}
      />
    </span>
  );
}
