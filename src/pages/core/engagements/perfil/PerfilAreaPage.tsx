import { useEffect } from "react";
import { Navigate, useParams } from "react-router-dom";
import { Skeleton } from "@/components/ui/skeleton";
import { Clock } from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import {
  PERFIL_AREA_BY_ID,
  PERFIL_BLOCKS,
  isPerfilAreaId,
} from "@/lib/core-perfil";
import { usePerfilIdeal } from "@/hooks/core/usePerfilIdeal";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useCoreJourneyProgress } from "@/hooks/core/useCoreJourneyProgress";
import { usePerfilViews } from "@/hooks/core/usePerfilViews";

/**
 * Tela de detalhe de uma área funcional do Perfil Ideal.
 * Renderiza os 5 blocos (cultural_e_fit, comportamental, técnico, riscos,
 * alta performance) quando o artifact estiver aprovado. Caso contrário,
 * mostra mensagem "em revisão".
 */
export default function PerfilAreaPage() {
  const { engagementId, area } = useParams<{ engagementId: string; area: string }>();
  const { data: artifact, isApproved, isLoading } = usePerfilIdeal(engagementId);
  const { isStaff, isOwner } = useCoreRole();
  const { phaseStates, currentFase } = useCoreJourneyProgress(engagementId);
  const { markViewed } = usePerfilViews(engagementId);

  // Marca a área como vista — SÓ pro cliente (dono). Staff/consultor abrindo o
  // card não conta (o check da aba reflete o progresso do cliente). Marca quando
  // o conteúdo gerado pela IA está pronto (aprovado + preenchido).
  useEffect(() => {
    if (!isOwner || !engagementId || !isPerfilAreaId(area)) return;
    const content = artifact?.content?.areas?.[area];
    if (isApproved && !!content?.cultural_e_fit) {
      markViewed(area);
    }
  }, [isOwner, engagementId, area, artifact, isApproved, markViewed]);

  if (!engagementId) {
    return <Navigate to="/core" replace />;
  }

  // Mesmo gate da tela índice: cliente só acessa a partir de Diagnóstico.
  const perfilLocked =
    !isStaff && currentFase !== null && phaseStates.diagnostico === "locked";
  if (perfilLocked) {
    return <Navigate to={`/core/engagements/${engagementId}`} replace />;
  }
  if (!isPerfilAreaId(area)) {
    return <Navigate to={`/core/engagements/${engagementId}/perfil`} replace />;
  }

  const meta = PERFIL_AREA_BY_ID[area];
  const Icon = meta.icon;
  const areaContent = artifact?.content?.areas?.[area];
  const ready = isApproved && !!areaContent?.cultural_e_fit;

  return (
    <div className="space-y-6">
      <CorePageHeader
        eyebrow="Perfil ideal"
        eyebrowIcon={Icon}
        back={{
          to: `/core/engagements/${engagementId}/perfil`,
          label: "Perfil ideal",
        }}
        title={meta.label}
        description={meta.description}
      />

      {isLoading && <Skeleton className="h-48 w-full rounded-xl" />}

      {!isLoading && !ready && (
        <CoreEmptyState icon={Clock} title="Em revisão pela equipe BRL">
          Seu perfil ideal está sendo revisado pela equipe BRL. Em breve ele
          estará disponível para consulta.
        </CoreEmptyState>
      )}

      {ready && areaContent && (
        <div className="space-y-4">
          {PERFIL_BLOCKS.map((block) => (
            <CorePanel
              key={block.key}
              title={block.label}
              description={block.description}
            >
              <p className="text-sm whitespace-pre-wrap leading-relaxed">
                {areaContent[block.key]}
              </p>
            </CorePanel>
          ))}
        </div>
      )}
    </div>
  );
}
