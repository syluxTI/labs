import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { matchClient } from "@/integrations/supabase/match-client";
import { useAuthContext } from "@/contexts/AuthContext";

// Hooks pra team/permissions do Match. 3 levels (super_admin > admin >
// moderator) controlam o que cada um pode fazer dentro de /match/admin.

const TEAM_KEY = ["match-team"] as const;
const MY_LEVEL_KEY = ["match-my-level"] as const;

export type MatchTeamLevel = "super_admin" | "admin" | "moderator";

export const MATCH_LEVEL_LABELS: Record<MatchTeamLevel, string> = {
  super_admin: "Super Admin",
  admin: "Admin",
  moderator: "Moderador",
};

export const MATCH_LEVEL_DESCRIPTIONS: Record<MatchTeamLevel, string> = {
  super_admin: "Tudo, inclusive promover/rebaixar outros admins.",
  admin: "Gerencia membros, matches, indicações, perfis e notificações. Não mexe em outros admins.",
  moderator: "Edita só notificações e perfis. Não promove ninguém.",
};

export interface MatchTeamMember {
  user_id: string;
  email: string | null;
  full_name: string | null;
  level: MatchTeamLevel;
  granted_at: string;
  granted_by: string | null;
  notes: string | null;
}

export function useMatchTeam() {
  return useQuery({
    queryKey: TEAM_KEY,
    queryFn: async (): Promise<MatchTeamMember[]> => {
      const { data: team, error } = await (matchClient as any)
        .from("team")
        .select("*")
        .order("granted_at", { ascending: true });
      if (error) throw error;
      const rows = (team ?? []) as Array<{
        user_id: string;
        level: MatchTeamLevel;
        granted_at: string;
        granted_by: string | null;
        notes: string | null;
      }>;
      if (rows.length === 0) return [];

      const userIds = rows.map((r) => r.user_id);
      const { data: profiles } = await supabase
        .schema("shared")
        .from("profiles")
        .select("id, email, full_name")
        .in("id", userIds);
      const profById = new Map(
        ((profiles ?? []) as Array<{ id: string; email: string | null; full_name: string | null }>).map(
          (p) => [p.id, p],
        ),
      );

      return rows.map((r) => {
        const p = profById.get(r.user_id);
        return {
          user_id: r.user_id,
          email: p?.email ?? null,
          full_name: p?.full_name ?? null,
          level: r.level,
          granted_at: r.granted_at,
          granted_by: r.granted_by,
          notes: r.notes,
        };
      });
    },
  });
}

/** Retorna o nivel do user logado no Match (ou null se não está no team). */
export function useMyMatchLevel() {
  const { user } = useAuthContext();
  return useQuery({
    queryKey: [...MY_LEVEL_KEY, user?.id],
    enabled: !!user?.id,
    queryFn: async (): Promise<MatchTeamLevel | null> => {
      if (!user?.id) return null;
      const { data } = await (matchClient as any)
        .from("team")
        .select("level")
        .eq("user_id", user.id)
        .maybeSingle();
      return ((data as { level?: MatchTeamLevel } | null)?.level ?? null);
    },
    staleTime: 60_000,
  });
}

/** Adiciona um user ao team com level X. */
export function useAddMatchTeamMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { userId: string; level: MatchTeamLevel; notes?: string | null }) => {
      const { error } = await (matchClient as any).from("team").insert({
        user_id: params.userId,
        level: params.level,
        notes: params.notes ?? null,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Membro adicionado ao time");
      qc.invalidateQueries({ queryKey: TEAM_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao adicionar membro"),
  });
}

/** Promove/rebaixa um membro existente. */
export function useUpdateMatchTeamLevel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (params: { userId: string; level: MatchTeamLevel }) => {
      const { error } = await (matchClient as any)
        .from("team")
        .update({ level: params.level })
        .eq("user_id", params.userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Permissão atualizada");
      qc.invalidateQueries({ queryKey: TEAM_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao atualizar permissão"),
  });
}

/** Remove um user do team. */
export function useRemoveMatchTeamMember() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await (matchClient as any).from("team").delete().eq("user_id", userId);
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Membro removido do time");
      qc.invalidateQueries({ queryKey: TEAM_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao remover membro"),
  });
}

/** Lista users da plataforma pra Combobox de "Adicionar ao time". */
export function useUsersPicker() {
  return useQuery({
    queryKey: ["users-picker"],
    queryFn: async () => {
      const { data, error } = await supabase
        .schema("shared")
        .from("profiles")
        .select("id, email, full_name")
        .order("full_name", { ascending: true })
        .limit(500);
      if (error) throw error;
      return (data ?? []) as Array<{
        id: string;
        email: string | null;
        full_name: string | null;
      }>;
    },
  });
}
