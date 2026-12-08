import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import type { Fase, Pilar } from "@/lib/core-methodology";

export type Artifact = CoreDatabase["core"]["Tables"]["artifacts"]["Row"];
export type ArtifactInsert =
  CoreDatabase["core"]["Tables"]["artifacts"]["Insert"];
export type ArtifactUpdate =
  CoreDatabase["core"]["Tables"]["artifacts"]["Update"];

/** Canonical artifact types the product recognizes. */
export const ARTIFACT_TYPES = {
  termo_alinhamento: { fase: "imersao" as const, title: "Termo de Alinhamento CORE" },
  checklist_maturidade: { fase: "imersao" as const, title: "Checklist de Maturidade" },
  // entrevista_dono / entrevista_lider were Q&A artifacts. Replaced by
  // core.meetings (Google Meet sessions). Kept here intentionally as a
  // legacy comment so generate-core-* functions know not to expect them.
  matriz_coerencia: { fase: "imersao" as const, title: "Matriz de Coerência" },
  matriz_validacao: { fase: "imersao" as const, title: "Matriz de Validação" },
  diagnostico_estrutural: {
    fase: "diagnostico" as const,
    title: "Diagnóstico Estrutural Validado",
  },
  matriz_priorizacao: {
    fase: "priorizacao" as const,
    title: "Matriz de Priorização CORE",
  },
  mapa_decisao: { fase: "priorizacao" as const, title: "Mapa de Decisão CORE" },
  arvore_problema: {
    fase: "priorizacao" as const,
    title: "Árvore de Problema",
  },
  termo_ownership: { fase: "priorizacao" as const, title: "Termo de Ownership" },
  blueprint: { fase: "arquitetura" as const, title: "Blueprint da Área" },
  okr: { fase: "arquitetura" as const, title: "OKR Estruturado" },
  kpis: { fase: "arquitetura" as const, title: "KPIs" },
  matriz_raci: { fase: "arquitetura" as const, title: "Matriz RACI" },
  plano_16_semanas: {
    fase: "arquitetura" as const,
    title: "Plano de 16 Semanas",
  },
  // AI-generated reports (final deliverables)
  diagnostico_estrutural_report: {
    fase: "diagnostico" as const,
    title: "Diagnóstico Estrutural — Relatório",
  },
  mapa_decisao_report: {
    fase: "priorizacao" as const,
    title: "Mapa de Decisão — Relatório",
  },
  blueprint_report: {
    fase: "arquitetura" as const,
    title: "Blueprint da Área — Relatório",
  },
  okr_report: {
    fase: "arquitetura" as const,
    title: "OKR — Relatório",
  },
  plano_16_semanas_report: {
    fase: "arquitetura" as const,
    title: "Plano de 16 Semanas — Relatório",
  },
  // MVP C — Fases 5 (com o Controle) / 6
  ata_quinzenal: {
    fase: "execucao_guiada" as const,
    title: "Ata de Reunião Quinzenal",
  },
  avaliacao_lideranca: {
    fase: "imersao" as const,
    title: "Avaliação de Maturidade de Liderança",
  },
  perfil_ideal: {
    fase: "imersao" as const,
    title: "Perfil Ideal por Área",
  },
  relatorio_evolucao_report: {
    fase: "execucao_guiada" as const,
    title: "Relatório de Evolução Mensal",
  },
  relatorio_final_report: {
    fase: "consolidacao" as const,
    title: "Relatório Final CORE",
  },
  pestel_completo_report: {
    fase: "consolidacao" as const,
    title: "Análise PESTEL Completa",
  },
  checklist_maturidade_final: {
    fase: "consolidacao" as const,
    title: "Checklist de Maturidade — Re-aplicação",
  },
  score_evolucao: {
    fase: "consolidacao" as const,
    title: "Score de Evolução CORE",
  },
  task_checklists: {
    fase: "execucao_guiada" as const,
    title: "Checklists de Tarefas",
  },
  guia_implementacao: {
    fase: "execucao_guiada" as const,
    title: "Guia de Implementação",
  },
  registro_reunioes: {
    fase: "execucao_guiada" as const,
    title: "Registro de Reuniões",
  },
  comparativo_final: {
    fase: "consolidacao" as const,
    title: "Comparativo Final — Antes vs. Depois",
  },
  direcionamento: {
    fase: "consolidacao" as const,
    title: "Direcionamento — Próximo ciclo",
  },
  /** Escrito pelo core-derive-signals junto com os sinais §A4-§A8. */
  matriz_justificativa: {
    fase: "diagnostico" as const,
    title: "Justificativa da decisão + Síntese Estratégica",
  },
} as const;

