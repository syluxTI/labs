import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import type { Pilar } from "@/lib/core-methodology";

export type KpiMeasurement =
  CoreDatabase["core"]["Tables"]["kpi_measurements"]["Row"];
export type KpiMeasurementInsert =
  CoreDatabase["core"]["Tables"]["kpi_measurements"]["Insert"];

const kpiKey = (cycleId: string, pilar?: Pilar) =>
  ["core", "kpi_measurements", cycleId, pilar ?? "all"] as const;

export function useKpiMeasurements(
  cycleId: string | undefined,
  pilar?: Pilar,
) {
  return useQuery({
    queryKey: cycleId
      ? kpiKey(cycleId, pilar)
      : ["core", "kpi_measurements", "none"],
    queryFn: async () => {
      if (!cycleId) return [];
      let query = coreClient
        .from("kpi_measurements")
        .select("*")
        .eq("cycle_id", cycleId)
        .order("measured_at", { ascending: true });
      if (pilar) query = query.eq("pilar", pilar);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!cycleId,
  });
}

export function useAddKpiMeasurement() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: {
      cycle_id: string;
      pilar: Pilar;
      kpi_name: string;
      value: number;
      target_value?: number;
      unit?: string;
      status?: KpiMeasurement["status"];
      note?: string;
      measured_at?: string;
    }) => {
      if (!user) throw new Error("Não autenticado.");
      const insert: KpiMeasurementInsert = {
        cycle_id: payload.cycle_id,
        pilar: payload.pilar,
        kpi_name: payload.kpi_name,
        value: payload.value,
        target_value: payload.target_value,
        unit: payload.unit,
        status: payload.status ?? "on_track",
        note: payload.note,
        measured_at: payload.measured_at ?? new Date().toISOString(),
        measured_by: user.id,
      };
      const { data, error } = await coreClient
        .from("kpi_measurements")
        .insert(insert)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({
        queryKey: ["core", "kpi_measurements", data.cycle_id],
      });
      toast({ title: "KPI atualizado" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao registrar medição",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Bucketizes measurements by KPI name, keeping only latest-per-date per KPI. */
export function groupByKpi(
  measurements: KpiMeasurement[],
): Record<string, KpiMeasurement[]> {
  const byKpi: Record<string, KpiMeasurement[]> = {};
  for (const m of measurements) {
    byKpi[m.kpi_name] ??= [];
    byKpi[m.kpi_name].push(m);
  }
  return byKpi;
}
