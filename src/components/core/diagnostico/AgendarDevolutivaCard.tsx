import { Link } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CalendarCheck, Lock, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Chip } from "@/components/core/ui/dense";
import { cn } from "@/lib/utils";
import { useDevolutivaGate } from "@/hooks/core/useDevolutivaGate";
import {
  DEVOLUTIVA_BLOCK_SHORT,
  DEVOLUTIVA_BLOCK_TEXT,
} from "@/lib/core/devolutiva-copy";

/**
 * Card de entrada da apresentação do Diagnóstico, na fase 2.
 *
 * Três estados, e o bloqueado é o que mais importa: em vez de sumir, ele diz
 * o que falta e — na carência — a data em que libera. Botão que desaparece
 * sem explicação vira chamado pro CS.
 */
export function AgendarDevolutivaCard({
  engagementId,
  className,
}: {
  engagementId: string;
  className?: string;
}) {
  const gate = useDevolutivaGate(engagementId);

  if (gate.isLoading) {
    return <Skeleton className={cn("h-[104px] w-full rounded-xl", className)} />;
  }

  // Já agendada.
  if (gate.scheduled) {
    const quando = new Date(
      `${gate.scheduled.session_date}T${gate.scheduled.start_time}`,
    );
    return (
      <section
        className={cn(
          "flex flex-wrap items-start gap-4 rounded-xl border border-border bg-card p-5",
          className,
        )}
      >
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-primary/10 text-primary">
          <CalendarCheck className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold">Apresentação do Diagnóstico</h3>
            <Chip tone="blue">Agendada</Chip>
          </div>
          <p className="text-sm text-muted-foreground">
            {format(quando, "dd 'de' MMMM 'às' HH:mm", { locale: ptBR })}. Você
            recebeu o convite por email.
          </p>
        </div>
        {gate.scheduled.meeting_url ? (
          <Button asChild size="sm" variant="outline" className="flex-none">
            <a
              href={gate.scheduled.meeting_url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Video className="h-4 w-4 mr-1.5" />
              Entrar
            </a>
          </Button>
        ) : null}
      </section>
    );
  }

  // Bloqueada — diz o porquê.
  if (!gate.allowed) {
    const ctx = {
      unlockDate: gate.unlockDate,
      leadersInterviewed: gate.leadersInterviewed,
      leadersTotal: gate.leadersTotal,
    };
    return (
      <section
        className={cn(
          "flex flex-wrap items-start gap-4 rounded-xl border border-dashed border-border p-5",
          className,
        )}
      >
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Lock className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1 basis-56 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-muted-foreground">
              Apresentação do Diagnóstico
            </h3>
            {gate.reason ? (
              <Chip tone="neutral">{DEVOLUTIVA_BLOCK_SHORT[gate.reason]}</Chip>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {gate.reason
              ? DEVOLUTIVA_BLOCK_TEXT[gate.reason](ctx)
              : "Ainda não liberada."}
          </p>
        </div>
      </section>
    );
  }

  // Liberada.
  return (
    <section
      className={cn(
        "flex flex-wrap items-start gap-4 rounded-xl border border-primary/35 bg-primary/[0.06] p-5",
        className,
      )}
    >
      <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-primary/15 text-primary">
        <CalendarCheck className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1 basis-56 space-y-1">
        <h3 className="font-semibold">Apresentação do Diagnóstico</h3>
        <p className="text-sm text-muted-foreground">
          Escolha o melhor horário para a consultoria apresentar seu
          Diagnóstico Estrutural. A reunião dura 1 hora, por Google Meet.
        </p>
      </div>
      <Button asChild size="sm" className="flex-none">
        <Link to={`/core/engagements/${engagementId}/agendar-devolutiva`}>
          Escolher horário
        </Link>
      </Button>
    </section>
  );
}
