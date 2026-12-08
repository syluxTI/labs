import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";

// Hook do branding do Match (singleton em match.branding). Aplicado via CSS
// vars no .match-theme. Defaults (null) significam usar tema padrão do Match.

const BRANDING_KEY = ["match-branding"] as const;

export interface MatchBranding {
  logo_url: string | null;
  logo_light_url: string | null;
  logo_dark_url: string | null;
  icon_url: string | null;
  tagline: string | null;
  navy_color: string | null;
  navy_light_color: string | null;
  grey_medium_color: string | null;
  grey_shadow_color: string | null;
  page_bg_color: string | null;
  border_color: string | null;
  success_color: string | null;
  sidebar_bg: string | null;
  canvas_bg: string | null;
  primary_color: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

export const MATCH_BRANDING_DEFAULTS = {
  navy_color: "#183870",
  navy_light_color: "#2a5197",
  grey_medium_color: "#686868",
  grey_shadow_color: "#2b2b2b",
  page_bg_color: "#f4f5f7",
  border_color: "#e3e6eb",
  success_color: "#2e7d4f",
  tagline: "Conecta · Impulsiona · Fatura",
} as const;

export function useMatchBranding() {
  return useQuery({
    queryKey: BRANDING_KEY,
    queryFn: async (): Promise<MatchBranding> => {
      const { data, error } = await (matchClient as any)
        .from("branding")
        .select("*")
        .eq("id", true)
        .maybeSingle();
      if (error) throw error;
      return (
        (data as MatchBranding | null) ?? {
          logo_url: null,
          logo_light_url: null,
          logo_dark_url: null,
          icon_url: null,
          tagline: null,
          navy_color: null,
          navy_light_color: null,
          grey_medium_color: null,
          grey_shadow_color: null,
          page_bg_color: null,
          border_color: null,
          success_color: null,
          sidebar_bg: null,
          canvas_bg: null,
          primary_color: null,
          updated_at: null,
          updated_by: null,
        }
      );
    },
    staleTime: 60_000,
  });
}

export function useUpdateMatchBranding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<Omit<MatchBranding, "updated_at" | "updated_by">>) => {
      const { error } = await (matchClient as any)
        .from("branding")
        .update(patch)
        .eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Branding atualizado");
      qc.invalidateQueries({ queryKey: BRANDING_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar branding"),
  });
}

export function useResetMatchBranding() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { error } = await (matchClient as any)
        .from("branding")
        .update({
          logo_url: null,
          logo_light_url: null,
          logo_dark_url: null,
          icon_url: null,
          tagline: null,
          navy_color: null,
          navy_light_color: null,
          grey_medium_color: null,
          grey_shadow_color: null,
          page_bg_color: null,
          border_color: null,
          success_color: null,
          sidebar_bg: null,
          canvas_bg: null,
          primary_color: null,
        })
        .eq("id", true);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Branding restaurado ao padrão");
      qc.invalidateQueries({ queryKey: BRANDING_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao restaurar"),
  });
}
