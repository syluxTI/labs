import { useCallback, useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { PlanningProgress } from "@/types/implementation-timeline";

export function useUpdatePlanningProgress(sessionId: string | null) {
  const queryClient = useQueryClient();
  const pendingRef = useRef<PlanningProgress | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mutation = useMutation({
    mutationFn: async (progress: PlanningProgress) => {
      const { error } = await supabase.rpc("update_planning_progress", {
        p_session_id: sessionId!,
        p_progress: progress as any,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["report-statuses", sessionId] });
    },
  });

  const debouncedUpdate = useCallback(
    (progress: PlanningProgress) => {
      if (!sessionId) return;

      // Optimistic cache update
      queryClient.setQueryData(["report-statuses", sessionId], (old: any) => {
        if (!old) return old;
        return { ...old, planning_progress: progress };
      });

      // Debounce the actual RPC call
      pendingRef.current = progress;
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        if (pendingRef.current) {
          mutation.mutate(pendingRef.current);
          pendingRef.current = null;
        }
      }, 500);
    },
    [sessionId, queryClient, mutation],
  );

  return { update: debouncedUpdate, isUpdating: mutation.isPending };
}
