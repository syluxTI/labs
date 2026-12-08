import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMaestroWorkspaceMembers } from "./useMaestroWorkspace";

export interface ScrapedTikTokData {
  profile: {
    username: string;
    nickName: string;
    biography: string;
    profilePicUrl: string;
    followers: number;
    following: number;
    hearts: number;
    videoCount: number;
    isVerified: boolean;
    privateAccount: boolean;
    region: string | null;
    profileUrl: string;
  };
  metrics: {
    avgPlays: number;
    avgLikes: number;
    avgComments: number;
    avgShares: number;
    avgSaves: number;
    engagementRate: number;
    followerEngagementRate: number;
    postingFrequency: string;
    postingPattern: string;
    patternDetail: string;
    avgDurationSec: number;
  };
  hashtags: Array<{ tag: string; count: number }>;
  music: Array<{ name: string; count: number; original: boolean; author: string }>;
  dayDistribution: Record<string, number>;
  hourDistribution: Record<string, number>;
  durationDistribution: Record<string, number>;
  videos: Array<{
    id: string;
    text: string;
    plays: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    duration: number;
    coverUrl: string | null;
    webVideoUrl: string | null;
    createTime: string | null;
    isPinned: boolean;
    isAd: boolean;
    isSponsored: boolean;
    hashtags: string[];
    musicName: string | null;
    musicOriginal: boolean;
  }>;
}

export interface TikTokFeedback {
  pontuacao_geral: number;
  pontuacao_categorias: {
    bio: number;
    conteudo: number;
    engajamento: number;
    hashtags_e_sons: number;
  };
  bio: {
    analise: string;
    pontos_fortes: string[];
    melhorias: string[];
  };
  conteudo: {
    analise: string;
    duracao_avaliacao: string;
    duracao_recomendada: string;
    hook_avaliacao: string;
    consistencia_avaliacao: string;
    frequencia_recomendada: string;
    temas_que_funcionam?: string[];
    dicas: string[];
  };
  engajamento: {
    analise: string;
    classificacao: string;
    benchmark: string;
    fatores_positivos: string[];
    como_melhorar: string[];
  };
  hashtags_e_sons: {
    analise: string;
    hashtags_efetivas?: string[];
    hashtags_substituir?: string[];
    hashtags_recomendadas: string[];
    estrategia_sons: string;
  };
  acoes_prioritarias: Array<{
    titulo: string;
    descricao: string;
    prioridade: 'alta' | 'media' | 'baixa';
  }>;
}

export type TikTokAnalysisRow = {
  id: string;
  user_id: string;
  tiktok_username: string;
  status: string;
  scraped_data: { raw: unknown; extracted: ScrapedTikTokData } | null;
  analysis_result: TikTokFeedback | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
};

export function useRunTikTokAnalysis() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (username: string) => {
      const { data, error } = await supabase.functions.invoke(
        "maestro-tiktok-analyze",
        { body: { username } }
      );

      if (error) throw new Error(error.message || "Erro ao analisar perfil");
      if (data?.error) throw new Error(data.error);

      return data as {
        success: boolean;
        analysis_id: string;
        username: string;
        data: ScrapedTikTokData;
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maestro-tiktok-analyses"] });
    },
  });
}

export function useTikTokHistory() {
  const { user } = useAuth();
  // Workspace compartilhado (BRL-223 Fase 2b): o histórico inclui análises dos sócios.
  const { memberIds } = useMaestroWorkspaceMembers();

  return useQuery({
    queryKey: ["maestro-tiktok-analyses", user?.id, memberIds],
    queryFn: async (): Promise<TikTokAnalysisRow[]> => {
      if (!user) return [];

      const { data, error } = await maestroClient
        .from("tiktok_analyses")
        .select("*")
        .in("user_id", memberIds)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data as TikTokAnalysisRow[]) || [];
    },
    enabled: !!user,
  });
}

export function useTikTokAnalysisById(id: string | null) {
  return useQuery({
    queryKey: ["maestro-tiktok-analysis", id],
    queryFn: async (): Promise<TikTokAnalysisRow | null> => {
      if (!id) return null;

      const { data, error } = await maestroClient
        .from("tiktok_analyses")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;
      return data as TikTokAnalysisRow | null;
    },
    enabled: !!id,
  });
}

export function useGenerateTikTokFeedback() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (analysisId: string) => {
      const { data, error } = await supabase.functions.invoke(
        "maestro-tiktok-feedback",
        { body: { analysis_id: analysisId } }
      );

      if (error) throw new Error(error.message || "Erro ao gerar feedback");
      if (data?.error) throw new Error(data.error);

      return data as {
        success: boolean;
        analysis_id: string;
        feedback: TikTokFeedback;
      };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["maestro-tiktok-analyses"] });
      queryClient.invalidateQueries({ queryKey: ["maestro-tiktok-analysis", data.analysis_id] });
    },
  });
}
