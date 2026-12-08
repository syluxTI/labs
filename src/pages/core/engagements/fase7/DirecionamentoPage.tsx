import { useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useArtifactByType,
  useUpsertArtifact,
} from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
  AlertTriangle,
  CalendarDays,
  Compass,
  Lightbulb,
  Loader2,
  Plus,
  Save,
  Target,
  Trash2,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import {
  PILARES,
  PILAR_LABELS,
  CICLOS_MATURIDADE,
  CICLO_LABELS,
  averageMaturity,
  suggestCicloMaturidade,
  type CicloMaturidade,
  type MaturityScore,
  type Pilar,
} from "@/lib/core-methodology";
import { CHECKLIST_MATURIDADE } from "@/data/core/checklist-maturidade";
import { useToolsContext } from "@/lib/core/toolRoutes";

interface ChecklistAnswer {
  score: MaturityScore | null;
  hasEvidence: boolean;
}
interface ChecklistContent {
  answers: Record<string, ChecklistAnswer>;
}

interface PilarRecomendado {
  id: string;
  pilar: Pilar;
  rationale: string;
}

interface DirecionamentoContent {
  proximoCiclo: CicloMaturidade | null;
  novosPilares: PilarRecomendado[];
  hipoteses: string;
  riscos: string;
  data_inicio_estimada: string;
}

function emptyState(): DirecionamentoContent {
  return {
    proximoCiclo: null,
    novosPilares: [],
    hipoteses: "",
    riscos: "",
    data_inicio_estimada: "",
  };
}

function newPilar(pilar: Pilar = "receita"): PilarRecomendado {
  return { id: crypto.randomUUID(), pilar, rationale: "" };
}

/**
 * Fase 6 — Direcionamento.
 *
 * Authoring screen for the consultor: defines next ciclo + the 1–2 pilares
 * that will be worked next, with a short rationale per pilar. Pre-fills the
 * proximoCiclo from the final Score CORE.
 */
