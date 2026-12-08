import { useQuery } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { ACTIVITY_SCOPES, SCOPE_BY_ACTIVITY_KEY } from '@/lib/maestro/activity-scopes';

export type ActivityScope = 'user' | 'business' | 'product';

export interface ActivityDefinition {
  activity_key: string;
  scope: ActivityScope;
}

// Activity scope catalog. Reads from the static frontend mirror
// (lib/maestro/activity-scopes) by default and only upgrades to the DB
// version once the network query lands — so the dashboard never blocks
// on a "loading definitions" state and is resilient to RLS / schema
// hiccups against `maestro.activity_definitions`.
export function useActivityDefinitions() {
  const query = useQuery({
    queryKey: ['maestro-activity-definitions'],
    staleTime: 60 * 60_000,
    queryFn: async (): Promise<ActivityDefinition[]> => {
      const { data, error } = await maestroClient
        .from('activity_definitions')
        .select('activity_key, scope');
      if (error) throw error;
      return (data as unknown as ActivityDefinition[]) ?? [];
    },
  });
  return {
    ...query,
    data:
      query.data && query.data.length > 0 ? query.data : ACTIVITY_SCOPES,
    isLoading: false,
    isPending: false,
    error: null,
  };
}

// Returns the scope of a single activity. Activities not in the catalog
// default to 'user' — safest fallback (one submission = complete).
export function useActivityScope(activityKey: string): ActivityScope {
  return SCOPE_BY_ACTIVITY_KEY.get(activityKey) ?? 'user';
}
