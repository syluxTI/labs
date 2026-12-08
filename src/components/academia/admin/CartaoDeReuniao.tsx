import { format } from "date-fns";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { ReuniaoDaAgenda } from "@/hooks/academia/useAcademiaAgenda";

const STATUS_ROTULO: Record<string, string> = {
  scheduled: "Marcada",
  confirmed: "Confirmada",
  completed: "Realizada",
  cancelled: "Cancelada",
  no_show: "Não compareceu",
};

export function CartaoDeReuniao({
  reuniao,
  onAbrir,
  mostrarData,
}: {
  reuniao: ReuniaoDaAgenda;
  onAbrir: () => void;
  mostrarData?: boolean;
}) {
  const cancelada = reuniao.status === "cancelled";
  return (
    <button
      onClick={onAbrir}
      className={cn(
        "w-full rounded-lg border p-3 text-left transition-colors hover:bg-accent",
        cancelada ? "border-dashed opacity-60" : "border-border",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className={cn("truncate text-sm font-medium", cancelada && "line-through")}>
            {reuniao.aluno_nome || "Aluno"}
          </p>
          <p className="truncate text-xs text-muted-foreground">{reuniao.empresa || "—"}</p>
        </div>
        <span className="shrink-0 text-xs text-muted-foreground">
          {mostrarData ? `${format(new Date(`${reuniao.session_date}T00:00`), "dd/MM")} · ` : ""}
          {reuniao.start_time.slice(0, 5)}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        <Badge variant={cancelada ? "destructive" : "secondary"} className="text-[10px]">
          {STATUS_ROTULO[reuniao.status] ?? reuniao.status}
        </Badge>
        {reuniao.was_rescheduled ? (
          <Badge variant="outline" className="text-[10px]">Remarcada</Badge>
        ) : null}
        {reuniao.kind === "cs" ? (
          <Badge variant="outline" className="text-[10px]">Conversa</Badge>
        ) : null}
        {reuniao.professor_nome ? (
          <Badge variant="outline" className="text-[10px]">{reuniao.professor_nome}</Badge>
        ) : null}
      </div>
    </button>
  );
}
