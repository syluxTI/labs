import { useParams } from "react-router-dom";
import { useMemo, useState } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useKpiMeasurements,
  useAddKpiMeasurement,
  groupByKpi,
} from "@/hooks/core/useKpiMeasurements";
import { useArtifactByType, useArtifacts } from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import {
  Activity,
  LineChart as LineChartIcon,
  Lock,
  Plus,
  AlertTriangle,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import {
  CoreEmptyState,
  CorePanel,
  CoreSectionHeader,
} from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import { FasesToolsCard } from "@/components/core/FasesToolsCard";
import { ReportActions } from "@/components/core/ReportActions";
import { RelatorioEvolucaoPdf } from "@/components/core/pdf/RelatorioEvolucaoPdf";
import { useEngagement } from "@/hooks/core/useEngagements";
import type { RelatorioEvolucaoReport } from "@/types/core/ai-reports";

export default function ControlePage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { isStaff, isOwner, isLeader, pilaresResponsaveis } = useCoreRole();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: measurements } = useKpiMeasurements(cycle?.id);
  const { data: kpiFichas } = useArtifacts(cycle?.id, {
    artifact_type: "kpis",
  });

  const pilaresDoCiclo = useMemo<Pilar[]>(() => {
    if (!cycle) return [];
    const list: Pilar[] = [];
    if (cycle.pilar_principal) list.push(cycle.pilar_principal as Pilar);
    if (cycle.pilar_secundario) list.push(cycle.pilar_secundario as Pilar);
    return list;
  }, [cycle]);

  const kpisByPilar = useMemo(() => {
    // From the `kpis` artifact, extract the list of KPI names per pilar.
    const out: Partial<Record<Pilar, Array<{ name: string; target?: number; unit?: string }>>> = {};
    for (const art of kpiFichas ?? []) {
      if (!art.pilar) continue;
      const pilar = art.pilar as Pilar;
      const content = art.content as { kpis?: Array<{ name: string; target?: number | string; unit?: string }> };
      if (!content?.kpis) continue;
      out[pilar] = content.kpis.map((k) => ({
        name: k.name,
        target:
          typeof k.target === "number"
            ? k.target
            : typeof k.target === "string" && k.target.length > 0
              ? Number(k.target.replace(/[^0-9.-]/g, ""))
              : undefined,
        unit: k.unit,
      }));
    }
    return out;
  }, [kpiFichas]);

  if (cycleLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="execucao_guiada"
        back={{
          to: `/core/engagements/${engagementId}/execucao`,
          label: "Execução Guiada",
        }}
        title="Controle"
        description="Os indicadores do ciclo ao vivo, atualizados a cada quinzena pelos líderes. Todo mês o time BRL prepara o Relatório de Evolução."
      />

      {/* Dashboard per pilar */}
      <section className="space-y-4">
        <CoreSectionHeader
          icon={Activity}
          title="Indicadores por pilar"
          description="Cada indicador com a última medição e a evolução ao longo do ciclo. A linha tracejada marca o alvo."
        />
        {pilaresDoCiclo.length === 0 ? (
          <CoreEmptyState icon={LineChartIcon}>
            Os indicadores aparecem aqui assim que os pilares do ciclo forem
            definidos.
          </CoreEmptyState>
        ) : (
          pilaresDoCiclo.map((p) => (
            <PilarDashboard
              key={p}
              cycleId={cycle.id}
              pilar={p}
              kpis={kpisByPilar[p] ?? []}
              measurements={(measurements ?? []).filter((m) => m.pilar === p)}
              canUpdate={
                isStaff ||
                isOwner ||
                (isLeader && pilaresResponsaveis.includes(p))
              }
            />
          ))
        )}
      </section>

      <RelatorioEvolucaoClienteCard cycleId={cycle.id} engagementId={engagementId} />

      <FasesToolsCard
        items={[
          {
            label: "Relatório de Evolução",
            description:
              "Resultado por KR, por KPI e status geral do ciclo.",
            to: `/core/engagements/${engagementId}/relatorio-evolucao`,
            icon: LineChartIcon,
          },
        ]}
      />
    </div>
  );
}

// ── Single-pilar dashboard ───────────────────────────────────────────

