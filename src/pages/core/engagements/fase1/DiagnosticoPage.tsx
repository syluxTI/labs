import { useParams, useSearchParams } from "react-router-dom";
import { useState, useEffect, useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useArtifactByType,
  useUpsertArtifact,
  useSignArtifact,
} from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Check, Download, Gauge, Loader2, Save, Send } from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import { ChecklistMaturidadePdf } from "@/components/core/pdf/ChecklistMaturidadePdf";
import { downloadPdf } from "@/components/core/pdf/pdf-base";
import { useEngagement } from "@/hooks/core/useEngagements";
import { CHECKLIST_MATURIDADE } from "@/data/core/checklist-maturidade";
import {
  adjustMaturityForEvidence,
  averageMaturity,
  PILAR_LABELS,
  suggestCicloMaturidade,
  CICLO_LABELS,
  type MaturityScore,
  type Pilar,
} from "@/lib/core-methodology";

interface Answer {
  score: MaturityScore | null;
  hasEvidence: boolean;
  justification: string;
}

/**
 * Checklist content shape persisted on the `checklist_maturidade`
 * artifact.
 *
 * `answers` is the DONO's view (full 4-pilar matrix).
 * `leaderAnswers[user_id]` is each LÍDER's view of their own pilar.
 *
 * Keeping the maps separate is what makes Fase 2's "Confronto Dono ×
 * Líderes" possible — overwriting a single map would erase the source
 * of the discrepancy.
 */
interface ChecklistState {
  answers: Record<string, Answer>;
  leaderAnswers: Record<string, Record<string, Answer>>;
  pilarJustifications: Partial<Record<Pilar, string>>;
}

function defaultAnswerMap(): Record<string, Answer> {
  const map: Record<string, Answer> = {};
  for (const section of CHECKLIST_MATURIDADE) {
    for (const aff of section.affirmations) {
      map[aff.id] = { score: null, hasEvidence: false, justification: "" };
    }
  }
  return map;
}

function defaultState(): ChecklistState {
  return {
    answers: defaultAnswerMap(),
    leaderAnswers: {},
    pilarJustifications: {},
  };
}

/**
 * Owner-facing Checklist de Maturidade.
 * Likert 1–5 per affirmation, with optional evidence flag (drops score from 4/5 to 3 if false).
 * Shows live computed average per pilar and a suggested CicloMaturidade.
 */
