import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  Building2,
  Calendar,
  CheckSquare,
  TrendingUp,
  Users,
  Clock,
  Target,
  Activity
} from "lucide-react";
import { useConsultorData } from "@/hooks/useConsultorData";
import { getStatusLabel } from "@/lib/journey-status";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";

const COLORS = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'];

export default function ConsultorMetricas() {
  const { companies, sessions, tasks, metrics, isLoading } = useConsultorData();

  // Dados para gráfico de status das empresas
  const statusData = companies.reduce((acc, item) => {
    const status = item.company.journey_status;
    const existing = acc.find(a => a.status === status);
    if (existing) {
      existing.count++;
    } else {
      acc.push({ status, count: 1 });
    }
    return acc;
  }, [] as { status: string; count: number }[]);

  // Dados para gráfico de sessões por mês
  const sessionsByMonth = sessions.reduce((acc, session) => {
    const month = session.session_date.slice(0, 7); // YYYY-MM
    const existing = acc.find(a => a.month === month);
    if (existing) {
      existing.count++;
    } else {
      acc.push({ month, count: 1 });
    }
    return acc;
  }, [] as { month: string; count: number }[]).slice(-6);

  // Dados para gráfico de tarefas por prioridade (apenas tarefas em aberto)
  const tasksByPriority = tasks
    .filter(t => t.status !== 'completed')
    .reduce((acc, task) => {
      const existing = acc.find(a => a.priority === task.priority);
      if (existing) {
        existing.count++;
      } else {
        acc.push({ priority: task.priority, count: 1 });
      }
      return acc;
    }, [] as { priority: string; count: number }[]);

  const priorityLabels: Record<string, string> = {
    low: "Baixa",
    medium: "Média", 
    high: "Alta",
    urgent: "Urgente"
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-28" />)}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-80" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Métricas de Performance</h1>
        <p className="text-muted-foreground">
          Acompanhe seus indicadores de desempenho
        </p>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Total de Clientes</p>
                <p className="text-3xl font-bold">{metrics?.totalCompanies || 0}</p>
                <p className="text-xs text-emerald-500">
                  {metrics?.activeCompanies || 0} ativos
                </p>
              </div>
              <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center">
                <Building2 className="h-6 w-6 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Sessões Realizadas</p>
                <p className="text-3xl font-bold">{metrics?.completedSessions || 0}</p>
                <p className="text-xs text-blue-500">
                  {metrics?.upcomingSessions || 0} agendadas
                </p>
              </div>
              <div className="h-12 w-12 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <Calendar className="h-6 w-6 text-emerald-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Tarefas Pendentes</p>
                <p className="text-3xl font-bold">{metrics?.pendingTasks || 0}</p>
                <p className="text-xs text-yellow-500">
                  {metrics?.inProgressTasks || 0} em andamento
                </p>
              </div>
              <div className="h-12 w-12 rounded-full bg-yellow-500/10 flex items-center justify-center">
                <CheckSquare className="h-6 w-6 text-yellow-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground">Health Score Médio</p>
                <p className="text-3xl font-bold">{metrics?.avgHealthScore || 0}%</p>
                <p className="text-xs text-muted-foreground">
                  da carteira
                </p>
              </div>
              <div className="h-12 w-12 rounded-full bg-blue-500/10 flex items-center justify-center">
                <Activity className="h-6 w-6 text-blue-500" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sessões por mês */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Sessões por Mês</CardTitle>
            <CardDescription>Últimos 6 meses</CardDescription>
          </CardHeader>
          <CardContent>
            {sessionsByMonth.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-muted-foreground">
                Sem dados de sessões
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={sessionsByMonth}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis 
                    dataKey="month" 
                    className="text-xs"
                    tickFormatter={(v) => {
                      const [year, month] = v.split('-');
                      return `${month}/${year.slice(2)}`;
                    }}
                  />
                  <YAxis className="text-xs" />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      borderColor: 'hsl(var(--border))' 
                    }}
                  />
                  <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Status das empresas */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Status da Carteira</CardTitle>
            <CardDescription>Distribuição por status</CardDescription>
          </CardHeader>
          <CardContent>
            {statusData.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-muted-foreground">
                Sem dados de empresas
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    labelLine={false}
                    outerRadius={80}
                    fill="#8884d8"
                    dataKey="count"
                    nameKey="status"
                    label={({ status, percent }) =>
                      `${getStatusLabel(status)} (${(percent * 100).toFixed(0)}%)`
                    }
                  >
                    {statusData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value, _name, props) => [value, getStatusLabel(props.payload.status)]} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Tarefas por prioridade */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Tarefas por Prioridade</CardTitle>
            <CardDescription>Distribuição atual</CardDescription>
          </CardHeader>
          <CardContent>
            {tasksByPriority.length === 0 ? (
              <div className="h-64 flex items-center justify-center text-muted-foreground">
                Sem tarefas pendentes
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={tasksByPriority} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis type="number" className="text-xs" />
                  <YAxis 
                    type="category" 
                    dataKey="priority" 
                    className="text-xs"
                    tickFormatter={(v) => priorityLabels[v] || v}
                    width={80}
                  />
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--card))', 
                      borderColor: 'hsl(var(--border))' 
                    }}
                    formatter={(value, name, props) => [value, priorityLabels[props.payload.priority]]}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {tasksByPriority.map((entry, index) => {
                      const colors: Record<string, string> = {
                        low: '#6b7280',
                        medium: '#f59e0b',
                        high: '#f97316',
                        urgent: '#ef4444'
                      };
                      return <Cell key={`cell-${index}`} fill={colors[entry.priority] || '#8884d8'} />;
                    })}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        {/* Resumo rápido */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Resumo do Período</CardTitle>
            <CardDescription>Principais indicadores</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex items-center justify-between p-3 rounded-lg bg-accent/50">
                <div className="flex items-center gap-3">
                  <Target className="h-5 w-5 text-primary" />
                  <span>Taxa de conversão</span>
                </div>
                <span className="font-semibold">
                  {companies.length > 0 
                    ? Math.round((metrics?.activeCompanies || 0) / companies.length * 100) 
                    : 0}%
                </span>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-lg bg-accent/50">
                <div className="flex items-center gap-3">
                  <Clock className="h-5 w-5 text-emerald-500" />
                  <span>Média sessões/cliente</span>
                </div>
                <span className="font-semibold">
                  {companies.length > 0 
                    ? (sessions.length / companies.length).toFixed(1)
                    : 0}
                </span>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-lg bg-accent/50">
                <div className="flex items-center gap-3">
                  <TrendingUp className="h-5 w-5 text-blue-500" />
                  <span>Clientes em risco</span>
                </div>
                <span className="font-semibold text-red-500">
                  {companies.filter(c => (c.company as any).health_score != null && (c.company as any).health_score < 50).length}
                </span>
              </div>
              
              <div className="flex items-center justify-between p-3 rounded-lg bg-accent/50">
                <div className="flex items-center gap-3">
                  <Users className="h-5 w-5 text-purple-500" />
                  <span>Clientes principais</span>
                </div>
                <span className="font-semibold">
                  {companies.filter(c => c.is_primary).length}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
