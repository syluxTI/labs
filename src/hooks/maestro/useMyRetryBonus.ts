import { useQuery } from '@tanstack/react-query';
import { useAuthContext } from '@/contexts/AuthContext';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useProgramState } from './useProgramState';

/**
 * Resolves the per-user retentativa bônus state.
 *
 * After migration 20260428000000 the bonus is per-event: each event's UUID
 * may or may not be present in `program_state.retry_bonus_event_ids`, and
 * a student gets the +1 attempt if and only if the event they were enrolled
 * via is in that list.
 *
 * After the class-table inheritance migration (20260428100000) the cohort
 * metadata moved from `attendee_profiles.enrolled_via_event` to a thin
 * `event_enrollments` table. Paid subscribers (in `paid_subscriptions`)
 * have no event link and always resolve to `false`, matching the deliberate
 * decision to keep retentativa as an event-only concept.
 */
export function useMyRetryBonus(): { hasRetryBonus: boolean; isLoading: boolean } {
  const { user } = useAuthContext();
  const { retryBonusEventIds, isLoading: stateLoading } = useProgramState();

  const { data: enrollment, isLoading: enrollmentLoading } = useQuery({
    queryKey: ['maestro-my-event-enrollment', user?.id],
    enabled: !!user,
    queryFn: async (): Promise<{ event_id: string } | null> => {
      const { data, error } = await maestroClient
        .from('event_enrollments')
        .select('event_id')
        .eq('user_id', user!.id)
        .maybeSingle();
      if (error) return null;
      return (data as { event_id: string } | null) ?? null;
    },
  });

  const eventId = enrollment?.event_id ?? null;
  return {
    hasRetryBonus: !!eventId && retryBonusEventIds.includes(eventId),
    isLoading: stateLoading || enrollmentLoading,
  };
}
