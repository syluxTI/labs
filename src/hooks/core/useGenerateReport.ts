import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { edgeFunctionErrorMessage } from "@/lib/edge-function-error";
import type { Pilar } from "@/lib/core-methodology";

/**
 * Generic hook to invoke a CORE report-generation Edge Function.
 * The function is expected to:
 *   - read domain data from the DB
 *   - call Claude with a document-specific system prompt
 *   - persist an artifact row whose content.report matches a known schema
 *
 * Returns the invoker so the caller can show the generated payload right away.
 */
export function useGenerateReport<TReport>(functionName: string) {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (payload: {
      cycle_id: string;
      pilar?: Pilar;
      /** A versão gerada já sai publicada (assinada) — ver `publicarAoGerar` do ReportActions. */
      publicar?: boolean;
    }): Promise<TReport> => {
      const { data, error } = await supabase.functions.invoke(functionName, {
        body: payload,
      });
      // Non-2xx vem como FunctionsHttpError com message genérica ("Edge
      // Function returned a non-2xx status code"); o motivo real (ex.: "Matriz
      // de decisão ainda não calculada…") está no corpo da resposta.
      if (error) {
        throw new Error(await edgeFunctionErrorMessage(error, error.message));
      }
      if (data?.error) throw new Error(data.error);
      // Funções assíncronas (ex.: generate-core-diagnostico) respondem
      // { accepted: true } na hora e geram em background — o report chega
      // depois, via polling do artifact.
      return (data.report ?? data) as TReport;
    },
    onSuccess: (data, variables) => {
      qc.invalidateQueries({
        queryKey: ["core", "artifacts", variables.cycle_id],
      });
      const aceito = (data as { accepted?: boolean } | null)?.accepted;
      toast({
        title: aceito ? "Geração iniciada" : "Relatório gerado",
        description: aceito
          ? "O documento está sendo escrito e fica pronto em 2 a 4 minutos."
          : "O documento foi criado e está pronto para download.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao gerar relatório",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}
