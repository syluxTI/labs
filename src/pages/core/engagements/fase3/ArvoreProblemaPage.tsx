import { useParams } from "react-router-dom";
import { useEffect, useMemo, useState } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  mapReportToArvore,
  unwrapReport,
} from "@/lib/core/ia-seed-mappers";
import { CardAjuda } from "@/components/core/CardAjuda";
import {
  useArtifactByType,
  useUpsertArtifact,
  useSignArtifact,
} from "@/hooks/core/useArtifacts";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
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
  CheckCircle2,
  Loader2,
  Lock,
  NotebookPen,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  TreePine,
} from "lucide-react";
import {
  PILARES,
  PILAR_LABELS,
  type Pilar,
} from "@/lib/core-methodology";

interface ArvoreNode {
  id: string;
  pilar: Pilar;
  /** Manchete curta do card; opcional — nós antigos não têm. */
  sintoma_titulo?: string;
  sintoma: string;
  estrutura_titulo?: string;
  estrutura: string;
  causa_raiz_titulo?: string;
  causa_raiz: string;
}

interface ArvoreContent {
  nodes: ArvoreNode[];
  notas: string;
  /** Presente só quando a IA escreveu a árvore — ver `core-derive-signals`. */
  generated_at?: string;
}

function emptyState(): ArvoreContent {
  return { nodes: [], notas: "" };
}

function newNode(pilar: Pilar = "receita"): ArvoreNode {
  return {
    id: crypto.randomUUID(),
    pilar,
    sintoma_titulo: "",
    sintoma: "",
    estrutura_titulo: "",
    estrutura: "",
    causa_raiz_titulo: "",
    causa_raiz: "",
  };
}

/**
 * Fase 3 — Árvore de Problema (standalone editor).
 *
 * Following the CORE PDF spec, each node has 3 layers:
 *   - Sintoma   (the visible symptom)
 *   - Estrutura (the structural mechanism producing it)
 *   - Causa raiz (the root cause that, if fixed, dissolves the symptom)
 *
 * Persisted as artifact_type = "arvore_problema". Available only to staff;
 * the result feeds the Mapa de Decisão (priorização final).
 */
