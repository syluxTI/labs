import { useCallback, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

// Validação de qualidade via IA para campos de texto livre — mesmo padrão do
// onboarding do Maestro (MaestroEnrollment): dispara no blur, mostra feedback
// inline (AiValidationHint) e re-checa no submit. Fail-open: erro de rede/IA
// nunca bloqueia o save; só bloqueia quando a IA responde explicitamente
// valid=false.

export type AiValidationState = {
  state: "idle" | "checking" | "valid" | "invalid";
  message?: string;
};

type ValidationResult = { valid: boolean; message?: string };

export function useAiFieldValidation(functionName: string) {
  const [validation, setValidation] = useState<AiValidationState>({ state: "idle" });
  const lastCheckedRef = useRef<string>("");
  const inFlightRef = useRef<{ value: string; promise: Promise<ValidationResult> } | null>(null);

  const validate = useCallback(
    (raw: string): Promise<ValidationResult> => {
      const value = raw.trim();
      if (!value) {
        lastCheckedRef.current = "";
        inFlightRef.current = null;
        setValidation({ state: "idle" });
        return Promise.resolve({ valid: false, message: "Campo vazio." });
      }
      setValidation({ state: "checking" });
      lastCheckedRef.current = value;
      const promise = (async (): Promise<ValidationResult> => {
        try {
          const { data, error } = await supabase.functions.invoke(functionName, {
            body: { value },
          });
          // Resposta de um valor antigo (usuário editou enquanto verificava): descarta.
          if (lastCheckedRef.current !== value) return { valid: true };
          if (error) {
            setValidation({ state: "idle" });
            return { valid: true };
          }
          const isValid = data?.valid !== false;
          const message = typeof data?.reason === "string" ? data.reason : undefined;
          setValidation({ state: isValid ? "valid" : "invalid", message });
          return { valid: isValid, message };
        } catch {
          if (lastCheckedRef.current !== value) return { valid: true };
          setValidation({ state: "idle" });
          return { valid: true };
        } finally {
          if (inFlightRef.current?.value === value) inFlightRef.current = null;
        }
      })();
      inFlightRef.current = { value, promise };
      return promise;
    },
    [functionName],
  );

  // Gate de submit: reaproveita a checagem em andamento (o blur do textarea
  // dispara antes do clique no botão) ou o veredito do valor já checado;
  // só valida de novo se o valor mudou.
  const ensureValid = useCallback(
    async (raw: string): Promise<ValidationResult> => {
      const value = raw.trim();
      if (inFlightRef.current?.value === value) return inFlightRef.current.promise;
      if (lastCheckedRef.current === value) {
        if (validation.state === "valid") return { valid: true };
        if (validation.state === "invalid") {
          return { valid: false, message: validation.message };
        }
      }
      return validate(raw);
    },
    [validation, validate],
  );

  const reset = useCallback(() => {
    lastCheckedRef.current = "";
    inFlightRef.current = null;
    setValidation({ state: "idle" });
  }, []);

  return { validation, validate, ensureValid, reset };
}
