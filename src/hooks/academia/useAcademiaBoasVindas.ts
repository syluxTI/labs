import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { academiaRpc, academiaTable, ACADEMIA_KEY } from "./academiaDb";
import type { Etapa } from "./useAcademiaJornada";

export interface BoasVindasPasso {
  id: string;
  title: string;
  subtitle: string | null;
  body: string | null;
  panda_video_url: string;
  panda_video_id: string | null;
  thumbnail_url: string | null;
  order_index: number;
  is_published: boolean;
}

const BV_KEY = [ACADEMIA_KEY, "boas-vindas"] as const;

export function useBoasVindasPassos() {
  return useQuery({
    queryKey: BV_KEY,
    queryFn: async (): Promise<BoasVindasPasso[]> => {
      const { data, error } = await academiaTable("boas_vindas_passos")
        .select("*")
        .order("order_index", { ascending: true });
      if (error) throw error;
      return (data ?? []) as BoasVindasPasso[];
    },
  });
}

export function useBoasVindasConfirmados() {
  const { profile } = useAuthContext();
  return useQuery({
    queryKey: [...BV_KEY, "progresso", profile?.id],
    queryFn: async (): Promise<Set<string>> => {
      // `.eq("user_id", ...)` não é redundante com a RLS: a policy permite
      // `is_staff()`, porque a equipe precisa ler o progresso dos alunos para
      // acompanhar. Sem filtro, quem é do time via a tela do ALUNO enxergava o
      // progresso somado de todo mundo. RLS diz o que PODE ser lido; a consulta
      // diz de quem é o dado pedido.
      const { data, error } = await academiaTable("boas_vindas_progresso")
        .select("passo_id")
        .eq("user_id", profile!.id);
      if (error) throw error;
      return new Set(((data ?? []) as { passo_id: string }[]).map((p) => p.passo_id));
    },
    enabled: !!profile?.id,
  });
}

export function useConfirmarPasso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (passoId: string): Promise<Etapa> => {
      const { data, error } = await academiaRpc("confirmar_passo_boas_vindas", {
        p_passo_id: passoId,
      });
      if (error) throw error;
      return data as Etapa;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...BV_KEY, "progresso"] });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "minha-matricula"] });
      // As abas da sidebar vêm de `minha_jornada()`; sem invalidar, o cadeado
      // do diagnóstico só reagiria na próxima navegação.
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "minha-jornada"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao confirmar"),
  });
}

export function useDesconfirmarPasso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (passoId: string): Promise<Etapa> => {
      const { data, error } = await academiaRpc("desconfirmar_passo_boas_vindas", {
        p_passo_id: passoId,
      });
      if (error) throw error;
      return data as Etapa;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: [...BV_KEY, "progresso"] });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "minha-matricula"] });
      qc.invalidateQueries({ queryKey: [ACADEMIA_KEY, "minha-jornada"] });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao desmarcar"),
  });
}

// ── Admin ──────────────────────────────────────────────────────────

export type PassoInput = Omit<BoasVindasPasso, "id" | "order_index"> & { id?: string };

export function useSavePasso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: PassoInput) => {
      const { id, ...campos } = input;
      if (id) {
        const { error } = await academiaTable("boas_vindas_passos").update(campos).eq("id", id);
        if (error) throw error;
        return;
      }
      const { data: last, error: maxErr } = await academiaTable("boas_vindas_passos")
        .select("order_index")
        .order("order_index", { ascending: false })
        .limit(1);
      if (maxErr) throw maxErr;
      const next = ((last?.[0]?.order_index as number | undefined) ?? -1) + 1;
      const { error } = await academiaTable("boas_vindas_passos").insert({
        ...campos,
        order_index: next,
      });
      if (error) throw error;
    },
    onSuccess: () => {
      toast.success("Passo salvo");
      qc.invalidateQueries({ queryKey: BV_KEY });
    },
    onError: (err: Error) => toast.error(err.message || "Erro ao salvar passo"),
  });
}

export function useDeletePasso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await academiaTable("boas_vindas_passos").delete().eq("id", id);
      if (error) {
        // FK RESTRICT do progresso: algum aluno já confirmou este passo.
        if ((error as { code?: string }).code === "23503") {
          throw new Error(
            "Alunos já confirmaram este passo, então ele não pode ser apagado. Despublique-o.",
          );
        }
        throw error;
      }
    },
    onSuccess: () => {
      toast.success("Passo excluído");
      qc.invalidateQueries({ queryKey: BV_KEY });
    },
    onError: (err: Error) => toast.error(err.message),
  });
}

export function useReorderPassos() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await academiaRpc("reorder_boas_vindas", { p_ids: ids });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: BV_KEY }),
    onError: (err: Error) => toast.error(err.message || "Erro ao reordenar"),
  });
}
