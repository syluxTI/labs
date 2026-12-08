import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { maestroClient } from "@/integrations/supabase/maestro-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { useMaestroWorkspaceMembers } from "./useMaestroWorkspace";

export interface PlaceCandidate {
  placeId: string | null;
  title: string;
  address: string;
  city: string | null;
  state: string | null;
  phone: string | null;
  website: string | null;
  categoryName: string | null;
  totalScore: number | null;
  reviewsCount: number;
  url: string | null;
  location?: unknown;
}

export interface ReviewItem {
  stars: number | null;
  text: string;
  publishedAt: string | null;
  likesCount: number;
  reviewerName: string | null;
  reviewerReviewsCount: number | null;
  ownerResponse: string | null;
  url: string | null;
}

export interface ReviewsScrapedData {
  place: {
    title: string;
    address: string;
    city: string | null;
    state: string | null;
    phone: string | null;
    website: string | null;
    categoryName: string | null;
    totalScore: number | null;
    reviewsCountOnGoogle: number;
    url: string | null;
    placeId: string | null;
  };
  metrics: {
    reviewsScraped: number;
    textReviewCount: number;
    averageRating: number | null;
    starDistribution: Record<"1" | "2" | "3" | "4" | "5", number>;
    ownerReplyRate: number;
  };
  reviews: ReviewItem[];
}

export type GoogleReviewsAnalysisRow = {
  id: string;
  user_id: string;
  search_query: string;
  place_name: string | null;
  place_url: string | null;
  place_id: string | null;
  status: string;
  scraped_data: { raw: Record<string, unknown>; extracted: ReviewsScrapedData } | null;
  analysis_result: Record<string, unknown> | null;
  error_message: string | null;
  created_at: string;
  completed_at: string | null;
};

const POLL_INTERVAL_MS = 5_000; // 5s — Apify run statuses don't change faster than this
const MAX_POLL_DURATION_MS = 4 * 60 * 1000; // 4 min — slightly above the 3-min Apify cap so we still see the timeout error

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

// Apify's Maps scraper sometimes surfaces its run statusMessage (e.g. "Scraped
// in total 119 search pages.") as the error when the run finished but the
// dataset was empty — that's a "no results" state, not a real failure. Map
// those messages to something a user can act on.
const APIFY_NO_RESULTS_RE = /^Scraped in total .* (search )?pages?\.?$/i;
// Apify (or the gateway in front of it) sometimes returns a raw HTML 5xx
// response — e.g. "Apify dataset error (502): <html>...". Surface a
// retry-friendly message instead of dumping markup at the user.
const APIFY_HTTP_5XX_RE = /\b5\d{2}\b|Bad Gateway|Gateway Timeout|Service Unavailable/i;
function friendlyError(raw: string): string {
  if (APIFY_NO_RESULTS_RE.test(raw)) {
    return "Nenhum resultado encontrado. Tente refinar o nome da empresa ou incluir a cidade.";
  }
  if (APIFY_HTTP_5XX_RE.test(raw)) {
    return "O serviço de avaliações do Google está instável neste momento. Aguarde alguns minutos e tente novamente.";
  }
  return raw;
}

async function invokeFn<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke("maestro-google-reviews-analyze", { body });
  if (error) throw new Error(error.message || "Edge function error");
  if (data?.error) throw new Error(friendlyError(String(data.error)));
  return data as T;
}

export function useSearchPlaces() {
  return useMutation({
    mutationFn: async (query: string): Promise<{ candidates: PlaceCandidate[] }> => {
      const start = await invokeFn<{ run_id: string; dataset_id: string }>({
        action: "search_start",
        query,
      });

      const startedAt = Date.now();
      while (Date.now() - startedAt < MAX_POLL_DURATION_MS) {
        await sleep(POLL_INTERVAL_MS);
        const status = await invokeFn<{
          status: string;
          candidates?: PlaceCandidate[];
          error?: string;
        }>({
          action: "search_status",
          run_id: start.run_id,
          dataset_id: start.dataset_id,
        });

        if (status.status === "SUCCEEDED") {
          return { candidates: status.candidates || [] };
        }
      }

      throw new Error("Tempo esgotado — a busca demorou mais de 4 minutos.");
    },
  });
}

export function useFetchReviews() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (args: {
      placeUrl: string;
      placeName: string;
      placeId?: string | null;
      searchQuery?: string;
      maxReviews?: number;
    }): Promise<{ analysis_id: string; data: ReviewsScrapedData }> => {
      const start = await invokeFn<{ analysis_id: string; run_id: string; dataset_id: string }>({
        action: "fetch_start",
        placeUrl: args.placeUrl,
        placeName: args.placeName,
        placeId: args.placeId ?? null,
        searchQuery: args.searchQuery ?? args.placeName,
        maxReviews: args.maxReviews ?? 50,
      });

      const startedAt = Date.now();
      while (Date.now() - startedAt < MAX_POLL_DURATION_MS) {
        await sleep(POLL_INTERVAL_MS);
        const status = await invokeFn<{
          status: string;
          data?: ReviewsScrapedData;
          error?: string;
        }>({
          action: "fetch_status",
          analysis_id: start.analysis_id,
          run_id: start.run_id,
          dataset_id: start.dataset_id,
        });

        if (status.status === "SUCCEEDED" && status.data) {
          return { analysis_id: start.analysis_id, data: status.data };
        }
      }

      throw new Error("Tempo esgotado — a coleta de avaliações demorou mais de 4 minutos.");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["maestro-google-reviews-analyses"] });
    },
  });
}

export function useAnalysisHistory() {
  const { user } = useAuth();
  // Workspace compartilhado (BRL-223 Fase 2b): o histórico inclui análises dos sócios.
  const { memberIds } = useMaestroWorkspaceMembers();

  return useQuery({
    queryKey: ["maestro-google-reviews-analyses", user?.id, memberIds],
    queryFn: async (): Promise<GoogleReviewsAnalysisRow[]> => {
      if (!user) return [];

      const { data, error } = await maestroClient
        .from("google_reviews_analyses")
        .select("*")
        .in("user_id", memberIds)
        .order("created_at", { ascending: false });

      if (error) throw error;
      return (data as GoogleReviewsAnalysisRow[]) || [];
    },
    enabled: !!user,
  });
}

export function useAnalysisById(id: string | null) {
  return useQuery({
    queryKey: ["maestro-google-reviews-analysis", id],
    queryFn: async (): Promise<GoogleReviewsAnalysisRow | null> => {
      if (!id) return null;

      const { data, error } = await maestroClient
        .from("google_reviews_analyses")
        .select("*")
        .eq("id", id)
        .maybeSingle();

      if (error) throw error;
      return data as GoogleReviewsAnalysisRow | null;
    },
    enabled: !!id,
  });
}
