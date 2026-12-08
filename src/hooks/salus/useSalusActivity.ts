import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';

/**
 * Salus activity hooks. Three things:
 *   - useActivityDefinition(key)  — read the catalog row (title, kind, system_prompt)
 *   - useActivitySubmission(key)  — read the most recent submission for current user
 *   - useSaveActivitySubmission() — upsert mutation for save / run-with-IA / revisor
 */

export interface ActivityDefinition {
  activity_key: string;
  kind: 'aplique_agora' | 'ia_na_pratica' | 'revisor';
  day: number;
  bloco_id: number;
  order_in_block: number;
  title: string;
  system_prompt: string | null;
}

export interface ActivitySubmission {
  id: string;
  user_id: string;
  activity_key: string;
  day: number;
  bloco_id: number;
  input: Record<string, unknown>;
  output: Record<string, unknown>;
  model: string | null;
  created_at: string;
}

/** Fetches all activity titles once. Used by the sidebar to show a human
 *  label per activity entry instead of a slug-derived fallback. */
export function useSalusActivityTitles() {
  return useQuery({
    queryKey: ['salus-activity-titles'],
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase
        .schema('salus' as never)
        .from('activity_definitions' as never)
        .select('activity_key, title');
      if (error) throw error;
      const map: Record<string, string> = {};
      for (const row of (data ?? []) as Array<{ activity_key: string; title: string }>) {
        map[row.activity_key] = row.title;
      }
      return map;
    },
    staleTime: 10 * 60 * 1000,
  });
}

export function useActivityDefinition(activityKey: string) {
  return useQuery({
    queryKey: ['salus-activity-definition', activityKey],
    queryFn: async (): Promise<ActivityDefinition | null> => {
      const { data, error } = await supabase
        .schema('salus' as never)
        .from('activity_definitions' as never)
        .select('activity_key, kind, day, bloco_id, order_in_block, title, system_prompt')
        .eq('activity_key', activityKey)
        .maybeSingle();
      if (error) throw error;
      return (data as ActivityDefinition | null) ?? null;
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useActivitySubmission(activityKey: string) {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: ['salus-activity-submission', activityKey, user?.id],
    queryFn: async (): Promise<ActivitySubmission | null> => {
      if (!user) return null;
      const { data, error } = await supabase
        .schema('salus' as never)
        .from('activity_submissions' as never)
        .select('*')
        .eq('activity_key', activityKey)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as ActivitySubmission | null) ?? null;
    },
    enabled: !!user,
  });
}

interface SaveArgs {
  activityKey: string;
  day: number;
  blocoId: number;
  input: Record<string, unknown>;
  output?: Record<string, unknown>;
  model?: string | null;
}

export function useSaveActivitySubmission() {
  const queryClient = useQueryClient();
  const { user } = useAuthContext();
  return useMutation({
    mutationFn: async (args: SaveArgs) => {
      if (!user) throw new Error('not authenticated');
      const insertOnce = () =>
        supabase
          .schema('salus' as never)
          .from('activity_submissions' as never)
          .insert({
            user_id: user.id,
            activity_key: args.activityKey,
            day: args.day,
            bloco_id: args.blocoId,
            input: args.input,
            output: args.output ?? {},
            model: args.model ?? null,
          })
          .select()
          .single();

      let { data, error } = await insertOnce();

      // PGRST303 = the access token expired before the insert fired. This is
      // common on mobile/backgrounded tabs where Supabase's autoRefreshToken
      // timer is suspended, so the cached JWT goes stale and isn't refreshed
      // in time. Refresh once and retry; if the refresh fails the session is
      // truly gone, so drop the user at the login screen instead of surfacing
      // a dead-end "JWT expired" toast.
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      if ((error as any)?.code === 'PGRST303') {
        const { data: refreshed, error: refreshError } =
          await supabase.auth.refreshSession();
        if (refreshError || !refreshed?.session) {
          await supabase.auth.signOut();
          window.location.href = '/pulso/login';
          throw new Error('Sua sessão expirou. Entre novamente.');
        }
        ({ data, error } = await insertOnce());
      }

      if (error) throw error;
      return data as ActivitySubmission;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({
        queryKey: ['salus-activity-submission', vars.activityKey],
      });
    },
  });
}