export default function DirecionamentoPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { inEmpresa } = useToolsContext();
  const { isStaff } = useCoreRole();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: checklistFinal } = useArtifactByType(
    cycle?.id,
    "checklist_maturidade_final",
  );
  const { data: artifact, isLoading: artLoading } = useArtifactByType(
    cycle?.id,
    "direcionamento",
  );
  const upsert = useUpsertArtifact();

  const [state, setState] = useState<DirecionamentoContent>(emptyState());
  const isReadOnly = !isStaff;

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const c = artifact.content as Partial<DirecionamentoContent>;
      setState({
        proximoCiclo: c.proximoCiclo ?? null,
        novosPilares: c.novosPilares ?? [],
        hipoteses: c.hipoteses ?? "",
        riscos: c.riscos ?? "",
        data_inicio_estimada: c.data_inicio_estimada ?? "",
      });
    }
  }, [artifact?.id]);

  const sugestaoCiclo = useMemo<CicloMaturidade | null>(() => {
    const content = (checklistFinal?.content as ChecklistContent | undefined) ?? null;
    if (!content) return null;
    const scoresPorPilar = PILARES.map((p) => averageForPilar(p, content));
    const valid = scoresPorPilar.filter((s) => s > 0);
    if (valid.length === 0) return null;
    const overall = valid.reduce((a, b) => a + b, 0) / valid.length;
    return suggestCicloMaturidade(overall);
  }, [checklistFinal]);

  if (cycleLoading || artLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  function patchPilar(id: string, patch: Partial<PilarRecomendado>) {
    setState((s) => ({
      ...s,
      novosPilares: s.novosPilares.map((p) =>
        p.id === id ? { ...p, ...patch } : p,
      ),
    }));
  }

  function addPilar() {
    if (state.novosPilares.length >= 2) return; // regra: máx 2 pilares
    setState((s) => ({ ...s, novosPilares: [...s.novosPilares, newPilar()] }));
  }

  function removePilar(id: string) {
    setState((s) => ({
      ...s,
      novosPilares: s.novosPilares.filter((p) => p.id !== id),
    }));
  }

  async function save() {
    if (!cycle) return;
    await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycle.id,
      artifact_type: "direcionamento",
      content: state as unknown as Record<string, unknown>,
      status: "draft",
    });
  }

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="consolidacao"
        // Dentro de Empresas a navegação de volta vem do layout da empresa.
        back={
          inEmpresa
            ? undefined
            : {
                to: `/core/engagements/${engagementId}/consolidacao`,
                label: "Consolidação",
              }
        }
        title="Direcionamento"
        description="Define o próximo ciclo e os 1–2 pilares que entram no plano da sequência. Por método, no máximo 2 pilares ativos por ciclo."
        actions={
          <Chip tone="neutral" className="text-[11px] tabular-nums">
            {state.novosPilares.length}/2 pilares
          </Chip>
        }
      />

      {/* Próximo ciclo */}
      <CorePanel
        icon={Compass}
        title="Próximo ciclo"
        description={
          sugestaoCiclo
            ? `Sugestão automática a partir do Score Final: ${CICLO_LABELS[sugestaoCiclo]}.`
            : "Sem sugestão automática (reaplicação do Checklist pendente)."
        }
        bodyClassName="flex flex-wrap items-center gap-3"
      >
          <Select
            disabled={isReadOnly}
            value={state.proximoCiclo ?? ""}
            onValueChange={(v) =>
              setState((s) => ({ ...s, proximoCiclo: v as CicloMaturidade }))
            }
          >
            <SelectTrigger className="w-full md:w-80">
              <SelectValue placeholder="Selecionar ciclo" />
            </SelectTrigger>
            <SelectContent>
              {CICLOS_MATURIDADE.map((c) => (
                <SelectItem key={c} value={c}>
                  {CICLO_LABELS[c]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {sugestaoCiclo && state.proximoCiclo !== sugestaoCiclo ? (
            <Button
              size="sm"
              variant="outline"
              disabled={isReadOnly}
              onClick={() =>
                setState((s) => ({ ...s, proximoCiclo: sugestaoCiclo }))
              }
            >
              Aceitar sugestão ({CICLO_LABELS[sugestaoCiclo]})
            </Button>
          ) : null}
      </CorePanel>

      {/* Pilares recomendados */}
      <CorePanel
        icon={Target}
        title="Novos pilares"
        description="Cada pilar com uma justificativa enxuta — o consultor leva isso para a próxima Imersão."
        bodyClassName="space-y-3"
        action={
          !isReadOnly ? (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={addPilar}
              disabled={state.novosPilares.length >= 2}
            >
              <Plus className="h-4 w-4 mr-1" /> Adicionar pilar
            </Button>
          ) : undefined
        }
      >
          {state.novosPilares.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              Nenhum pilar definido para o próximo ciclo.
            </p>
          ) : (
            state.novosPilares.map((p, idx) => (
              <div
                key={p.id}
                className="rounded-lg border border-border bg-muted/20 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Pilar {idx + 1}
                  </span>
                  {!isReadOnly ? (
                    <Button
                      size="icon"
                      variant="ghost"
                      onClick={() => removePilar(p.id)}
                      aria-label="Remover pilar"
                      title="Remover pilar"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  ) : null}
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-[200px_minmax(0,1fr)]">
                  <Select
                    disabled={isReadOnly}
                    value={p.pilar}
                    onValueChange={(v) =>
                      patchPilar(p.id, { pilar: v as Pilar })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PILARES.map((pp) => (
                        <SelectItem key={pp} value={pp}>
                          {PILAR_LABELS[pp]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Textarea
                    disabled={isReadOnly}
                    rows={3}
                    value={p.rationale}
                    onChange={(e) =>
                      patchPilar(p.id, { rationale: e.target.value })
                    }
                    placeholder="Por que este pilar entra no próximo ciclo?"
                  />
                </div>
              </div>
            ))
          )}
      </CorePanel>

      {/* Hipóteses + Riscos */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <CorePanel
          icon={Lightbulb}
          title="Hipóteses do próximo ciclo"
          description="O que esperamos atacar."
        >
            <Textarea
              disabled={isReadOnly}
              rows={5}
              value={state.hipoteses}
              onChange={(e) =>
                setState((s) => ({ ...s, hipoteses: e.target.value }))
              }
            />
        </CorePanel>
        <CorePanel
          icon={AlertTriangle}
          iconClassName="text-amber-400"
          title="Riscos e dependências"
          description="O que pode travar."
        >
            <Textarea
              disabled={isReadOnly}
              rows={5}
              value={state.riscos}
              onChange={(e) =>
                setState((s) => ({ ...s, riscos: e.target.value }))
              }
            />
        </CorePanel>
      </div>

      <CorePanel icon={CalendarDays} title="Data estimada de início">
          <div className="flex items-center gap-2">
            <Label htmlFor="direcionamento-inicio" className="text-xs">Início</Label>
            <Input
              id="direcionamento-inicio"
              type="date"
              disabled={isReadOnly}
              className="h-9 w-44"
              value={state.data_inicio_estimada}
              onChange={(e) =>
                setState((s) => ({
                  ...s,
                  data_inicio_estimada: e.target.value,
                }))
              }
            />
          </div>
      </CorePanel>

      {!isReadOnly ? (
        // No mobile sobe acima do botão flutuante do chat (bottom-right).
        <div className="sticky bottom-24 z-10 flex justify-end rounded-xl border border-border bg-card/95 p-3 shadow-2xl shadow-black/40 backdrop-blur md:bottom-4">
          <Button onClick={save} disabled={upsert.isPending}>
            {upsert.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar direcionamento
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function averageForPilar(
  pilar: Pilar,
  content: ChecklistContent | null,
): number {
  if (!content) return 0;
  const section = CHECKLIST_MATURIDADE.find((s) => s.pilar === pilar);
  const ids = section?.affirmations.map((a) => a.id) ?? [];
  const valid = ids
    .map((id) => content.answers?.[id])
    .filter((a): a is ChecklistAnswer => !!a && a.score !== null)
    .map((a) => ({
      pilar,
      score: a.score as MaturityScore,
      hasEvidence: a.hasEvidence,
    }));
  return valid.length > 0 ? averageMaturity(valid) : 0;
}
