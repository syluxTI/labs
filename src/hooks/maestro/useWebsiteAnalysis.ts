import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMaestroWorkspaceMembers } from "./useMaestroWorkspace";

export interface ScrapedWebsiteData {
  site: {
    url: string;
    domain: string;
    title: string;
    metaDescription: string;
    ogTitle: string | null;
    ogDescription: string | null;
    ogImage: string | null;
    favicon: string | null;
    language: string | null;
  };
  headings: {
    h1: string[];
    h2: string[];
    h3: string[];
    h4: string[];
    h5: string[];
    h6: string[];
  };
  content: {
    mainText: string;
    wordCount: number;
    paragraphCount: number;
  };
  links: {
    internalCount: number;
    externalCount: number;
    ctaLinks: Array<{ text: string; href: string }>;
  };
  images: {
    totalCount: number;
    withAlt: number;
    withoutAlt: number;
    altTexts: string[];
  };
  ctas: {
    buttons: Array<{ text: string }>;
    forms: number;
    ctaPhrases: string[];
  };
  socialProof: {
    hasTestimonials: boolean;
    hasClientLogos: boolean;
    numbersFound: string[];
  };
  structuredData: Record<string, unknown>[] | null;
}

export interface WebsiteFeedback {
  pontuacao_geral: number;
  pontuacao_categorias: {
    proposta_valor: number;
    conteudo_copy: number;
    chamadas_acao: number;
    prova_social: number;
    estrutura_hierarquia: number;
  };
  proposta_valor: {
    analise: string;
    clareza?: string;
    diferenciacao?: string;
    pontos_fortes: string[];
    melhorias: string[];
  };
  conteudo_copy: {
    analise: string;
    tom_voz: string;
    nivel_persuasao: string;
    legibilidade?: string;
    dicas: string[];
  };
  chamadas_acao: {
    analise: string;
    ctas_encontrados: string[];
    visibilidade?: string;
    clareza_acoes?: string;
    melhorias: string[];
  };
  prova_social: {
    analise: string;
    elementos_encontrados: string[];
    ausentes?: string[];
    recomendacoes: string[];
  };
  estrutura_hierarquia: {
    analise: string;
    fluxo_informacao?: string;
    uso_headings?: string;
    pontos_fortes: string[];
    melhorias: string[];
  };
  acoes_prioritarias: Array<{
    titulo: string;
    descricao: string;
    prioridade: 'alta' | 'media' | 'baixa';
  }>;
}

export type WebsiteAnalysisRow = {
  id: string;
  user_id: string;
  website_url: string;
  status: string;
  scraped_data: { raw: string; extracted: ScrapedWebsiteData } | null;
  analysis_result: WebsiteFeedback | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
};

// Supabase's functions.invoke swallows the response body when the edge function
// returns a non-2xx status, leaving us with the unhelpful "Edge Function
// returned a non-2xx status code". This helper reads the JSON body from the
// FunctionsHttpError so we can surface the actual failure to the user.
async function extractFnErrorMessage(err: unknown, fallback: string): Promise<string> {
  if (err && typeof err === "object" && "context" in err) {
    const ctx = (err as { context: unknown }).context;
    if (ctx && typeof ctx === "object" && "json" in ctx && typeof (ctx as { json: unknown }).json === "function") {
      try {
        const body = await (ctx as { json: () => Promise<unknown> }).json();
        if (body && typeof body === "object" && "error" in body && typeof (body as { error: unknown }).error === "string") {
          return (body as { error: string }).error;
        }
      } catch {
        // Fall through to fallback below.
      }
    }
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useRunWebsiteAnalysis() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (url: string) => {
      const { data, error } = await supabase.functions.invoke(
        "maestro-website-analyze",
        { body: { url } }
      );

      if (error || data?.error) {
        const msg = error
          ? await extractFnErrorMessage(error, "Erro ao analisar website")
          : (data?.error as string);
        const err = new Error(msg) as Error & { userFacing?: boolean };
        // Scrape failures (SPA without SSR, blocked sites, timeouts) are
        // expected user-input issues, not bugs — keep them out of Sentry.
        err.userFacing = true;
        throw err;
      }

      return data as {
        success: boolean;
        analysis_id: string;
        url: string;
        data: ScrapedWebsiteData;
      };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maestro-website-analyses"] });
    },
  });
}

export function useWebsiteAnalysisHistory() {
  const { user } = useAuth();
  // Workspace compartilhado (BRL-223 Fase 2b): o histórico inclui análises dos sócios.
  const { memberIds } = useMaestroWorkspaceMembers();

  return useQuery({
    queryKey: ["maestro-website-analyses", user?.id, memberIds],
    queryFn: async (): Promise<WebsiteAnalysisRow[]> => {
      if (!user) return [];

      const { data, error } = await maestroClient
        .from("website_analyses")
        .select("*")
        .in("user_id", memberIds)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data as WebsiteAnalysisRow[]) || [];
    },
    enabled: !!user,
  });
}

export function useWebsiteAnalysisById(id: string | null) {
  return useQuery({
    queryKey: ["maestro-website-analysis", id],
    queryFn: async (): Promise<WebsiteAnalysisRow | null> => {
      if (!id) return null;

      const { data, error } = await maestroClient
        .from("website_analyses")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;
      return data as WebsiteAnalysisRow | null;
    },
    enabled: !!id,
  });
}

export function useGenerateWebsiteFeedback() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (analysisId: string) => {
      const { data, error } = await supabase.functions.invoke(
        "maestro-website-feedback",
        { body: { analysis_id: analysisId } }
      );

      if (error) throw new Error(error.message || "Erro ao gerar feedback");
      if (data?.error) throw new Error(data.error);

      return data as {
        success: boolean;
        analysis_id: string;
        feedback: WebsiteFeedback;
      };
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["maestro-website-analyses"] });
      queryClient.invalidateQueries({ queryKey: ["maestro-website-analysis", data.analysis_id] });
    },
  });
}
