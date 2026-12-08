import { Card, CardContent } from "@/components/ui/card";
import { 
  Target, 
  Clock, 
  Video, 
  TrendingUp,
  CheckCircle2,
  AlertCircle
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ClienteKPIsProps {
  diagnosticScore: number | null;
  diagnosticStatus: string;
  totalSessions: number;
  sessionsLast30Days: number;
  totalHours: number;
  journeyProgress: number; // 0-100
}

export function ClienteKPIs({
  diagnosticScore,
  diagnosticStatus,
  totalSessions,
  sessionsLast30Days,
  totalHours,
  journeyProgress
}: ClienteKPIsProps) {
  const kpis = [
    {
      icon: Target,
      value: diagnosticScore !== null ? `${((diagnosticScore / 100) * 4 + 1).toFixed(1)} / 5` : "—",
      label: "Score Insight 360°",
      sublabel: diagnosticStatus === 'completed' ? 'Concluído' : 'Em andamento',
      color: diagnosticScore !== null 
        ? (diagnosticScore >= 70 ? "text-[#93000E]" : diagnosticScore >= 50 ? "text-muted-foreground" : "text-red-500")
        : "text-muted-foreground"
    },
    {
      icon: TrendingUp,
      value: `${journeyProgress}%`,
      label: "Progresso",
      sublabel: "Jornada",
      color: journeyProgress >= 75 ? "text-[#93000E]" : journeyProgress >= 50 ? "text-muted-foreground" : "text-muted-foreground"
    },
    {
      icon: Clock,
      value: `${totalHours}h`,
      label: "Tempo Total",
      sublabel: "Consultorias",
      color: "text-[#93000E]"
    },
    {
      icon: Video,
      value: sessionsLast30Days.toString(),
      label: "Sessões",
      sublabel: "Últimos 30 dias",
      color: sessionsLast30Days > 0 ? "text-[#93000E]" : "text-muted-foreground"
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {kpis.map((kpi, index) => (
        <Card key={index} className="bg-card/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-muted flex items-center justify-center">
                <kpi.icon className={cn("w-5 h-5", kpi.color)} />
              </div>
              <div>
                <p className={cn("text-2xl font-bold", kpi.color)}>{kpi.value}</p>
                <p className="text-xs text-muted-foreground">{kpi.label}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
