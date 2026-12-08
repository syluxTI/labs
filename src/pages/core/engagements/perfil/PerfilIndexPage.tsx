import { Link, Navigate, useParams } from "react-router-dom";
import { ArrowRight, CheckCircle2, Clock, Eye, Users } from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { Chip } from "@/components/core/ui/dense";
import { PERFIL_AREAS } from "@/lib/core-perfil";
import { usePerfilIdeal } from "@/hooks/core/usePerfilIdeal";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useCoreJourneyProgress } from "@/hooks/core/useCoreJourneyProgress";
import { usePerfilViews } from "@/hooks/core/usePerfilViews";
import { SkeletonChips } from "@/components/shared/Skeletons";

/**
 * Tela inicial da aba "Perfil" — grid com as 4 áreas funcionais.
 * Cada card mostra status (aprovado x em revisão) e leva ao detalhe da área.
 */
export default function PerfilIndexPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { data: artifact, isApproved, isLoading } = usePerfilIdeal(engagementId);
  const { isStaff } = useCoreRole();
  const { phaseStates, currentFase } = useCoreJourneyProgress(engagementId);
  const { viewedAreaIds } = usePerfilViews(engagementId);

  if (!engagementId) {
    return <Navigate to="/core" replace />;
  }

  // Cliente só acessa o Perfil a partir de Diagnóstico — durante Imersão a
  // equipe BRL ainda está revisando. Staff vê em qualquer fase.
  // `currentFase !== null` evita redirect no flash de loading (sem ciclo
  // carregado a journey retorna null).
  const perfilLocked =
    !isStaff && currentFase !== null && phaseStates.diagnostico === "locked";
  if (perfilLocked) {
    return <Navigate to={`/core/engagements/${engagementId}`} replace />;
  }

  return (
    <div className="space-y-6">
      <CorePageHeader
        eyebrow="Seu time"
        eyebrowIcon={Users}
        title="Perfil ideal"
        description="O perfil ideal de cada área, montado a partir da sua entrevista. Use como referência ao escolher líderes para contratar ou promover."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {PERFIL_AREAS.map((area) => {
          const Icon = area.icon;
          const filled =
            !!artifact?.content?.areas?.[area.id]?.cultural_e_fit;
          const seen = viewedAreaIds.includes(area.id);
          return (
            <Link
              key={area.id}
              to={`/core/engagements/${engagementId}/perfil/${area.id}`}
              className="group rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <article className="flex h-full flex-col rounded-xl border border-border bg-card p-5 transition-colors group-hover:border-primary/50 group-hover:bg-primary/[0.03]">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon className="h-5 w-5" />
                    </span>
                    <h2 className="truncate text-base font-semibold">
                      {area.label}
                    </h2>
                  </div>
                  {/* Check verde quando o cliente já abriu e viu o conteúdo
                      da área; senão a seta de "abrir" no hover. */}
                  {seen ? (
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                  ) : (
                    <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                  )}
                </div>
                <p className="mt-3 line-clamp-2 text-sm text-muted-foreground">
                  {area.description}
                </p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {isLoading ? (
                    <SkeletonChips count={2} />
                  ) : isApproved && filled ? (
                    <Chip tone="green">
                      <CheckCircle2 className="h-3 w-3" />
                      Disponível
                    </Chip>
                  ) : (
                    <Chip tone="neutral">
                      <Clock className="h-3 w-3" />
                      Em revisão
                    </Chip>
                  )}
                  {seen ? (
                    <Chip tone="green">
                      <Eye className="h-3 w-3" />
                      Visto
                    </Chip>
                  ) : null}
                </div>
              </article>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
