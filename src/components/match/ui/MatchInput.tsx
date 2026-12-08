import { forwardRef } from "react";
import { cn } from "@/lib/utils";

// Input padrão do Match. Borda sutil, raio 10px.

type MatchInputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const MatchInput = forwardRef<HTMLInputElement, MatchInputProps>(
  function MatchInput({ className, style, ...rest }, ref) {
    return (
      <input
        ref={ref}
        className={cn(
          "h-10 w-full rounded-[10px] border bg-white px-3 text-sm font-sora",
          "placeholder:text-[color:var(--match-grey-medium)] placeholder:opacity-70",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1",
          "disabled:opacity-60 disabled:cursor-not-allowed",
          className,
        )}
        style={{
          borderColor: "var(--match-border)",
          color: "var(--match-grey-shadow)",
          ...style,
        }}
        {...rest}
      />
    );
  },
);
