import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { academiaTable, ACADEMIA_KEY } from "./academiaDb";

export interface EntregavelConfig {
  entregavel_id: string;
  bloqueado: boolean;
}

export type BloqueiosDeEntregavel = Record<string, boolean>;

export const BLOQUEIO_PADRAO: BloqueiosDeEntregavel = {
  "diagnostico-final": true,
};

const ENTREGAVEIS_CONFIG_KEY = [ACADEMIA_KEY, "entregaveis-config"] as const;

export function useEntregaveisBloqueados() {
  return useQuery({
    queryKey: ENTREGAVEIS_CONFIG_KEY,
    queryFn: async (): Promise<BloqueiosDeEntregavel> => {
      const { data, error } = await academiaTable("entregaveis_config").select(
        "entregavel_id, bloqueado",
      );
      if (error) throw error;
      const mapa: BloqueiosDeEntregavel = {};
      for (const linha of (data ?? []) as EntregavelConfig[]) {
        mapa[linha.entregavel_id] = linha.bloqueado;
      }
      return mapa;
    },
  });
}

export function useDefinirBloqueioDoEntregavel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      entregavelId,
      bloqueado,
    }: {
      entregavelId: string;
      bloqueado: boolean;
    }) => {
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await academiaTable("entregaveis_config").upsert(
        {
          entregavel_id: entregavelId,
          bloqueado,
          updated_by: userData.user?.id ?? null,
        },
        { onConflict: "entregavel_id" },
      );
      if (error) throw error;
      return { entregavelId, bloqueado };
    },
    onSuccess: ({ bloqueado }) => {
      qc.invalidateQueries({ queryKey: ENTREGAVEIS_CONFIG_KEY });
      toast.success(bloqueado ? "Entregável bloqueado" : "Entregável liberado");
    },
    onError: (err: Error) => {
      toast.error(err.message || "Não deu para mudar o bloqueio");
    },
  });
}
