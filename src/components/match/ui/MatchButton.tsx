import { forwardRef } from "react";
import { Slot } from "@radix-ui/react-slot";
import { cn } from "@/lib/utils";

// Botão padrão do Match. 3 variantes:
//   primary:   azul-marinho navy. CTA principal.
//   secondary: branco com borda. Ações secundárias.
//   ghost:     sem fundo, só texto. Ações terciárias / cancelar.

type MatchButtonVariant = "primary" | "secondary" | "ghost";
type MatchButtonSize = "sm" | "md" | "lg";

interface MatchButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: MatchButtonVariant;
  size?: MatchButtonSize;
  asChild?: boolean;
}

const SIZES: Record<MatchButtonSize, string> = {
  sm: "h-8 px-3 text-xs",
  md: "h-10 px-4 text-sm",
  lg: "h-12 px-6 text-base",
};

export const MatchButton = forwardRef<HTMLButtonElement, MatchButtonProps>(
  function MatchButton(
    { variant = "primary", size = "md", className, asChild, ...rest },
    ref,
  ) {
    const Comp = asChild ? Slot : "button";
    const base =
      "inline-flex items-center justify-center gap-2 rounded-[10px] font-sora font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed";

    const variantClass = {
      primary: "text-white shadow-sm hover:shadow",
      secondary: "border bg-white",
      ghost: "bg-transparent",
    }[variant];

    const style: React.CSSProperties =
      variant === "primary"
        ? {
            background: "var(--match-navy)",
            color: "var(--match-white)",
          }
        : variant === "secondary"
          ? {
              borderColor: "var(--match-border)",
              color: "var(--match-grey-shadow)",
              background: "var(--match-white)",
            }
          : {
              color: "var(--match-grey-shadow)",
            };

    return (
      <Comp
        ref={ref}
        className={cn(base, SIZES[size], variantClass, className)}
        style={style}
        data-match-button={variant}
        {...rest}
      />
    );
  },
);
