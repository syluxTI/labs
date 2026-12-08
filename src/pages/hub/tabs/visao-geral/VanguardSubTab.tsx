import { Building2, ClipboardList, Radar, Users } from "lucide-react";
import { useAdminKpis } from "@/hooks/useAdminDashboard";
import { useAuthContext } from "@/contexts/AuthContext";
import { DashboardWidget } from "../../components/DashboardWidget";
import { KpiCard } from "../../components/KpiCard";
import { useHubDashboard } from "../../hooks/useHubDashboard";
import PipelineFunnel from "@/components/admin/dashboard/PipelineFunnel";
import MaturityByPillar from "@/components/admin/dashboard/MaturityByPillar";
import ConsultantWorkload from "@/components/admin/dashboard/ConsultantWorkload";
import ConsultantNps from "@/components/admin/dashboard/ConsultantNps";
import Bottlenecks from "@/components/admin/dashboard/Bottlenecks";

const VANGUARD_RED = "#93000E";

export function VanguardSubTab() {
  const { data: kpis, isLoading } = useAdminKpis();
  const { role } = useAuthContext();
  const isAdminOrDirector = role === "admin" || role === "director";
  const { data: hub, isLoading: hubLoading } = useHubDashboard(isAdminOrDirector);

  return (
    <div className="space-y-4">
      {/* Banner identificando produto */}
      <DashboardWidget
        id="vanguard-banner"
        title="Vanguard"
        description="Diagnóstico de maturidade · consultorias · NPS"
        wide
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <KpiCard
            label="Empresas ativas"
            value={hub?.empresasPorProduto.vanguard ?? null}
            change={null}
            accentColor={VANGUARD_RED}
            isLoading={hubLoading}
            icon={<Building2 className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="Diagnósticos concluídos"
            value={kpis?.completedDiagnostics ?? null}
            change={null}
            accentColor={VANGUARD_RED}
            isLoading={isLoading}
            icon={<ClipboardList className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="Em andamento"
            value={kpis?.inProgressDiagnostics ?? null}
            change={null}
            accentColor={VANGUARD_RED}
            isLoading={isLoading}
            icon={<Radar className="h-3.5 w-3.5 text-muted-foreground" />}
          />
          <KpiCard
            label="NPS Vanguard"
            value={kpis?.npsScore ?? null}
            change={null}
            accentColor={VANGUARD_RED}
            isLoading={isLoading}
            icon={<Users className="h-3.5 w-3.5 text-muted-foreground" />}
          />
        </div>
      </DashboardWidget>

      {/* Widgets internos do Vanguard, dois por linha */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <PipelineFunnel />
        <MaturityByPillar />
      </div>
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <ConsultantWorkload />
        <Bottlenecks />
      </div>
      <ConsultantNps />
    </div>
  );
}