function PilarDashboard({
  cycleId,
  pilar,
  kpis,
  measurements,
  canUpdate,
}: {
  cycleId: string;
  pilar: Pilar;
  kpis: Array<{ name: string; target?: number; unit?: string }>;
  measurements: import("@/hooks/core/useKpiMeasurements").KpiMeasurement[];
  canUpdate: boolean;
}) {
  const add = useAddKpiMeasurement();
  const grouped = useMemo(() => groupByKpi(measurements), [measurements]);

  const [openKpi, setOpenKpi] = useState<string | null>(null);
  const [value, setValue] = useState<string>("");
  const [note, setNote] = useState<string>("");
  const [status, setStatus] = useState<"on_track" | "attention" | "critical">(
    "on_track",
  );

  async function submit() {
    if (!openKpi) return;
    const num = Number(value);
    if (!Number.isFinite(num)) return;
    const target = kpis.find((k) => k.name === openKpi)?.target;
    await add.mutateAsync({
      cycle_id: cycleId,
      pilar,
      kpi_name: openKpi,
      value: num,
      target_value: target,
      unit: kpis.find((k) => k.name === openKpi)?.unit,
      status,
      note: note.trim() || undefined,
    });
    setOpenKpi(null);
    setValue("");
    setNote("");
    setStatus("on_track");
  }

  return (
    <CorePanel
      icon={LineChartIcon}
      title={PILAR_LABELS[pilar]}
      description={`${kpis.length} ${kpis.length === 1 ? "indicador definido" : "indicadores definidos"} · ${measurements.length} ${measurements.length === 1 ? "medição" : "medições"}`}
      bodyClassName="space-y-4"
    >
        {kpis.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
            Nenhum indicador definido para este pilar ainda. Eles vêm da
            ficha de KPIs da Arquitetura.
          </p>
        ) : (
          kpis.map((k) => {
            const series = grouped[k.name] ?? [];
            const latest = series[series.length - 1];
            const chartData = series.map((m) => ({
              date: new Date(m.measured_at).toLocaleDateString("pt-BR", {
                day: "2-digit",
                month: "short",
              }),
              value: Number(m.value),
              status: m.status,
            }));
            return (
              <div
                key={k.name}
                className="rounded-lg border border-border bg-muted/20 p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="min-w-0">
                    <p className="font-medium">{k.name}</p>
                    {k.unit ? (
                      <p className="text-xs text-muted-foreground">
                        Unidade: {k.unit}
                        {k.target != null ? ` · Alvo: ${k.target}` : ""}
                      </p>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {latest ? (
                      <>
                        <Chip
                          tone={KPI_STATUS_TONE[latest.status] ?? "neutral"}
                          className="text-[11px] normal-case tracking-normal tabular-nums"
                        >
                          {latest.status === "critical" ? (
                            <AlertTriangle className="h-3 w-3" />
                          ) : null}
                          {Number(latest.value)}
                          {k.unit ? (k.unit === "%" ? "%" : ` ${k.unit}`) : ""}
                        </Chip>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {new Date(latest.measured_at).toLocaleDateString(
                            "pt-BR",
                          )}
                        </span>
                      </>
                    ) : (
                      <Chip tone="neutral">Sem medição</Chip>
                    )}
                    {canUpdate ? (
                      <Dialog
                        open={openKpi === k.name}
                        onOpenChange={(o) => setOpenKpi(o ? k.name : null)}
                      >
                        <DialogTrigger asChild>
                          <Button size="sm" variant="outline">
                            <Plus className="h-3 w-3 mr-1" /> Medir
                          </Button>
                        </DialogTrigger>
                        <DialogContent>
                          <DialogHeader>
                            <DialogTitle>Registrar medição</DialogTitle>
                            <DialogDescription>
                              {k.name} — {PILAR_LABELS[pilar]}
                            </DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4 pt-2">
                            <div>
                              <Label htmlFor="kpi-value">Valor</Label>
                              <Input
                                id="kpi-value"
                                type="number"
                                step="0.01"
                                value={value}
                                onChange={(e) => setValue(e.target.value)}
                              />
                            </div>
                            <div>
                              <Label>Status</Label>
                              <Select
                                value={status}
                                onValueChange={(v) =>
                                  setStatus(
                                    v as "on_track" | "attention" | "critical",
                                  )
                                }
                              >
                                <SelectTrigger>
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="on_track">
                                    Dentro do alvo
                                  </SelectItem>
                                  <SelectItem value="attention">
                                    Atenção
                                  </SelectItem>
                                  <SelectItem value="critical">
                                    Crítico
                                  </SelectItem>
                                </SelectContent>
                              </Select>
                            </div>
                            <div>
                              <Label htmlFor="kpi-note">Nota (opcional)</Label>
                              <Input
                                id="kpi-note"
                                value={note}
                                onChange={(e) => setNote(e.target.value)}
                              />
                            </div>
                          </div>
                          <DialogFooter>
                            <Button
                              variant="ghost"
                              onClick={() => setOpenKpi(null)}
                            >
                              Cancelar
                            </Button>
                            <Button
                              onClick={submit}
                              disabled={!value || add.isPending}
                            >
                              Registrar
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    ) : null}
                  </div>
                </div>

                {chartData.length >= 2 ? (
                  <div className="h-40">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={chartData}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="hsl(var(--border))"
                        />
                        <XAxis
                          dataKey="date"
                          fontSize={10}
                          tick={{ fill: "hsl(var(--muted-foreground))" }}
                        />
                        <YAxis
                          fontSize={10}
                          tick={{ fill: "hsl(var(--muted-foreground))" }}
                        />
                        <Tooltip
                          contentStyle={{
                            background: "hsl(var(--card))",
                            border: "1px solid hsl(var(--border))",
                            borderRadius: 8,
                            fontSize: 11,
                          }}
                        />
                        {k.target != null ? (
                          <ReferenceLine
                            y={k.target}
                            stroke="hsl(var(--primary))"
                            strokeDasharray="4 4"
                            label={{
                              value: "Alvo",
                              fontSize: 10,
                              position: "right",
                              fill: "hsl(var(--primary))",
                            }}
                          />
                        ) : null}
                        <Line
                          type="monotone"
                          dataKey="value"
                          stroke="hsl(var(--primary))"
                          strokeWidth={2}
                          dot={{ r: 3 }}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                ) : chartData.length === 1 ? (
                  <p className="text-xs italic text-muted-foreground text-center py-4">
                    Uma medição registrada. O gráfico aparece a partir da segunda.
                  </p>
                ) : (
                  <p className="text-xs italic text-muted-foreground text-center py-4">
                    Nenhuma medição ainda.
                  </p>
                )}
              </div>
            );
          })
        )}
    </CorePanel>
  );
}

/** Status da medição → tom do chip (mesma leitura do painel de KPIs). */
const KPI_STATUS_TONE: Record<string, Tone> = {
  on_track: "green",
  attention: "amber",
  critical: "red",
};


// ── Relatório de Evolução para o cliente ─────────────────────────────

/**
 * O PDF mensal só chega ao cliente depois que o consultor aprova (assina) o
 * relatório no console: a aprovação é o gate da fase e também o que libera o
 * download aqui (regra da casa: conteúdo gerado passa pelo consultor).
 *
 * Depois de aprovado, consultor/admin têm aqui "Atualizar relatório": gera a
 * versão com os dados do dia e já a publica no lugar da atual (`publicar`),
 * sem nova revisão — decisão de produto. CS e cliente só baixam.
 */
function RelatorioEvolucaoClienteCard({
  cycleId,
  engagementId,
}: {
  cycleId: string;
  engagementId: string | undefined;
}) {
  const { isStaff, isCS } = useAuthContext();
  const podeAtualizar = isStaff && !isCS;
  const { data: artifact } = useArtifactByType(cycleId, "relatorio_evolucao_report");
  const { data: engagement } = useEngagement(engagementId);
  const empresa = engagement?.company_name ?? "Empresa";

  if (artifact?.status !== "signed") {
    return (
      <section className="flex items-start gap-4 rounded-xl border border-dashed border-border p-5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Lock className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="font-semibold">Relatório de Evolução em preparação</p>
          <p className="mt-1 text-sm text-muted-foreground">
            O relatório do mês aparece aqui para download assim que for
            aprovado pelo consultor.
          </p>
        </div>
      </section>
    );
  }

  return (
    <ReportActions<RelatorioEvolucaoReport>
      title="Relatório de Evolução Mensal"
      description="O resumo do mês aprovado pelo consultor: indicadores, execução do plano e próximos passos."
      functionName="generate-core-relatorio-evolucao"
      artifactType="relatorio_evolucao_report"
      cycleId={cycleId}
      canGenerate={podeAtualizar}
      publicarAoGerar
      filenameBase={`relatorio-evolucao-${empresa.replace(/\s+/g, "-").toLowerCase()}`}
      renderPdf={(report) => (
        <RelatorioEvolucaoPdf report={report} empresa={empresa} />
      )}
    />
  );
}
