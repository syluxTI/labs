import { useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsteriscoBRL } from "@/components/academia/AsteriscoBRL";
import { useVanguardConfetti } from "@/lib/useVanguardConfetti";
import { ACADEMIA_CONFETTI_COLORS } from "@/lib/academia/marca";
import { proximoMarco } from "@/lib/academia/sequencia";
import { NumeroQueConta } from "@/components/academia/NumeroQueConta";

/**
 * A comemoração de cada cinco dias seguidos de acesso.
 *
 * É overlay próprio com framer, e NÃO o `Dialog` do shadcn: o Dialog anima em
 * `duration-200` linear, e uma comemoração precisa de mola. É o caminho que
 * todos os overlays de celebração deste repositório já seguem — o molde é o
 * `ActionCompletion` do planejamento.
 *
 * O ASTERISCO PELA METADE. O centro dele fica exatamente sobre a borda direita
 * do cartão (`left-full` + `-translate-x-1/2`), e o cartão é `overflow-hidden`:
 * o corte é o efeito, não um acidente de layout. Ele gira por CSS, e não pelo
 * framer, porque `transform` em CSS o Chrome entrega ao compositor — a mesma
 * razão pela qual as folhas da travessia saíram do framer.
 *
 * UMA EXCEÇÃO DECLARADA À REGRA DA CASA. O `SeloConquista` documenta que a
 * Academia não usa `repeat: Infinity`: "movimento perpétuo cansa e vira ruído".
 * A regra vale para tela que o aluno REABRE todo dia. Este pop-up aparece uma
 * vez a cada cinco dias, fica alguns segundos e sai — aqui o giro é o ponto.
 * Com `prefers-reduced-motion` ele não acontece.
 */

interface MarcoDaSequenciaProps {
  /** A sequência alcançada: 5, 10, 15... */
  marco: number;
  recorde: number;
  onFechar: () => void;
}

export function MarcoDaSequencia({ marco, recorde, onFechar }: MarcoDaSequenciaProps) {
  const semMovimento = useReducedMotion();

  useVanguardConfetti(true, {
    colors: ACADEMIA_CONFETTI_COLORS,
    duration: 3200,
    initialParticleCount: 130,
  });

  // Esc fecha. O clique fora fica no próprio overlay, abaixo.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") onFechar();
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [onFechar]);

  const entrada = (atraso: number) => ({
    initial: semMovimento ? (false as const) : { opacity: 0, y: 12 },
    animate: { opacity: 1, y: 0 },
    transition: semMovimento
      ? { duration: 0 }
      : { duration: 0.4, delay: atraso, ease: [0.16, 1, 0.3, 1] as const },
  });

  const novoRecorde = marco >= recorde;

  return (
    <AnimatePresence>
      <motion.div
        className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onFechar}
        role="dialog"
        aria-modal="true"
        aria-labelledby="marco-titulo"
      >
        <motion.div
          // `overflow-hidden` é o que corta o asterisco. `relative` porque ele
          // e o brilho são posicionados a partir daqui.
          className="relative w-full max-w-md overflow-hidden rounded-2xl bg-brl-band px-8 py-10 text-center text-brl-band-foreground shadow-2xl"
          initial={semMovimento ? false : { scale: 0.9, y: 20 }}
          animate={{ scale: 1, y: 0 }}
          transition={semMovimento ? { duration: 0 } : { type: "spring", stiffness: 180, damping: 18 }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* O asterisco: centro exatamente sobre a borda direita do cartão,
              metade para dentro, metade cortada pelo `overflow-hidden`.

              SÃO DOIS SPANS, e não um. O de fora POSICIONA (com `translate`), o
              de dentro GIRA. Num span só, o `animate-[spin]` e o
              `-translate-x-1/2` escreveriam os dois na MESMA propriedade
              `transform`, e a animação venceria — o asterisco saía ~85px do
              lugar e o corte deixava de ser na metade. Medido, não suposto. */}
          <span
            aria-hidden
            className="pointer-events-none absolute left-full top-1/2 -translate-x-1/2 -translate-y-1/2"
          >
            <span className="block h-[26rem] w-[26rem] animate-[spin_24s_linear_infinite] text-white/20 motion-reduce:animate-none">
              <AsteriscoBRL espessura={1.5} />
            </span>
          </span>
          {/* Um segundo, menor e mais apagado, saindo pelo canto oposto — dois
              cortes em cantos opostos dão profundidade sem virar enfeite. */}
          <span
            aria-hidden
            className="pointer-events-none absolute bottom-0 right-full translate-x-1/2 translate-y-1/2"
          >
            <span className="block h-56 w-56 animate-[spin_36s_linear_infinite_reverse] text-white/10 motion-reduce:animate-none">
              <AsteriscoBRL espessura={1.25} />
            </span>
          </span>

          <div className="relative">
            {/* O selo. Mesma mola do `SeloConquista` (150/15, atraso 0.15) —
                aqui em chama, porque é sequência e não conclusão. */}
            <motion.div
              className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-white/15 ring-1 ring-inset ring-white/25"
              initial={semMovimento ? false : { scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={
                semMovimento
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 150, damping: 15, delay: 0.15 }
              }
            >
              <Flame className="h-10 w-10" aria-hidden />
            </motion.div>

            <motion.p
              {...entrada(0.35)}
              className="mt-5 text-sm font-medium uppercase tracking-wider text-white/90"
            >
              {novoRecorde ? "Sua melhor sequência" : "Sequência mantida"}
            </motion.p>

            {/* Aqui a contagem cabe: é o clímax, e o pop-up aparece uma vez
                a cada cinco dias. `casas={0}` porque o padrão do componente é 1
                — ele foi feito para a nota do diagnóstico, e "5.0 dias" não é
                jeito de contar dia. */}
            <motion.h2 {...entrada(0.42)} id="marco-titulo" className="mt-1 text-4xl font-semibold">
              <NumeroQueConta valor={marco} casas={0} atraso={0.45} duracao={0.9} />{" "}
              {marco === 1 ? "dia seguido" : "dias seguidos"}
            </motion.h2>

            <motion.p {...entrada(0.52)} className="mt-3 text-base text-white/90">
              {marco === 5
                ? "Você entrou na Academia cinco dias seguidos. É assim que vira hábito."
                : `Você não falta há ${marco} dias. Continue — o próximo marco é ${proximoMarco(marco)}.`}
            </motion.p>

            <motion.div {...entrada(0.62)}>
              <Button
                onClick={onFechar}
                size="lg"
                autoFocus
                className="mt-7 h-12 bg-white px-8 text-base text-brl-primary shadow-sm hover:bg-white/90"
              >
                Continuar
              </Button>
            </motion.div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
