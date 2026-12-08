import { CheckCircle2, Loader2 } from "lucide-react";
import type { AiValidationState } from "@/hooks/useAiFieldValidation";

// Feedback inline da validação via IA (useAiFieldValidation) — mesmo visual
// dos campos do onboarding do Maestro.
export function AiValidationHint({ validation }: { validation: AiValidationState }) {
  if (validation.state === "checking") {
    return (
      <p className="text-sm text-muted-foreground flex items-center gap-1.5">
        <Loader2 className="w-4 h-4 animate-spin" /> Verificando…
      </p>
    );
  }
  if (validation.state === "invalid" && validation.message) {
    return (
      <p className="text-sm font-medium text-destructive leading-snug">
        {validation.message}
      </p>
    );
  }
  if (validation.state === "valid") {
    return (
      <p className="text-sm text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
        <CheckCircle2 className="w-4 h-4" /> Tudo certo
      </p>
    );
  }
  return null;
}
