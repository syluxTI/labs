import { useEffect, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAtlasRole } from './useAtlasRole';
import { useToast } from '@/hooks/use-toast';

const QUERY_KEY = ['atlas-program-state'];

// Mirrors useProgramState (maestro) for the atlas schema. Reads/writes
// atlas.program_state, subscribes to realtime updates, and exposes
// toggleModule / toggleTool mutations that admins can call.
export function useAtlasProgramState() {
  const queryClient = useQueryClient();
  const { isAtlasAdmin } = useAtlasRole();
  const { toast } = useToast();
  const [justUnlockedPosition, setJustUnlockedPosition] = useState<number | null>(null);
  const [justUnlockedToolId, setJustUnlockedToolId] = useState<number | null>(null);
  const [justUnblockedEssenciaisId, setJustUnblockedEssenciaisId] = useState<number | null>(null);
  const previousModules = useRef<Set<number>>(new Set());
  const previousTools = useRef<Set<number>>(new Set());
  const previousBlockedEssenciais = useRef<Set<number>>(new Set());

  const { data: programState, isLoading } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .schema('atlas' as never)
        .from('program_state' as never)
        .select('*')
        .maybeSingle();
      if (error) throw error;
      return data as {
        unlocked_modules: number[];
        unlocked_tools: number[];
        blocked_essenciais: number[];
      } | null;
    },
  });

  const unlockedModules: Set<number> = new Set(programState?.unlocked_modules ?? []);
  const unlockedTools: Set<number> = new Set(programState?.unlocked_tools ?? []);
  const blockedEssenciais: Set<number> = new Set(programState?.blocked_essenciais ?? []);

  useEffect(() => {
    const channel = supabase
      .channel('atlas-program-state-realtime')
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'atlas', table: 'program_state' },
        (payload) => {
          const newModules = new Set<number>(
            ((payload.new as Record<string, unknown>).unlocked_modules as number[]) ?? [],
          );
          for (const pos of newModules) {
            if (!previousModules.current.has(pos)) {
              setJustUnlockedPosition(pos);
              setTimeout(() => setJustUnlockedPosition(null), 3000);
              break;
            }
          }
          const newTools = new Set<number>(
            ((payload.new as Record<string, unknown>).unlocked_tools as number[]) ?? [],
          );
          for (const id of newTools) {
            if (!previousTools.current.has(id)) {
              setJustUnlockedToolId(id);
              setTimeout(() => setJustUnlockedToolId(null), 3000);
              break;
            }
          }
          const newBlocked = new Set<number>(
            ((payload.new as Record<string, unknown>).blocked_essenciais as number[]) ?? [],
          );
          for (const id of previousBlockedEssenciais.current) {
            if (!newBlocked.has(id)) {
              setJustUnblockedEssenciaisId(id);
              setTimeout(() => setJustUnblockedEssenciaisId(null), 3000);
              break;
            }
          }
          queryClient.invalidateQueries({ queryKey: QUERY_KEY });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  useEffect(() => {
    if (programState) {
      previousModules.current = new Set(programState.unlocked_modules ?? []);
      previousTools.current = new Set(programState.unlocked_tools ?? []);
      previousBlockedEssenciais.current = new Set(programState.blocked_essenciais ?? []);
    }
  }, [programState]);

  const toggleModuleMutation = useMutation({
    mutationFn: async (position: number) => {
      const { error } = await supabase
        .schema('atlas' as never)
        .rpc('toggle_module' as never, { target: position });
      if (error) throw error;
    },
    onMutate: async (position: number) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const prev = queryClient.getQueryData(QUERY_KEY) as {
        unlocked_modules?: number[];
      } | null;
      const prevModules: number[] = prev?.unlocked_modules ?? [];
      const wasLocked = !prevModules.includes(position);
      const newModules = wasLocked
        ? [...prevModules, position]
        : prevModules.filter((m) => m !== position);
      queryClient.setQueryData(QUERY_KEY, (old: { unlocked_modules?: number[] } | null) =>
        old ? { ...old, unlocked_modules: newModules } : old,
      );
      return { prev, wasLocked };
    },
    onSuccess: (_, position, context) => {
      if (context?.wasLocked) {
        setJustUnlockedPosition(position);
        setTimeout(() => setJustUnlockedPosition(null), 3000);
      }
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (err: Error, _, context) => {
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

  const toggleToolMutation = useMutation({
    mutationFn: async (toolId: number) => {
      const { error } = await supabase
        .schema('atlas' as never)
        .rpc('toggle_tool' as never, { target: toolId });
      if (error) throw error;
    },
    onMutate: async (toolId: number) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const prev = queryClient.getQueryData(QUERY_KEY) as {
        unlocked_tools?: number[];
      } | null;
      const prevTools: number[] = prev?.unlocked_tools ?? [];
      const wasLocked = !prevTools.includes(toolId);
      const newTools = wasLocked
        ? [...prevTools, toolId]
        : prevTools.filter((t) => t !== toolId);
      queryClient.setQueryData(QUERY_KEY, (old: { unlocked_tools?: number[] } | null) =>
        old ? { ...old, unlocked_tools: newTools } : old,
      );
      return { prev, wasLocked };
    },
    onSuccess: (_, toolId, context) => {
      if (context?.wasLocked) {
        setJustUnlockedToolId(toolId);
        setTimeout(() => setJustUnlockedToolId(null), 3000);
      }
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (err: Error, _, context) => {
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

  const toggleEssenciaisMutation = useMutation({
    mutationFn: async (blocoId: number) => {
      const { error } = await supabase
        .schema('atlas' as never)
        .rpc('toggle_essenciais' as never, { target: blocoId });
      if (error) throw error;
    },
    onMutate: async (blocoId: number) => {
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      const prev = queryClient.getQueryData(QUERY_KEY) as {
        blocked_essenciais?: number[];
      } | null;
      const prevBlocked: number[] = prev?.blocked_essenciais ?? [];
      const wasBlocked = prevBlocked.includes(blocoId);
      const newBlocked = wasBlocked
        ? prevBlocked.filter((b) => b !== blocoId)
        : [...prevBlocked, blocoId];
      queryClient.setQueryData(QUERY_KEY, (old: { blocked_essenciais?: number[] } | null) =>
        old ? { ...old, blocked_essenciais: newBlocked } : old,
      );
      return { prev, wasBlocked };
    },
    onSuccess: (_, blocoId, context) => {
      if (context?.wasBlocked) {
        setJustUnblockedEssenciaisId(blocoId);
        setTimeout(() => setJustUnblockedEssenciaisId(null), 3000);
      }
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (err: Error, _, context) => {
      if (context?.prev) {
        queryClient.setQueryData(QUERY_KEY, context.prev);
      }
      toast({
        title: 'Erro ao alterar Essenciais',
        description: err.message ?? 'Não foi possível alterar o estado do bloco.',
        variant: 'destructive',
      });
    },
  });

  return {
    unlockedModules,
    unlockedTools,
    blockedEssenciais,
    isLoading,
    justUnlockedPosition,
    justUnlockedToolId,
    justUnblockedEssenciaisId,
    toggleModule: isAtlasAdmin ? toggleModuleMutation.mutate : undefined,
    isTogglingModule: toggleModuleMutation.isPending,
    toggleTool: isAtlasAdmin ? toggleToolMutation.mutate : undefined,
    isTogglingTool: toggleToolMutation.isPending,
    toggleEssenciais: isAtlasAdmin ? toggleEssenciaisMutation.mutate : undefined,
    isTogglingEssenciais: toggleEssenciaisMutation.isPending,
  };
}
