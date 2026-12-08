import * as React from "react";
import { cn } from "@/lib/utils";

// Input com prefixo IMUTÁVEL ("@" para handles de redes, "https://" para
// sites — BRL-310). O prefixo é só visual: o value guarda apenas o que o
// usuário digita; o caller normaliza colagens (ex.: tirar "@" ou "https://"
// duplicados) no onChange e recompõe o valor completo no submit.
export interface PrefixedInputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  prefix: string;
}

export const PrefixedInput = React.forwardRef<HTMLInputElement, PrefixedInputProps>(
  ({ prefix, className, ...props }, ref) => (
    <div
      className={cn(
        "flex h-10 w-full items-center rounded-md border border-input bg-background text-base ring-offset-background",
        "focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 md:text-sm",
        className,
      )}
    >
      <span className="select-none pl-3 text-muted-foreground">{prefix}</span>
      <input
        ref={ref}
        className="h-full w-full rounded-md bg-transparent py-2 pl-1 pr-3 outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50"
        {...props}
      />
    </div>
  ),
);
PrefixedInput.displayName = "PrefixedInput";

/** Normaliza o que o usuário digita/cola num campo com prefixo "@". */
export function stripHandlePrefix(value: string): string {
  return value.replace(/^@+/, "");
}

/** Normaliza o que o usuário digita/cola num campo com prefixo "https://". */
export function stripUrlPrefix(value: string): string {
  return value.replace(/^https?:\/\//i, "");
}
