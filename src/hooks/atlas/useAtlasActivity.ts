import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuthContext } from '@/contexts/AuthContext';

/**
 * Atlas activity hooks. Three things:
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
export function useAtlasActivityTitles() {
  return useQuery({
    queryKey: ['atlas-activity-titles'],
    queryFn: async (): Promise<Record<string, string>> => {
      const { data, error } = await supabase
        .schema('atlas' as never)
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
    queryKey: ['atlas-activity-definition', activityKey],
    queryFn: async (): Promise<ActivityDefinition | null> => {
      const { data, error } = await supabase
        .schema('atlas' as never)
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
    queryKey: ['atlas-activity-submission', activityKey, user?.id],
    queryFn: async (): Promise<ActivitySubmission | null> => {
      if (!user) return null;
      const { data, error } = await supabase
        .schema('atlas' as never)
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
      const { data, error } = await supabase
        .schema('atlas' as never)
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
      if (error) throw error;
      return data as ActivitySubmission;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({
        queryKey: ['atlas-activity-submission', vars.activityKey],
      });
    },
  });
}
