import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMaestroWorkspaceMembers } from "./useMaestroWorkspace";

export interface ScrapedProfileData {
  profile: {
    username: string;
    fullName: string;
    biography: string;
    profilePicUrl: string;
    followers: number;
    following: number;
    postsCount: number;
    isVerified: boolean;
    isBusinessAccount: boolean;
    externalUrl: string | null;
    categoryName: string | null;
  };
  metrics: {
    avgLikes: number;
    avgComments: number;
    engagementRate: number;
    postingFrequency: string;
    postingPattern: string;
    patternDetail: string;
  };
  hashtags: Array<{ tag: string; count: number }>;
  dayDistribution: Record<string, number>;
  hourDistribution: Record<string, number>;
  typeDistribution: Record<string, number>;
  posts: Array<{
    type: string;
    productType: string | null;
    caption: string;
    likes: number;
    comments: number;
    views: number | null;
    isPinned: boolean;
    timestamp: string;
    hashtags: string[];
    url: string | null;
    displayUrl: string | null;
  }>;
}

export interface InstagramFeedback {
  pontuacao_geral: number;
  pontuacao_categorias: {
    bio: number;
    conteudo: number;
    engajamento: number;
    hashtags: number;
  };
  bio: {
    analise: string;
    pontos_fortes: string[];
    melhorias: string[];
  };
  conteudo: {
    analise: string;
    tipo_melhor: string;
    consistencia_avaliacao: string;
    frequencia_recomendada: string;
    mix_recomendado: Record<string, number>;
    dicas: string[];
  };
  engajamento: {
    analise: string;
    classificacao: string;
    benchmark: string;
    fatores_positivos: string[];
    como_melhorar: string[];
  };
  hashtags: {
    analise: string;
    efetivas: string[];
    ineficientes?: string[];
    recomendacoes: string[];
  };
  acoes_prioritarias: Array<{
    titulo: string;
    descricao: string;
    prioridade: 'alta' | 'media' | 'baixa';
  }>;
}

export type AnalysisRow = {
  id: string;
  user_id: string;
  instagram_username: string;
  status: string;
  scraped_data: { raw: Record<string, unknown>; extracted: ScrapedProfileData } | null;
  analysis_result: InstagramFeedback | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
};

async function readEdgeFunctionError(error: unknown, fallback: string): Promise<string> {
  const ctx = (error as { context?: { json?: () => Promise<unknown> } })?.context;
  if (ctx?.json) {
    try {
      const body = (await ctx.json()) as {
        error?: string;
        upstream_status?: number;
        upstream_body?: string;
      } | null;
      if (body?.error) {
        if (body.upstream_status) {
          return `${body.error} (upstream ${body.upstream_status}: ${body.upstream_body ?? ""})`;
        }
        return body.error;
      }
    } catch {
      // fall through to fallback
    }
  }
  const msg = (error as { message?: string })?.message;
  return msg && msg !== "Edge Function returned a non-2xx status code" ? msg : fallback;
}

export function useRunAnalysis() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (username: string) => {
      const { data, error } = await supabase.functions.invoke(
        "maestro-instagram-analyze",
        { body: { username } }
      );

      if (error) throw new Error(await readEdgeFunctionError(error, "Erro ao analisar perfil"));
      if (data?.error) throw new Error(data.error);

      return data as {
        success: boolean;
        analysis_id: string;
        username: string;
        data: ScrapedProfileData;
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maestro-instagram-analyses"] });
    },
  });
}

export function useAnalysisHistory() {
  const { user } = useAuth();
  // Workspace compartilhado (BRL-223 Fase 2b): o histórico inclui análises dos sócios.
  const { memberIds } = useMaestroWorkspaceMembers();

  return useQuery({
    queryKey: ["maestro-instagram-analyses", user?.id, memberIds],
    queryFn: async (): Promise<AnalysisRow[]> => {
      if (!user) return [];

      const { data, error } = await maestroClient
        .from("instagram_analyses")
        .select("*")
        .in("user_id", memberIds)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data as AnalysisRow[]) || [];
    },
    enabled: !!user,
  });
}

export function useAnalysisById(id: string | null) {
  return useQuery({
    queryKey: ["maestro-instagram-analysis", id],
    queryFn: async (): Promise<AnalysisRow | null> => {
      if (!id) return null;

      const { data, error } = await maestroClient
        .from("instagram_analyses")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;
      return data as AnalysisRow | null;
    },
    enabled: !!id,
  });
}

/**
 * Most recent completed analysis (with AI feedback when available) for the
 * current user × handle, regardless of age. Used purely for display so a
 * re-opened activity can render the prior result; submits always re-scrape.
 */
export function useLatestCompletedAnalysisForHandle(handle: string | null) {
  const { user } = useAuth();
  const { memberIds } = useMaestroWorkspaceMembers();
  return useQuery({
    queryKey: ["maestro-instagram-latest-for-handle", user?.id, handle, memberIds],
    enabled: !!user && !!handle,
    queryFn: async (): Promise<AnalysisRow | null> => {
      const { data, error } = await maestroClient
        .from("instagram_analyses")
        .select("*")
        .in("user_id", memberIds)
        .eq("instagram_username", handle!)
        .eq("status", "completed")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) return null;
      return (data as AnalysisRow | null) ?? null;
    },
  });
}

export function useGenerateFeedback() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (analysisId: string) => {
      const { data, error } = await supabase.functions.invoke(
        "maestro-instagram-feedback",
        { body: { analysis_id: analysisId } }
      );

      if (error) throw new Error(await readEdgeFunctionError(error, "Erro ao gerar feedback"));
      if (data?.error) throw new Error(data.error);

      return data as {
        success: boolean;
        analysis_id: string;
        feedback: InstagramFeedback;
      };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["maestro-instagram-analyses"] });
      queryClient.invalidateQueries({ queryKey: ["maestro-instagram-analysis", data.analysis_id] });
    },
  });
}
