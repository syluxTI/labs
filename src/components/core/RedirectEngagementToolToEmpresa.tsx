import { Navigate, useLocation, useParams } from "react-router-dom";

import { Skeleton } from "@/components/ui/skeleton";
import { useEngagement } from "@/hooks/core/useEngagements";

/**
 * Redirect das rotas legadas das ferramentas do consultor
 * (`/core/engagements/:engagementId/<tool>`) para o novo endereço dentro da
 * seção Empresas (`/core/empresas/:companyId/engagements/:engagementId/<tool>`).
 * Resolve o companyId a partir do engagement e preserva o sufixo da rota
 * (inclui params extras como :ataId / :meetingId).
 */
export function RedirectEngagementToolToEmpresa() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const location = useLocation();
  const { data: engagement, isLoading } = useEngagement(engagementId);

  if (isLoading) return <Skeleton className="h-48 w-full" />;
  if (!engagement?.company_id) {
    return <Navigate to="/core" replace />;
  }

  const prefix = `/core/engagements/${engagementId}`;
  const suffix = location.pathname.startsWith(prefix)
    ? location.pathname.slice(prefix.length)
    : "";
  return (
    <Navigate
      to={`/core/empresas/${engagement.company_id}/engagements/${engagementId}${suffix}${location.search}`}
      replace
    />
  );
}
