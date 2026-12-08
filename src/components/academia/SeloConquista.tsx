import { motion, useReducedMotion } from "framer-motion";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * O selo de conquista da Academia.
 *
 * O dialeto vem do `PillarCompletion` do Vanguard — disco girando de `scale 0,
 * rotate -180` até o repouso, com spring 150/15 e um halo desfocado atrás.
 * Reusar a gramática em vez de inventar outra é o que faz "conquista" parecer a
 * mesma coisa em toda a plataforma.
 *
 * Duas diferenças deliberadas em relação ao original:
 *
 * - **Cor por token, não hex.** O do Vanguard tem `#93000E` escrito à mão, o
 *   que o prende àquele produto. Aqui sai de `--brl-primary`, então serve
 *   qualquer tema.
 * - **Nada infinito.** O original tem estrelinhas em `repeat: Infinity`. Numa
 *   tela que o aluno reabre para baixar o certificado, movimento perpétuo cansa
 *   e vira ruído. O selo entra, assenta e para.
 */
export function SeloConquista({
  icone: Icone,
  tamanho = "medio",
  className,
}: {
  icone: LucideIcon;
  /** `grande` para fim de programa; `medio` para marcos do caminho. */
  tamanho?: "medio" | "grande";
  className?: string;
}) {
  const semMovimento = useReducedMotion();
  const grande = tamanho === "grande";

  const disco = (
    <>
      {/* Halo: fica atrás e transborda, por isso não pode ter overflow-hidden. */}
      <div
        aria-hidden
        className={cn(
          "absolute inset-0 scale-150 rounded-full bg-brl-primary/30 blur-2xl",
          semMovimento && "opacity-70",
        )}
      />
      <div
        className={cn(
          "relative flex items-center justify-center rounded-full bg-brl-primary shadow-2xl",
          grande ? "h-24 w-24" : "h-16 w-16",
        )}
      >
        <Icone
          className={cn("text-white drop-shadow", grande ? "h-12 w-12" : "h-8 w-8")}
          strokeWidth={1.75}
        />
      </div>
    </>
  );

  if (semMovimento) {
    return <div className={cn("relative", className)}>{disco}</div>;
  }

  return (
    <motion.div
      initial={{ scale: 0, rotate: -180 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 150, damping: 15, delay: 0.15 }}
      className={cn("relative", className)}
    >
      {disco}
    </motion.div>
  );
}
