import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";

/**
 * Cancela uma reunião do Vanguard pela equipe (Agenda › Cancelar). A edge
 * function `cancel-consulting-session` marca a sessão como cancelada, apaga o
 * convite do Google (consultor, cliente e gestores recebem o aviso) e devolve
 * a jornada da empresa para "aguardando agendamento" daquela reunião — para o
 * cliente poder marcar de novo.
 */

interface RespostaCancelamento {
  success?: boolean;
  convite_removido?: boolean;
  journey_status?: string | null;
  error?: string;
}

export function useCancelarReuniaoVanguard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (sessionId: string) => {
      const { data, error } = await invokeEdgeFunction<RespostaCancelamento>("cancel-consulting-session", {
        session_id: sessionId,
      });
      if (error) throw new Error(error.message || "Não foi possível cancelar a reunião.");
      if (!data?.success) throw new Error(data?.error || "Não foi possível cancelar a reunião.");
      return data;
    },
    onSuccess: (r) => {
      // Agenda da equipe, carteira/empresas do consultor e o pipeline (a
      // jornada da empresa pode ter voltado uma etapa).
      qc.invalidateQueries({ queryKey: ["cs-agenda-sessions"] });
      qc.invalidateQueries({ queryKey: ["consultor-companies"] });
      qc.invalidateQueries({ queryKey: ["pipeline-vanguard-companies"] });
      if (r.convite_removido === false) {
        toast.warning("Reunião cancelada, mas o convite não saiu da agenda Google.", {
          description: "Apague o evento manualmente no Google Agenda.",
        });
      } else {
        toast.success("Reunião cancelada. O convite saiu da agenda Google de todos.");
      }
    },
    onError: (e: Error) => toast.error(e.message),
  });
}
