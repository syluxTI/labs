import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useConsultantNps } from "@/hooks/useAdminDashboard";
import { useMemo } from "react";
import { cn } from "@/lib/utils";
import { classifyNpsScore, computeNps, hasEnoughNpsSample, NPS_MIN_SAMPLE } from "@/lib/nps";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertCircle } from "lucide-react";

type ConsultantRow = {
  id: string;
  /** null = sem promotores nem detratores (só neutros) */
  nps: number | null;
  total: number;
  promoters: number;
  neutrals: number;
  detractors: number;
  average: number;
  scores: number[];
  enoughSample: boolean;
};

const plural = (n: number, singular: string, many: string) =>
  `${n} ${n === 1 ? singular : many}`;

const sortedScores = (c: ConsultantRow) =>
  c.scores
    .slice()
    .sort((a, b) => b - a)
    .join(", ");

export default function ConsultantNps() {
  const { data: surveys, isLoading } = useConsultantNps();

  const consultantIds = useMemo(() => {
    if (!surveys) return [];
    const withConsultant = surveys.filter((s) => s.consultant_id);
    const grouped: Record<string, { scores: number[] }> = {};
    for (const s of withConsultant) {
      const id = s.consultant_id!;
      if (!grouped[id]) grouped[id] = { scores: [] };
      grouped[id].scores.push(s.program_indication);
    }
    return Object.keys(grouped).map((id) => ({ id, ...grouped[id] }));
  }, [surveys]);

  const consultants = useMemo<ConsultantRow[]>(() => {
    if (!consultantIds.length) return [];
    return consultantIds
      .map((c) => {
        const promoters = c.scores.filter((s) => classifyNpsScore(s) === "promoter").length;
        const neutrals = c.scores.filter((s) => classifyNpsScore(s) === "neutral").length;
        const detractors = c.scores.filter((s) => classifyNpsScore(s) === "detractor").length;
        const total = c.scores.length;
        // Só neutros: o índice não existe (denominador zero) — não é um "0" apurado.
        const nps = promoters + detractors === 0 ? null : computeNps(c.scores);
        const average = total === 0 ? 0 : c.scores.reduce((a, b) => a + b, 0) / total;
        return {
          id: c.id,
          nps,
          total,
          promoters,
          neutrals,
          detractors,
          average,
          scores: c.scores,
          enoughSample: hasEnoughNpsSample(total),
        };
      })
      .sort((a, b) => {
        // Amostra insuficiente vai para o fim, ordenada pelas notas reais — não por um
        // índice que não deveria existir (senão a nota 6 apareceria acima da nota 7).
        if (a.enoughSample !== b.enoughSample) return a.enoughSample ? -1 : 1;
        if (!a.enoughSample) return b.average - a.average;
        // Sem promotores nem detratores não há índice: fica abaixo de quem tem.
        const byNps = (b.nps ?? -101) - (a.nps ?? -101);
        if (byNps !== 0) return byNps;
        if (b.total !== a.total) return b.total - a.total;
        return b.average - a.average;
      });
  }, [consultantIds]);

  const { data: names } = useConsultantNames(consultants.map((c) => c.id));

  // Agrupa por "tem índice publicável", não por volume: um consultor com 3 notas
  // todas neutras também não tem NPS, e precisa aparecer junto do aviso.
  const measured = consultants.filter((c) => c.enoughSample && c.nps !== null);
  const unmeasured = consultants.filter((c) => !c.enoughSample || c.nps === null);

  const renderRow = (c: ConsultantRow) => {
    const name = names?.[c.id] || "Consultor";
    const hasScore = c.enoughSample && c.nps !== null;
    const npsColor = !hasScore
      ? "text-muted-foreground"
      : c.nps! >= 50
        ? "text-emerald-600"
        : c.nps! >= 0
          ? "text-blue-600"
          : "text-red-600";
    const barColor = c.nps! >= 50 ? "#10b981" : c.nps! >= 0 ? "#3b82f6" : "#ef4444";

    return (
      <div key={c.id} className="flex items-center gap-3">
        <span className="text-base text-muted-foreground w-44 text-right shrink-0 leading-tight">
          {name}
        </span>
        <div className="flex-1 min-w-0">
          {hasScore ? (
            <div className="h-5 bg-muted/50 rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${Math.max(((c.nps! + 100) / 200) * 100, 4)}%`,
                  backgroundColor: barColor,
                }}
              />
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Sem dados suficientes para o NPS
            </span>
          )}
        </div>
        <Tooltip>
          <TooltipTrigger asChild>
            <span
              className={cn(
                "text-base font-semibold tabular-nums w-10 text-right shrink-0 cursor-default",
                npsColor,
              )}
            >
              {hasScore ? c.nps : "–"}
            </span>
          </TooltipTrigger>
          <TooltipContent side="left" className="text-xs max-w-[16rem]">
            <p className="font-medium">{name}</p>
            <p>{plural(c.total, "resposta", "respostas")}</p>
            <p>
              {c.promoters} promotor{c.promoters === 1 ? "" : "es"} · {c.neutrals} neutro
              {c.neutrals === 1 ? "" : "s"} · {c.detractors} detrator
              {c.detractors === 1 ? "" : "es"}
            </p>
            <p>Notas: {sortedScores(c)}</p>
            {!hasScore && (
              <p className="pt-1">
                {c.enoughSample
                  ? "Sem promotores nem detratores — NPS não calculável."
                  : `Mínimo de ${NPS_MIN_SAMPLE} respostas para calcular o NPS.`}
              </p>
            )}
          </TooltipContent>
        </Tooltip>
        <span className="text-xs text-muted-foreground tabular-nums w-16 text-right shrink-0">
          {plural(c.total, "resp.", "resp.")}
        </span>
      </div>
    );
  };

  return (
    <TooltipProvider>
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-lg">NPS por Consultor</CardTitle>
          <p className="text-xs text-muted-foreground">
            Recomendação do programa pelos clientes (escala -100 a 100) · mínimo de{" "}
            {NPS_MIN_SAMPLE} respostas
          </p>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-[160px] w-full" />
          ) : consultants.length === 0 ? (
            <p className="text-base text-muted-foreground text-center py-6">
              Nenhuma pesquisa NPS com consultor
            </p>
          ) : (
            <div className="space-y-2.5">
              {measured.map(renderRow)}
              {unmeasured.length > 0 && (
                <div className="pt-1 space-y-2.5 border-t border-border">
                  <div className="pt-2" />
                  {unmeasured.map(renderRow)}
                </div>
              )}
              <p className="text-sm text-muted-foreground pt-1">
                NPS = (promotores − detratores) / (promotores + detratores); neutros (7–8) não
                entram. Mínimo de {NPS_MIN_SAMPLE} respostas.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </TooltipProvider>
  );
}

// Small helper hook to fetch consultant names by IDs
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

function useConsultantNames(ids: string[]) {
  return useQuery({
    queryKey: ["admin-consultant-names", ids],
    queryFn: async () => {
      if (ids.length === 0) return {};
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name")
        .in("id", ids);
      const map: Record<string, string> = {};
      for (const p of data || []) {
        map[p.id] = p.full_name || "Consultor";
      }
      return map;
    },
    enabled: ids.length > 0,
  });
}
