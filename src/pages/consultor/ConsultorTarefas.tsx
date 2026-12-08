import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import {
  CheckSquare,
  CheckCircle2,
  Clock,
  PlayCircle,
  AlertCircle,
  ListTodo,
} from "lucide-react";
import { useConsultorData } from "@/hooks/useConsultorData";
import { format, parseISO, isPast, isToday } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const priorityLabels: Record<string, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
  urgent: "Urgente",
};

const PRIORITY_COLOR = "#93000E";

const statusLabels: Record<string, string> = {
  pending: "Pendente",
  in_progress: "Em progresso",
  completed: "Concluída",
  cancelled: "Cancelada",
};

const STATUS_FILTERS = [
  { value: "all", label: "Todas", icon: ListTodo },
  { value: "pending", label: "Pendentes", icon: Clock },
  { value: "in_progress", label: "Em progresso", icon: PlayCircle },
  { value: "completed", label: "Concluídas", icon: CheckCircle2 },
] as const;

export default function ConsultorTarefas() {
  const { tasks, isLoading, updateTaskStatus } = useConsultorData();
  const [statusFilter, setStatusFilter] = useState<string>("pending");
  const [priorityFilter, setPriorityFilter] = useState<string>("all");

  const filteredTasks = tasks.filter(task => {
    const matchesStatus = statusFilter === "all" || task.status === statusFilter;
    const matchesPriority = priorityFilter === "all" || task.priority === priorityFilter;
    return matchesStatus && matchesPriority;
  });

  const tasksForStatusCounts = tasks.filter(
    (t) => priorityFilter === "all" || t.priority === priorityFilter
  );
  const statusCounts: Record<string, number> = {
    all: tasksForStatusCounts.length,
    pending: tasksForStatusCounts.filter((t) => t.status === "pending").length,
    in_progress: tasksForStatusCounts.filter((t) => t.status === "in_progress").length,
    completed: tasksForStatusCounts.filter((t) => t.status === "completed").length,
  };

  const tasksForPriorityCounts = tasks.filter(
    (t) => statusFilter === "all" || t.status === statusFilter
  );
  const priorityCounts: Record<string, number> = {
    all: tasksForPriorityCounts.length,
    low: tasksForPriorityCounts.filter((t) => t.priority === "low").length,
    medium: tasksForPriorityCounts.filter((t) => t.priority === "medium").length,
    high: tasksForPriorityCounts.filter((t) => t.priority === "high").length,
    urgent: tasksForPriorityCounts.filter((t) => t.priority === "urgent").length,
  };

  const handleStatusChange = (taskId: string, completed: boolean) => {
    updateTaskStatus.mutate({ 
      id: taskId, 
      status: completed ? 'completed' : 'pending' 
    });
  };

  const handleStartTask = (taskId: string) => {
    updateTaskStatus.mutate({ id: taskId, status: 'in_progress' });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-20" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Minhas Tarefas</h1>
        <p className="text-muted-foreground">
          {tasks.filter(t => t.status !== 'completed').length} tarefas pendentes
        </p>
      </div>

      {/* Filtros */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map(({ value, label, icon: Icon }) => {
            const isActive = statusFilter === value;
            const count = statusCounts[value] ?? 0;
            return (
              <button
                key={value}
                type="button"
                onClick={() => setStatusFilter(value)}
                aria-pressed={isActive}
                className={cn(
                  "inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
                  isActive
                    ? "border-[#93000E] bg-[#93000E] text-white shadow-sm hover:bg-[#7a0009]"
                    : "border-border bg-background text-foreground hover:bg-muted"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{label}</span>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-xs font-semibold",
                    isActive
                      ? "bg-white/20 text-white"
                      : "bg-muted text-muted-foreground"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <Select value={priorityFilter} onValueChange={setPriorityFilter}>
          <SelectTrigger className="w-full sm:w-[220px]">
            <AlertCircle className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Filtrar prioridade" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">
              <span className="flex w-full items-center justify-between gap-3">
                <span>Todas as prioridades</span>
                <span className="text-xs text-muted-foreground">{priorityCounts.all}</span>
              </span>
            </SelectItem>
            {Object.entries(priorityLabels).map(([value, label]) => (
              <SelectItem key={value} value={value}>
                <span className="flex w-full items-center justify-between gap-3">
                  <span>{label}</span>
                  <span className="text-xs text-muted-foreground">{priorityCounts[value] ?? 0}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* Lista de Tarefas */}
      {filteredTasks.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <CheckSquare className="h-12 w-12 mx-auto mb-4 text-muted-foreground opacity-50" />
            <p className="text-muted-foreground">
              Nenhuma tarefa encontrada com os filtros aplicados
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => {
            const isOverdue = task.due_date && isPast(parseISO(task.due_date)) && task.status !== 'completed';
            const isDueToday = task.due_date && isToday(parseISO(task.due_date));

            return (
              <Card 
                key={task.id} 
                className={`transition-colors ${
                  task.status === 'completed' ? 'opacity-60' : ''
                } ${isOverdue ? 'border-red-500/50' : ''}`}
              >
                <CardContent className="py-4">
                  <div className="flex items-start gap-4">
                    <Checkbox
                      checked={task.status === 'completed'}
                      onCheckedChange={(checked) =>
                        handleStatusChange(task.id, checked as boolean)
                      }
                      className="mt-1 border-[#93000E] data-[state=checked]:bg-[#93000E] data-[state=checked]:border-[#93000E] data-[state=checked]:text-white"
                    />
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className={`font-medium ${
                            task.status === 'completed' ? 'line-through text-muted-foreground' : ''
                          }`}>
                            {task.title}
                          </h3>
                          <p className="text-sm text-muted-foreground mt-1">
                            {task.company.name}
                          </p>
                        </div>
                        
                        <div className="flex items-center gap-2">
                          <Badge
                            variant="secondary"
                            className="text-xs text-white"
                            style={{ backgroundColor: PRIORITY_COLOR }}
                          >
                            {priorityLabels[task.priority]}
                          </Badge>
                          <Badge variant="outline" className="text-xs">
                            {statusLabels[task.status]}
                          </Badge>
                        </div>
                      </div>

                      {task.description && (
                        <p className="text-sm text-muted-foreground mt-2 line-clamp-2">
                          {task.description}
                        </p>
                      )}

                      <div className="flex items-center justify-between mt-3">
                        <div className="flex items-center gap-2 text-sm">
                          {task.due_date && (
                            <span className={`flex items-center gap-1 ${
                              isOverdue ? 'text-red-500' : isDueToday ? 'text-yellow-500' : 'text-muted-foreground'
                            }`}>
                              <Clock className="h-3 w-3" />
                              {isOverdue ? 'Atrasada - ' : isDueToday ? 'Hoje - ' : ''}
                              {format(parseISO(task.due_date), "dd/MM/yyyy")}
                            </span>
                          )}
                        </div>

                        {task.status === 'pending' && (
                          <Button 
                            variant="outline" 
                            size="sm"
                            onClick={() => handleStartTask(task.id)}
                          >
                            Iniciar
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
