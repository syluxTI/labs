import { useParams, Link } from "react-router-dom";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useCoreMeetings } from "@/hooks/core/useCoreMeetings";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowRight,
  ListChecks,
  MessagesSquare,
  Target,
  CheckCircle2,
  Clock,
  Video,
} from "lucide-react";
import { PILAR_LABELS, PILAR_DESCRICOES } from "@/lib/core-methodology";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import {
  CoreEmptyState,
  CorePanel,
  CoreSectionHeader,
} from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import { cn } from "@/lib/utils";

/**
 * Home of a líder. Shows their assigned pilar, pending tasks on it, and
 * shortcuts to the artifacts they need to fill in the current phase.
 */
export default function MeuPilarPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { pilaresResponsaveis, isLoading } = useCoreRole();
  const { user } = useAuthContext();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: meetings } = useCoreMeetings(cycle?.id, "entrevista_lider");

  const myMeeting = (meetings ?? []).find(
    (m) => m.participant_user_id === user?.id,
  );
  const meetingStartsAt = myMeeting
    ? new Date(`${myMeeting.session_date}T${myMeeting.start_time}`)
    : null;
  const isPast = meetingStartsAt ? meetingStartsAt < new Date() : false;
  const meetingDone =
    myMeeting?.status === "completed" || (myMeeting && isPast);

  if (isLoading || cycleLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (pilaresResponsaveis.length === 0) {
    return (
      <CoreEmptyState icon={Target} title="Nenhum pilar atribuído ainda">
        Você ainda não tem um pilar atribuído neste acompanhamento. Assim que o
        dono definir sua área, ela aparece aqui.
      </CoreEmptyState>
    );
  }

  const hasMultiple = pilaresResponsaveis.length > 1;

  return (
    <div className="space-y-6">
      <CorePageHeader
        eyebrow="Sua área no CORE"
        eyebrowIcon={Target}
        title={hasMultiple ? "Meus pilares" : "Meu pilar"}
        description={
          hasMultiple
            ? "Os pilares do negócio pelos quais você responde neste ciclo."
            : PILAR_DESCRICOES[pilaresResponsaveis[0]]
        }
      >
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {pilaresResponsaveis.map((p) => (
            <Chip key={p} tone="yellow">
              <Target className="h-3 w-3" />
              {PILAR_LABELS[p]}
            </Chip>
          ))}
        </div>
      </CorePageHeader>

      {hasMultiple ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {pilaresResponsaveis.map((p) => (
            <CorePanel key={p} icon={Target} title={PILAR_LABELS[p]}>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {PILAR_DESCRICOES[p]}
              </p>
            </CorePanel>
          ))}
        </div>
      ) : null}

      <section className="space-y-4">
        <CoreSectionHeader
          icon={ListChecks}
          title="Pendente para você"
          description="O que depende de você agora nesta fase do ciclo."
        />

        <CorePanel
          icon={MessagesSquare}
          title="Entrevista de líder (Google Meet)"
          description={
            myMeeting && meetingStartsAt ? (
              <span className="capitalize">
                {format(meetingStartsAt, "EEEE, dd 'de' MMM 'às' HH:mm", {
                  locale: ptBR,
                })}
              </span>
            ) : (
              "O consultor agenda a sua entrevista pelo Google Meet."
            )
          }
          className={cn(
            meetingDone
              ? "border-emerald-500/30 bg-emerald-500/[0.04]"
              : "border-primary/30",
          )}
          action={
            meetingDone ? (
              <Chip tone="green">
                <CheckCircle2 className="h-3 w-3" /> Realizada
              </Chip>
            ) : myMeeting ? (
              <Chip tone="blue">
                <Clock className="h-3 w-3" /> Agendada
              </Chip>
            ) : (
              <Chip tone="neutral">Pendente</Chip>
            )
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            {myMeeting?.meeting_url && !meetingDone ? (
              <Button asChild size="sm">
                <a href={myMeeting.meeting_url} target="_blank" rel="noreferrer">
                  <Video className="h-4 w-4" /> Entrar no Meet
                </a>
              </Button>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <Link to={`/core/engagements/${engagementId}/imersao`}>
                Ver entrevistas <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </CorePanel>
      </section>
    </div>
  );
}
