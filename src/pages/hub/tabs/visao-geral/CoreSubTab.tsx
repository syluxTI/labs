import { useAuthContext } from "@/contexts/AuthContext";
import CoreStaffDashboard from "@/components/core/dashboard/staff/CoreStaffDashboard";

/**
 * Aba "Core" da Visão Geral do Hub — reaproveita o MESMO dashboard de staff do
 * produto CORE (`/core`), não uma versão resumida. Como o conteúdo do Hub roda
 * sob `.core-theme.dark` (HubPage), ele renderiza com a paleta CORE correta.
 */
export function CoreSubTab() {
  const { profile } = useAuthContext();
  // Hub já mostra a saudação no topo — esconde a do dashboard CORE p/ não duplicar.
  return <CoreStaffDashboard firstName={profile?.full_name ?? null} hideGreeting />;
}
