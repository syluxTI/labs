import { useCallback, useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { MaterialStatus } from '@/components/diagnostico/MateriaisSection';
import { getMateriaisPorPilar } from '@/data/materiais-validacao';

interface SerializedStatus {
  type: 'uploaded' | 'not_available';
  fileUrl?: string;
  fileName?: string;
}

/**
 * Persists material statuses (uploaded / not_available) in diagnostic_sessions.metadata.
 * Format: metadata.materialStatuses = { [materialId]: SerializedStatus }
 */
export function useMaterialStatuses(sessionId: string | null) {
  const queryClient = useQueryClient();

  // Load from DB
  const { data: dbStatuses, isLoading } = useQuery({
    queryKey: ['material-statuses', sessionId],
    queryFn: async (): Promise<Record<string, SerializedStatus>> => {
      if (!sessionId) return {};

      const { data, error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .select('metadata')
        .eq('id', sessionId)
        .single();

      if (error || !data) return {};

      const metadata = data.metadata as Record<string, any> | null;
      return (metadata?.materialStatuses as Record<string, SerializedStatus>) || {};
    },
    enabled: !!sessionId,
  });

  // Convert to Map for component consumption
  const statusMap = useMemo((): Map<string, MaterialStatus> => {
    const map = new Map<string, MaterialStatus>();
    if (!dbStatuses) return map;

    for (const [id, status] of Object.entries(dbStatuses)) {
      if (status.type === 'uploaded') {
        map.set(id, { type: 'uploaded', fileUrl: status.fileUrl || '', fileName: status.fileName });
      } else if (status.type === 'not_available') {
        map.set(id, { type: 'not_available' });
      }
    }
    return map;
  }, [dbStatuses]);

  // Persist mutation
  const persistMutation = useMutation({
    mutationFn: async (newStatuses: Record<string, SerializedStatus>) => {
      if (!sessionId) throw new Error('No session');

      // Read current metadata first
      const { data: current } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .select('metadata')
        .eq('id', sessionId)
        .single();

      const currentMeta = (current?.metadata as Record<string, any>) || {};

      const { error } = await supabase
        .schema('vanguard')
        .from('diagnostic_sessions')
        .update({
          metadata: { ...currentMeta, materialStatuses: newStatuses } as any,
          updated_at: new Date().toISOString(),
        })
        .eq('id', sessionId);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['material-statuses', sessionId] });
    },
  });

  const currentDbStatuses = dbStatuses || {};

  const markUploaded = useCallback((materialId: string, fileUrl: string, fileName?: string) => {
    const updated = { ...currentDbStatuses, [materialId]: { type: 'uploaded' as const, fileUrl, fileName } };
    persistMutation.mutate(updated);
  }, [currentDbStatuses, persistMutation]);

  const markNotAvailable = useCallback((materialId: string) => {
    const updated = { ...currentDbStatuses, [materialId]: { type: 'not_available' as const } };
    persistMutation.mutate(updated);
  }, [currentDbStatuses, persistMutation]);

  const unmark = useCallback((materialId: string) => {
    const updated = { ...currentDbStatuses };
    delete updated[materialId];
    persistMutation.mutate(updated);
  }, [currentDbStatuses, persistMutation]);

  return {
    statusMap,
    isLoading,
    markUploaded,
    markNotAvailable,
    unmark,
  };
}

/**
 * Check if all materials for a given pilar are resolved (uploaded or marked not_available).
 * Returns true if pilar has no materials or all are resolved.
 */
export function areMaterialsResolved(
  pilarSlug: string,
  materialStatuses: Record<string, SerializedStatus> | undefined
): boolean {
  const materiais = getMateriaisPorPilar(pilarSlug);
  if (materiais.length === 0) return true;
  if (!materialStatuses) return false;

  return materiais.every(m => {
    const status = materialStatuses[m.id];
    return status && (status.type === 'uploaded' || status.type === 'not_available');
  });
}
