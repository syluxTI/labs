import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { maestroClient } from '@/integrations/supabase/maestro-client';
import { useMaestroRole } from './useMaestroRole';
import { useToast } from '@/hooks/use-toast';

const QUERY_KEY = ['maestro-program-state'];

export function useProgramState() {
  const queryClient = useQueryClient();
  const { isMaestroAdmin } = useMaestroRole();
  const { toast } = useToast();
  const [justUnlockedPosition, setJustUnlockedPosition] = useState<number | null>(null);
  const [justUnlockedToolId, setJustUnlockedToolId] = useState<number | null>(null);
  const previousModules = useRef<Set<number>>(new Set());
  const previousTools = useRef<Set<number>>(new Set());

  const { data: programState, isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      // maybeSingle so new users (no program_state row yet) don't get a
      // PGRST116 thrown into Sentry — consumers already handle a null/undefined
      // result via `?? []` / `?? false` defaults below.
      const { data, error } = await maestroClient
        .from('program_state')
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const unlockedModules: Set<number> = new Set(programState?.unlocked_modules ?? []);
  const unlockedTools: Set<number> = new Set((programState as any)?.unlocked_tools ?? []);

  // Realtime subscription
  useEffect(() => {
    const channel = maestroClient
      .channel('maestro-program-state-realtime')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'maestro', table: 'program_state' },
        (payload) => {
          const newModules = new Set<number>((payload.new as any).unlocked_modules as number[]);
          const prevModulesSet = previousModules.current;
          for (const pos of newModules) {
            if (!prevModulesSet.has(pos)) {
              setJustUnlockedPosition(pos);
              setTimeout(() => setJustUnlockedPosition(null), 3000);
              break;
            }
          }

          const newTools = new Set<number>(((payload.new as any).unlocked_tools ?? []) as number[]);
          const prevToolsSet = previousTools.current;
          for (const id of newTools) {
            if (!prevToolsSet.has(id)) {
              setJustUnlockedToolId(id);
              setTimeout(() => setJustUnlockedToolId(null), 3000);
              break;
            }
          }

          queryClient.invalidateQueries({ queryKey: QUERY_KEY });
        }
      )
      .subscribe();

    return () => {
      maestroClient.removeChannel(channel);
    };
  }, [queryClient]);

  // Track previous sets for animation detection
  useEffect(() => {
    if (programState) {
      previousModules.current = new Set(programState.unlocked_modules ?? []);
      previousTools.current = new Set((programState as any).unlocked_tools ?? []);
    }
  }, [programState]);

  // Toggle a single module on/off (admin only)
  const toggleModuleMutation = useMutation({
    mutationFn: async (position: number) => {
      const { error } = await maestroClient.rpc('toggle_module' as any, { target: position });
      if (error) throw error;
    },
    onMutate: async (position: number) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });

      const prev = queryClient.getQueryData(QUERY_KEY) as any;
      const prevModules: number[] = prev?.unlocked_modules ?? [];
      const wasLocked = !prevModules.includes(position);

      const newModules = wasLocked
        ? [...prevModules, position]
        : prevModules.filter((m) => m !== position);

      queryClient.setQueryData(QUERY_KEY, (old: any) =>
        old ? { ...old, unlocked_modules: newModules } : old,
      );

      return { prev, wasLocked };
    },
    onSuccess: (_, position, context: any) => {
      if (context?.wasLocked) {
        setJustUnlockedPosition(position);
        setTimeout(() => setJustUnlockedPosition(null), 3000);
      }
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (err: Error, _, context: any) => {
      if (context?.prev) {
        queryClient.setQueryData(QUERY_KEY, context.prev);
      }
      toast({
        title: 'Erro ao alterar bloco',
        description: err.message ?? 'Não foi possível alterar o estado do bloco.',
        variant: 'destructive',
      });
    },
  });

  // Toggle a single tool on/off (admin only)
  const toggleToolMutation = useMutation({
    mutationFn: async (toolId: number) => {
      const { error } = await maestroClient.rpc('toggle_tool' as any, { target: toolId });
      if (error) throw error;
    },
    onMutate: async (toolId: number) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });

      const prev = queryClient.getQueryData(QUERY_KEY) as any;
      const prevTools: number[] = prev?.unlocked_tools ?? [];
      const wasLocked = !prevTools.includes(toolId);

      const newTools = wasLocked
        ? [...prevTools, toolId]
        : prevTools.filter((t) => t !== toolId);

      queryClient.setQueryData(QUERY_KEY, (old: any) =>
        old ? { ...old, unlocked_tools: newTools } : old,
      );

      return { prev, wasLocked };
    },
    onSuccess: (_, toolId, context: any) => {
      if (context?.wasLocked) {
        setJustUnlockedToolId(toolId);
        setTimeout(() => setJustUnlockedToolId(null), 3000);
      }
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (err: Error, _, context: any) => {
      if (context?.prev) {
        queryClient.setQueryData(QUERY_KEY, context.prev);
      }
      toast({
        title: 'Erro ao alterar ferramenta',
        description: err.message ?? 'Não foi possível alterar o estado da ferramenta.',
        variant: 'destructive',
      });
    },
  });

  // Toggle retentativa bônus for one specific event (admin only). Replaces
  // the legacy global flag — `retry_bonus_event_ids` is an array of event
  // UUIDs that currently grant the +1-attempt bonus to their attendees.
  const toggleEventRetryBonusMutation = useMutation({
    mutationFn: async ({ eventId, granted }: { eventId: string; granted: boolean }) => {
      const { error } = await maestroClient.rpc('toggle_event_retry_bonus' as any, {
        target_event_id: eventId,
        granted,
      });
      if (error) throw error;
    },
    onMutate: async ({ eventId, granted }) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const prev = queryClient.getQueryData(QUERY_KEY) as any;
      const prevIds: string[] = (prev as any)?.retry_bonus_event_ids ?? [];
      const nextIds = granted
        ? Array.from(new Set([...prevIds, eventId]))
        : prevIds.filter((id) => id !== eventId);
      queryClient.setQueryData(QUERY_KEY, (old: any) =>
        old ? { ...old, retry_bonus_event_ids: nextIds } : old,
      );
      return { prev };
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
      toast({
        title: vars.granted
          ? 'Retentativa bônus liberada para o evento.'
          : 'Retentativa bônus removida do evento.',
      });
    },
    onError: (err: Error, _, context: any) => {
      if (context?.prev) {
        queryClient.setQueryData(QUERY_KEY, context.prev);
      }
      toast({
        title: 'Erro ao alterar retentativa',
        description: err.message ?? 'Não foi possível alterar a retentativa bônus.',
        variant: 'destructive',
      });
    },
  });

  return {
    unlockedModules,
    unlockedTools,
    retryBonusEventIds: ((programState as any)?.retry_bonus_event_ids ?? []) as string[],
    isLoading,
    justUnlockedPosition,
    justUnlockedToolId,
    toggleModule: isMaestroAdmin ? toggleModuleMutation.mutate : undefined,
    isTogglingModule: toggleModuleMutation.isPending,
    toggleTool: isMaestroAdmin ? toggleToolMutation.mutate : undefined,
    isTogglingTool: toggleToolMutation.isPending,
    toggleEventRetryBonus: isMaestroAdmin ? toggleEventRetryBonusMutation.mutate : undefined,
    isTogglingEventRetryBonus: toggleEventRetryBonusMutation.isPending,
  };
}