export default function ArvoreProblemaPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { isStaff, isCS } = useAuthContext();
  // Ferramenta interna da Fase 3. Consultor/admin/director editam; CS é staff
  // mas só visualiza; cliente (não-staff) nem acessa.
  const canEdit = isStaff && !isCS;
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: artifact, isLoading: artLoading } = useArtifactByType(
    cycle?.id,
    "arvore_problema",
  );
  // Fonte do "Preencher com IA": o deck do Diagnóstico já gerado.
  const { data: reportArtifact } = useArtifactByType(
    cycle?.id,
    "diagnostico_estrutural_report",
  );
  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();

  const [state, setState] = useState<ArvoreContent>(emptyState());
  const isSigned = artifact?.status === "signed";
  const isReadOnly = !canEdit || isSigned;

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const content = artifact.content as Partial<ArvoreContent>;
      setState({
        nodes: Array.isArray(content.nodes) ? content.nodes : [],
        notas: content.notas ?? "",
      });
    }
  }, [artifact?.id]);

  /**
   * A IA grava a árvore com status "approved" (ver `core-derive-signals`). No
   * instante em que o consultor salva qualquer coisa aqui, o status vira
   * "draft"/"review" e a IA para de sobrescrever — este aviso deixa isso claro
   * em vez de deixar a regra escondida no backend.
   */
  const aiGeneratedAt =
    artifact?.status === "approved" &&
    artifact.content &&
    typeof artifact.content === "object"
      ? (artifact.content as Partial<ArvoreContent>).generated_at ?? null
      : null;

  const groupedByPilar = useMemo(() => {
    const out: Partial<Record<Pilar, ArvoreNode[]>> = {};
    for (const n of state.nodes) {
      if (!out[n.pilar]) out[n.pilar] = [];
      out[n.pilar]!.push(n);
    }
    return out;
  }, [state.nodes]);

  if (cycleLoading || artLoading) {
    return <Skeleton className="h-96 w-full" />;
  }
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }
  // Ferramenta interna — não exposta ao cliente (dono/líder).
  if (!isStaff) {
    return (
      <CoreEmptyState className="max-w-lg">
        A Árvore de Problema é uma ferramenta de trabalho interna da equipe
        BRL. Você acompanha o resultado na aba Priorização.
      </CoreEmptyState>
    );
  }

  function patchNode(id: string, patch: Partial<ArvoreNode>) {
    setState((s) => ({
      ...s,
      nodes: s.nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)),
    }));
  }

  function removeNode(id: string) {
    setState((s) => ({ ...s, nodes: s.nodes.filter((n) => n.id !== id) }));
  }

  async function saveDraft() {
    if (!cycle) return;
    await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycle.id,
      artifact_type: "arvore_problema",
      content: state as unknown as Record<string, unknown>,
      status: "draft",
    });
  }

  async function submit() {
    if (!cycle) return;
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycle.id,
      artifact_type: "arvore_problema",
      content: state as unknown as Record<string, unknown>,
      status: "review",
    });
    await sign.mutateAsync(saved.id);
  }

  const completeNodes = state.nodes.filter(
    (n) => n.sintoma.trim() && n.estrutura.trim() && n.causa_raiz.trim(),
  );

  return (
    <div className="space-y-6">
      {/* Ferramenta do consultor dentro da empresa — o link de volta é o da
          barra da empresa, não do header. */}
      <CorePageHeader
        fase="priorizacao"
        title="Árvore de Problema"
        description={
          <>
            Para cada problema priorizado, decomponha em{" "}
            <strong className="text-foreground">Sintoma</strong>,{" "}
            <strong className="text-foreground">Estrutura</strong> e{" "}
            <strong className="text-foreground">Causa raiz</strong>. A
            Arquitetura (Fase 4) ataca a causa raiz, não o sintoma.
          </>
        }
        actions={
          <>
            {isCS ? (
              <Chip tone="neutral">
                <Lock className="h-3 w-3" /> Modo somente-leitura (CS)
              </Chip>
            ) : null}
            {isSigned ? (
              <Chip tone="green">
                <CheckCircle2 className="h-3 w-3" /> Assinada
              </Chip>
            ) : null}
            <Chip tone="neutral" className="tabular-nums">
              {completeNodes.length}/{state.nodes.length} completas
            </Chip>
            {!isReadOnly && reportArtifact ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const report = unwrapReport(reportArtifact.content);
                  if (!report) return;
                  const nodes = mapReportToArvore(
                    report,
                    (cycle?.pilar_principal as string | null) ?? null,
                  );
                  if (nodes.length === 0) return;
                  // Só o formulário — nada persiste até salvar/assinar.
                  setState((s) => ({ ...s, nodes }));
                }}
                title="Escreve um problema por pilar a partir do Relatório de Inteligência (sintoma, estrutura e causa raiz). Substitui os problemas do formulário; nada é salvo até você salvar."
              >
                <Sparkles className="h-4 w-4 mr-1" />
                Preencher com IA
              </Button>
            ) : null}
          </>
        }
      />

      {aiGeneratedAt ? (
        <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/[0.06] px-4 py-3">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium">
              Gerada pela IA em{" "}
              {new Date(aiGeneratedAt).toLocaleString("pt-BR")}
            </p>
            <p className="text-sm text-muted-foreground">
              Escrita a partir das entrevistas e dos documentos do ciclo. Ao
              salvar qualquer alteração aqui você assume a autoria e a IA
              deixa de sobrescrever esta árvore.
            </p>
          </div>
        </div>
      ) : null}

      {/* Adicionar nó */}
      {!isReadOnly ? (
        <CorePanel
          icon={Plus}
          title={
            <>
              Adicionar problema
              <CardAjuda id="arvore_problema" />
            </>
          }
          description="Comece pelo sintoma observável, depois decomponha."
        >
          <div className="flex flex-wrap gap-2">
            {PILARES.map((p) => (
              <Button
                key={p}
                variant="outline"
                size="sm"
                onClick={() =>
                  setState((s) => ({ ...s, nodes: [...s.nodes, newNode(p)] }))
                }
              >
                <Plus className="h-4 w-4 mr-1" /> {PILAR_LABELS[p]}
              </Button>
            ))}
          </div>
        </CorePanel>
      ) : null}

      {/* Lista por pilar */}
      {state.nodes.length === 0 ? (
        <CoreEmptyState icon={TreePine}>
          Nenhum nó cadastrado. Adicione um problema pelo botão acima.
        </CoreEmptyState>
      ) : (
        PILARES.map((p) => {
          const items = groupedByPilar[p] ?? [];
          if (items.length === 0) return null;
          return (
            <section key={p} className="space-y-3">
              <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                {PILAR_LABELS[p]} · {items.length} problema(s)
              </h2>
              {items.map((node, idx) => (
                <Card
                  key={node.id}
                  className="overflow-hidden rounded-xl shadow-none hover:shadow-none"
                >
                  <CardHeader className="pb-3 flex flex-row items-start justify-between gap-3">
                    <div className="space-y-1">
                      <CardTitle className="text-sm">
                        Problema #{idx + 1}
                      </CardTitle>
                      <Select
                        disabled={isReadOnly}
                        value={node.pilar}
                        onValueChange={(v) =>
                          patchNode(node.id, { pilar: v as Pilar })
                        }
                      >
                        <SelectTrigger className="h-8 w-40 text-xs">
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
                    </div>
                    {!isReadOnly ? (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        onClick={() => removeNode(node.id)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    ) : null}
                  </CardHeader>
                  <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
                    <Layer
                      label="Sintoma"
                      hint="O que se observa no dia a dia."
                      titulo={node.sintoma_titulo ?? ""}
                      onTituloChange={(v) =>
                        patchNode(node.id, { sintoma_titulo: v })
                      }
                      value={node.sintoma}
                      onChange={(v) => patchNode(node.id, { sintoma: v })}
                      readOnly={isReadOnly}
                      tone="symptom"
                    />
                    <Layer
                      label="Estrutura"
                      hint="O mecanismo/processo que produz o sintoma."
                      titulo={node.estrutura_titulo ?? ""}
                      onTituloChange={(v) =>
                        patchNode(node.id, { estrutura_titulo: v })
                      }
                      value={node.estrutura}
                      onChange={(v) => patchNode(node.id, { estrutura: v })}
                      readOnly={isReadOnly}
                      tone="structure"
                    />
                    <Layer
                      label="Causa raiz"
                      hint="A origem que, se removida, dissolve o sintoma."
                      titulo={node.causa_raiz_titulo ?? ""}
                      onTituloChange={(v) =>
                        patchNode(node.id, { causa_raiz_titulo: v })
                      }
                      value={node.causa_raiz}
                      onChange={(v) => patchNode(node.id, { causa_raiz: v })}
                      readOnly={isReadOnly}
                      tone="root"
                    />
                  </CardContent>
                </Card>
              ))}
            </section>
          );
        })
      )}

      <CorePanel
        icon={NotebookPen}
        title={
          <>
            Notas do consultor
            <CardAjuda id="notas_consultor_arvore" />
          </>
        }
        description="Hipóteses, dúvidas ou pontos a validar com o dono."
      >
        <Textarea
          disabled={isReadOnly}
          value={state.notas}
          onChange={(e) =>
            setState((s) => ({ ...s, notas: e.target.value }))
          }
          rows={4}
        />
      </CorePanel>

      {!isReadOnly ? (
        <div className="sticky bottom-4 flex flex-wrap justify-end gap-2 rounded-xl border border-border bg-card/95 p-3 shadow-lg backdrop-blur-sm">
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
          <Button
            onClick={submit}
            disabled={completeNodes.length === 0 || upsert.isPending}
          >
            <Send className="h-4 w-4 mr-2" /> Assinar árvore
          </Button>
        </div>
      ) : isSigned ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] px-4 py-3 text-sm text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
          Árvore assinada e congelada.
        </div>
      ) : null}
    </div>
  );
}

