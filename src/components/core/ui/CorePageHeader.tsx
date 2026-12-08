import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { FASE_LABELS, type Fase } from "@/lib/core-methodology";
import { FASE_ICONS, TOTAL_FASES, faseNumero } from "@/lib/core/journey";
import { useTemaDoCliente } from "@/hooks/core/useTemaDoCliente";
import { cn } from "@/lib/utils";

interface CorePageHeaderProps {
  /** Fase da página — gera o sobretítulo "Fase N de 6 · Nome" com o ícone. */
  fase?: Fase;
  /** Sobretítulo livre, quando a página não é de uma fase (ex.: "Visão geral"). */
  eyebrow?: ReactNode;
  eyebrowIcon?: LucideIcon;
  title: ReactNode;
  description?: ReactNode;
  /** Slot à direita — status, badges, botões da página. */
  actions?: ReactNode;
  /** Link discreto acima do título, para sub-páginas (ex.: Kanban → Execução). */
  back?: { to: string; label: string };
  /** Conteúdo extra abaixo da descrição (chips de estado, avisos curtos). */
  children?: ReactNode;
  className?: string;
}

/**
 * Cabeçalho único das páginas do CORE.
 *
 * Toda página de fase abre do mesmo jeito — onde estou na jornada, o que é
 * esta tela, o que dá pra fazer aqui — em vez de cada uma inventar o seu
 * `<header>`. A navegação principal é a sidebar; o `back` só aparece em
 * sub-páginas, como trilha de volta para o hub da fase.
 *
 * Dentro da visão do cliente (líder nas ferramentas da Execução) assume a
 * escala do design system dele — o mesmo `CabecalhoDaPagina` do Mapa.
 */
export function CorePageHeader({
  fase,
  eyebrow,
  eyebrowIcon,
  title,
  description,
  actions,
  back,
  children,
  className,
}: CorePageHeaderProps) {
  const cliente = useTemaDoCliente() !== null;
  const Icon = eyebrowIcon ?? (fase ? FASE_ICONS[fase] : undefined);
  // Quando o título já é o nome da fase, o sobretítulo não o repete.
  const titleIsFase = fase !== undefined && title === FASE_LABELS[fase];
  const eyebrowContent =
    eyebrow ??
    (fase ? (
      <>
        Fase {faseNumero(fase)} de {TOTAL_FASES}
        {titleIsFase ? null : (
          <>
            <span aria-hidden className="opacity-50">
              ·
            </span>
            {FASE_LABELS[fase]}
          </>
        )}
      </>
    ) : null);

  return (
    <header className={cn("space-y-3", className)}>
      {back ? (
        <Link
          to={back.to}
          className={cn(
            "group inline-flex items-center gap-1.5 font-medium text-muted-foreground transition-colors hover:text-foreground",
            cliente ? "text-sm" : "text-xs",
          )}
        >
          <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
          {back.label}
        </Link>
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
        <div className="min-w-0 max-w-3xl space-y-2">
          {eyebrowContent ? (
            <p
              className={cn(
                "inline-flex items-center gap-1.5",
                cliente
                  ? "text-sm font-medium text-core-brand-ink"
                  : "text-[11px] font-semibold uppercase tracking-[0.12em] text-primary",
              )}
            >
              {Icon ? (
                <Icon className={cliente ? "h-4 w-4" : "h-3.5 w-3.5"} aria-hidden />
              ) : null}
              {eyebrowContent}
            </p>
          ) : null}
          <h1
            className={cn(
              "font-semibold tracking-tight",
              cliente
                ? "text-[26px] leading-tight md:text-[32px]"
                : "text-2xl md:text-[1.75rem] md:leading-9",
            )}
          >
            {title}
          </h1>
          {description ? (
            <p
              className={cn(
                "leading-relaxed text-muted-foreground",
                cliente ? "text-[15px]" : "text-sm",
              )}
            >
              {description}
            </p>
          ) : null}
          {children}
        </div>
        {actions ? (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {actions}
          </div>
        ) : null}
      </div>
    </header>
  );
}
