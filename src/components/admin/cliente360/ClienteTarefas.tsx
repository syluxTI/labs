import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  CheckCircle2, 
  Circle, 
  Plus, 
  Clock,
  AlertCircle,
  Calendar
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import type { CompanyTask } from "@/hooks/useCompanyDetails";

interface ClienteTarefasProps {
  tasks: CompanyTask[];
  onAddTask: (title: string) => void;
  onToggleTask: (taskId: string, completed: boolean) => void;
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "text-slate-500",
  medium: "text-muted-foreground",
  high: "text-[#93000E]",
  urgent: "text-red-500",
};

const PRIORITY_LABELS: Record<string, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
  urgent: "Urgente",
};

export function ClienteTarefas({ tasks, onAddTask, onToggleTask }: ClienteTarefasProps) {
  const [showCompleted, setShowCompleted] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState("");

  const pendingTasks = tasks.filter(t => t.status !== 'completed' && t.status !== 'cancelled');
  const completedTasks = tasks.filter(t => t.status === 'completed');

  const displayedTasks = showCompleted ? completedTasks : pendingTasks;

  const handleAddTask = () => {
    if (newTaskTitle.trim()) {
      onAddTask(newTaskTitle.trim());
      setNewTaskTitle("");
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleAddTask();
    }
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Tarefas
          </CardTitle>
          <Button variant="ghost" size="sm" className="h-7 text-xs gap-1">
            <Plus className="w-3 h-3" />
            Nova
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={!showCompleted ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs"
            onClick={() => setShowCompleted(false)}
          >
            Pendentes ({pendingTasks.length})
          </Button>
          <Button
            variant={showCompleted ? "secondary" : "ghost"}
            size="sm"
            className="h-7 text-xs"
            onClick={() => setShowCompleted(true)}
          >
            Concluídas ({completedTasks.length})
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {/* Add task input */}
        {!showCompleted && (
          <div className="flex gap-2">
            <Input
              placeholder="Nova tarefa..."
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
              onKeyDown={handleKeyDown}
              className="h-9 text-sm"
            />
            <Button 
              size="sm" 
              className="h-9"
              onClick={handleAddTask}
              disabled={!newTaskTitle.trim()}
            >
              <Plus className="w-4 h-4" />
            </Button>
          </div>
        )}

        {/* Tasks list */}
        {displayedTasks.length === 0 ? (
          <div className="text-center py-6 text-muted-foreground">
            <CheckCircle2 className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">
              {showCompleted ? "Nenhuma tarefa concluída" : "Nenhuma tarefa pendente"}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {displayedTasks.map((task) => (
              <div 
                key={task.id}
                className={cn(
                  "flex items-start gap-3 p-3 rounded-lg border transition-colors",
                  task.status === 'completed' 
                    ? "bg-muted/30 border-border/50" 
                    : "bg-card hover:bg-muted/50"
                )}
              >
                <Checkbox
                  checked={task.status === 'completed'}
                  onCheckedChange={(checked) => onToggleTask(task.id, !!checked)}
                  className="mt-0.5"
                />
                <div className="flex-1 min-w-0">
                  <p className={cn(
                    "text-sm",
                    task.status === 'completed' && "line-through text-muted-foreground"
                  )}>
                    {task.title}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    {task.priority !== 'medium' && (
                      <Badge variant="outline" className={cn("text-[10px]", PRIORITY_COLORS[task.priority])}>
                        {PRIORITY_LABELS[task.priority]}
                      </Badge>
                    )}
                    {task.due_date && (
                      <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                        <Calendar className="w-2.5 h-2.5" />
                        {format(new Date(task.due_date), "dd/MM")}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
