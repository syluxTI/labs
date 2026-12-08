import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Activity,
  Target,
  PlayCircle,
  Video,
  ListChecks,
  TrendingDown,
  UserCog,
  RotateCcw,
  Sliders,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCompanyDetails } from "@/hooks/useCompanyDetails";
import {
  useHealthScoreEvents,
  useAdjustHealthScore,
  useReverseHealthEvent,
  type HealthScoreEvent,
} from "@/hooks/useHealthScore";

interface ClienteHealthProps {
  companyId: string;
}

type SourceMeta = { label: string; icon: typeof Target; className: string };

const FALLBACK_SOURCE_META: SourceMeta = {
  label: "Evento",
  icon: Activity,
  className: "bg-muted text-muted-foreground border-border",
};

const SOURCE_META: Record<
  HealthScoreEvent["source_table"],
  SourceMeta
> = {
  planning_action: {
    label: "Ação do plano",
    icon: Target,
    className: "bg-emerald-500/10 text-emerald-600 border-emerald-500/30",
  },
  trilha_completion: {
    label: "Aula",
    icon: PlayCircle,
    className: "bg-blue-500/10 text-blue-600 border-blue-500/30",
  },
  trilha_video_progress: {
    label: "Vídeo da trilha",
    icon: Video,
    className: "bg-sky-500/10 text-sky-600 border-sky-500/30",
  },
  trilha_atividade: {
    label: "Atividade da trilha",
    icon: ListChecks,
    className: "bg-indigo-500/10 text-indigo-600 border-indigo-500/30",
  },
  decay: {
    label: "Inatividade",
    icon: TrendingDown,
    className: "bg-amber-500/10 text-amber-600 border-amber-500/30",
  },
  cs_adjustment: {
    label: "Ajuste CS",
    icon: UserCog,
    className: "bg-purple-500/10 text-purple-600 border-purple-500/30",
  },
};

function getHealthScoreColor(score: number) {
  if (score >= 70) return "text-[#93000E] border-[#93000E]/30 bg-[#93000E]/10";
  if (score >= 50) return "text-muted-foreground border-[#686868]/30 bg-[#686868]/10";
  return "text-red-500 border-red-500/30 bg-red-500/10";
}

function actorName(profile: HealthScoreEvent["created_by_profile"]) {
  if (!profile) return "Sistema";
  return profile.full_name || profile.email;
}

