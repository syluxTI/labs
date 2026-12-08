import { repetirConsulta } from "@/lib/talentos/consulta";
import { useQuery } from "@tanstack/react-query";
import { talentosClient } from "@/integrations/supabase/talentos-client";
import type { TalentosPainel } from "@/integrations/supabase/talentos-types";

export const CHAVE_PAINEL = ["talentos", "painel"] as const;

export type JanelaDoPainel = "3m" | "6m" | "12m";

export const JANELAS: { id: JanelaDoPainel; rotulo: string; meses: number }[] = [
  { id: "3m", rotulo: "3 meses", meses: 3 },
  { id: "6m", rotulo: "6 meses", meses: 6 },
  { id: "12m", rotulo: "1 ano", meses: 12 },
];

export function periodoDaJanela(janela: JanelaDoPainel): { de: string; ate: string } {
  const meses = JANELAS.find((j) => j.id === janela)?.meses ?? 3;
  const ate = new Date();
  const de = new Date(ate.getFullYear(), ate.getMonth() - (meses - 1), 1);
  return { de: de.toISOString().slice(0, 10), ate: ate.toISOString().slice(0, 10) };
}

export function usePainel(janela: JanelaDoPainel = "3m") {
  const { de, ate } = periodoDaJanela(janela);
  return useQuery({
    queryKey: [...CHAVE_PAINEL, de, ate],
    queryFn: async (): Promise<TalentosPainel> => {
      const { data, error } = await talentosClient.rpc("painel", { _de: de, _ate: ate });
      if (error) throw error;
      return data as TalentosPainel;
    },
    retry: repetirConsulta,
    staleTime: 60 * 1000,
  });
}
