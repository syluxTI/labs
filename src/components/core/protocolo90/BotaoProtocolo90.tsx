import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Anel90 } from "./basicos";

export function BotaoProtocolo90({ to, ativo, onNavigate }: { to: string; ativo: boolean; onNavigate?: () => void }) {
  return (
    <Link
      to={to}
      onClick={onNavigate}
      aria-current={ativo ? "page" : undefined}
      aria-label="Protocolo 90s"
      className={cn(
        "group relative block overflow-hidden rounded-2xl border p-3 text-left transition-all",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        ativo
          ? "border-core-brand bg-core-brand text-primary-foreground shadow-core-md"
          : "border-core-brand/40 bg-core-brand-soft text-foreground hover:border-core-brand hover:shadow-core-md",
      )}
    >
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute -right-6 -top-8 h-24 w-24 rounded-full blur-2xl transition-opacity",
          ativo ? "bg-white/30" : "bg-core-brand/40 opacity-70 group-hover:opacity-100",
        )}
      />
      <span className="relative flex items-center gap-3">
        <span className={cn("relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", ativo ? "bg-white/15 text-primary-foreground" : "bg-card text-core-brand-ink shadow-core-sm")}>
          <Anel90 className="h-8 w-8" valor={75} />
          {!ativo ? <span aria-hidden className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-core-brand ring-2 ring-core-brand-soft motion-safe:animate-pulse" /> : null}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold leading-tight tracking-tight">Protocolo 90s</span>
          <span className={cn("block truncate text-[11.5px] leading-snug", ativo ? "text-primary-foreground/80" : "text-muted-foreground")}>Atendimento em 90 segundos</span>
        </span>
        <ArrowRight className={cn("h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5", ativo ? "text-primary-foreground/80" : "text-core-brand-ink")} aria-hidden />
      </span>
    </Link>
  );
}
