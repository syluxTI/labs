/**
 * Hooks for the CORE matriz de decisão (Phase 5/6).
 *
 * - `useMatrizDecisao(cycleId)` reads the single row on
 *   `core.matriz_decisao` keyed by cycle.
 * - `useSubcriterioScores(cycleId)` lists all `core.subcriterio_scores`
 *   rows for the cycle (per-respondent notas the agents emitted).
 * - `useComputeMatriz()` invokes the `core-compute-matriz` edge function
 *   to aggregate scores into a fresh matriz row.
 *
 * Types are hand-rolled here because the canonical
 * `core-types.ts` regeneration requires `supabase login` and isn't part
 * of the deploy chain. Keep these shapes in sync with the migrations
 * `20260521220000_core_subcriterio_scores.sql` and
 * `20260521230000_core_matriz_decisao.sql`.
 */

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { edgeFunctionErrorMessage } from "@/lib/edge-function-error";
import type {
  ConfidenceFlag,
  IndiceClassificacao,
  MatrizDecisao,
  PilarSignal,
  SustentacaoInput,
  ViabilidadeInput,
} from "@/lib/core-matriz";
import type { Pilar, Subcriterio, SubcriterioPilar } from "@/lib/core-methodology";

// ───────────────────────── Row shapes ─────────────────────────

export interface SubcriterioScoreRow {
  id: string;
  cycle_id: string;
  pilar: SubcriterioPilar;
  subcriterio: Subcriterio;
  respondent_kind: "dono" | "leader" | "document";
  respondent_id: string | null;
  nota: number;
  rationale: string | null;
  confidence: ConfidenceFlag;
  scored_at: string;
  scored_by_model: string | null;
}

export interface MatrizDecisaoRow {
  cycle_id: string;
  pilar_scores: Record<SubcriterioPilar, number | null>;
  indice_core: number | null;
  indice_classificacao: IndiceClassificacao | null;
  financeiro_score: number | null;
  filtro_financeiro_by_pilar: Record<Pilar, boolean>;
  impacto_by_pilar: Record<Pilar, { total: number; components: PilarSignal } | null>;
  /**
   * `components` (the five §A6 notas) is only present on rows computed after
   * it started being persisted — older rows carry just total + classification.
   */
  viabilidade:
    | { total: number; classification: string; components?: ViabilidadeInput }
    | null;
  sustentacao: {
    total: number;
    classification: string;
    centralizacao: number;
    responsabilidade: number;
    capacidade_crescimento: number;
  } | null;
  travado: boolean;
  corte: "1pilar-3krs" | "2pilares-4krs" | "2pilares-5krs" | null;
  pilar_principal: Pilar | null;
  pilar_secundario: Pilar | null;
  desempate_por_efeito_dominio: boolean;
  warnings: string[];
  computed_at: string;
  computed_by_model: string | null;
}

// ───────────────────────── Read hooks ─────────────────────────

const matrizKey = (cycleId: string | undefined) =>
  ["core", "matriz-decisao", cycleId ?? "none"] as const;

const scoresKey = (cycleId: string | undefined) =>
  ["core", "subcriterio-scores", cycleId ?? "none"] as const;

/** Single row of the matriz for a cycle. Returns null when the matriz
 * hasn't been computed yet (typical right after the cycle starts). */
export function useMatrizDecisao(cycleId: string | undefined) {
  return useQuery({
    queryKey: matrizKey(cycleId),
    queryFn: async (): Promise<MatrizDecisaoRow | null> => {
      if (!cycleId) return null;
      const { data, error } = await coreClient
        .from("matriz_decisao")
        .select("*")
        .eq("cycle_id", cycleId)
        .maybeSingle();
      if (error) throw error;
      return (data ?? null) as MatrizDecisaoRow | null;
    },
    enabled: !!cycleId,
  });
}

/** Raw per-respondent notas for the cycle. The matriz aggregates these. */
export function useSubcriterioScores(cycleId: string | undefined) {
  return useQuery({
    queryKey: scoresKey(cycleId),
    queryFn: async (): Promise<SubcriterioScoreRow[]> => {
      if (!cycleId) return [];
      const { data, error } = await coreClient
        .from("subcriterio_scores")
        .select("*")
        .eq("cycle_id", cycleId)
        .order("pilar", { ascending: true })
        .order("subcriterio", { ascending: true });
      if (error) throw error;
      return (data ?? []) as SubcriterioScoreRow[];
    },
    enabled: !!cycleId,
  });
}

// ───────────────────────── Write hook ─────────────────────────

export interface ComputeMatrizPayload {
  cycle_id: string;
  /** Override the default `AGENT_STATUS.receita === 'paused'` check. */
  receitaPaused?: boolean;
  viabilidade?: ViabilidadeInput;
  sustentacao?: SustentacaoInput;
  pilarSignals?: Partial<Record<Pilar, PilarSignal>>;
  donoOperador?: boolean;
  liderancaReal?: boolean;
}

export interface ComputeMatrizResponse {
  ok?: boolean;
  skipped?: boolean;
  reason?: string;
  cycle_id: string;
  result?: MatrizDecisao;
  aggregateDetails?: Record<
    string,
    { nota: number | null; confidence: ConfidenceFlag; reason: string }
  >;
}

/** Invokes `core-compute-matriz`. On success, invalidates the matriz
 * cache so the UI re-renders with the fresh row. */
export function useComputeMatriz() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: ComputeMatrizPayload): Promise<ComputeMatrizResponse> => {
      const { data, error } = await supabase.functions.invoke<ComputeMatrizResponse>(
        "core-compute-matriz",
        { body: payload },
      );
      // Motivo real do non-2xx fica no corpo da resposta, não em error.message.
      if (error) {
        throw new Error(await edgeFunctionErrorMessage(error, error.message));
      }
      if (!data) throw new Error("Sem resposta do compute-matriz");
      return data;
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({ queryKey: matrizKey(variables.cycle_id) });
      qc.invalidateQueries({ queryKey: scoresKey(variables.cycle_id) });
      if (data.skipped) {
        toast({
          title: "Matriz não recalculada",
          description: data.reason ?? "Nada a recalcular nesse ciclo.",
        });
      } else {
        toast({
          title: "Matriz recalculada",
          description: data.result?.pilar_principal
            ? `Pilar principal: ${data.result.pilar_principal}`
            : "Atualizada com sucesso.",
          variant: "success",
        });
      }
    },
    onError: (err: Error) => {
      toast({
        title: "Falha ao recalcular matriz",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