export default function DiagnosticoPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const [searchParams] = useSearchParams();
  const pilarFilter = (searchParams.get("pilar") as Pilar | null) ?? null;
  const { isOwner, isLeader } = useCoreRole();
  const { user } = useAuthContext();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: engagement } = useEngagement(engagementId);
  const { data: artifact, isLoading: artifactLoading } = useArtifactByType(
    cycle?.id,
    "checklist_maturidade",
  );

  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();

  const [state, setState] = useState<ChecklistState>(defaultState());
  const isSigned = artifact?.status === "signed";
  // Owner edits the full checklist. A leader can edit just their pilar's
  // section when accessing the page with ?pilar=X (where X matches the
  // leader's pilar). Staff cannot edit either way. Once signed, nobody.
  const isLeaderEditingOwnPilar = isLeader && pilarFilter !== null;
  const isReadOnly =
    isSigned || (!isOwner && !isLeaderEditingOwnPilar);

  // Hydrate from existing artifact on mount/change.
  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const content = artifact.content as unknown as Partial<ChecklistState>;
      setState({
        answers: { ...defaultAnswerMap(), ...(content.answers ?? {}) },
        leaderAnswers: content.leaderAnswers ?? {},
        pilarJustifications: content.pilarJustifications ?? {},
      });
    }
  }, [artifact?.id]);

  // Which answer map is the current user editing/reading?
  //   • Leader with ?pilar=X (their own pilar) → their own map
  //   • Anyone else (dono, staff preview, etc.) → the dono's map
  const editingAsLeader = isLeader && pilarFilter !== null && !!user;
  const currentAnswers: Record<string, Answer> = editingAsLeader && user
    ? (state.leaderAnswers[user.id] ?? defaultAnswerMap())
    : state.answers;

  // Compute pilar scores based on answered affirmations.
  const pilarScores = useMemo(() => {
    const result: Array<{
      pilar: Pilar;
      average: number;
      answered: number;
      total: number;
    }> = [];
    for (const section of CHECKLIST_MATURIDADE) {
      const answers = section.affirmations
        .map((a) => currentAnswers[a.id])
        .filter((a): a is Answer => !!a && a.score !== null)
        .map((a) => ({
          pilar: section.pilar,
          score: a.score as MaturityScore,
          hasEvidence: a.hasEvidence,
        }));
      const average = answers.length > 0 ? averageMaturity(answers) : 0;
      result.push({
        pilar: section.pilar,
        average,
        answered: answers.length,
        total: section.affirmations.length,
      });
    }
    return result;
  }, [currentAnswers]);

  const overallAverage = useMemo(() => {
    const valid = pilarScores.filter((p) => p.answered > 0);
    if (valid.length === 0) return 0;
    return valid.reduce((acc, p) => acc + p.average, 0) / valid.length;
  }, [pilarScores]);

  const suggestedCiclo = overallAverage > 0
    ? suggestCicloMaturidade(overallAverage)
    : null;

  const totalAnswered = pilarScores.reduce((acc, p) => acc + p.answered, 0);
  const totalAffirmations = CHECKLIST_MATURIDADE.reduce(
    (acc, s) => acc + s.affirmations.length,
    0,
  );
  const complete = totalAnswered === totalAffirmations;

  if (cycleLoading || artifactLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!cycle) {
    return (
      <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>
    );
  }

  function updateAnswer(id: string, patch: Partial<Answer>) {
    setState((s) => {
      // Leader editing their own pilar → write to leaderAnswers[uid].
      if (editingAsLeader && user) {
        const existing = s.leaderAnswers[user.id] ?? defaultAnswerMap();
        return {
          ...s,
          leaderAnswers: {
            ...s.leaderAnswers,
            [user.id]: {
              ...existing,
              [id]: { ...(existing[id] ?? { score: null, hasEvidence: false, justification: "" }), ...patch },
            },
          },
        };
      }
      // Dono (or staff preview) → write to the canonical dono map.
      return {
        ...s,
        answers: { ...s.answers, [id]: { ...s.answers[id], ...patch } },
      };
    });
  }

  function updatePilarJustification(pilar: Pilar, text: string) {
    setState((s) => ({
      ...s,
      pilarJustifications: { ...s.pilarJustifications, [pilar]: text },
    }));
  }

  async function saveDraft() {
    if (!cycle) return;
    await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycle.id,
      artifact_type: "checklist_maturidade",
      content: {
        ...state,
        computed: {
          pilarScores,
          overallAverage,
          suggestedCiclo,
        },
      } as Record<string, unknown>,
      status: "draft",
    });
  }

  async function submit() {
    if (!cycle) return;
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycle.id,
      artifact_type: "checklist_maturidade",
      content: {
        ...state,
        computed: {
          pilarScores,
          overallAverage,
          suggestedCiclo,
        },
      } as Record<string, unknown>,
      status: "review",
    });
    await sign.mutateAsync(saved.id);
  }

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="imersao"
        back={{
          to: `/core/engagements/${engagementId}/imersao`,
          label: "Imersão",
        }}
        title={
          pilarFilter
            ? `Checklist — ${PILAR_LABELS[pilarFilter]}`
            : "Checklist de Maturidade"
        }
        description={
          pilarFilter
            ? `Responda só as afirmações do seu pilar, de 1 (não se aplica) a 5 (aplica-se totalmente). Marque "tenho evidência" quando houver dados ou documentos que sustentem a resposta.`
            : `Avalie cada afirmação de 1 (não se aplica) a 5 (aplica-se totalmente). Marque "tenho evidência" quando houver dados ou documentos que sustentem a resposta.`
        }
        actions={
          isSigned ? (
            <>
              <Chip tone="green">
                <Check className="h-3 w-3" /> Enviado
              </Chip>
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  downloadPdf(
                    <ChecklistMaturidadePdf
                      empresa={engagement?.company_name ?? "Empresa"}
                      dono={
                        engagement?.owner_name ?? engagement?.owner_email ?? "—"
                      }
                      signedAt={artifact?.signed_at ?? null}
                      content={{
                        ...state,
                        computed: {
                          pilarScores,
                          overallAverage,
                          suggestedCiclo,
                        },
                      }}
                    />,
                    `checklist-maturidade-${(engagement?.company_name ?? "cliente").replace(/\s+/g, "-").toLowerCase()}`,
                  )
                }
              >
                <Download className="h-4 w-4" /> Baixar PDF
              </Button>
            </>
          ) : null
        }
      />

      <CorePanel
        icon={Gauge}
        title={
          <>
            Resultado parcial
            <span className="text-sm font-normal tabular-nums text-muted-foreground">
              · {totalAnswered}/{totalAffirmations} respondidas
            </span>
          </>
        }
        description="Nota por pilar ajustada pelas evidências: respostas 4 ou 5 sem evidência contam como 3."
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {pilarScores
            .filter((p) => !pilarFilter || p.pilar === pilarFilter)
            .map((p) => (
              <div
                key={p.pilar}
                className="space-y-1 rounded-lg border border-border bg-muted/20 p-3"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {PILAR_LABELS[p.pilar]}
                </p>
                <p className="text-2xl font-semibold tabular-nums">
                  {p.answered > 0 ? p.average.toFixed(1) : "—"}
                </p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {p.answered}/{p.total} respondidas
                </p>
              </div>
            ))}
        </div>
        {suggestedCiclo ? (
          <div className="mt-4 rounded-lg border border-primary/25 bg-primary/[0.06] px-4 py-3 text-sm">
            <span className="font-medium">Ciclo sugerido: </span>
            {CICLO_LABELS[suggestedCiclo]}{" "}
            <span className="text-muted-foreground">
              (média geral {overallAverage.toFixed(2)})
            </span>
          </div>
        ) : null}
      </CorePanel>

      <div className="space-y-5">
        {CHECKLIST_MATURIDADE.filter(
          (s) => !pilarFilter || s.pilar === pilarFilter,
        ).map((section) => (
          <CorePanel
            key={section.pilar}
            title={PILAR_LABELS[section.pilar]}
            bodyClassName="space-y-5"
          >
              {section.affirmations.map((aff) => {
                const a = currentAnswers[aff.id] ?? {
                  score: null,
                  hasEvidence: false,
                  justification: "",
                };
                const adjusted =
                  a.score !== null
                    ? adjustMaturityForEvidence(a.score, a.hasEvidence)
                    : null;
                const wasDowngraded =
                  adjusted !== null && a.score !== null && adjusted < a.score;
                return (
                  <div key={aff.id} className="space-y-2">
                    <Label className="text-sm">{aff.text}</Label>
                    <RadioGroup
                      disabled={isReadOnly}
                      value={a.score ? String(a.score) : ""}
                      onValueChange={(v) =>
                        updateAnswer(aff.id, {
                          score: Number(v) as MaturityScore,
                        })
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
                    <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                      <Checkbox
                        disabled={isReadOnly}
                        checked={a.hasEvidence}
                        onCheckedChange={(v) =>
                          updateAnswer(aff.id, { hasEvidence: v === true })
                        }
                      />
                      Tenho evidência documental
                    </label>
                    {wasDowngraded ? (
                      <p className="text-xs text-amber-400">
                        Sem evidência, esta resposta conta como 3 no cálculo.
                      </p>
                    ) : null}
                  </div>
                );
              })}
              <div className="pt-2">
                <Label className="text-xs text-muted-foreground">
                  Observações sobre {PILAR_LABELS[section.pilar]} (opcional)
                </Label>
                <Textarea
                  disabled={isReadOnly}
                  value={state.pilarJustifications[section.pilar] ?? ""}
                  onChange={(e) =>
                    updatePilarJustification(section.pilar, e.target.value)
                  }
                  placeholder="Contexto que ajude o consultor a interpretar as notas..."
                  rows={2}
                />
              </div>
          </CorePanel>
        ))}
      </div>

      {!isReadOnly ? (
        // Colada no rodapé enquanto o dono responde; no mobile sobe acima do
        // botão flutuante do chat (bottom-right), como no Termo.
        <div className="sticky bottom-24 z-10 flex flex-wrap justify-end gap-2 rounded-xl border border-border bg-card/95 p-3 shadow-2xl shadow-black/40 backdrop-blur md:bottom-4">
          <Button
            variant="outline"
            onClick={saveDraft}
            disabled={upsert.isPending}
          >
            {upsert.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Save className="h-4 w-4 mr-2" />
            )}
            Salvar rascunho
          </Button>
          {pilarFilter ? null : (
            <Button onClick={submit} disabled={!complete || upsert.isPending}>
              <Send className="h-4 w-4 mr-2" />
              Enviar para o consultor
            </Button>
          )}
        </div>
      ) : null}

    </div>
  );
}
