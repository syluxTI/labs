import * as React from "react";
import { Check, X, AlertTriangle, Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";
import {
  checkPasswordLeaked,
  getPasswordStrength,
  validatePassword,
  LEAKED_PASSWORD_MESSAGE,
  REQUIREMENT_ISSUE_IDS,
  type PasswordContext,
} from "@/lib/password";

/** Estado consolidado da senha: política estrutural + vazamento (assíncrono). */
export interface PasswordCheck {
  /** Política estrutural cumprida (não espera o HIBP). */
  valid: boolean;
  /** Senha encontrada em vazamento público. */
  leaked: boolean;
  /** Consulta ao HIBP em andamento. */
  checkingLeak: boolean;
  /** valid && !leaked && !checkingLeak — é isto que deve liberar o submit. */
  acceptable: boolean;
  errors: string[];
}

/**
 * Roda a política localmente a cada tecla e consulta o HIBP com debounce.
 *
 * A consulta é debounced em 500ms pra não disparar uma requisição por tecla, e
 * cada nova senha aborta a anterior — sem isso uma resposta atrasada de uma
 * senha antiga sobrescreveria o resultado da atual.
 */
export function usePasswordCheck(
  password: string,
  context: PasswordContext = {},
): PasswordCheck {
  const [leaked, setLeaked] = React.useState(false);
  const [checkingLeak, setCheckingLeak] = React.useState(false);

  const { email, name, company } = context;
  const policy = React.useMemo(
    () => validatePassword(password, { email, name, company }),
    [password, email, name, company],
  );

  React.useEffect(() => {
    // Só gasta requisição em senha que já passou na política — senha curta
    // demais vai ser rejeitada de qualquer jeito.
    if (!policy.valid) {
      setLeaked(false);
      setCheckingLeak(false);
      return;
    }

    const controller = new AbortController();
    setCheckingLeak(true);

    const timer = setTimeout(async () => {
      const result = await checkPasswordLeaked(password, { signal: controller.signal });
      if (controller.signal.aborted) return;
      // `unavailable` cai como "não vazada": a política falha em aberto pra não
      // travar o cadastro quando o HIBP está fora do ar.
      setLeaked(result.leaked);
      setCheckingLeak(false);
    }, 500);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [password, policy.valid]);

  return {
    valid: policy.valid,
    leaked,
    checkingLeak,
    acceptable: policy.valid && !leaked && !checkingLeak,
    errors: leaked ? [...policy.errors, LEAKED_PASSWORD_MESSAGE] : policy.errors,
  };
}

const BAR_COLORS = [
  "bg-destructive",
  "bg-destructive",
  "bg-yellow-500",
  "bg-emerald-500",
  "bg-emerald-600",
];

const LABEL_COLORS = [
  "text-destructive",
  "text-destructive",
  "text-yellow-600 dark:text-yellow-500",
  "text-emerald-600 dark:text-emerald-500",
  "text-emerald-600 dark:text-emerald-500",
];

export interface PasswordStrengthMeterProps extends PasswordContext {
  password: string;
  /**
   * Resultado de `usePasswordCheck` do formulário pai. Passe sempre que o pai
   * já usa o hook pra liberar o submit — sem isso o medidor abre uma segunda
   * consulta ao HIBP em paralelo com a do pai.
   */
  check?: PasswordCheck;
  /** Esconde a lista de requisitos, deixando só a barra. */
  hideRequirements?: boolean;
  className?: string;
}

/**
 * Barra de força + checklist de requisitos + aviso de senha vazada.
 *
 * Some por completo enquanto o campo está vazio pra não poluir o formulário
 * antes do usuário digitar.
 */
export function PasswordStrengthMeter({
  password,
  email,
  name,
  company,
  check,
  hideRequirements = false,
  className,
}: PasswordStrengthMeterProps) {
  const context = React.useMemo(() => ({ email, name, company }), [email, name, company]);
  const { requirements, issues } = validatePassword(password, context);
  const strength = getPasswordStrength(password, context);
  // O hook roda sempre (regra dos hooks); quando o pai passa `check`, é o dele
  // que vale — mas aí o pai deve passar, senão são duas consultas ao HIBP.
  const ownCheck = usePasswordCheck(check ? "" : password, context);
  const { leaked, checkingLeak } = check ?? ownCheck;

  if (!password) return null;

  // Erros que o checklist não cobre (senha comum, sequência, dado pessoal).
  const extraErrors = issues
    .filter((issue) => !REQUIREMENT_ISSUE_IDS.has(issue.id))
    .map((issue) => issue.message);

  return (
    <div className={cn("space-y-2", className)} aria-live="polite">
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
          <div
            className={cn("h-full rounded-full transition-all duration-300", BAR_COLORS[strength.score])}
            style={{ width: `${Math.max(strength.percent, 8)}%` }}
          />
        </div>
        <span className={cn("text-xs font-medium capitalize", LABEL_COLORS[strength.score])}>
          {strength.label}
        </span>
      </div>

      {!hideRequirements && (
        <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
          {requirements.map((requirement) => (
            <li
              key={requirement.id}
              className={cn(
                "flex items-center gap-1.5 text-xs",
                requirement.met ? "text-emerald-600 dark:text-emerald-500" : "text-muted-foreground",
              )}
            >
              {requirement.met ? (
                <Check className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <X className="h-3.5 w-3.5 shrink-0" />
              )}
              {requirement.label}
            </li>
          ))}
        </ul>
      )}

      {extraErrors.map((error) => (
        <p key={error} className="flex items-start gap-1.5 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {error}
        </p>
      ))}

      {checkingLeak && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
          Verificando se a senha já vazou...
        </p>
      )}

      {leaked && !checkingLeak && (
        <p className="flex items-start gap-1.5 text-xs text-destructive">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          {LEAKED_PASSWORD_MESSAGE}
        </p>
      )}
    </div>
  );
}
