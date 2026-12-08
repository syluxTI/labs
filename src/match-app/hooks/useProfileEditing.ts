import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";
import { MY_PROFILE_KEY, PROFILES_KEY } from "@/hooks/match/match-helpers";

// Edição do perfil em passos: cada passo grava só os próprios campos (o
// upsert do editor web regrava o perfil inteiro + produtos). O primeiro passo
// salvo cria o perfil (rascunho).

/** Campos que o cliente edita. Tags e programa são da equipe BRL. */
export type ProfilePatch = Partial<{
  display_name: string | null;
  pitch: string | null;
  featured_image_url: string | null;
  banner_image_url: string | null;
  whatsapp_contact: string | null;
  email_contact: string | null;
  website: string | null;
  instagram: string | null;
  google_place_id: string | null;
  google_place_name: string | null;
  google_place_address: string | null;
  google_place_url: string | null;
  place_ra: string | null;
  /** Setor da empresa (match.industries). */
  industry_id: string | null;
  is_published: boolean;
}>;

export function useSaveMyProfile(opts: { silent?: boolean } = {}) {
  const qc = useQueryClient();
  const { company, user } = useAuthContext();

  return useMutation({
    mutationFn: async (patch: ProfilePatch): Promise<string> => {
      if (!company?.id) throw new Error("Empresa não identificada");
      const { data: existing, error: readErr } = await (matchClient as any)
        .from("profiles")
        .select("id, is_published")
        .eq("company_id", company.id)
        .maybeSingle();
      if (readErr) throw readErr;

      const row: Record<string, unknown> = { ...patch, last_edited_by: user?.id ?? null };
      if ("is_published" in patch) {
        if (existing?.is_published && !patch.is_published) row.unpublished_at = new Date().toISOString();
        else if (patch.is_published) row.unpublished_at = null;
      }

      const query = existing
        ? (matchClient as any).from("profiles").update(row).eq("company_id", company.id)
        : (matchClient as any).from("profiles").insert({ ...row, company_id: company.id });
      const { data, error } = await query.select("id").single();
      if (error) {
        if (String(error.message).includes("published_has_contact")) {
          throw new Error("Para publicar, informe um WhatsApp ou e-mail.");
        }
        throw error;
      }
      return (data as { id: string }).id;
    },
    onSuccess: () => {
      if (!opts.silent) toast.success("Salvo");
      qc.invalidateQueries({ queryKey: MY_PROFILE_KEY });
      qc.invalidateQueries({ queryKey: PROFILES_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Não foi possível salvar"),
  });
}
