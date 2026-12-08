import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Building2,
  DollarSign,
  TrendingUp,
  ClipboardList,
  FileCheck,
  AlertTriangle,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAdminKpis, useAdminPendingAlerts } from "@/hooks/useAdminDashboard";
import PipelineFunnel from "@/components/admin/dashboard/PipelineFunnel";
import MaturityByPillar from "@/components/admin/dashboard/MaturityByPillar";
import ConsultantWorkload from "@/components/admin/dashboard/ConsultantWorkload";
import ActionsList from "@/components/admin/dashboard/ActionsList";
import ConsultantSessions from "@/components/admin/dashboard/ConsultantSessions";
import ConsultantNps from "@/components/admin/dashboard/ConsultantNps";
import ConsultingHours from "@/components/admin/dashboard/ConsultingHours";
import DashboardConsultorias from "@/components/admin/dashboard/DashboardConsultorias";

function formatCurrency(value: number): string {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { data: kpis, isLoading } = useAdminKpis();
  const { data: alerts, isLoading: alertsLoading } = useAdminPendingAlerts();

  const alertCount = alerts
    ? alerts.pendingRegistrations.length +
      alerts.stuckDiagnostics.length +
      alerts.unassignedCompanies.length +
      alerts.overdueTasks.length
    : 0;

  const npsColor = !kpis?.npsScore
    ? ""
    : kpis.npsScore >= 50
      ? "text-emerald-600"
      : kpis.npsScore >= 0
        ? "text-blue-600"
        : "text-red-600";

  const stats = [
    {
      title: "Empresas Ativas",
      value: kpis?.activeCompanies,
      icon: Building2,
      description: `${kpis?.totalCompanies || 0} total`,
      color: "text-blue-500",
      bgColor: "bg-blue-500/10",
      href: "/vanguard/pipeline",
    },
    {
      title: "Faturamento",
      value: kpis?.mrr != null ? formatCurrency(kpis.mrr) : undefined,
      icon: DollarSign,
      description: kpis?.avgTicket
        ? `Ticket médio ${formatCurrency(kpis.avgTicket)}`
        : "Receita mensal recorrente",
      color: "text-emerald-500",
      bgColor: "bg-emerald-500/10",
      href: "/vanguard/pipeline",
      rawValue: true,
    },
    {
      title: "NPS",
      value: kpis?.npsScore ?? "–",
      icon: TrendingUp,
      description: `${kpis?.npsTotal || 0} respostas`,
      color: "text-purple-500",
      bgColor: "bg-purple-500/10",
      href: "/vanguard/nps",
      valueClass: npsColor,
    },
    {
      title: "Insight 360°",
      value: kpis?.completedDiagnostics,
      icon: ClipboardList,
      description: `${kpis?.inProgressDiagnostics || 0} em andamento · ${kpis?.totalDiagnostics || 0} total`,
      color: "text-amber-500",
      bgColor: "bg-amber-500/10",
      href: "/vanguard/respostas",
    },
    {
      title: "Relatórios",
      value: kpis?.publishedReports,
      icon: FileCheck,
      description: `${kpis?.pendingReports || 0} pendentes`,
      color: "text-cyan-500",
      bgColor: "bg-cyan-500/10",
      href: "/vanguard/respostas",
    },
    {
      title: "Alertas",
      value: alertCount,
      icon: AlertTriangle,
      description: alerts
        ? [
            alerts.pendingRegistrations.length && `${alerts.pendingRegistrations.length} cadastros`,
            alerts.stuckDiagnostics.length && `${alerts.stuckDiagnostics.length} travados`,
            alerts.overdueTasks.length && `${alerts.overdueTasks.length} atrasadas`,
          ]
            .filter(Boolean)
            .join(" · ") || "Nenhum alerta"
        : "Nenhum alerta",
      // Os alertas têm query própria: o subtítulo deste card espera por ela.
      loading: alertsLoading,
      color: alertCount > 0 ? "text-red-500" : "text-emerald-500",
      bgColor: alertCount > 0 ? "bg-red-500/10" : "bg-emerald-500/10",
      href: "#actions",
    },
  ];

  return (
    <div className="space-y-4 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Dashboard Administrativo
        </h1>
        <p className="text-muted-foreground">
          Visão geral do sistema Vanguard
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
        {stats.map((stat) => (
          <Card
            key={stat.title}
            className="cursor-pointer transition-shadow hover:shadow-md"
            onClick={() => {
              if (stat.href === "#actions") {
                document
                  .getElementById("actions-section")
                  ?.scrollIntoView({ behavior: "smooth" });
              } else {
                navigate(stat.href);
              }
            }}
          >
            <CardHeader className="flex flex-row items-center justify-between p-3 pb-1">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                {stat.title}
              </CardTitle>
              <div className={`p-1.5 rounded-md ${stat.bgColor}`}>
                <stat.icon className={`w-3.5 h-3.5 ${stat.color}`} />
              </div>
            </CardHeader>
            <CardContent className="p-3 pt-0 overflow-hidden">
              {isLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                <div
                  className={cn(
                    "text-xl md:text-2xl font-bold truncate",
                    (stat as any).valueClass
                  )}
                >
                  {(stat as any).rawValue ? stat.value : stat.value ?? 0}
                </div>
              )}
              {isLoading || (stat as any).loading ? (
                <Skeleton className="mt-1 h-3 w-24" />
              ) : (
                <p className="text-[11px] text-muted-foreground mt-0.5 truncate">
                  {stat.description}
                </p>
              )}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <Tabs defaultValue="visao-geral">
        <TabsList>
          <TabsTrigger value="visao-geral">Visão Geral</TabsTrigger>
          <TabsTrigger value="consultorias">Dashboard Consultorias</TabsTrigger>
        </TabsList>

        <TabsContent value="visao-geral" className="mt-4 space-y-4">
          {/* Operational Grid */}
          <div className="grid gap-4 md:grid-cols-2">
            <PipelineFunnel />
            <MaturityByPillar />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <ConsultantWorkload />
            <ConsultantSessions />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <ConsultantNps />
            <ConsultingHours />
          </div>

          {/* Actions */}
          <div id="actions-section">
            <ActionsList />
          </div>
        </TabsContent>

        <TabsContent value="consultorias" className="mt-4">
          <DashboardConsultorias />
        </TabsContent>
      </Tabs>
    </div>
  );
}
