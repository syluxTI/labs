import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { coreClient } from "@/integrations/supabase/core-client";
import { useToast } from "@/hooks/use-toast";
import type { Artifact } from "@/hooks/core/useArtifacts";

/**
 * Staff "Regenerar ATA": re-runs `generate-core-ata` for ONE meeting with
 * `force:true`, overwriting that meeting's DRAFT in place (the edge function
 * refuses to touch an APPROVED/signed ata — reopen it first).
 *
 * Only the clicked ata is touched: on success we patch just that row into the
 * single-ata cache and into the cycle's ata list — no global invalidation, so
 * the other atas don't reload.
 */
export function useRegenerateCoreAta(cycleId: string | undefined) {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async ({
      meetingId,
      ataId,
    }: {
      meetingId: string;
      ataId: string;
    }): Promise<Artifact | null> => {
      const { data, error } = await supabase.functions.invoke(
        "generate-core-ata",
        { body: { meeting_id: meetingId, force: true } },
      );
      if (error) throw error;
      const result = data as {
        results?: Array<{ skipped?: boolean; error?: string }>;
      };
      const first = result?.results?.[0];
      if (first?.skipped && first.error) {
        // e.g. "ata aprovada — reabra antes de regenerar"
        throw new Error(first.error);
      }
      // Fetch the freshly-regenerated row so we can patch caches surgically.
      const { data: fresh } = await coreClient
        .from("artifacts")
        .select("*")
        .eq("id", ataId)
        .maybeSingle();
      return (fresh as Artifact | null) ?? null;
    },
    onSuccess: (fresh) => {
      if (fresh) {
        // Single-ata view (editor / modal).
        qc.setQueryData(["core", "artifact", fresh.id], fresh);
        // Replace just this row inside the cycle's ata list(s) — leaves the
        // other atas untouched.
        qc.setQueriesData(
          { queryKey: ["core", "artifacts", cycleId] },
          (old: unknown) =>
            Array.isArray(old)
              ? old.map((a) =>
                  (a as Artifact)?.id === fresh.id ? fresh : a,
                )
              : old,
        );
      } else if (cycleId) {
        // Fallback: couldn't read the row back — refresh just this cycle.
        qc.invalidateQueries({ queryKey: ["core", "artifacts", cycleId] });
      }
      toast({
        title: "Ata regenerada",
        description: "O rascunho foi atualizado a partir da transcrição.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Não foi possível regenerar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
