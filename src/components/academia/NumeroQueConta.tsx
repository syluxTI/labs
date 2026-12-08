import { useEffect, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";

/**
 * Um número que conta de zero até o valor.
 *
 * O `AnimatedNumber` de `src/components/ui/animations.tsx` **não conta** — ele
 * só faz fade no valor final, apesar do nome. Este conta de verdade, com
 * `animate()` do framer sobre um valor numérico.
 *
 * Vale para a nota do diagnóstico porque a contagem é o que dá peso ao
 * resultado: o número subindo é o aluno vendo o esforço virar medida. Num campo
 * qualquer da interface seria enfeite; aqui é o clímax da etapa.
 */
export function NumeroQueConta({
  valor,
  casas = 1,
  duracao = 1.1,
  atraso = 0.2,
  sufixo = "",
  className,
}: {
  valor: number;
  /** Casas decimais. A nota do diagnóstico usa 1. */
  casas?: number;
  duracao?: number;
  atraso?: number;
  sufixo?: string;
  className?: string;
}) {
  const semMovimento = useReducedMotion();
  const [atual, setAtual] = useState(semMovimento ? valor : 0);

  useEffect(() => {
    // Sem movimento, o número já nasce no valor final — nada de contagem, mas
    // a informação continua inteira.
    if (semMovimento) {
      setAtual(valor);
      return;
    }

    const controls = animate(0, valor, {
      duration: duracao,
      delay: atraso,
      // Desacelera no fim: a contagem "chega" no número em vez de parar seca.
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => setAtual(v),
    });
    return () => controls.stop();
  }, [valor, duracao, atraso, semMovimento]);

  return (
    // `tabular-nums` é o que impede o número de tremer enquanto conta: sem ele,
    // cada dígito tem largura própria e o texto inteiro dança.
    <span className={className} style={{ fontVariantNumeric: "tabular-nums" }}>
      {atual.toFixed(casas)}
      {sufixo}
    </span>
  );
}
