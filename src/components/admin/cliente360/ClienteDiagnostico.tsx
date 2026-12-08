import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import {
  Target,
  Users,
  Wallet,
  ShoppingCart,
  Settings,
  Megaphone,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

interface DiagnosticSessionData {
  id: string;
  status: string;
  overall_score: number | null;
  maturity_level: string | null;
  started_at: string | null;
  completed_at: string | null;
  diagnostic?: {
    name: string;
  };
}

interface ClienteDiagnosticoProps {
  session: DiagnosticSessionData | null;
  companyId?: string;
}

const PILLAR_ICONS: Record<string, React.ElementType> = {
  "Gestão de Pessoas": Users,
  "Financeiro": Wallet,
  "Vendas/Comercial": ShoppingCart,
  "Processos": Settings,
  "Marketing": Megaphone,
};

const STATUS_LABELS: Record<string, string> = {
  not_started: "Não Iniciado",
  in_progress: "Em Andamento",
  completed: "Concluído",
};

export function ClienteDiagnostico({ session, companyId }: ClienteDiagnosticoProps) {
  // Fetch real scores from devolutiva ai_insights
  const { data: devolutivaData } = useQuery({
    queryKey: ["cliente360-devolutiva", companyId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("consulting_sessions")
        .select("ai_insights")
        .eq("company_id", companyId!)
        .eq("session_type", "devolutiva")
        .not("ai_insights", "is", null)
        .order("session_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data?.ai_insights as any;
    },
    enabled: !!companyId,
  });

  const report = devolutivaData?.report;
  const radar: { area: string; nota: number }[] = report?.visao_360?.radar || [];
  const mediaGeral: number | null = report?.visao_360?.media_geral ?? null;
  const classificacao: string | null = report?.perfil_empresa?.classificacao_geral ?? null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-medium flex items-center gap-2">
            <Target className="w-4 h-4 text-[#93000E]" />
            Insight 360°
          </CardTitle>
          {session && (
            <Badge
              variant="outline"
              className={cn(
                "text-xs",
                session.status === "completed" ? "text-[#93000E] border-[#93000E]/30" :
                session.status === "in_progress" ? "text-muted-foreground border-[#686868]/30" :
                "text-muted-foreground"
              )}
            >
              {STATUS_LABELS[session.status] || session.status}
            </Badge>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {!session ? (
          <div className="text-center py-6 text-muted-foreground">
            <Target className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Diagnóstico não iniciado</p>
          </div>
        ) : (
          <>
            {/* Overall Score — prefer devolutiva, fallback to diagnostic_sessions */}
            {(mediaGeral != null || session.overall_score != null) && (
              <div className="flex items-center justify-between p-4 bg-[#93000E] rounded-lg">
                <div>
                  <p className="text-sm text-white/70">Score Geral</p>
                  <p className="text-xs text-white/60 mt-1">
                    {classificacao || session.maturity_level || "—"}
                  </p>
                </div>
                <p className="text-4xl font-bold text-white">
                  {mediaGeral != null
                    ? Number(mediaGeral).toFixed(1)
                    : ((Number(session.overall_score) / 100) * 4 + 1).toFixed(1)
                  }
                  <span className="text-lg text-white/60 ml-1">/ 5</span>
                </p>
              </div>
            )}

            {/* Dates */}
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <p className="text-xs text-muted-foreground">Iniciado em</p>
                <p className="font-medium">
                  {session.started_at
                    ? format(new Date(session.started_at), "dd/MM/yyyy", { locale: ptBR })
                    : "—"
                  }
                </p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Concluído em</p>
                <p className="font-medium">
                  {session.completed_at
                    ? format(new Date(session.completed_at), "dd/MM/yyyy", { locale: ptBR })
                    : "—"
                  }
                </p>
              </div>
            </div>

            {/* Pillar Scores from devolutiva radar */}
            {radar.length > 0 && (
              <div className="space-y-3 pt-2">
                <p className="text-xs text-muted-foreground font-medium">Por Pilar</p>
                {radar.map((pillar, i) => {
                  const Icon = PILLAR_ICONS[pillar.area] || Target;
                  const pct = ((pillar.nota / 5) * 100);
                  const isEven = i % 2 === 0;

                  return (
                    <div key={pillar.area} className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className={cn(
                            "w-6 h-6 rounded flex items-center justify-center",
                            isEven ? "bg-[#93000E]" : "bg-[#686868]"
                          )}>
                            <Icon className="w-3 h-3 text-white" />
                          </div>
                          <span className="text-sm">{pillar.area}</span>
                        </div>
                        <span className={cn(
                          "text-sm font-semibold",
                          isEven ? "text-[#93000E]" : "text-muted-foreground"
                        )}>
                          {pillar.nota.toFixed(1)} / 5
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-secondary overflow-hidden">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            isEven ? "bg-[#93000E]" : "bg-[#686868]"
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
