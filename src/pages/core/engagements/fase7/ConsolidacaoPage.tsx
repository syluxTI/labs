import { useParams, useSearchParams } from "react-router-dom";
import { useMemo, useState } from "react";
import {
  useNps,
  useSubmitNps,
  computeNpsScore,
  type NpsResponse,
} from "@/hooks/core/useNps";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Award, CheckCircle2, Loader2, MessageCircleHeart, TrendingUp } from "lucide-react";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import { cn } from "@/lib/utils";
import { FasesToolsCard } from "@/components/core/FasesToolsCard";
import {
  ConsolidacaoEmAndamento,
  ConsolidacaoView,
} from "@/components/core/consolidacao/ConsolidacaoView";
import { useConsolidacaoView } from "@/hooks/core/useConsolidacaoView";
import { isEmptyConsolidacao } from "@/lib/core/consolidacao-view";

/**
 * `/core/engagements/:id/consolidacao` — o que o cliente vê na Fase 6:
 * Evolução · Parecer Executivo (`ConsolidacaoView`), mais o
 * NPS do ciclo (a única ação do cliente aqui) e os atalhos pro Score Final e
 * pro Comparativo.
 *
 * Toda a montagem visual mora na view (pura); aqui só buscamos os dados
 * (`useConsolidacaoView`) e decidimos entre a tela, o "em andamento" e a
 * prévia com dados de exemplo (`?demo=1`, ou staff num ciclo vazio — o
 * cliente nunca vê número inventado).
 */
export default function ConsolidacaoPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const [searchParams] = useSearchParams();
  const { isStaff, user } = useAuthContext();
  const forceDemo = searchParams.get("demo") === "1";
  const { cycle, engagement, vm, isLoading } = useConsolidacaoView(engagementId, {
    allowMock: isStaff || forceDemo,
    forceDemo,
  });

  const { data: npsRows } = useNps(cycle?.id);
  // Linhas do core chegam destipadas (genérico do coreClient) — o cast
  // devolve o shape real da tabela.
  const npsResponses = npsRows as unknown as NpsResponse[] | undefined;
  const submitNps = useSubmitNps();
  const npsScore = useMemo(() => computeNpsScore(npsResponses ?? []), [npsResponses]);
  const ownAlreadyResponded = useMemo(
    () => (npsResponses ?? []).some((r) => r.respondent_user_id === user?.id),
    [npsResponses, user],
  );
  const [npsValue, setNpsValue] = useState<number | null>(null);
  const [npsComment, setNpsComment] = useState("");

  async function handleNps() {
    if (!cycle || npsValue == null) return;
    await submitNps.mutateAsync({
      cycle_id: cycle.id,
      score: npsValue,
      comment: npsComment.trim() || undefined,
    });
    setNpsValue(null);
    setNpsComment("");
  }

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  const empresa =
    (engagement as { company_name?: string | null } | undefined)?.company_name ?? "Empresa";
  const base = `/core/engagements/${engagementId}`;

  const npsTotal = (npsResponses ?? []).length;
  const npsCard = (
    <CorePanel
      icon={MessageCircleHeart}
      title="NPS do ciclo"
      description={`O quanto você recomendaria o CORE. ${npsTotal} ${npsTotal === 1 ? "resposta coletada" : "respostas coletadas"}.`}
      action={
        npsTotal > 0 && npsScore !== null ? (
          <div className="shrink-0 rounded-lg border border-border bg-muted/30 px-3 py-1.5 text-right">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              NPS atual
            </p>
            <p className="text-lg font-semibold tabular-nums text-primary">
              {npsScore}
            </p>
          </div>
        ) : undefined
      }
    >
        {ownAlreadyResponded ? (
          <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3 text-sm text-emerald-400">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Você já respondeu ao NPS deste ciclo. Obrigado pelo retorno.
          </div>
        ) : (
          <div className="space-y-5">
            <div className="max-w-xl">
              <p className="text-sm font-medium">
                Em uma escala de 0 a 10, o quanto você recomendaria o CORE?
              </p>
              <div
                role="radiogroup"
                aria-label="Nota de 0 a 10"
                className="mt-3 grid grid-cols-11 gap-1 sm:gap-1.5"
              >
                {Array.from({ length: 11 }).map((_, n) => (
                  <button
                    key={n}
                    type="button"
                    role="radio"
                    aria-checked={npsValue === n}
                    onClick={() => setNpsValue(n)}
                    className={cn(
                      "h-10 rounded-lg border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      npsValue === n
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-muted/20 hover:border-primary/50 hover:bg-primary/[0.06]",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
                <span>Nada provável</span>
                <span>Muito provável</span>
              </div>
            </div>
            <div className="max-w-xl space-y-1.5">
              <Label htmlFor="nps-comment">
                Comentário <span className="text-muted-foreground">(opcional)</span>
              </Label>
              <Textarea
                id="nps-comment"
                rows={3}
                value={npsComment}
                onChange={(e) => setNpsComment(e.target.value)}
                placeholder="O que mais fez diferença no ciclo? O que podemos melhorar?"
              />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={handleNps} disabled={npsValue == null || submitNps.isPending}>
                {submitNps.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                Enviar NPS
              </Button>
              {npsValue != null ? (
                <Chip tone="neutral" className="tabular-nums">
                  Sua nota: {npsValue}
                </Chip>
              ) : null}
            </div>
          </div>
        )}
    </CorePanel>
  );

  const ferramentas = (
    <FasesToolsCard
      items={[
        {
          label: "Comparativo Final",
          description: "Antes vs. depois — maturidade, KPIs e KRs.",
          to: `${base}/comparativo-final`,
          icon: TrendingUp,
        },
        {
          label: "Score Final CORE",
          description: "Score consolidado e radar antes × depois.",
          to: `${base}/score-final`,
          icon: Award,
        },
      ]}
    />
  );

  // Sem nada medido, pontuado ou escrito ainda — e sem prévia permitida.
  if (!vm || isEmptyConsolidacao(vm)) {
    return (
      <div className="space-y-6">
        <ConsolidacaoEmAndamento />
        {npsCard}
        {ferramentas}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ConsolidacaoView
        vm={vm}
        empresa={empresa}
        footer={
          <div className="space-y-4 border-t border-border pt-6">
            {npsCard}
            {ferramentas}
          </div>
        }
      />
    </div>
  );
}
