import { Navigate } from "react-router-dom";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import { LayoutDashboard, Target } from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import { PILAR_LABELS } from "@/lib/core-methodology";
import CoreStaffDashboard from "@/components/core/dashboard/staff/CoreStaffDashboard";

/**
 * Dashboard of the CORE product. Role-aware:
 *   - Owner → redirected into their single engagement detail.
 *   - Leader → redirected into their pilar view.
 *   - Staff → overview with quick links.
 */
export default function CoreDashboard() {
  const { profile } = useAuthContext();
  const {
    isStaff,
    isOwner,
    isLeader,
    ownedEngagementId,
    leaderEngagementIds,
    pilaresResponsaveis,
    isLoading,
  } = useCoreRole();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  // For clients, deep-link straight into their context.
  if (isOwner && ownedEngagementId) {
    return <Navigate to={`/core/engagements/${ownedEngagementId}`} replace />;
  }
  if (isLeader && leaderEngagementIds[0]) {
    // Líder cai no dashboard padrão do engagement (mesma rota do dono). A
    // sidebar enxuta de líder (`CoreSidebar.buildNav`) é quem define o escopo
    // de navegação dele; a página `/meu-pilar` antiga não é mais usada.
    return (
      <Navigate
        to={`/core/engagements/${leaderEngagementIds[0]}`}
        replace
      />
    );
  }

  if (isStaff) {
    return <CoreStaffDashboard firstName={profile?.full_name ?? null} />;
  }

  // Estado inesperado: usuário tem product_access mas nenhum engagement.
  // No fluxo novo, o engagement é criado atomicamente no grant_product_access
  // (vide LiberarCoreDialog), então esse branch não deveria ser alcançado
  // por um cliente normal. Mantemos como fallback defensivo.
  return (
    <div className="space-y-6">
      <CorePageHeader
        eyebrow="Dashboard CORE"
        eyebrowIcon={LayoutDashboard}
        title="Bem-vindo ao CORE"
        description="Não foi possível encontrar seu acesso ao CORE. Entre em contato com a equipe BRL se o problema persistir."
      />
      {pilaresResponsaveis.length > 0 ? (
        <CorePanel
          icon={Target}
          title={
            pilaresResponsaveis.length === 1 ? "Pilar atribuído" : "Pilares atribuídos"
          }
          className="max-w-xl"
          bodyClassName="flex flex-wrap gap-2"
        >
          {pilaresResponsaveis.map((p) => (
            <Chip key={p} tone="yellow">
              {PILAR_LABELS[p]}
            </Chip>
          ))}
        </CorePanel>
      ) : null}
    </div>
  );
}

