import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { useToast } from "@/hooks/use-toast";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import type {
  CicloMaturidade,
  Fase,
  Pilar,
} from "@/lib/core-methodology";
import { CICLO_LABELS } from "@/lib/core-methodology";

// `imersao_docs_confirmed_at` added by migration 20260515170000;
// `priorizacao_published_at` added by migration 20260604120000;
// `arquitetura_published_at` added by migration 20260604130000;
// `imersao_docs_validated_at` added by migration 20260729140000;
// `execucao_concluida_at`/`_by` added by migration 20261009120000 — once the
// generated core-types.ts is regenerated, the intersection becomes redundant
// and can be deleted.
export type Cycle = CoreDatabase["core"]["Tables"]["cycles"]["Row"] & {
  imersao_docs_confirmed_at: string | null;
  priorizacao_published_at: string | null;
  arquitetura_published_at: string | null;
  /** Sign-off do CONSULTOR na validação dos documentos (espelho staff-side do
   * imersao_docs_confirmed_at, que é do cliente). Estampado por
   * core-conclude-doc-validation; limpo por core-reopen-document. */
  imersao_docs_validated_at: string | null;
  /** Conclusão da Execução Guiada pelo consultor — o gate que avança o ciclo
   * para a Consolidação. Só staff grava (trigger guard_execucao_concluida). */
  execucao_concluida_at: string | null;
  execucao_concluida_by: string | null;
};
export type CycleInsert = CoreDatabase["core"]["Tables"]["cycles"]["Insert"];
export type CycleUpdate = CoreDatabase["core"]["Tables"]["cycles"]["Update"];

const cyclesKey = (engagementId: string) =>
  ["core", "cycles", engagementId] as const;

/** All cycles of an engagement, newest first. */
export function useCycles(engagementId: string | undefined) {
  return useQuery({
    queryKey: engagementId
      ? cyclesKey(engagementId)
      : ["core", "cycles", "none"],
    queryFn: async () => {
      if (!engagementId) return [];
      const { data, error } = await coreClient
        .from("cycles")
        .select("*")
        .eq("engagement_id", engagementId)
        .order("cycle_number", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!engagementId,
  });
}

/** The most recent (active) cycle of an engagement. */
export function useActiveCycle(engagementId: string | undefined) {
  return useQuery({
    queryKey: engagementId
      ? [...cyclesKey(engagementId), "active"]
      : ["core", "cycles", "none"],
    queryFn: async (): Promise<Cycle | null> => {
      if (!engagementId) return null;
      const { data, error } = await coreClient
        .from("cycles")
        .select("*")
        .eq("engagement_id", engagementId)
        .in("status", ["active", "paused"])
        .order("cycle_number", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data ?? null;
    },
    enabled: !!engagementId,
  });
}

/**
 * Mapa `engagement_id → ciclo ativo (mais recente)` de TODOS os engagements
 * visíveis ao usuário (RLS filtra as linhas). Permite que a lista de
 * acompanhamentos filtre por ciclo de maturidade / fase sem disparar uma
 * query por card. Mesma regra de "ativo" do `useActiveCycle` (active|paused).
 */
export function useActiveCyclesByEngagement() {
  return useQuery({
    queryKey: ["core", "cycles", "by-engagement"] as const,
    queryFn: async (): Promise<Map<string, Cycle>> => {
      const { data, error } = await coreClient
        .from("cycles")
        .select("*")
        .in("status", ["active", "paused"])
        .order("cycle_number", { ascending: false });
      if (error) throw error;
      // Já ordenado desc por cycle_number → o primeiro de cada engagement é o ativo.
      const byEngagement = new Map<string, Cycle>();
      for (const c of (data ?? []) as Cycle[]) {
        if (!byEngagement.has(c.engagement_id)) byEngagement.set(c.engagement_id, c);
      }
      return byEngagement;
    },
  });
}

/** Create the first (or a new) cycle within an engagement. Staff-only. */
export function useCreateCycle() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagement_id: string;
      cycle_number: number;
      ciclo_maturidade: CicloMaturidade;
      cs_user_id?: string;
    }) => {
      const insert: CycleInsert = {
        engagement_id: payload.engagement_id,
        cycle_number: payload.cycle_number,
        ciclo_maturidade: payload.ciclo_maturidade,
        cs_user_id: payload.cs_user_id ?? null,
      };
      const { data, error } = await coreClient
        .from("cycles")
        .insert(insert)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: cyclesKey(data.engagement_id) });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao criar ciclo",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Toggle do flag cycles.lideres_skipped — usado pelo botão "Não tenho líder"
 * (e seu revert) na aba Líderes da Imersão. O trigger no DB
 * (`advance_from_cycle_flag`) reavalia critérios da fase imediatamente
 * após o UPDATE; se todos cumpridos, current_fase avança sozinha.
 */
