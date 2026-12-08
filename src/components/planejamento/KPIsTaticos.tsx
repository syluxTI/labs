import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { 
  TrendingUp, 
  TrendingDown, 
  Minus,
  BarChart3,
  Activity
} from "lucide-react";

// KPIs táticos são indicadores operacionais do dia-a-dia
// Diferente dos Key Results que são métricas estratégicas
export interface KPITatico {
  id: string;
  nome: string;
  valor: number;
  unidade: string;
  meta?: number;
  tendencia: "up" | "down" | "stable";
  pilar: string;
  periodicidade: "diário" | "semanal" | "mensal";
}

interface KPIsTaticosProps {
  kpis: KPITatico[];
}

// KPIs mockados derivados do diagnóstico
const kpisMockados: KPITatico[] = [
  {
    id: "kpi-1",
    nome: "Tempo médio de entrega",
    valor: 3.2,
    unidade: "dias",
    meta: 2.5,
    tendencia: "down",
    pilar: "processos",
    periodicidade: "semanal",
  },
  {
    id: "kpi-2",
    nome: "Taxa de retrabalho",
    valor: 8,
    unidade: "%",
    meta: 5,
    tendencia: "down",
    pilar: "processos",
    periodicidade: "semanal",
  },
  {
    id: "kpi-3",
    nome: "Leads qualificados",
    valor: 42,
    unidade: "leads",
    meta: 50,
    tendencia: "up",
    pilar: "vendas",
    periodicidade: "semanal",
  },
  {
    id: "kpi-4",
    nome: "Taxa de conversão",
    valor: 18,
    unidade: "%",
    meta: 25,
    tendencia: "up",
    pilar: "vendas",
    periodicidade: "mensal",
  },
  {
    id: "kpi-5",
    nome: "Ticket médio",
    valor: 4850,
    unidade: "R$",
    meta: 5500,
    tendencia: "stable",
    pilar: "vendas",
    periodicidade: "mensal",
  },
  {
    id: "kpi-6",
    nome: "Índice de satisfação",
    valor: 78,
    unidade: "%",
    meta: 85,
    tendencia: "up",
    pilar: "pessoas",
    periodicidade: "mensal",
  },
];

const pilarColors: Record<string, string> = {
  processos: "bg-pink-500/20 text-pink-400 border-pink-500/30",
  vendas: "bg-amber-500/20 text-amber-400 border-amber-500/30",
  pessoas: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  financeiro: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30",
  marketing: "bg-red-500/20 text-red-400 border-red-500/30",
  compliance: "bg-slate-500/20 text-slate-400 border-slate-500/30",
};

const TendenciaIcon = ({ tendencia }: { tendencia: "up" | "down" | "stable" }) => {
  switch (tendencia) {
    case "up":
      return <TrendingUp className="w-3 h-3 text-status-completed" />;
    case "down":
      return <TrendingDown className="w-3 h-3 text-amber-500" />;
    default:
      return <Minus className="w-3 h-3 text-muted-foreground" />;
  }
};

export function KPIsTaticos({ kpis = kpisMockados }: KPIsTaticosProps) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" />
            KPIs Táticos
          </CardTitle>
          <Badge variant="outline" className="text-[10px]">
            Indicadores Operacionais
          </Badge>
        </div>
        <p className="text-xs text-muted-foreground">
          Métricas do dia-a-dia derivadas do diagnóstico. Atualize semanalmente.
        </p>
      </CardHeader>
      <CardContent>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {kpis.map((kpi) => {
            const progressoMeta = kpi.meta 
              ? Math.min(100, (kpi.valor / kpi.meta) * 100) 
              : 100;
            const atingiuMeta = kpi.meta ? kpi.valor >= kpi.meta : true;
            
            return (
              <div 
                key={kpi.id}
                className="p-3 rounded-lg border border-border bg-card hover:border-primary/30 transition-colors"
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-muted-foreground truncate">{kpi.nome}</p>
                    <div className="flex items-baseline gap-1 mt-1">
                      <span className="text-lg font-bold">
                        {kpi.unidade === "R$" && "R$ "}
                        {kpi.valor.toLocaleString("pt-BR")}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {kpi.unidade !== "R$" && kpi.unidade}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <TendenciaIcon tendencia={kpi.tendencia} />
                  </div>
                </div>

                {kpi.meta && (
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>Meta: {kpi.unidade === "R$" ? "R$ " : ""}{kpi.meta.toLocaleString("pt-BR")}{kpi.unidade !== "R$" ? kpi.unidade : ""}</span>
                      <span className={atingiuMeta ? "text-status-completed" : "text-muted-foreground"}>
                        {Math.round(progressoMeta)}%
                      </span>
                    </div>
                    <Progress 
                      value={progressoMeta} 
                      className={cn("h-1", atingiuMeta && "[&>div]:bg-status-completed")} 
                    />
                  </div>
                )}

                <div className="flex items-center gap-2 mt-2">
                  <Badge variant="outline" className={cn("text-[9px]", pilarColors[kpi.pilar])}>
                    {kpi.pilar}
                  </Badge>
                  <Badge variant="outline" className="text-[9px]">
                    {kpi.periodicidade}
                  </Badge>
                </div>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
