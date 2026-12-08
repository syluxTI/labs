import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMaestroWorkspaceMembers } from "./useMaestroWorkspace";

export interface ScrapedLinkedInData {
  profile: {
    name: string;
    headline: string;
    about: string;
    location: string;
    profilePicUrl: string;
    backgroundUrl: string;
    connections: number;
    followers: number;
    profileUrl: string;
    isOpenToWork: boolean;
    isHiring: boolean;
  };
  completeness: {
    percent: number;
    hasHeadline: boolean;
    hasAbout: boolean;
    hasProfilePic: boolean;
    hasExperience: boolean;
    hasEducation: boolean;
    hasSkills: boolean;
    hasLocation: boolean;
    hasCertifications: boolean;
  };
  experience: Array<{
    title: string;
    company: string;
    description: string;
    duration: string;
    location: string;
    current: boolean;
  }>;
  education: Array<{
    school: string;
    degree: string;
    field: string;
    duration: string;
  }>;
  skills: string[];
  certifications: Array<{
    name: string;
    authority: string;
  }>;
  languages: Array<{
    name: string;
    proficiency: string;
  }>;
  stats: {
    experienceCount: number;
    educationCount: number;
    skillsCount: number;
    certificationsCount: number;
    languagesCount: number;
  };
}

export interface LinkedInFeedback {
  pontuacao_geral: number;
  pontuacao_categorias: {
    headline: number;
    sobre: number;
    experiencia: number;
    habilidades: number;
    completude: number;
  };
  headline: {
    analise: string;
    clareza_proposta?: string;
    palavras_chave?: string[];
    sugestao_headline?: string;
    pontos_fortes: string[];
    melhorias: string[];
  };
  sobre: {
    analise: string;
    tom_voz?: string;
    estrutura?: string;
    pontos_fortes: string[];
    melhorias: string[];
  };
  experiencia: {
    analise: string;
    uso_resultados?: string;
    consistencia_narrativa?: string;
    pontos_fortes: string[];
    melhorias: string[];
  };
  habilidades: {
    analise: string;
    relevantes?: string[];
    ausentes?: string[];
    recomendacoes: string[];
  };
  completude: {
    analise: string;
    secoes_faltantes: string[];
    recomendacoes: string[];
  };
  acoes_prioritarias: Array<{
    titulo: string;
    descricao: string;
    prioridade: 'alta' | 'media' | 'baixa';
  }>;
}

export type LinkedInAnalysisRow = {
  id: string;
  user_id: string;
  linkedin_url: string;
  status: string;
  scraped_data: { raw: Record<string, unknown>; extracted: ScrapedLinkedInData } | null;
  analysis_result: LinkedInFeedback | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
};

export function useRunLinkedInAnalysis() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (url: string) => {
      const { data, error } = await supabase.functions.invoke(
        "maestro-linkedin-analyze",
        { body: { url } }
      );

      if (error) throw new Error(error.message || "Erro ao analisar perfil");
      if (data?.error) throw new Error(data.error);

      return data as {
        success: boolean;
        analysis_id: string;
        url: string;
        data: ScrapedLinkedInData;
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maestro-linkedin-analyses"] });
    },
  });
}

export function useLinkedInAnalysisHistory() {
  const { user } = useAuth();
  // Workspace compartilhado (BRL-223 Fase 2b): o histórico inclui análises dos sócios.
  const { memberIds } = useMaestroWorkspaceMembers();

  return useQuery({
    queryKey: ["maestro-linkedin-analyses", user?.id, memberIds],
    queryFn: async (): Promise<LinkedInAnalysisRow[]> => {
      if (!user) return [];

      const { data, error } = await maestroClient
        .from("linkedin_analyses")
        .select("*")
        .in("user_id", memberIds)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data as LinkedInAnalysisRow[]) || [];
    },
    enabled: !!user,
  });
}

export function useLinkedInAnalysisById(id: string | null) {
  return useQuery({
    queryKey: ["maestro-linkedin-analysis", id],
    queryFn: async (): Promise<LinkedInAnalysisRow | null> => {
      if (!id) return null;

      const { data, error } = await maestroClient
        .from("linkedin_analyses")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;
      return data as LinkedInAnalysisRow | null;
    },
    enabled: !!id,
  });
}

export function useGenerateLinkedInFeedback() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (analysisId: string) => {
      const { data, error } = await supabase.functions.invoke(
        "maestro-linkedin-feedback",
        { body: { analysis_id: analysisId } }
      );

      if (error) throw new Error(error.message || "Erro ao gerar feedback");
      if (data?.error) throw new Error(data.error);

      return data as {
        success: boolean;
        analysis_id: string;
        feedback: LinkedInFeedback;
      };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["maestro-linkedin-analyses"] });
      queryClient.invalidateQueries({ queryKey: ["maestro-linkedin-analysis", data.analysis_id] });
    },
  });
}
