import { RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAtlasRole } from '@/hooks/atlas/useAtlasRole';

/** Atlas equivalent of the Maestro AdminRedoButton.
 *
 * Atlas admins always see "Refazer (admin)". Students see "Refazer" while
 * `retriesLeft > 0` — the cap is enforced by useAtlasActivitySubmission. */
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
  const { isAtlasAdmin } = useAtlasRole();
  const studentCanRetry = !isAtlasAdmin && retriesLeft > 0;
  if (!isAtlasAdmin && !studentCanRetry) return null;

  const buttonLabel = label ?? (isAtlasAdmin ? 'Refazer (admin)' : 'Refazer');
  return (
    <div className="flex justify-end">
      <Button variant="outline" size="sm" onClick={onRedo} disabled={disabled} className="gap-2">
        <RotateCcw className="w-3.5 h-3.5" />
        {buttonLabel}
      </Button>
    </div>
  );
}
