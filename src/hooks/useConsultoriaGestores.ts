import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";
import { useAuthContext } from "@/contexts/AuthContext";

/**
 * Gestor(a) da consultoria (shared.consultoria_gestores): entra como
 * convidado(a) em toda reunião do Vanguard e do CORE no Google Agenda e abre
 * as agendas da plataforma vendo a de todos os consultores. Quem marca e
 * desmarca é o admin — no painel do consultor (carteiras) ou em Hub › Usuários
 * › Equipe, que alcança também contas que não são consultoras — pela edge
 * function `consultoria-gestores`, que também acerta as reuniões futuras já
 * marcadas.
 */

export const CONSULTORIA_GESTORES_KEY = ["consultoria-gestores"] as const;

/** ids de quem é gestor(a). A leitura é liberada para a equipe interna. */
export function useConsultoriaGestores() {
  return useQuery({
    queryKey: CONSULTORIA_GESTORES_KEY,
    staleTime: 5 * 60_000,
    queryFn: async (): Promise<string[]> => {
      // Tabela nova, ainda fora dos tipos gerados do Supabase.
      const { data, error } = await (supabase as any)
        .schema("shared")
        .from("consultoria_gestores")
        .select("user_id");
      if (error) throw error;
      return ((data ?? []) as Array<{ user_id: string }>).map((r) => r.user_id);
    },
  });
}

export function useIsGestorConsultoria(): boolean {
  const { user } = useAuthContext();
  const { data } = useConsultoriaGestores();
  return !!user?.id && (data ?? []).includes(user.id);
}

/**
 * Para o(a) gestor(a), a agenda abre na visão de todos. A lista de gestores
 * chega depois do primeiro render, então o ajuste acontece uma vez, quando ela
 * chega — trocar o filtro depois disso fica com o usuário.
 */
export function useAbrirAgendaComoGestor(abrirTodos: () => void): boolean {
  const isGestor = useIsGestorConsultoria();
  const aplicado = useRef(false);
  useEffect(() => {
    if (isGestor && !aplicado.current) {
      aplicado.current = true;
      abrirTodos();
    }
  }, [isGestor, abrirTodos]);
  return isGestor;
}

export interface ResumoGestorReunioes {
  total: number;
  atualizadas: number;
  sem_mudanca: number;
  sem_evento: number;
  falhas: number;
}

export function useDefinirGestorConsultoria() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (vars: { userId: string; gestor: boolean }) => {
      const { data, error } = await invokeEdgeFunction<{
        success?: boolean;
        reunioes?: ResumoGestorReunioes;
        aviso?: string;
        error?: string;
      }>("consultoria-gestores", { user_id: vars.userId, gestor: vars.gestor });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return { reunioes: data?.reunioes ?? null, aviso: data?.aviso ?? null };
    },
    onSettled: () => qc.invalidateQueries({ queryKey: CONSULTORIA_GESTORES_KEY }),
  });
}

/** Toasts do resultado de marcar/desmarcar (painel do consultor e Hub › Usuários). */
export function avisarResultadoGestor(
  nome: string,
  gestor: boolean,
  res: { reunioes: ResumoGestorReunioes | null; aviso: string | null },
) {
  if (res.aviso) {
    toast.warning(res.aviso);
    return;
  }
  const n = res.reunioes?.atualizadas ?? 0;
  toast.success(
    gestor
      ? `${nome} agora é gestor(a) da consultoria${n ? ` — entrou em ${n} reunião(ões) já marcada(s)` : ""}`
      : `${nome} deixou de ser gestor(a) da consultoria${n ? ` — saiu de ${n} reunião(ões) futura(s)` : ""}`,
  );
  if (res.reunioes?.falhas) {
    toast.warning(
      `${res.reunioes.falhas} reunião(ões) não foram atualizadas no Google. Para tentar de novo, desmarque e marque outra vez.`,
    );
  }
}
