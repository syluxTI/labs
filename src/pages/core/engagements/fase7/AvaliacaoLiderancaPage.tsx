import { useParams } from "react-router-dom";
import { useState, useEffect, useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useParticipants } from "@/hooks/core/useParticipants";
import {
  useArtifacts,
  useUpsertArtifact,
  useSignArtifact,
} from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { Button } from "@/components/ui/button";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Chip, Meter } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CheckCircle2,
  Download,
  Gauge,
  ListChecks,
  Loader2,
  Save,
  Send,
  UserRound,
} from "lucide-react";
import {
  AVALIACAO_LIDERANCA_BLOCKS,
  computeLiderancaScore,
} from "@/data/core/avaliacao-lideranca";
import { AvaliacaoLiderancaPdf } from "@/components/core/pdf/AvaliacaoLiderancaPdf";
import { downloadPdf } from "@/components/core/pdf/pdf-base";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";

export default function AvaliacaoLiderancaPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { isStaff } = useCoreRole();
  const { data: cycle } = useActiveCycle(engagementId);
  const { data: engagement } = useEngagement(engagementId);
  const { data: participants } = useParticipants(engagementId);
  const { data: avaliacoes } = useArtifacts(cycle?.id, {
    artifact_type: "avaliacao_lideranca",
  });
  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();

  const [selectedParticipantId, setSelectedParticipantId] = useState<
    string | null
  >(null);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [observacoes, setObservacoes] = useState<Record<string, string>>({});

  const activeParticipants = (participants ?? []).filter((p) => p.active);

  const existingForParticipant = useMemo(() => {
    if (!selectedParticipantId) return null;
    return (
      (avaliacoes ?? []).find((a) => {
        const c = a.content as { participant_id?: string };
        return c?.participant_id === selectedParticipantId;
      }) ?? null
    );
  }, [avaliacoes, selectedParticipantId]);

  const isSigned = existingForParticipant?.status === "signed";

  useEffect(() => {
    if (existingForParticipant?.content) {
      const c = existingForParticipant.content as {
        scores?: Record<string, number>;
        observacoes_por_bloco?: Record<string, string>;
      };
      setScores(c.scores ?? {});
      setObservacoes(c.observacoes_por_bloco ?? {});
    } else {
      setScores({});
      setObservacoes({});
    }
  }, [existingForParticipant?.id]);

  const computed = useMemo(() => computeLiderancaScore(scores), [scores]);

  if (!cycle) return <Skeleton className="h-96 w-full" />;
  if (!isStaff) {
    return (
      <CoreEmptyState className="max-w-md">
        A Avaliação de Maturidade de Liderança é aplicada pelo consultor sobre
        cada líder.
      </CoreEmptyState>
    );
  }

  const selectedParticipant = activeParticipants.find(
    (p) => p.id === selectedParticipantId,
  );

  async function save(status: "draft" | "review" = "draft") {
    if (!cycle || !selectedParticipant) return;
    const content = {
      participant_id: selectedParticipant.id,
      participant_name:
        selectedParticipant.full_name ?? selectedParticipant.email ?? "—",
      pilar: ((selectedParticipant.pilar_responsavel ?? [])[0] ?? null) as Pilar | null,
      scores,
      observacoes_por_bloco: observacoes,
      computed,
    };
    const saved = await upsert.mutateAsync({
      id: existingForParticipant?.id,
      cycle_id: cycle.id,
      artifact_type: "avaliacao_lideranca",
      title: `Avaliação — ${content.participant_name}`,
      content: content as unknown as Record<string, unknown>,
      status,
    });
    if (status === "review") await sign.mutateAsync(saved.id);
  }

  const totalAffirmations = AVALIACAO_LIDERANCA_BLOCKS.reduce(
    (acc, b) => acc + b.affirmations.length,
    0,
  );
  const answered = Object.keys(scores).length;
  const complete = answered === totalAffirmations;

  const faixaTone = (
    {
      alto: "green",
      medio: "amber",
      baixo: "orange",
      critico: "red",
    } as Record<string, Tone>
  )[computed.faixa] ?? "neutral";

  return (
    <div className="space-y-6">
      {/* Ferramenta do consultor dentro da empresa — o link de volta é o da
          barra da empresa, não do header. */}
      <CorePageHeader
        fase="consolidacao"
        title="Avaliação de Liderança"
        description="Aplicada pelo consultor sobre cada líder do engagement. 20 afirmações Likert 1–5, score 0–100."
        actions={
          isSigned ? (
            <Chip tone="green">
              <CheckCircle2 className="h-3 w-3" /> Finalizada
            </Chip>
          ) : undefined
        }
      />

      <CorePanel icon={UserRound} title="Selecione o líder">
        <Select
          value={selectedParticipantId ?? ""}
          onValueChange={(v) => setSelectedParticipantId(v)}
        >
          <SelectTrigger>
            <SelectValue placeholder="Escolha um líder para avaliar..." />
          </SelectTrigger>
          <SelectContent>
            {activeParticipants.length === 0 ? (
              <div className="px-2 py-1.5 text-sm text-muted-foreground">
                Nenhum líder ativo no engagement.
              </div>
            ) : (
              activeParticipants.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.full_name ?? p.email}
                  {(p.pilar_responsavel ?? []).length > 0
                    ? ` — ${(p.pilar_responsavel ?? [])
                        .map((pp) => PILAR_LABELS[pp as Pilar])
                        .join(" / ")}`
                    : ""}
                </SelectItem>
              ))
            )}
          </SelectContent>
        </Select>
      </CorePanel>

      {selectedParticipant ? (
        <>
          <CorePanel
            icon={Gauge}
            title={
              <>
                Score parcial
                <span className="font-normal tabular-nums text-muted-foreground">
                  · {answered}/{totalAffirmations}
                </span>
              </>
            }
            bodyClassName="space-y-4"
          >
            <Meter
              value={answered}
              max={totalAffirmations}
              label="Afirmações respondidas"
              className="h-1.5"
            />
            <div className="flex flex-wrap items-center gap-4">
              <div className="text-4xl font-semibold tabular-nums">
                {computed.total.toFixed(0)}
                <span className="text-sm font-normal text-muted-foreground">
                  /100
                </span>
              </div>
              <Chip tone={faixaTone}>{computed.faixa.toUpperCase()}</Chip>
              <p className="min-w-0 flex-1 text-sm text-muted-foreground sm:min-w-[200px]">
                {computed.recomendacao}
              </p>
              {isSigned ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    downloadPdf(
                      <AvaliacaoLiderancaPdf
                        empresa={engagement?.company_name ?? "Empresa"}
                        content={{
                          participant_id: selectedParticipant.id,
                          participant_name:
                            selectedParticipant.full_name ??
                            selectedParticipant.email ??
                            "—",
                          pilar:
                            ((selectedParticipant.pilar_responsavel ?? [])[0] as Pilar) ??
                            null,
                          scores: scores as Record<
                            string,
                            1 | 2 | 3 | 4 | 5
                          >,
                          observacoes_por_bloco: observacoes,
                          computed: {
                            ...computed,
                            total: Math.round(computed.total),
                          },
                        }}
                      />,
                      `avaliacao-lideranca-${(selectedParticipant.full_name ?? "lider").replace(/\s+/g, "-").toLowerCase()}`,
                    )
                  }
                >
                  <Download className="h-4 w-4 mr-2" /> Baixar PDF
                </Button>
              ) : null}
            </div>
          </CorePanel>

          {AVALIACAO_LIDERANCA_BLOCKS.map((block) => (
            <CorePanel
              key={block.id}
              icon={ListChecks}
              title={block.title}
              description={block.description}
              bodyClassName="space-y-5"
            >
              {block.affirmations.map((aff) => (
                <div key={aff.id} className="space-y-1.5">
                  <Label className="text-sm">{aff.text}</Label>
                  <RadioGroup
                    disabled={isSigned}
                    value={scores[aff.id] ? String(scores[aff.id]) : ""}
                    onValueChange={(v) =>
                      setScores((s) => ({ ...s, [aff.id]: Number(v) }))
                    }
                    className="flex gap-3 flex-wrap"
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <div
                        key={n}
                        className="flex items-center gap-1.5 text-sm"
                      >
                        <RadioGroupItem
                          value={String(n)}
                          id={`${aff.id}-${n}`}
                        />
                        <Label
                          htmlFor={`${aff.id}-${n}`}
                          className="font-normal cursor-pointer"
                        >
                          {n}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                </div>
              ))}
              <div className="space-y-1.5 border-t border-border pt-4">
                <Label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Observações deste bloco (opcional)
                </Label>
                <Textarea
                  disabled={isSigned}
                  rows={2}
                  value={observacoes[block.id] ?? ""}
                  onChange={(e) =>
                    setObservacoes((o) => ({
                      ...o,
                      [block.id]: e.target.value,
                    }))
                  }
                />
              </div>
            </CorePanel>
          ))}

          {!isSigned ? (
            <div className="sticky bottom-4 flex flex-wrap justify-end gap-2 rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur-sm">
              <Button
                variant="outline"
                onClick={() => save("draft")}
                disabled={upsert.isPending}
              >
                {upsert.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Save className="h-4 w-4 mr-2" />
                )}
                Salvar rascunho
              </Button>
              <Button
                onClick={() => save("review")}
                disabled={upsert.isPending || sign.isPending || !complete}
              >
                <Send className="h-4 w-4 mr-2" />
                Finalizar avaliação
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <CoreEmptyState icon={UserRound}>
          Selecione um líder acima para iniciar a avaliação.
        </CoreEmptyState>
      )}
    </div>
  );
}
