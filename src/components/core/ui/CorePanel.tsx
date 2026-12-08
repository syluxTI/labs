import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTemaDoCliente } from "@/hooks/core/useTemaDoCliente";
import { cn } from "@/lib/utils";

/**
 * Peças de layout do CORE — o mesmo painel, o mesmo cabeçalho de seção e o
 * mesmo estado vazio em todas as telas (cliente e staff).
 *
 * `CorePageHeader` abre a página; `CoreSectionHeader` separa blocos dentro
 * dela; `CorePanel` é o cartão com título/ícone/ação; `CoreEmptyState` é o
 * "ainda não há nada aqui" tracejado.
 *
 * No shell do staff renderizam em `.core-theme.dark`. Dentro da visão do
 * cliente (há um tema do cliente no contexto) assumem o desenho do design
 * system dele — cantos maiores, sombra suave, ícone em ouro legível no
 * claro — para as ferramentas do líder combinarem com o Mapa e o Plano.
 */

/** Link discreto de ação ("Abrir Kanban →") para cabeçalhos de seção/painel. */
export function CoreActionLink({ to, label }: { to: string; label: string }) {
  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      className="shrink-0 text-muted-foreground hover:text-foreground"
    >
      <Link to={to}>
        {label} <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </Button>
  );
}

/** Título de um bloco dentro da página: ícone amarelo + título + apoio. */
export function CoreSectionHeader({
  icon: Icon,
  title,
  description,
  action,
  actionTo,
  actionLabel,
  className,
}: {
  icon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  /** Slot livre à direita (botões, filtros). */
  action?: ReactNode;
  /** Atalho: vira um `CoreActionLink`. */
  actionTo?: string;
  actionLabel?: string;
  className?: string;
}) {
  const cliente = useTemaDoCliente() !== null;
  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-3",
        className,
      )}
    >
      <div className="min-w-0">
        <h2
          className={cn(
            "flex items-center gap-2 font-semibold",
            cliente ? "text-lg tracking-tight" : "text-base",
          )}
        >
          {Icon ? (
            <Icon
              className={cn(
                "h-4 w-4 shrink-0",
                cliente ? "text-core-brand-ink" : "text-primary",
              )}
            />
          ) : null}
          {title}
        </h2>
        {description ? (
          <p className="mt-1 text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action ??
        (actionTo && actionLabel ? (
          <CoreActionLink to={actionTo} label={actionLabel} />
        ) : null)}
    </div>
  );
}

/**
 * Cartão padrão: cabeçalho (ícone + título + descrição + ação) e corpo.
 * Estático de propósito — sem o hover-shadow do `<Card>` do shadcn, que
 * sugere clique onde não há.
 */
export function CorePanel({
  icon: Icon,
  iconClassName,
  title,
  description,
  action,
  footer,
  children,
  className,
  bodyClassName,
  "aria-label": ariaLabel,
}: {
  icon?: LucideIcon;
  /** Cor do ícone quando não é o amarelo padrão (ex.: alerta em âmbar). */
  iconClassName?: string;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** Rodapé com borda superior — CTAs, "ver todos". */
  footer?: ReactNode;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
  "aria-label"?: string;
}) {
  const cliente = useTemaDoCliente() !== null;
  const hasHeader = title || description || action;
  return (
    <section
      aria-label={ariaLabel}
      className={cn(
        "flex flex-col border border-border bg-card",
        cliente ? "rounded-2xl shadow-core-sm" : "rounded-xl",
        className,
      )}
    >
      {hasHeader ? (
        // flex-wrap: no mobile uma ação longa desce para baixo do título em
        // vez de espremê-lo.
        <div
          className={cn(
            "flex flex-wrap items-start justify-between gap-x-3 gap-y-2 pb-4",
            cliente ? "p-6" : "p-5",
          )}
        >
          <div className="min-w-0">
            {title ? (
              <h2
                className={cn(
                  "flex items-center gap-2 font-semibold",
                  cliente ? "text-[15px]" : "text-base",
                )}
              >
                {Icon ? (
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      cliente ? "text-core-brand-ink" : "text-primary",
                      iconClassName,
                    )}
                  />
                ) : null}
                {title}
              </h2>
            ) : null}
            {description ? (
              <p
                className={cn(
                  "mt-1 text-muted-foreground",
                  cliente ? "text-[13px]" : "text-xs",
                )}
              >
                {description}
              </p>
            ) : null}
          </div>
          {action}
        </div>
      ) : null}
      {children !== undefined && children !== null ? (
        <div
          className={cn(
            "flex-1",
            cliente ? "px-6 pb-6" : "px-5 pb-5",
            !hasHeader && (cliente ? "pt-6" : "pt-5"),
            bodyClassName,
          )}
        >
          {children}
        </div>
      ) : null}
      {footer ? (
        <div className={cn("border-t border-border py-4", cliente ? "px-6" : "px-5")}>
          {footer}
        </div>
      ) : null}
    </section>
  );
}

/** "Ainda não há nada aqui" — tracejado, centralizado, com CTA opcional. */
export function CoreEmptyState({
  icon: Icon,
  title,
  children,
  action,
  className,
}: {
  icon?: LucideIcon;
  title?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const cliente = useTemaDoCliente() !== null;
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-3 border border-dashed border-border px-6 py-10 text-center",
        cliente ? "rounded-2xl" : "rounded-xl",
        className,
      )}
    >
      {Icon ? (
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="h-5 w-5" />
        </span>
      ) : null}
      {title ? <p className="text-sm font-medium">{title}</p> : null}
      {children ? (
        <div className="max-w-md text-sm text-muted-foreground">{children}</div>
      ) : null}
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
