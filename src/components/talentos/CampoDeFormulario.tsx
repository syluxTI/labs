import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface CampoProps {
  id: string;
  rotulo: string;
  dica?: string;
  obrigatorio?: boolean;
  children: ReactNode;
  className?: string;
}

export function Campo({ id, rotulo, dica, obrigatorio, children, className }: CampoProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      <label
        htmlFor={id}
        className="block text-[0.75rem] font-medium text-[var(--tal-ink-2)]"
      >
        {rotulo}
        {obrigatorio && <span className="ml-1 text-[var(--tal-alert)]">*</span>}
      </label>
      {children}
      {dica && <p className="tal-micro text-[var(--tal-ink-2)]">{dica}</p>}
    </div>
  );
}

export function GradeDeCampos({
  children,
  colunas = 2,
  className,
}: {
  children: ReactNode;
  colunas?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "grid gap-3",
        colunas === 1 ? "grid-cols-1" : colunas === 2 ? "sm:grid-cols-2" : "sm:grid-cols-3",
        className,
      )}
    >
      {children}
    </div>
  );
}
