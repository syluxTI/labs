import { motion, useReducedMotion } from "framer-motion";
import { ReactNode } from "react";

interface PageTransitionProps {
  children: ReactNode;
  /**
   * Classes do wrapper. Existe porque este componente insere um `div` no meio
   * da árvore: numa tela com cadeia de altura (`h-full` → `flex-1` → coluna que
   * rola sozinha, como a trilha da Academia), um wrapper sem `h-full` corta a
   * corrente e o layout de duas colunas desaba.
   */
  className?: string;
}

/**
 * Saída mais rápida que a entrada.
 *
 * Com `AnimatePresence mode="wait"` os dois tempos se somam antes de a próxima
 * tela aparecer. Iguais, a navegação fica arrastada num app de barra lateral,
 * onde se troca de seção o tempo todo. Sair rápido e entrar com calma dá
 * sensação de resposta imediata sem perder a suavidade.
 *
 * O tempo vive dentro de cada variante — `transition` no elemento valeria para
 * todos os estados de uma vez.
 */
const pageVariants = {
  initial: { opacity: 0, y: 12 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { type: "tween" as const, ease: "easeOut" as const, duration: 0.22 },
  },
  exit: {
    opacity: 0,
    y: -8,
    transition: { type: "tween" as const, ease: "easeIn" as const, duration: 0.12 },
  },
};

export function PageTransition({ children, className }: PageTransitionProps) {
  const semMovimento = useReducedMotion();

  // Sem movimento o wrapper continua existindo — a cadeia de altura depende
  // dele —, mas não anima nada: nem deslocamento, nem fade.
  if (semMovimento) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial="initial"
      animate="animate"
      exit="exit"
      variants={pageVariants}
    >
      {children}
    </motion.div>
  );
}
