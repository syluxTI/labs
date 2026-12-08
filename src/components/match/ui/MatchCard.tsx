import { forwardRef } from "react";
import { cn } from "@/lib/utils";

// Card editorial do Match. Fundo branco, borda sutil, raio ~16px,
// sombra discreta; ao passar mouse eleva levemente.

interface MatchCardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Quando true, adiciona hover lift (translate + sombra azulada). */
  interactive?: boolean;
}

export const MatchCard = forwardRef<HTMLDivElement, MatchCardProps>(
  function MatchCard({ className, interactive, style, ...rest }, ref) {
    return (
      <div
        ref={ref}
        className={cn(
          "rounded-2xl border shadow-sm transition-all duration-200",
          interactive &&
            "hover:-translate-y-0.5 hover:shadow-[0_6px_20px_-8px_rgba(24,56,112,0.18)]",
          className,
        )}
        style={{
          background: "var(--match-white)",
          borderColor: "var(--match-border)",
          ...style,
        }}
        {...rest}
      />
    );
  },
);

export function MatchCardHeader({
  className,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pt-5 pb-3", className)} {...rest} />;
}

export function MatchCardContent({
  className,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 pb-5", className)} {...rest} />;
}

export function MatchCardFooter({
  className,
  ...rest
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("px-5 py-3 border-t flex items-center justify-between", className)}
      style={{ borderColor: "var(--match-border)" }}
      {...rest}
    />
  );
}

export function MatchCardTitle({
  className,
  ...rest
}: React.HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={cn(
        "font-sora font-bold tracking-tight text-[18px] leading-tight",
        className,
      )}
      style={{ color: "var(--match-grey-shadow)", letterSpacing: "-0.02em" }}
      {...rest}
    />
  );
}
