import { useMemo } from 'react';
import { maestroProgram } from '@/data/maestro/program';
import type { ProgramDay } from '@/data/maestro/types';
import { useMySubscription } from './useMySubscription';
import { useMaestroRole } from './useMaestroRole';

// Returns the maestro program with `hidden` blocos filtered out for everyone
// (admins included) and `eventOnly` blocos filtered out for users who don't
// belong to the event cohort. Event-cohort users are those without an active
// subscription — paid subscribers see the standard program only. Each visible
// bloco is annotated with `displayId` (1-based index within its day) so the
// user-facing numbering stays contiguous when a bloco is hidden.
export function useMaestroProgram(): ProgramDay[] {
  const { data: subscription, isLoading } = useMySubscription();
  const { isMaestroAdmin } = useMaestroRole();
  const isEventUser = !isLoading && !subscription;
  const showEventOnly = isEventUser || isMaestroAdmin;

  return useMemo(() => {
    return maestroProgram.map((day) => ({
      ...day,
      blocos: day.blocos
        .filter((b) => !b.hidden && (showEventOnly || !b.eventOnly))
        .map((b, i) => ({ ...b, displayId: i + 1 })),
    }));
  }, [showEventOnly]);
}
