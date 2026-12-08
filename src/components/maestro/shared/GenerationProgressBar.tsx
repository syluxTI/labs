import { useEffect, useState } from 'react';
import { Progress } from '@/components/ui/progress';

type Props = {
  running: boolean;
  expectedDurationMs?: number;
  /**
   * When the generation actually started (e.g. the DB row's created_at).
   * Anchors the ramp to real elapsed time so remounting the panel mid-run
   * resumes the bar where it was instead of restarting from 0%.
   */
  startedAtMs?: number;
  className?: string;
};

// Time-based fake-progress bar for Maestro capstone generations (Playbook,
// Planejamento). The Anthropic call returns nothing until completion, so we
// can't show real progress. Instead we ramp linearly to 90% over the expected
// duration and park there until `running` flips false. The parent unmounts the
// bar on completion, so the user sees the result panel snap into place rather
// than a 100% finish — which matches users' mental model: the bar reaching
// the end isn't the success signal, the result page is.
export function GenerationProgressBar({
  running,
  expectedDurationMs = 60_000,
  startedAtMs,
  className,
}: Props) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!running) {
      setElapsed(0);
      return;
    }
    const start = startedAtMs ?? Date.now();
    setElapsed(Math.max(0, Date.now() - start));
    const id = window.setInterval(() => {
      setElapsed(Math.max(0, Date.now() - start));
    }, 200);
    return () => window.clearInterval(id);
  }, [running, startedAtMs]);

  const fraction = Math.min(0.9, elapsed / expectedDurationMs);
  const percent = Math.round(fraction * 100);

  return (
    <div className={className}>
      <Progress value={percent} className="h-2" />
      <p className="text-sm text-muted-foreground tabular-nums mt-1.5 text-right">
        {percent}%
      </p>
    </div>
  );
}
