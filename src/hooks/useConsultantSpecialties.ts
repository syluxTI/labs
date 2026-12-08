import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Especialidade } from "@/lib/consultant-specialties";

/**
 * Especialidades de um consultor — shared.consultant_specialties.
 *
 * Consultores do CORE são especialistas por área, diferente dos generalistas
 * do Vanguard. Cada linha referencia uma especialidade do catálogo
 * shared.specialties (comercial, marketing, processos, rh,
 * planejamento_estrategico, financeiro); o pilar coberto é derivado via
 * `pilaresDeEspecialidades` (src/lib/consultant-specialties.ts). N:N: um
 * consultor pode ter mais de uma especialidade. A tabela vive em `shared`
 * para outros produtos poderem consumir a mesma informação.
 */
export function useConsultantSpecialties(
  userId: string | null | undefined,
  opts?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: ["consultant-specialties", userId],
    enabled: !!userId && (opts?.enabled ?? true),
    queryFn: async (): Promise<Especialidade[]> => {
      const { data, error } = await supabase
        .schema("shared")
        .from("consultant_specialties")
        .select("specialty")
        .eq("user_id", userId!);
      if (error) throw error;
      return (data ?? []).map((r) => r.specialty as Especialidade);
    },
  });
}

/**
 * Especialidades de TODOS os consultores de uma vez (RLS permite leitura
 * para qualquer staff interno). Usado pelas carteiras por consultor em
 * CoreCarteirasView (BRL-208), onde precisamos do mapa user_id →
 * especialidades de N consultores sem N queries.
 */
export function useAllConsultantSpecialties(opts?: { enabled?: boolean }) {
  return useQuery({
    queryKey: ["consultant-specialties", "all"],
    enabled: opts?.enabled ?? true,
    queryFn: async (): Promise<Map<string, Especialidade[]>> => {
      const { data, error } = await supabase
        .schema("shared")
        .from("consultant_specialties")
        .select("user_id, specialty");
      if (error) throw error;
      const map = new Map<string, Especialidade[]>();
      for (const row of data ?? []) {
        const list = map.get(row.user_id) ?? [];
        list.push(row.specialty as Especialidade);
        map.set(row.user_id, list);
      }
      return map;
    },
  });
}

/**
 * Substitui o conjunto de especialidades do consultor (delete + insert).
 * Escrita restrita a admin via RLS.
 */
export function useUpdateConsultantSpecialties() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      especialidades,
    }: {
      userId: string;
      especialidades: Especialidade[];
    }) => {
      const { error: deleteError } = await supabase
        .schema("shared")
        .from("consultant_specialties")
        .delete()
        .eq("user_id", userId);
      if (deleteError) throw deleteError;

      if (especialidades.length > 0) {
        const { error: insertError } = await supabase
          .schema("shared")
          .from("consultant_specialties")
          .insert(especialidades.map((specialty) => ({ user_id: userId, specialty })));
        if (insertError) throw insertError;
      }
    },
    onSuccess: (_data, { userId }) => {
      queryClient.invalidateQueries({ queryKey: ["consultant-specialties", userId] });
      queryClient.invalidateQueries({ queryKey: ["consultant-specialties", "all"] });
    },
  });
}