export type ArtifactType = keyof typeof ARTIFACT_TYPES;

const artifactsKey = (cycleId: string) =>
  ["core", "artifacts", cycleId] as const;

/** All artifacts of a cycle, optionally filtered by fase or type. */
export function useArtifacts(
  cycleId: string | undefined,
  filters?: { fase?: Fase; artifact_type?: string; pilar?: Pilar },
) {
  return useQuery({
    queryKey: cycleId
      ? [...artifactsKey(cycleId), filters ?? {}]
      : ["core", "artifacts", "none"],
    queryFn: async () => {
      if (!cycleId) return [];
      let query = coreClient
        .from("artifacts")
        .select("*")
        .eq("cycle_id", cycleId)
        .order("created_at", { ascending: false });
      if (filters?.fase) query = query.eq("fase", filters.fase);
      if (filters?.artifact_type)
        query = query.eq("artifact_type", filters.artifact_type);
      if (filters?.pilar) query = query.eq("pilar", filters.pilar);
      const { data, error } = await query;
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!cycleId,
  });
}

/** Single artifact by id. */
export function useArtifact(artifactId: string | undefined) {
  return useQuery({
    queryKey: ["core", "artifact", artifactId],
    queryFn: async () => {
      if (!artifactId) return null;
      const { data, error } = await coreClient
        .from("artifacts")
        .select("*")
        .eq("id", artifactId)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!artifactId,
  });
}

/** Upsert (create or update) an artifact, keying off `(cycle_id, artifact_type)` when the type is unique per cycle. */
/**
 * Atualiza SÓ o content de um artifact existente (por id) — usado pela
 * revisão de texto dos relatórios gerados, que preserva wrapper e status.
 */
export function useUpdateArtifactContent() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      id: string;
      cycleId: string;
      content: Record<string, unknown>;
    }) => {
      // Cast: o client do schema core cai em SelectQueryError nos genéricos
      // (mesmo workaround documentado em academiaDb.ts).
      const tabela = coreClient.from("artifacts") as unknown as {
        update: (v: { content: unknown }) => {
          eq: (col: "id", val: string) => PromiseLike<{ error: Error | null }>;
        };
      };
      const { error } = await tabela
        .update({ content: payload.content })
        .eq("id", payload.id);
      if (error) throw error;
    },
    onSuccess: (_d, variables) => {
      qc.invalidateQueries({ queryKey: artifactsKey(variables.cycleId) });
      toast({ title: "Texto do relatório atualizado" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao salvar o texto",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

export function useUpsertArtifact() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: {
      id?: string;
      cycle_id: string;
      artifact_type: ArtifactType;
      content: Record<string, unknown>;
      status?: Artifact["status"];
      pilar?: Pilar;
      title?: string;
    }) => {
      if (!user) throw new Error("Não autenticado.");
      const meta = ARTIFACT_TYPES[payload.artifact_type];
      const base = {
        cycle_id: payload.cycle_id,
        fase: meta.fase,
        artifact_type: payload.artifact_type,
        title: payload.title ?? meta.title,
        content: payload.content as never,
        status: payload.status ?? "draft",
        pilar: payload.pilar ?? null,
      };

      if (payload.id) {
        const { data, error } = await coreClient
          .from("artifacts")
          .update(base)
          .eq("id", payload.id)
          .select()
          .single();
        if (error) throw error;
        return data;
      }

      const { data, error } = await coreClient
        .from("artifacts")
        .insert({ ...base, created_by: user.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: artifactsKey(data.cycle_id) });
      qc.invalidateQueries({ queryKey: ["core", "artifact", data.id] });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao salvar artefato",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Cria uma ata quinzenal EM BRANCO para o consultor escrever manualmente o que
 * aconteceu, aprovar e liberar pro cliente, sem depender do pipeline. Dois
 * casos: reunião da agenda cuja transcrição não foi puxada
 * (`not_available`/`failed`), ou — sem `meeting_id` — reunião feita fora da
 * plataforma, que não tem linha em core.meetings (o tipo vai em
 * `content.tipo_reuniao`). Mesmo shape de content do `generate-core-ata` (sem
 * `ai_original`, que só existe em rascunho de IA). O índice único
 * `artifacts_ata_source_meeting_uidx` garante uma ata por reunião — 23505
 * vira mensagem amigável.
 */
export function useCreateManualAta() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: {
      cycle_id: string;
      /** Reunião da agenda; null = reunião feita fora da plataforma. */
      meeting_id: string | null;
      session_date: string; // yyyy-MM-dd
      /** `core.meetings.kind` da reunião fora da plataforma. */
      kind?: string;
      kind_label?: string;
    }) => {
      if (!user) throw new Error("Não autenticado.");
      const content = {
        data_reuniao: payload.session_date,
        resumo_reuniao: "",
        participantes: "",
        revisao_ultima_quinzena: "",
        analise_indicadores: "",
        diagnostico_desvios: "",
        acoes_proxima_quinzena: "",
        bloqueios: "",
        ...(payload.meeting_id
          ? { source_meeting_id: payload.meeting_id }
          : { tipo_reuniao: payload.kind ?? "other" }),
      };
      const { data, error } = await coreClient
        .from("artifacts")
        .insert({
          cycle_id: payload.cycle_id,
          fase: "execucao_guiada",
          artifact_type: "ata_quinzenal",
          title: `Ata — ${payload.kind_label ?? "Reunião Quinzenal"} — ${payload.session_date}`,
          content: content as never,
          status: "draft",
          source_meeting_id: payload.meeting_id,
          created_by: user.id,
        })
        .select()
        .single();
      if (error) {
        if ((error as { code?: string }).code === "23505") {
          throw new Error("Já existe uma ata para esta reunião.");
        }
        throw error;
      }
      return data as Artifact;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: artifactsKey(data.cycle_id) });
      toast({
        title: "Ata criada",
        description: "Escreva o que foi tratado na reunião e aprove.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao criar ata",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Sign an artifact (transitions status → 'signed'). */
export function useSignArtifact() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (artifactId: string) => {
      if (!user) throw new Error("Não autenticado.");
      const { data, error } = await coreClient
        .from("artifacts")
        .update({
          status: "signed",
          signed_by: user.id,
          signed_at: new Date().toISOString(),
        })
        .eq("id", artifactId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: artifactsKey(data.cycle_id) });
      qc.invalidateQueries({ queryKey: ["core", "artifact", data.id] });
      toast({ title: "Documento assinado" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao assinar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Reopen a signed artifact for editing (status → 'draft', clears signature). */
export function useReopenArtifact() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (artifactId: string) => {
      const { data, error } = await coreClient
        .from("artifacts")
        .update({
          status: "draft",
          signed_by: null,
          signed_at: null,
        })
        .eq("id", artifactId)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: artifactsKey(data.cycle_id) });
      qc.invalidateQueries({ queryKey: ["core", "artifact", data.id] });
      toast({ title: "Documento reaberto para edição" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao reabrir",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Find a single artifact of a specific type in a cycle (returns null if none). */
/**
 * Artefato mais recente do tipo no ciclo, lido direto do banco (sem cache).
 * Base do `useArtifactByType`; use direto quando precisar do conteúdo atual
 * antes de gravar por cima dele.
 */
export async function fetchArtifactByType(
  cycleId: string,
  artifact_type: ArtifactType,
  extras?: { pilar?: Pilar; created_by?: string },
): Promise<Artifact | null> {
  let query = coreClient
    .from("artifacts")
    .select("*")
    .eq("cycle_id", cycleId)
    .eq("artifact_type", artifact_type);
  if (extras?.pilar) query = query.eq("pilar", extras.pilar);
  if (extras?.created_by) query = query.eq("created_by", extras.created_by);
  const { data, error } = await query
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data ?? null;
}

export function useArtifactByType(
  cycleId: string | undefined,
  artifact_type: ArtifactType,
  extras?: { pilar?: Pilar; created_by?: string },
) {
  return useQuery({
    queryKey: cycleId
      ? [...artifactsKey(cycleId), "by-type", artifact_type, extras ?? {}]
      : ["core", "artifacts", "none"],
    queryFn: async (): Promise<Artifact | null> => {
      if (!cycleId) return null;
      return fetchArtifactByType(cycleId, artifact_type, extras);
    },
    enabled: !!cycleId,
  });
}
