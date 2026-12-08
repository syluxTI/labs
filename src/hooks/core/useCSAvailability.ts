import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { invokeEdgeFunction } from "@/integrations/supabase/invoke";
import { useToast } from "@/hooks/use-toast";

/**
 * Authenticated CS-pool availability + dono interview booking.
 *
 * The CS pool feeds both the public leader booking page (token-based)
 * and the authenticated owner-facing dono booking flow. This hook is the
 * authenticated side — it asks core-get-cs-availability for the next 21
 * days of pool slots and exposes useBookDonoInterview to consume them.
 */
export interface CSPoolSlot {
  available_date: string;
  start_time: string;
  end_time: string;
}

export interface CSAvailabilityResult {
  slots: CSPoolSlot[];
}

const csAvailabilityKey = (
  engagementId: string | undefined,
  purpose: "entrevista" | "devolutiva" = "entrevista",
) => ["core", "cs-availability", engagementId ?? "any", purpose] as const;

export function useCSAvailability(engagementId: string | undefined) {
  return useQuery({
    queryKey: csAvailabilityKey(engagementId),
    queryFn: async (): Promise<CSAvailabilityResult> => {
      const { data, error } = await invokeEdgeFunction(
        "core-get-cs-availability",
        { engagement_id: engagementId },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return {
        slots: (data?.slots ?? []) as CSPoolSlot[],
      };
    },
    enabled: !!engagementId,
    staleTime: 30_000,
  });
}

export function useBookDonoInterview() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagement_id: string;
      session_date: string;
      start_time: string;
      end_time: string;
    }) => {
      const { data, error } = await invokeEdgeFunction(
        "core-book-dono-interview",
        payload,
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      qc.invalidateQueries({
        queryKey: csAvailabilityKey(variables.engagement_id),
      });
      const hostName = (data as { host_name?: string | null })?.host_name;
      toast({
        title: "Entrevista agendada",
        description: hostName
          ? `Sua entrevista será com ${hostName}. Você receberá um convite por email com o link do Google Meet.`
          : "Você receberá um convite por email com o link do Google Meet.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao agendar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Horários da apresentação do Diagnóstico (devolutiva).
 *
 * Mesmo endpoint da entrevista, com `purpose: "devolutiva"` — o servidor
 * recorta o pool nas consultoras responsáveis pelo Diagnóstico. Chave de
 * cache separada porque o conjunto de slots é outro.
 */
export function useDevolutivaAvailability(
  engagementId: string | undefined,
  options: { enabled?: boolean; days?: number } = {},
) {
  const { days } = options;
  return useQuery({
    // `days` entra na chave: a janela cresce com a carência à frente, e sem
    // isso a primeira resposta (curta) ficaria cacheada para a longa.
    queryKey: [...csAvailabilityKey(engagementId, "devolutiva"), days ?? null],
    queryFn: async (): Promise<CSAvailabilityResult> => {
      const { data, error } = await invokeEdgeFunction<{
        slots?: CSPoolSlot[];
        error?: string;
      }>("core-get-cs-availability", {
        engagement_id: engagementId,
        purpose: "devolutiva",
        ...(days ? { days } : {}),
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return { slots: data?.slots ?? [] };
    },
    // Sem ciclo elegível não há o que buscar: evita bater no endpoint em toda
    // tela de cliente que ainda está na Imersão.
    enabled: !!engagementId && options.enabled !== false,
    staleTime: 30_000,
  });
}

export function useBookDevolutiva() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      engagement_id: string;
      session_date: string;
      start_time: string;
      end_time: string;
    }) => {
      const { data, error } = await invokeEdgeFunction<{
        host_name?: string | null;
        error?: string;
      }>("core-book-devolutiva", payload);
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      return data;
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({ queryKey: ["core", "meetings"] });
      qc.invalidateQueries({
        queryKey: csAvailabilityKey(variables.engagement_id, "devolutiva"),
      });
      const hostName = data?.host_name;
      toast({
        title: "Apresentação agendada",
        description: hostName
          ? `Sua apresentação será com ${hostName}. Você receberá um convite por email com o link do Google Meet.`
          : "Você receberá um convite por email com o link do Google Meet.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao agendar",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
