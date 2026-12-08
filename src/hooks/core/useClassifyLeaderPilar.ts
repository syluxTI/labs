import { useCallback, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { Pilar } from "@/lib/core-methodology";

/**
 * Estado da validação de descrição de líder por pilar, alimentado pela
 * edge function `core-classify-leader-pilar` (Claude Haiku).
 *
 * Mesma forma usada inline na ImersaoPage há algum tempo — extraída pra
 * hook quando a Execução Guiada precisou reusar exatamente o mesmo gate
 * pra confirmar líderes definitivos. Mantém a UX: stale responses são
 * descartadas, repeated calls com o mesmo texto são deduped.
 */
export type PilarValidation =
  | { state: "idle" }
  | { state: "checking" }
  | { state: "valid"; pilar: Pilar; message?: string }
  | { state: "invalid"; message: string };

export interface ValidateVerdict {
  valid: boolean;
  pilar?: Pilar;
  message: string;
}

export interface ClassifyLeaderPilar {
  state: PilarValidation;
  /** Submete a descrição pra classificação. Atualiza `state` durante e ao fim. */
  validate: (description: string) => Promise<ValidateVerdict>;
  /** Volta o state pra `idle` (use quando o user limpa o campo). */
  reset: () => void;
}

export function useClassifyLeaderPilar(): ClassifyLeaderPilar {
  const [state, setState] = useState<PilarValidation>({ state: "idle" });
  // Ref vs state: precisa ser sincrônico pra descartar respostas que
  // chegam depois que o usuário já mudou o texto.
  const lastCheckedRef = useRef<string>("");

  const validate = useCallback(
    async (raw: string): Promise<ValidateVerdict> => {
      const value = raw.trim();
      if (!value) {
        lastCheckedRef.current = "";
        setState({ state: "idle" });
        return { valid: false, message: "Descreva o que essa pessoa faz." };
      }
      setState({ state: "checking" });
      lastCheckedRef.current = value;
      try {
        const { data, error } = await supabase.functions.invoke(
          "core-classify-leader-pilar",
          { body: { description: value } },
        );
        // Stale: usuário continuou digitando depois desta chamada.
        if (lastCheckedRef.current !== value) {
          return { valid: false, message: "stale" };
        }
        if (error) {
          const message =
            "Não conseguimos classificar agora. Tente novamente em alguns segundos.";
          setState({ state: "invalid", message });
          return { valid: false, message };
        }
        if (data?.valid === true && typeof data.pilar === "string") {
          const pilar = data.pilar as Pilar;
          const message =
            typeof data.reason === "string" ? data.reason : undefined;
          setState({ state: "valid", pilar, message });
          return { valid: true, pilar, message: message ?? "" };
        }
        const message =
          typeof data?.reason === "string" && data.reason
            ? data.reason
            : "Descrição não casou com nenhum pilar. Detalhe melhor o que essa pessoa faz.";
        setState({ state: "invalid", message });
        return { valid: false, message };
      } catch {
        if (lastCheckedRef.current !== value) {
          return { valid: false, message: "stale" };
        }
        const message =
          "Não conseguimos classificar agora. Tente novamente em alguns segundos.";
        setState({ state: "invalid", message });
        return { valid: false, message };
      }
    },
    [],
  );

  const reset = useCallback(() => {
    lastCheckedRef.current = "";
    setState({ state: "idle" });
  }, []);

  return { state, validate, reset };
}
