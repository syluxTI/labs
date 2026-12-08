import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminMaturityByPillar } from "@/hooks/useAdminDashboard";

const PILLAR_COLORS: Record<string, string> = {
  pessoas: "#8b5cf6",
  financeiro: "#f59e0b",
  vendas: "#10b981",
  processos: "#3b82f6",
  marketing: "#ec4899",
};

function getPillarColor(slug: string): string {
  const key = Object.keys(PILLAR_COLORS).find((k) =>
    slug.toLowerCase().includes(k)
  );
  return key ? PILLAR_COLORS[key] : "#686868";
}

export default function MaturityByPillar() {
  const { data: pillars, isLoading } = useAdminMaturityByPillar();

  const maxScore = 5;

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-lg">Maturidade por Pilar</CardTitle>
        <p className="text-xs text-muted-foreground">Média geral do Raio-x de todas as empresas (escala 1-5)</p>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-[140px] w-full" />
        ) : !pillars || pillars.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            Nenhum diagnóstico concluído
          </p>
        ) : (
          <div className="space-y-2.5">
            {pillars.map((pillar) => (
              <div key={pillar.block_slug} className="flex items-center gap-3">
                <span className="text-sm text-muted-foreground w-32 text-right shrink-0">
                  {pillar.block_name}
                </span>
                <div className="flex-1 h-5 bg-muted/50 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${(pillar.avg_score / maxScore) * 100}%`,
                      backgroundColor: getPillarColor(pillar.block_slug),
                    }}
                  />
                </div>
                <span className="text-base font-semibold tabular-nums w-10 text-right">
                  {Number(pillar.avg_score).toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
