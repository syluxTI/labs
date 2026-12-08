import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useMaestroRole } from '@/hooks/maestro/useMaestroRole';

/**
 * Retry button shown in two cases:
 *  - Admins always see it (label "Refazer (admin)") for QA / content review.
 *  - Students see it when they still have retries available (`retriesLeft > 0`).
 *    This requires (1) the retentativa bônus is on for the student's event
 *    (admin toggle on /maestro/admin/events/:eventId) AND (2) the student has
 *    already submitted the activity at least once. The bonus only unlocks the
 *    retry retroactively — it doesn't pre-award a 2nd attempt on activities
 *    the student never opened. Cap is computed inside `useActivitySubmission`.
 */
export function AdminRedoButton({
  onRedo,
  disabled,
  label,
  retriesLeft = 0,
}: {
  onRedo: () => void;
  disabled?: boolean;
  label?: string;
  retriesLeft?: number;
}) {
  const { isMaestroAdmin } = useMaestroRole();
  const studentCanRetry = !isMaestroAdmin && retriesLeft > 0;
  if (!isMaestroAdmin && !studentCanRetry) return null;

  const buttonLabel = label ?? (isMaestroAdmin ? 'Refazer (admin)' : 'Refazer');
  return (
    <div className="flex justify-end">
      <Button variant="outline" size="sm" onClick={onRedo} disabled={disabled} className="gap-2">
        <RotateCcw className="w-3.5 h-3.5" />
        {buttonLabel}
      </Button>
    </div>
  );
}