export function useToggleLideresSkipped() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { cycleId: string; skipped: boolean }) => {
      // Cast: a coluna lideres_skipped foi adicionada por migration mas
      // os types Supabase ainda não foram regenerados; o supabase-js
      // aceita o campo no payload normalmente.
      const patch = { lideres_skipped: payload.skipped } as unknown as CycleUpdate;
      const { data, error } = await coreClient
        .from("cycles")
        .update(patch)
        .eq("id", payload.cycleId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: cyclesKey(data.engagement_id) });
      qc.invalidateQueries({ queryKey: ["core", "engagement"] });
      qc.invalidateQueries({ queryKey: ["core", "leader_contacts"] });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao atualizar etapa",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Persist pilar decisions (Fase 3 — Priorização). */
export function useSetCyclePilares() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      cycleId: string;
      pilar_principal: Pilar;
      pilar_secundario: Pilar | null;
    }) => {
      const patch: CycleUpdate = {
        pilar_principal: payload.pilar_principal,
        pilar_secundario: payload.pilar_secundario,
      };
      const { data, error } = await coreClient
        .from("cycles")
        .update(patch)
        .eq("id", payload.cycleId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: cyclesKey(data.engagement_id) });
      toast({ title: "Pilares definidos para este ciclo" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao definir pilares",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Publica (ou despublica) o resultado de uma fase para o cliente. Seta a coluna
 * `cycles.<fase>_published_at` para agora (publicar) ou `null` (despublicar).
 * Só a partir do publish o dono enxerga o resultado final no portal cliente.
 * Disparado apenas pela UI do staff (consultor/admin/director).
 */
function usePublishFase(
  column: "priorizacao_published_at" | "arquitetura_published_at",
  label: string,
) {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { cycleId: string; published: boolean }) => {
      // Cast: coluna adicionada por migration; os types Supabase ainda não
      // foram regenerados (mesmo pattern de useToggleLideresSkipped).
      const patch = {
        [column]: payload.published ? new Date().toISOString() : null,
      } as unknown as CycleUpdate;
      const { data, error } = await coreClient
        .from("cycles")
        .update(patch)
        .eq("id", payload.cycleId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({ queryKey: cyclesKey(data.engagement_id) });
      toast({
        title: variables.published
          ? `${label} publicada para o cliente`
          : "Publicação removida",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao publicar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Publica/despublica o resultado da Priorização (Fase 3). */
export function useSetPriorizacaoPublished() {
  return usePublishFase("priorizacao_published_at", "Priorização");
}

/** Publica/despublica o resultado da Arquitetura (Fase 4). */
export function useSetArquiteturaPublished() {
  return usePublishFase("arquitetura_published_at", "Arquitetura");
}

/**
 * Define (ou ajusta) o `ciclo_maturidade` de um ciclo. A classificação de
 * maturidade fica NULL na criação do acompanhamento e só é definida depois da
 * primeira reunião com o dono — o consultor define aqui (página de Priorização
 * ou CTA da sidebar). Staff-only via RLS.
 */
export function useSetCicloMaturidade() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      cycleId: string;
      ciclo_maturidade: CicloMaturidade;
    }) => {
      const patch: CycleUpdate = {
        ciclo_maturidade: payload.ciclo_maturidade,
      };
      const { data, error } = await coreClient
        .from("cycles")
        .update(patch)
        .eq("id", payload.cycleId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: cyclesKey(data.engagement_id) });
      toast({
        title: "Ciclo de maturidade definido",
        description:
          CICLO_LABELS[data.ciclo_maturidade as CicloMaturidade] ?? undefined,
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao definir ciclo de maturidade",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Conclui a Execução Guiada (com o Controle dentro): grava
 * `cycles.execucao_concluida_at`, o gate da fase — o trigger
 * `advance_from_cycle_flag` avança o ciclo para a Consolidação na hora.
 * Só staff: o trigger `guard_execucao_concluida` recusa quem não é da equipe
 * e carimba `execucao_concluida_by`.
 */
export function useConcluirExecucao() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: { cycleId: string }) => {
      // Cast: coluna adicionada por migration; os types Supabase ainda não
      // foram regenerados (mesmo pattern de useToggleLideresSkipped).
      const patch = {
        execucao_concluida_at: new Date().toISOString(),
      } as unknown as CycleUpdate;
      const { data, error } = await coreClient
        .from("cycles")
        .update(patch)
        .eq("id", payload.cycleId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["core", "cycles"] });
      qc.invalidateQueries({ queryKey: ["core", "engagement"] });
      toast({
        title: "Execução Guiada concluída",
        description: "O ciclo avançou para a Consolidação.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao concluir a Execução Guiada",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
