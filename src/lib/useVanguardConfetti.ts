import { useEffect } from "react";
import confetti from "canvas-confetti";

/**
 * Lê a preferência do sistema no instante do disparo.
 *
 * Direto do `matchMedia`, e não pelo `useReducedMotion` do framer-motion: aquele
 * guarda o estado no módulo, inicializado uma vez, o que o torna imune a mudança
 * depois — inclusive em teste. Aqui o confete é um disparo único, então
 * consultar na hora é mais simples e mais honesto do que manter assinatura.
 */
function pediuMenosMovimento(): boolean {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export const VANGUARD_CONFETTI_COLORS = ["#93000E", "#b8001a", "#686868", "#888888"];

export interface UseVanguardConfettiOptions {
  /** Total animation length in ms. Default 4000. */
  duration?: number;
  /** Confetti colors. Default Vanguard bordeaux + greys. */
  colors?: string[];
  /** Initial center burst particle count. Default 100. */
  initialParticleCount?: number;
  /** Initial center burst scalar. Default 1.2. */
  initialScalar?: number;
  /** Initial burst origin. Default `{ x: 0.5, y: 0.5 }`. */
  initialOrigin?: { x?: number; y?: number };
  /** Side-burst max particle count (multiplied by remaining time ratio). Default 50. */
  sideBurstMaxParticles?: number;
  /** Side-burst start velocity. Default 30. */
  startVelocity?: number;
  /** Side-burst spread. Default 360. */
  spread?: number;
  /** Side-burst tick budget. Default 60. */
  ticks?: number;
  /** Side-burst interval in ms. Default 250. */
  intervalMs?: number;
  /** If set, calls this after `autoDismissMs` ms. */
  autoDismissMs?: number;
  onAutoDismiss?: () => void;
}

/**
 * Vanguard celebration confetti: center burst + repeating side bursts.
 * Pattern shared by PillarCompletion, ActionCompletion, MiniQuizPillarComplete,
 * and BRL Match's CompanyProfileDialog.
 *
 * A guarda de `prefers-reduced-motion` vive AQUI, e não em cada chamador.
 *
 * Antes ela era responsabilidade de quem chamava, e o resultado previsível:
 * dois lugares lembraram (as telas da Academia) e dois esqueceram
 * (`PillarCompletion`, `ThematicBlockMilestone`) — justamente os que disparam
 * confete em tela cheia. Regra de acessibilidade que depende de alguém lembrar
 * é regra que vai ser esquecida; dentro do hook, ela vale para todo mundo,
 * inclusive para quem vier depois.
 *
 * O `onAutoDismiss` continua sendo chamado mesmo sem confete: ele costuma
 * fechar um overlay ou limpar um estado, e engolir isso deixaria a tela presa.
 */
export function useVanguardConfetti(active: boolean, options: UseVanguardConfettiOptions = {}) {
  useEffect(() => {
    if (!active) return;

    if (pediuMenosMovimento()) {
      // Sem partícula nenhuma, mas o ciclo de vida do chamador continua.
      if (options.autoDismissMs && options.onAutoDismiss) {
        const t = setTimeout(options.onAutoDismiss, options.autoDismissMs);
        return () => clearTimeout(t);
      }
      return;
    }

    const duration = options.duration ?? 4000;
    const colors = options.colors ?? VANGUARD_CONFETTI_COLORS;
    const initialParticleCount = options.initialParticleCount ?? 100;
    const initialScalar = options.initialScalar ?? 1.2;
    const initialOrigin = { x: options.initialOrigin?.x ?? 0.5, y: options.initialOrigin?.y ?? 0.5 };
    const sideBurstMax = options.sideBurstMaxParticles ?? 50;
    const startVelocity = options.startVelocity ?? 30;
    const spread = options.spread ?? 360;
    const ticks = options.ticks ?? 60;
    const intervalMs = options.intervalMs ?? 250;

    const animationEnd = Date.now() + duration;

    confetti({
      particleCount: initialParticleCount,
      spread: 100,
      origin: initialOrigin,
      colors,
      scalar: initialScalar,
    });

    const randomInRange = (min: number, max: number) => Math.random() * (max - min) + min;
    const defaults = { startVelocity, spread, ticks, zIndex: 100 };

    const interval = window.setInterval(() => {
      const timeLeft = animationEnd - Date.now();
      if (timeLeft <= 0) {
        window.clearInterval(interval);
        return;
      }
      const particleCount = sideBurstMax * (timeLeft / duration);
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.1, 0.3), y: Math.random() - 0.2 },
        colors,
      });
      confetti({
        ...defaults,
        particleCount,
        origin: { x: randomInRange(0.7, 0.9), y: Math.random() - 0.2 },
        colors,
      });
    }, intervalMs);

    let dismissTimer: number | undefined;
    if (options.autoDismissMs && options.onAutoDismiss) {
      dismissTimer = window.setTimeout(options.onAutoDismiss, options.autoDismissMs);
    }

    return () => {
      window.clearInterval(interval);
      if (dismissTimer !== undefined) window.clearTimeout(dismissTimer);
    };
  }, [active, options.autoDismissMs, options.onAutoDismiss]);
}
