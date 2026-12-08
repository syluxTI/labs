import { type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { initials } from "../lib/format";

// Peças visuais básicas do PWA do Match.

export function CompanyAvatar({
  src,
  name,
  size = 48,
  ring = false,
  className,
}: {
  src?: string | null;
  name: string;
  size?: number;
  /** Anel em degradê navy, estilo "stories". */
  ring?: boolean;
  className?: string;
}) {
  const inner = src ? (
    <img
      src={src}
      alt={name}
      className="h-full w-full rounded-full bg-white object-cover"
      loading="lazy"
    />
  ) : (
    <div
      className="flex h-full w-full items-center justify-center rounded-full font-semibold text-white"
      style={{ background: "var(--match-navy-light)", fontSize: Math.max(11, size * 0.36) }}
    >
      {initials(name)}
    </div>
  );
  if (!ring) {
    return (
      <div className={cn("shrink-0 overflow-hidden rounded-full", className)} style={{ width: size, height: size }}>
        {inner}
      </div>
    );
  }
  return (
    <div
      className={cn("shrink-0 rounded-full p-[2.5px]", className)}
      style={{
        width: size,
        height: size,
        background: "linear-gradient(135deg, var(--match-navy) 0%, #4f7fd1 55%, #9cc0ff 100%)",
      }}
    >
      <div className="h-full w-full rounded-full bg-white p-[2px]">{inner}</div>
    </div>
  );
}

/** Cabeçalho de tela. `back` = mostra a seta (volta no histórico ou vai para o caminho). */
export function ScreenHeader({
  title,
  back,
  right,
  large = false,
  className,
}: {
  title: ReactNode;
  back?: boolean | string;
  right?: ReactNode;
  /** Título grande à esquerda (telas principais, estilo Instagram). */
  large?: boolean;
  className?: string;
}) {
  const navigate = useNavigate();
  return (
    <header
      className={cn(
        "sticky top-0 z-20 flex items-center gap-2 border-b border-[var(--match-border)] bg-white/95 px-3 backdrop-blur",
        "pt-[env(safe-area-inset-top)]",
        className,
      )}
    >
      <div className="flex h-14 w-full items-center gap-2">
        {back ? (
          <button
            type="button"
            aria-label="Voltar"
            onClick={() => (typeof back === "string" ? navigate(back) : navigate(-1))}
            className="-ml-1 flex h-10 w-10 items-center justify-center rounded-full active:bg-black/5"
          >
            <ChevronLeft className="h-6 w-6" />
          </button>
        ) : null}
        <h1
          className={cn(
            "min-w-0 flex-1 truncate font-semibold text-[var(--match-grey-shadow)]",
            large ? "text-[22px] font-bold" : "text-[17px]",
          )}
        >
          {title}
        </h1>
        {right ? <div className="flex items-center gap-1">{right}</div> : null}
      </div>
    </header>
  );
}

export function IconButton({
  label,
  onClick,
  children,
  className,
}: {
  label: string;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "flex h-10 w-10 items-center justify-center rounded-full text-[var(--match-grey-shadow)] active:bg-black/5",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function EmptyState({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-8 py-14 text-center">
      <div
        className="mb-4 flex h-16 w-16 items-center justify-center rounded-full"
        style={{ background: "var(--match-accent-soft)", color: "var(--match-navy)" }}
      >
        {icon}
      </div>
      <p className="text-base font-semibold text-[var(--match-grey-shadow)]">{title}</p>
      {children ? <div className="mt-1.5 text-sm text-[var(--match-grey-medium)]">{children}</div> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (v: T) => void;
  options: SegmentOption<T>[];
}) {
  return (
    <div role="tablist" className="flex rounded-full bg-[var(--match-page-bg)] p-1">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            type="button"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "flex flex-1 items-center justify-center gap-1.5 rounded-full px-3 py-2 text-[13px] font-semibold transition-colors",
              active ? "bg-white text-[var(--match-navy)] shadow-sm" : "text-[var(--match-grey-medium)]",
            )}
          >
            {o.label}
            {o.count ? (
              <span
                className={cn(
                  "min-w-[18px] rounded-full px-1.5 text-[11px] leading-[18px]",
                  active ? "bg-[var(--match-navy)] text-white" : "bg-black/10",
                )}
              >
                {o.count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Botão principal do app (cheio, navy, arredondado). */
export function PrimaryButton({
  children,
  onClick,
  disabled,
  loading,
  type = "button",
  className,
  variant = "solid",
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  type?: "button" | "submit";
  className?: string;
  variant?: "solid" | "outline" | "ghost" | "danger";
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      className={cn(
        "flex h-12 w-full items-center justify-center gap-2 rounded-full px-5 text-[15px] font-semibold transition-opacity disabled:opacity-50",
        variant === "solid" && "bg-[var(--match-navy)] text-white active:opacity-90",
        variant === "outline" && "border border-[var(--match-border)] bg-white text-[var(--match-grey-shadow)] active:bg-black/5",
        variant === "ghost" && "text-[var(--match-navy)] active:bg-black/5",
        variant === "danger" && "border border-red-200 bg-white text-red-600 active:bg-red-50",
        className,
      )}
    >
      {loading ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
      {children}
    </button>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <div className={cn("flex justify-center py-10", className)}>
      <Loader2 className="h-6 w-6 animate-spin text-[var(--match-navy)]" />
    </div>
  );
}

/** Lista de opções agrupadas em cartão (menus de perfil/configuração). */
export function MenuGroup({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <section className="px-4">
      {title ? (
        <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-[var(--match-grey-medium)]">
          {title}
        </h2>
      ) : null}
      <div className="divide-y divide-[var(--match-border)] overflow-hidden rounded-2xl border border-[var(--match-border)] bg-white">
        {children}
      </div>
    </section>
  );
}

export function MenuItem({
  icon,
  label,
  hint,
  onClick,
  right,
  danger,
}: {
  icon: ReactNode;
  label: string;
  hint?: string;
  onClick?: () => void;
  right?: ReactNode;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 px-4 py-3.5 text-left active:bg-black/5"
    >
      <span className={cn("shrink-0", danger ? "text-red-600" : "text-[var(--match-navy)]")}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className={cn("block text-[15px] font-medium", danger ? "text-red-600" : "text-[var(--match-grey-shadow)]")}>
          {label}
        </span>
        {hint ? <span className="block truncate text-xs text-[var(--match-grey-medium)]">{hint}</span> : null}
      </span>
      {right}
    </button>
  );
}

/** Campo de formulário com rótulo, contador e dica. */
export function Field({
  label,
  hint,
  count,
  max,
  children,
  required,
}: {
  label: string;
  hint?: ReactNode;
  count?: number;
  max?: number;
  children: ReactNode;
  required?: boolean;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="flex items-baseline justify-between text-sm font-semibold text-[var(--match-grey-shadow)]">
        <span>
          {label}
          {required ? <span className="text-red-600"> *</span> : null}
        </span>
        {max ? (
          <span className="text-xs font-normal text-[var(--match-grey-medium)]">
            {count ?? 0}/{max}
          </span>
        ) : null}
      </span>
      {children}
      {hint ? <span className="block text-xs text-[var(--match-grey-medium)]">{hint}</span> : null}
    </label>
  );
}

export const inputClass =
  "w-full rounded-xl border border-[var(--match-border)] bg-white px-4 py-3 text-[16px] text-[var(--match-grey-shadow)] outline-none placeholder:text-[#a0a4ab] focus:border-[var(--match-navy)] focus:ring-2 focus:ring-[var(--match-navy)]/15";
