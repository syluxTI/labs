import { Badge } from "@/components/ui/badge";

interface ActionCardProps {
  index: number;
  titulo: string;
  descricao: string;
  prioridade: 'alta' | 'media' | 'baixa';
}

const prioridadeConfig = {
  alta: { label: "Alta", className: "bg-red-500/10 text-red-600 border-red-200" },
  media: { label: "Média", className: "bg-yellow-500/10 text-yellow-600 border-yellow-200" },
  baixa: { label: "Baixa", className: "bg-green-500/10 text-green-600 border-green-200" },
};

export function ActionCard({ index, titulo, descricao, prioridade }: ActionCardProps) {
  const config = prioridadeConfig[prioridade] || prioridadeConfig.media;

  return (
    <div className="flex gap-4 p-4 rounded-lg border bg-card hover:bg-muted/30 transition-colors">
      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
        <span className="text-sm font-bold text-primary">{index}</span>
      </div>
      <div className="flex-1 space-y-1">
        <div className="flex items-center gap-2">
          <h4 className="font-medium text-sm">{titulo}</h4>
          <Badge variant="outline" className={`text-[10px] ${config.className}`}>
            {config.label}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">{descricao}</p>
      </div>
    </div>
  );
}
