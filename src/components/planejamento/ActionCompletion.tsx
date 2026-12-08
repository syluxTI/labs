import { motion, AnimatePresence } from "framer-motion";
import { Trophy, Sparkles, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useVanguardConfetti } from "@/lib/useVanguardConfetti";

interface ActionCompletionProps {
  /** Whether the celebration is visible. */
  open: boolean;
  /** Called when the user clicks "Continuar" or after the auto-dismiss timer. */
  onDismiss: () => void;
  /** The name/description of the completed action ("kpiName"). */
  actionName: string;
  /** KR/phase number the action belongs to (1-indexed). */
  krNumber: number;
}

/**
 * Full-screen celebration overlay shown when the client submits evidence for
 * an action in the Planejamento page. Matches the visual language of
 * PillarCompletion (bordeaux Vanguard palette + canvas-confetti) but scoped
 * to a single action rather than a whole pillar.
 *
 * Auto-dismisses after 5 seconds so it doesn't block the user; a "Continuar"
 * button also dismisses it immediately.
 */
export function ActionCompletion({ open, onDismiss, actionName, krNumber }: ActionCompletionProps) {
  useVanguardConfetti(open, {
    duration: 3500,
    initialParticleCount: 90,
    initialScalar: 1.1,
    sideBurstMaxParticles: 40,
    startVelocity: 28,
    spread: 340,
    intervalMs: 260,
    autoDismissMs: 5000,
    onAutoDismiss: onDismiss,
  });

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-sm p-4"
          role="dialog"
          aria-live="polite"
        >
          <motion.div
            initial={{ scale: 0.9, y: 20 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.9, y: 20 }}
            transition={{ type: "spring", stiffness: 180, damping: 18 }}
            className="relative flex flex-col items-center text-center max-w-md px-8 py-10 rounded-2xl bg-card border border-border shadow-2xl"
          >
            {/* Trophy badge */}
            <motion.div
              initial={{ scale: 0, rotate: -180 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: "spring", stiffness: 150, delay: 0.15, damping: 15 }}
              className="relative mb-6"
            >
              <div className="absolute inset-0 rounded-full bg-[#93000E]/30 blur-2xl scale-150" />
              <div className="relative w-24 h-24 rounded-full flex items-center justify-center shadow-xl bg-gradient-to-br from-[#93000E] to-[#b8001a]">
                <Trophy className="w-12 h-12 text-white drop-shadow-lg" />
              </div>
              <motion.div
                animate={{ y: [-4, 4, -4], rotate: [0, 10, 0] }}
                transition={{ repeat: Infinity, duration: 2 }}
                className="absolute -top-2 -right-2"
              >
                <Sparkles className="w-6 h-6 text-[#b8001a]" />
              </motion.div>
              <motion.div
                animate={{ y: [4, -4, 4], rotate: [0, -10, 0] }}
                transition={{ repeat: Infinity, duration: 2.5 }}
                className="absolute -bottom-2 -left-2"
              >
                <Sparkles className="w-5 h-5 text-[#93000E]" />
              </motion.div>
            </motion.div>

            {/* Title */}
            <motion.h2
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35 }}
              className="text-2xl md:text-3xl font-bold mb-2 text-[#93000E]"
            >
              Ação Concluída!
            </motion.h2>

            {/* KR label */}
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.45 }}
              className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-3"
            >
              KR {krNumber}
            </motion.p>

            {/* Action name */}
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.55 }}
              className="text-sm text-foreground/90 mb-6 max-w-sm leading-relaxed"
            >
              {actionName}
            </motion.p>

            {/* Continue button */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.7 }}
            >
              <Button
                onClick={onDismiss}
                className="gap-2 px-6 py-5 shadow-lg bg-[#93000E] hover:bg-[#7a000b] text-white"
              >
                Continuar
                <ArrowRight className="w-4 h-4" />
              </Button>
            </motion.div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
