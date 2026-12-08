import { Link } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { 
  Building2, 
  Calendar, 
  CheckSquare, 
  TrendingUp,
  Clock,
  ArrowRight,
  Users,
  Target,
  Activity
} from "lucide-react";
import { useConsultorData } from "@/hooks/useConsultorData";
import { useConsultantNps } from "@/hooks/useAdminDashboard";
import ConsultantNps from "@/components/admin/dashboard/ConsultantNps";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMemo } from "react";
import { format, isToday, isTomorrow, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { motion } from "framer-motion";
import { PageTransition, StaggerChildren, AnimatedListItem } from "@/components/ui/animations";

import { JOURNEY_STATUS_COLORS as statusColors, getStatusLabel } from "@/lib/journey-status";
import { npsFromCounts } from "@/lib/nps";

const priorityColors: Record<string, string> = {
  low: "bg-gray-500",
  medium: "bg-yellow-500",
  high: "bg-orange-500",
  urgent: "bg-red-500",
};

export default function ConsultorDashboard() {
  const { profile, role } = useAuthContext();
  const {
    companies,
    sessions,
    tasks,
    metrics,
    isLoading
  } = useConsultorData();

  // NPS do programa — compartilhado apenas entre admins e consultores
  const showNps = role === "consultant";
  const { data: npsSurveys } = useConsultantNps(showNps);
  const teamNps = useMemo(() => {
    if (!npsSurveys?.length) return null;
    const promoters = npsSurveys.filter((s) => s.program_indication >= 9).length;
    const detractors = npsSurveys.filter((s) => s.program_indication < 7).length;
    return {
      score: npsFromCounts(promoters, detractors, npsSurveys.length) ?? 0,
      total: npsSurveys.length,
      promoters,
      detractors,
      neutrals: npsSurveys.length - promoters - detractors,
    };
  }, [npsSurveys]);

  const upcomingSessions = sessions
    .filter(s => s.status === 'scheduled' && new Date(s.session_date) >= new Date())
    .slice(0, 3);

  const pendingTasks = tasks
    .filter(t => t.status !== 'completed')
    .slice(0, 5);

  const formatSessionDate = (dateStr: string) => {
    const date = parseISO(dateStr);
    if (isToday(date)) return 'Hoje';
    if (isTomorrow(date)) return 'Amanhã';
    return format(date, "dd/MM", { locale: ptBR });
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
    <PageTransition>
      <div className="space-y-6">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
        >
          <h1 className="text-2xl font-bold">
            Olá, {profile?.full_name || 'Consultor'}! 👋
          </h1>
          <p className="text-muted-foreground">
            Aqui está o resumo do seu dia
          </p>
        </motion.div>

      {/* KPIs */}
      <StaggerChildren className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Clientes Ativos", value: metrics?.activeCompanies || 0, sub: `de ${metrics?.totalCompanies || 0} total`, icon: Building2, color: "primary" },
          { label: "Sessões Agendadas", value: metrics?.upcomingSessions || 0, sub: `${metrics?.completedSessions || 0} realizadas`, icon: Calendar, color: "emerald-500" },
          { label: "Tarefas Pendentes", value: metrics?.pendingTasks || 0, sub: `${metrics?.inProgressTasks || 0} em progresso`, icon: CheckSquare, color: "yellow-500" },
          { label: "Health Score Médio", value: `${metrics?.avgHealthScore || 0}%`, sub: "da carteira", icon: Activity, color: "blue-500" },
        ].map((kpi, index) => (
          <motion.div
            key={kpi.label}
            variants={{
              hidden: { opacity: 0, y: 20 },
              visible: { opacity: 1, y: 0 }
            }}
            whileHover={{ y: -4, transition: { duration: 0.2 } }}
          >
            <Card className="cursor-default">
              <CardContent className="pt-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">{kpi.label}</p>
                    <motion.p 
                      className="text-3xl font-bold"
                      initial={{ opacity: 0, scale: 0.5 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: 0.2 + index * 0.1, type: "spring", stiffness: 200 }}
                    >
                      {kpi.value}
                    </motion.p>
                    <p className="text-xs text-muted-foreground">{kpi.sub}</p>
                  </div>
                  <motion.div 
                    className={`h-12 w-12 rounded-full bg-${kpi.color}/10 flex items-center justify-center`}
                    whileHover={{ scale: 1.1, rotate: 5 }}
                    transition={{ type: "spring", stiffness: 400 }}
                  >
                    <kpi.icon className={`h-6 w-6 text-${kpi.color}`} />
                  </motion.div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </StaggerChildren>

      {/* NPS do programa — visível apenas para consultores (equipe interna) */}
      {showNps && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <div>
                <CardTitle className="text-lg">NPS Vanguard</CardTitle>
                <CardDescription>Satisfação dos clientes do programa</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/vanguard/nps">
                  Ver detalhes <ArrowRight className="ml-1 h-4 w-4" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              {!teamNps ? (
                <div className="text-center py-8 text-muted-foreground">
                  <TrendingUp className="h-12 w-12 mx-auto mb-2 opacity-50" />
                  <p>Nenhuma pesquisa NPS respondida</p>
                </div>
              ) : (
                <div className="flex items-center gap-6">
                  <div>
                    <p
                      className={`text-5xl font-bold tabular-nums ${
                        teamNps.score >= 50
                          ? "text-emerald-600"
                          : teamNps.score >= 0
                            ? "text-blue-600"
                            : "text-red-600"
                      }`}
                    >
                      {teamNps.score}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {teamNps.total} respostas
                    </p>
                  </div>
                  <div className="flex-1 space-y-1.5 text-sm">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Promotores (9-10)</span>
                      <span className="font-medium text-emerald-600">{teamNps.promoters}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Neutros (7-8)</span>
                      <span className="font-medium text-yellow-600">{teamNps.neutrals}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Detratores (0-6)</span>
                      <span className="font-medium text-red-600">{teamNps.detractors}</span>
                    </div>
                    <p className="text-xs text-muted-foreground pt-1">
                      NPS = % promotores − % detratores
                    </p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <ConsultantNps />
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Próximas Sessões */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-lg">Próximas Sessões</CardTitle>
              <CardDescription>Agenda de reuniões</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/vanguard/agenda">
                Ver todas <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {upcomingSessions.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <Calendar className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>Nenhuma sessão agendada</p>
              </div>
            ) : (
              <div className="space-y-3">
                {upcomingSessions.map((session) => (
                  <div 
                    key={session.id}
                    className="flex items-center gap-4 p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                  >
                    <div className="text-center min-w-[50px]">
                      <p className="text-xs text-muted-foreground">
                        {formatSessionDate(session.session_date)}
                      </p>
                      <p className="font-semibold">{session.start_time.slice(0, 5)}</p>
                    </div>
                    <div className="flex-1">
                      <p className="font-medium">
                        {session.company.trading_name || session.company.name}
                      </p>
                      <p className="text-sm text-muted-foreground capitalize">
                        {session.session_type}
                      </p>
                    </div>
                    <Badge variant="outline">
                      {session.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Tarefas Pendentes */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <CardTitle className="text-lg">Tarefas Pendentes</CardTitle>
              <CardDescription>Ações a serem realizadas</CardDescription>
            </div>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/vanguard/tarefas">
                Ver todas <ArrowRight className="ml-1 h-4 w-4" />
              </Link>
            </Button>
          </CardHeader>
          <CardContent>
            {pendingTasks.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">
                <CheckSquare className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>Nenhuma tarefa pendente</p>
              </div>
            ) : (
              <div className="space-y-2">
                {pendingTasks.map((task) => (
                  <div 
                    key={task.id}
                    className="flex items-center gap-3 p-3 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                  >
                    <div className={`w-2 h-2 rounded-full ${priorityColors[task.priority]}`} />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{task.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {task.company.name}
                        {task.due_date && (
                          <> • Vence: {format(parseISO(task.due_date), "dd/MM")}</>
                        )}
                      </p>
                    </div>
                    <Badge variant="secondary" className="text-xs">
                      {task.status === 'pending' ? 'Pendente' : 'Em progresso'}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Carteira de Clientes - Preview */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <div>
            <CardTitle className="text-lg">Minha Carteira</CardTitle>
            <CardDescription>Empresas sob sua responsabilidade</CardDescription>
          </div>
          <Button variant="ghost" size="sm" asChild>
            <Link to="/vanguard/carteira">
              Ver todas <ArrowRight className="ml-1 h-4 w-4" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {companies.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Building2 className="h-12 w-12 mx-auto mb-2 opacity-50" />
              <p>Nenhuma empresa vinculada</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {companies.slice(0, 6).map((item) => (
                <Link 
                  key={item.id}
                  to={`/vanguard/empresa/${item.company_id}`}
                  className="block p-4 rounded-lg border bg-card hover:bg-accent/50 transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <Avatar className="h-10 w-10">
                      <AvatarImage src={item.company.logo_url || undefined} />
                      <AvatarFallback>
                        {item.company.name.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">
                        {item.company.trading_name || item.company.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {item.company.segment || 'Sem segmento'}
                      </p>
                      <div className="flex items-center gap-2 mt-2">
                        <Badge 
                          variant="secondary" 
                          className={`text-xs text-white ${statusColors[item.company.journey_status]}`}
                        >
                          {getStatusLabel(item.company.journey_status)}
                        </Badge>
                        {item.is_primary && (
                          <Badge variant="outline" className="text-xs">
                            Principal
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
    </PageTransition>
  );
}