export function ClienteHealth({ companyId }: ClienteHealthProps) {
  const { isStaff } = useAuthContext();
  const { company } = useCompanyDetails(companyId);
  const { data: events = [], isLoading } = useHealthScoreEvents(companyId);
  const adjustMutation = useAdjustHealthScore(companyId);
  const reverseMutation = useReverseHealthEvent(companyId);

  const [adjustOpen, setAdjustOpen] = useState(false);
  const [reverseTarget, setReverseTarget] = useState<HealthScoreEvent | null>(null);

  const score = company?.health_score ?? 50;

  const handleAdjust = async (delta: number, reason: string) => {
    try {
      await adjustMutation.mutateAsync({ delta, reason });
      toast.success("Health score ajustado");
      setAdjustOpen(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao ajustar";
      toast.error(message);
    }
  };

  const handleReverse = async (eventId: string, reason: string) => {
    try {
      await reverseMutation.mutateAsync({ eventId, reason });
      toast.success("Evento revertido");
      setReverseTarget(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Erro ao reverter";
      toast.error(message);
    }
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div
                className={cn(
                  "flex flex-col items-center justify-center w-24 h-24 rounded-xl border-2",
                  getHealthScoreColor(score),
                )}
              >
                <span className="text-3xl font-bold">{score}</span>
                <span className="text-[10px] uppercase tracking-wider opacity-80">
                  Health Score
                </span>
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium flex items-center gap-1.5">
                  <Activity className="w-4 h-4" />
                  Engajamento do cliente
                </p>
                <p className="text-xs text-muted-foreground max-w-md">
                  Cresce com ações do plano (+5), aulas concluídas (+3),
                  vídeos das trilhas (+1 aos 50% e +2 aos 100%) e atividades
                  obrigatórias respondidas (+2 por aula). Cai -2/dia após 7
                  dias sem engajamento. CS pode ajustar e reverter eventos.
                </p>
              </div>
            </div>
            {isStaff && (
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => setAdjustOpen(true)}
              >
                <Sliders className="w-3.5 h-3.5" />
                Ajustar score
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Activity className="w-4 h-4" />
            Histórico
            <span className="text-xs text-muted-foreground font-normal">
              ({events.length} {events.length === 1 ? "evento" : "eventos"})
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : events.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Activity className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p className="text-sm">Nenhum evento registrado ainda.</p>
            </div>
          ) : (
            <div className="space-y-2">
              {events.map((event) => (
                <EventRow
                  key={event.id}
                  event={event}
                  canReverse={isStaff && event.delta < 0 && !event.reversed_at}
                  onReverseClick={() => setReverseTarget(event)}
                />
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <AdjustDialog
        open={adjustOpen}
        onOpenChange={setAdjustOpen}
        onSubmit={handleAdjust}
        isPending={adjustMutation.isPending}
      />

      <ReverseDialog
        event={reverseTarget}
        onOpenChange={(open) => !open && setReverseTarget(null)}
        onSubmit={handleReverse}
        isPending={reverseMutation.isPending}
      />
    </div>
  );
}

function EventRow({
  event,
  canReverse,
  onReverseClick,
}: {
  event: HealthScoreEvent;
  canReverse: boolean;
  onReverseClick: () => void;
}) {
  const meta = SOURCE_META[event.source_table] ?? FALLBACK_SOURCE_META;
  const Icon = meta.icon;
  const reversed = !!event.reversed_at;
  const positive = event.delta > 0;

  return (
    <div
      className={cn(
        "flex items-start gap-3 p-3 rounded-lg border bg-card",
        reversed && "opacity-60",
      )}
    >
      <div
        className={cn(
          "w-8 h-8 rounded-lg flex items-center justify-center shrink-0 border",
          meta.className,
        )}
      >
        <Icon className="w-4 h-4" />
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-0.5">
          <Badge variant="outline" className="text-[10px]">
            {meta.label}
          </Badge>
          <span
            className={cn(
              "text-sm font-semibold tabular-nums",
              reversed && "line-through",
              !reversed && positive && "text-emerald-600",
              !reversed && !positive && "text-red-500",
            )}
          >
            {positive ? "+" : ""}
            {event.delta}
          </span>
          <span className="text-[11px] text-muted-foreground">
            {format(new Date(event.created_at), "dd/MM/yyyy 'às' HH:mm", {
              locale: ptBR,
            })}
          </span>
          {event.created_by_profile && (
            <span className="text-[11px] text-muted-foreground">
              · por {actorName(event.created_by_profile)}
            </span>
          )}
        </div>
        <p className="text-sm text-foreground/90">{event.reason}</p>
        {reversed && event.reversed_at && (
          <p className="text-[11px] text-muted-foreground mt-1">
            Revertido por {actorName(event.reversed_by_profile)} em{" "}
            {format(new Date(event.reversed_at), "dd/MM/yyyy 'às' HH:mm", {
              locale: ptBR,
            })}
            {event.reversed_reason && (
              <>
                {" "}
                — <span className="italic">{event.reversed_reason}</span>
              </>
            )}
          </p>
        )}
      </div>

      {canReverse && (
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 text-xs shrink-0"
          onClick={onReverseClick}
        >
          <RotateCcw className="w-3 h-3" />
          Reverter
        </Button>
      )}
    </div>
  );
}

function AdjustDialog({
  open,
  onOpenChange,
  onSubmit,
  isPending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (delta: number, reason: string) => void;
  isPending: boolean;
}) {
  const [delta, setDelta] = useState<number>(5);
  const [reason, setReason] = useState("");

  const handleClose = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setDelta(5);
      setReason("");
    }
  };

  const valid =
    Number.isFinite(delta) &&
    delta !== 0 &&
    delta >= -20 &&
    delta <= 20 &&
    reason.trim().length > 0;

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Ajustar Health Score</DialogTitle>
          <DialogDescription>
            Soma um delta entre -20 e +20 ao score atual. Use para compensar
            penalidades injustas (ex: cliente em viagem) ou registrar um boost
            justificado.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-2">
            <label className="text-xs text-muted-foreground">Delta</label>
            <Input
              type="number"
              min={-20}
              max={20}
              step={1}
              value={delta}
              onChange={(e) => setDelta(parseInt(e.target.value, 10) || 0)}
            />
            <p className="text-[11px] text-muted-foreground">
              Positivo aumenta o score; negativo diminui. Não pode ser zero.
            </p>
          </div>

          <div className="space-y-2">
            <label className="text-xs text-muted-foreground">
              Justificativa
            </label>
            <Textarea
              placeholder="Ex: Cliente justificou ausência por viagem corporativa de 10 dias."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleClose(false)} disabled={isPending}>
            Cancelar
          </Button>
          <Button
            onClick={() => onSubmit(delta, reason.trim())}
            disabled={!valid || isPending}
          >
            {isPending ? "Salvando…" : "Aplicar ajuste"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ReverseDialog({
  event,
  onOpenChange,
  onSubmit,
  isPending,
}: {
  event: HealthScoreEvent | null;
  onOpenChange: (open: boolean) => void;
  onSubmit: (eventId: string, reason: string) => void;
  isPending: boolean;
}) {
  const [reason, setReason] = useState("");

  const handleClose = (next: boolean) => {
    onOpenChange(next);
    if (!next) setReason("");
  };

  const valid = !!event && reason.trim().length > 0;

  return (
    <Dialog open={!!event} onOpenChange={handleClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reverter penalidade</DialogTitle>
          <DialogDescription>
            {event && (
              <>
                Cancela este evento e devolve <strong>{Math.abs(event.delta)}</strong>{" "}
                ponto{Math.abs(event.delta) > 1 ? "s" : ""} ao score. O evento
                fica visível no log com sua justificativa.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {event && (
            <div className="text-xs p-3 rounded-md bg-muted/50 border">
              <p className="font-medium">{event.reason}</p>
              <p className="text-muted-foreground mt-1">
                {format(new Date(event.created_at), "dd/MM/yyyy 'às' HH:mm", {
                  locale: ptBR,
                })}{" "}
                · {event.delta} pontos
              </p>
            </div>
          )}

          <div className="space-y-2">
            <label className="text-xs text-muted-foreground">
              Motivo da reversão
            </label>
            <Textarea
              placeholder="Ex: Cliente esteve em viagem corporativa entre 15/04 e 25/04."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              className="resize-none"
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => handleClose(false)} disabled={isPending}>
            Cancelar
          </Button>
          <Button
            onClick={() => event && onSubmit(event.id, reason.trim())}
            disabled={!valid || isPending}
          >
            {isPending ? "Revertendo…" : "Reverter evento"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