/**
 * Um nível da árvore. São dois campos porque o card do cliente tem duas
 * linhas: a manchete em negrito e a evidência abaixo dela. A manchete é
 * opcional — nós escritos antes dela existirem seguem válidos.
 */
function Layer({
  label,
  hint,
  titulo,
  onTituloChange,
  value,
  onChange,
  readOnly,
  tone,
}: {
  label: string;
  hint: string;
  titulo: string;
  onTituloChange: (v: string) => void;
  value: string;
  onChange: (v: string) => void;
  readOnly: boolean;
  tone: "symptom" | "structure" | "root";
}) {
  const toneClasses: Record<typeof tone, string> = {
    symptom: "border-l-amber-500/60",
    structure: "border-l-blue-500/60",
    root: "border-l-emerald-500/60",
  };
  return (
    <div className={`min-w-0 space-y-2 border-l-4 pl-3 ${toneClasses[tone]}`}>
      <div className="flex items-baseline justify-between">
        <Label className="text-sm">{label}</Label>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
      <Input
        disabled={readOnly}
        value={titulo}
        onChange={(e) => onTituloChange(e.target.value)}
        placeholder="Manchete curta (opcional)..."
      />
      <Input
        disabled={readOnly}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`Descreva o ${label.toLowerCase()}...`}
      />
    </div>
  );
}
