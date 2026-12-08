import { useParams } from "react-router-dom";
import { useState, useEffect, useMemo } from "react";
import { useDiagnosticoDocumento } from "@/hooks/core/useDiagnosticoDocumento";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useArtifactByType,
  useUpsertArtifact,
  useSignArtifact,
  useReopenArtifact,
} from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  CheckCircle2,
  FileText,
  GitBranch,
  Layers,
  Loader2,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  TrendingDown,
  Undo2,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import { PILAR_LABELS, PILARES, type Pilar } from "@/lib/core-methodology";
import {
  mapReportToDiagnostico,
  unwrapReport,
  type ArvoreNodeInput,
} from "@/lib/core/ia-seed-mappers";
import { DiagnosticoReportCard } from "@/components/core/diagnostico/DiagnosticoReportCard";
import { useEngagement } from "@/hooks/core/useEngagements";

// ── Shape of the Diagnóstico Estrutural artifact ──────────────────────

interface LossRow {
  id: string;
  pilar: Pilar;
  title: string;
  description: string;
  monthly_loss_brl: string; // stored as string to allow free input
  monthly_loss_hours: string;
  frequency: "pontual" | "recorrente" | "constante";
}

interface ProblemTreeNode {
  id: string;
  pilar: Pilar;
  problem: string;
  why1: string;
  why2: string;
  why3: string;
  root_cause: string;
}

interface PestelDimension {
  id: "political" | "economic" | "social" | "technological" | "environmental" | "legal";
  label: string;
  summary: string;
  impact: "baixo" | "medio" | "alto";
}

interface DiagnosticoContent {
  pilarAssessment: Partial<Record<Pilar, string>>;
  losses: LossRow[];
  problemTree: ProblemTreeNode[];
  pestel: PestelDimension[];
  executiveSummary: string;
}

const PESTEL_DEFAULTS: PestelDimension[] = [
  { id: "political", label: "Político", summary: "", impact: "baixo" },
  { id: "economic", label: "Econômico", summary: "", impact: "baixo" },
  { id: "social", label: "Social", summary: "", impact: "baixo" },
  { id: "technological", label: "Tecnológico", summary: "", impact: "baixo" },
  { id: "environmental", label: "Ambiental", summary: "", impact: "baixo" },
  { id: "legal", label: "Legal", summary: "", impact: "baixo" },
];

function emptyState(): DiagnosticoContent {
  return {
    pilarAssessment: {},
    losses: [],
    problemTree: [],
    pestel: PESTEL_DEFAULTS,
    executiveSummary: "",
  };
}

function newLoss(): LossRow {
  return {
    id: crypto.randomUUID(),
    pilar: "receita",
    title: "",
    description: "",
    monthly_loss_brl: "",
    monthly_loss_hours: "",
    frequency: "recorrente",
  };
}

function newTreeNode(): ProblemTreeNode {
  return {
    id: crypto.randomUUID(),
    pilar: "receita",
    problem: "",
    why1: "",
    why2: "",
    why3: "",
    root_cause: "",
  };
}

export default function DiagnosticoEstruturalPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  return <DiagnosticoEstruturalBody engagementId={engagementId} />;
}

/**
 * Corpo da ferramenta, route-free — usado pela página (rota própria) e pela
 * aba "Diagnóstico Estrutural" do painel da fase no console (padrão
 * ImersaoBody).
 */
export function DiagnosticoEstruturalBody({
  engagementId,
  showHeader = true,
}: {
  engagementId: string | undefined;
  /**
   * `false` quando embutido na aba do console (o painel da fase já diz onde
   * se está): some o título, ficam só as ações. Mesmo contrato do
   * `showHeader` dos editores de Priorização/Arquitetura.
   */
  showHeader?: boolean;
}) {
  const { isStaff } = useCoreRole();
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: engagement } = useEngagement(engagementId);
  const { data: artifact, isLoading: artifactLoading } = useArtifactByType(
    cycle?.id,
    "diagnostico_estrutural",
  );
  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();
  const reopen = useReopenArtifact();
  // Fontes do "Preencher com IA": o deck já gerado + a árvore da IA.
  const { data: reportArtifact } = useArtifactByType(
    cycle?.id,
    "diagnostico_estrutural_report",
  );
  const { data: arvoreArtifact } = useArtifactByType(
    cycle?.id,
    "arvore_problema",
  );

  // Memória de cálculo do PDF — números direto do banco (hook compartilhado
  // com a tela de Score de Maturidade).
  const documento = useDiagnosticoDocumento(cycle?.id);

  const [state, setState] = useState<DiagnosticoContent>(emptyState());
  const isSigned = artifact?.status === "signed";

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const content = artifact.content as Partial<DiagnosticoContent>;
      // Pick explícito, não spread: o seed da IA carrega campos de procedência
      // (generated_at/seeded_from/model) que não podem vazar pro state — o
      // save humano os re-persistiria e o artifact continuaria "parecendo" IA.
      setState({
        pilarAssessment: content.pilarAssessment ?? {},
        losses: Array.isArray(content.losses) ? content.losses : [],
        problemTree: Array.isArray(content.problemTree) ? content.problemTree : [],
        executiveSummary: content.executiveSummary ?? "",
        pestel:
          content.pestel && content.pestel.length === 6
            ? content.pestel
            : PESTEL_DEFAULTS,
      });
    }
    // updated_at na dependência: regerar o seed com a página aberta re-hidrata
    // (trade-off aceito: uma regeração concorrente descarta edição não salva —
    // janela minúscula, e o primeiro save humano já trava a IA).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact?.id, artifact?.updated_at]);

  /**
   * A IA semeia este artifact com status "approved" (ver o seed em
   * `generate-core-diagnostico`). Quando o consultor salva, o status vira
   * "draft"/"review" e a IA para de sobrescrever — o aviso torna a regra
   * visível em vez de escondida no backend.
   */
  const aiGeneratedAt =
    artifact?.status === "approved" &&
    artifact.content &&
    typeof artifact.content === "object"
      ? ((artifact.content as { generated_at?: string }).generated_at ?? null)
      : null;

  if (cycleLoading || artifactLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }
  if (!isStaff) {
    return (
      <CoreEmptyState className="max-w-lg">
        O Diagnóstico Estrutural é produzido pelo consultor.
      </CoreEmptyState>
    );
  }

  /**
   * Refaz os campos a partir do Relatório de Inteligência já gerado (+ árvore
   * da IA). Só mexe no formulário — nada é persistido até o consultor salvar,
   * então "regerar respostas" funciona mesmo depois de edição humana, sem
   * quebrar o contrato "trabalho humano manda" do seed do backend.
   */
  function preencherComIA() {
    const report = unwrapReport(reportArtifact?.content);
    if (!report) return;
    const arvoreNodes =
      arvoreArtifact?.content && typeof arvoreArtifact.content === "object"
        ? (((arvoreArtifact.content as { nodes?: ArvoreNodeInput[] }).nodes) ??
          null)
        : null;
    const preenchido = mapReportToDiagnostico(
      report,
      arvoreNodes,
      (cycle?.pilar_principal as string | null) ?? null,
    );
    setState((s) => ({ ...preenchido, pestel: s.pestel }));
  }

  async function save(status: "draft" | "review" = "draft") {
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycle!.id,
      artifact_type: "diagnostico_estrutural",
      content: state as unknown as Record<string, unknown>,
      status,
    });
    if (status === "review") await sign.mutateAsync(saved.id);
  }

  const headerActions = (
    <>
      {isSigned ? (
        <Chip tone="green">
          <CheckCircle2 className="h-3 w-3" /> Validado
        </Chip>
      ) : null}
      {!isSigned && reportArtifact ? (
        <Button
          variant="outline"
          size="sm"
          onClick={preencherComIA}
          title="Refaz os campos a partir do Relatório de Inteligência. Substitui o que está no formulário; nada é salvo até você salvar."
        >
          <Sparkles className="h-4 w-4 mr-1" />
          Preencher com IA
        </Button>
      ) : null}
      {isSigned && artifact ? (
        <Button
          variant="outline"
          size="sm"
          onClick={() => reopen.mutate(artifact.id)}
          disabled={reopen.isPending}
          title="Volta o documento a rascunho para editar e revalidar. A fase do ciclo já avançada não regride."
        >
          {reopen.isPending ? (
            <Loader2 className="h-4 w-4 animate-spin mr-1" />
          ) : (
            <Undo2 className="h-4 w-4 mr-1" />
          )}
          Reabrir para edição
        </Button>
      ) : null}
    </>
  );

  return (
    <div className="space-y-6">
      {showHeader ? (
        // Ferramenta do consultor dentro da empresa — o link de volta é o da
        // barra da empresa, não do header.
        <CorePageHeader
          fase="diagnostico"
          title="Diagnóstico Estrutural"
          description="Consolide a análise das entrevistas e matrizes em um documento estratégico validado."
          actions={headerActions}
        />
      ) : isSigned || reportArtifact ? (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {headerActions}
        </div>
      ) : null}

      {/* O relatório não depende mais do rascunho assinado: a matriz calculada
          é o pré-requisito real (a edge function recusa sem ela com mensagem
          clara). O rascunho, quando existir, continua entrando como fonte. */}
      <DiagnosticoReportCard
        cycleId={cycle.id}
        empresa={engagement?.company_name ?? "Empresa"}
        documento={documento}
        modo="consultor"
      />

      {aiGeneratedAt ? (
        <div className="flex items-start gap-3 rounded-xl border border-primary/25 bg-primary/[0.06] px-4 py-3">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 space-y-1">
            <p className="text-sm font-medium">
              Rascunho escrito pela IA em{" "}
              {new Date(aiGeneratedAt).toLocaleString("pt-BR")}
            </p>
            <p className="text-sm text-muted-foreground">
              Preenchido a partir do Relatório de Inteligência e da árvore de
              problema do ciclo. Revise cada aba antes de validar — ao salvar
              qualquer alteração você assume a autoria e a IA deixa de
              sobrescrever este documento.
            </p>
          </div>
        </div>
      ) : null}

      <Tabs defaultValue="resumo">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="resumo">Resumo</TabsTrigger>
          <TabsTrigger value="pilares">Leitura por Pilar</TabsTrigger>
          <TabsTrigger value="perdas">Mapa de Perdas</TabsTrigger>
          <TabsTrigger value="arvore">Árvore de Problemas</TabsTrigger>
          {/* PESTEL desativado por decisão de produto (set/2026) — o campo
              `pestel` segue no content por compat com artefatos assinados. */}
        </TabsList>

        <TabsContent value="resumo" className="pt-6">
          <CorePanel
            icon={FileText}
            title="Sumário executivo"
            description="Síntese do problema real do negócio: onde dói, o que sustenta essa dor, e indícios de causa raiz."
          >
            <Textarea
              disabled={isSigned}
              rows={10}
              value={state.executiveSummary}
              onChange={(e) =>
                setState((s) => ({ ...s, executiveSummary: e.target.value }))
              }
              placeholder="Ex.: O problema central é a alta dependência do dono na operação comercial, combinada com processos financeiros sem padrão. Evidências..."
            />
          </CorePanel>
        </TabsContent>

        <TabsContent value="pilares" className="pt-6 space-y-4">
          {PILARES.map((p) => (
            <CorePanel key={p} icon={Layers} title={PILAR_LABELS[p]}>
              <Textarea
                disabled={isSigned}
                rows={4}
                value={state.pilarAssessment[p] ?? ""}
                onChange={(e) =>
                  setState((s) => ({
                    ...s,
                    pilarAssessment: {
                      ...s.pilarAssessment,
                      [p]: e.target.value,
                    },
                  }))
                }
                placeholder={`Leitura crítica do pilar ${PILAR_LABELS[p]} — sintomas, estrutura, causa raiz.`}
              />
            </CorePanel>
          ))}
        </TabsContent>

        <TabsContent value="perdas" className="pt-6 space-y-4">
          <CorePanel
            icon={TrendingDown}
            title="Mapa de Perdas"
            description="Quantifique onde o negócio está perdendo dinheiro ou tempo."
            action={
              !isSigned ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={() =>
                    setState((s) => ({ ...s, losses: [...s.losses, newLoss()] }))
                  }
                >
                  <Plus className="h-4 w-4 mr-1" /> Adicionar perda
                </Button>
              ) : undefined
            }
          >
            {state.losses.length === 0 ? (
              <CoreEmptyState className="py-6">
                Nenhuma perda mapeada ainda.
              </CoreEmptyState>
            ) : (
              <div className="-mx-5 overflow-x-auto px-5">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Pilar</TableHead>
                      <TableHead className="min-w-[180px]">Título</TableHead>
                      <TableHead className="min-w-[220px]">
                        Descrição
                      </TableHead>
                      <TableHead>R$/mês</TableHead>
                      <TableHead>Horas/mês</TableHead>
                      <TableHead>Frequência</TableHead>
                      <TableHead className="w-10" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {state.losses.map((loss) => (
                      <TableRow key={loss.id}>
                        <TableCell>
                          <Select
                            disabled={isSigned}
                            value={loss.pilar}
                            onValueChange={(v) =>
                              setState((s) => ({
                                ...s,
                                losses: s.losses.map((l) =>
                                  l.id === loss.id
                                    ? { ...l, pilar: v as Pilar }
                                    : l,
                                ),
                              }))
                            }
                          >
                            <SelectTrigger className="w-32">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {PILARES.map((p) => (
                                <SelectItem key={p} value={p}>
                                  {PILAR_LABELS[p]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <Input
                            disabled={isSigned}
                            value={loss.title}
                            onChange={(e) =>
                              setState((s) => ({
                                ...s,
                                losses: s.losses.map((l) =>
                                  l.id === loss.id
                                    ? { ...l, title: e.target.value }
                                    : l,
                                ),
                              }))
                            }
                            placeholder="Ex.: Baixa conversão no funil"
                          />
                        </TableCell>
                        <TableCell>
                          <Textarea
                            rows={2}
                            disabled={isSigned}
                            value={loss.description}
                            onChange={(e) =>
                              setState((s) => ({
                                ...s,
                                losses: s.losses.map((l) =>
                                  l.id === loss.id
                                    ? { ...l, description: e.target.value }
                                    : l,
                                ),
                              }))
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            disabled={isSigned}
                            value={loss.monthly_loss_brl}
                            onChange={(e) =>
                              setState((s) => ({
                                ...s,
                                losses: s.losses.map((l) =>
                                  l.id === loss.id
                                    ? {
                                        ...l,
                                        monthly_loss_brl: e.target.value,
                                      }
                                    : l,
                                ),
                              }))
                            }
                            placeholder="40.000"
                          />
                        </TableCell>
                        <TableCell>
                          <Input
                            disabled={isSigned}
                            value={loss.monthly_loss_hours}
                            onChange={(e) =>
                              setState((s) => ({
                                ...s,
                                losses: s.losses.map((l) =>
                                  l.id === loss.id
                                    ? {
                                        ...l,
                                        monthly_loss_hours: e.target.value,
                                      }
                                    : l,
                                ),
                              }))
                            }
                            placeholder="120"
                          />
                        </TableCell>
                        <TableCell>
                          <Select
                            disabled={isSigned}
                            value={loss.frequency}
                            onValueChange={(v) =>
                              setState((s) => ({
                                ...s,
                                losses: s.losses.map((l) =>
                                  l.id === loss.id
                                    ? {
                                        ...l,
                                        frequency:
                                          v as LossRow["frequency"],
                                      }
                                    : l,
                                ),
                              }))
                            }
                          >
                            <SelectTrigger className="w-32">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="pontual">Pontual</SelectItem>
                              <SelectItem value="recorrente">
                                Recorrente
                              </SelectItem>
                              <SelectItem value="constante">
                                Constante
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={isSigned}
                            onClick={() =>
                              setState((s) => ({
                                ...s,
                                losses: s.losses.filter(
                                  (l) => l.id !== loss.id,
                                ),
                              }))
                            }
                          >
                            <Trash2 className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CorePanel>
        </TabsContent>

        <TabsContent value="arvore" className="pt-6 space-y-4">
          <CorePanel
            icon={GitBranch}
            title="Árvore de Problemas"
            description="Método dos 5 Porquês aplicado a cada hipótese. O objetivo é sair do sintoma e chegar na causa raiz."
            action={
              !isSigned ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={() =>
                    setState((s) => ({
                      ...s,
                      problemTree: [...s.problemTree, newTreeNode()],
                    }))
                  }
                >
                  <Plus className="h-4 w-4 mr-1" /> Adicionar hipótese
                </Button>
              ) : undefined
            }
            bodyClassName="space-y-4"
          >
            {state.problemTree.length === 0 ? (
              <CoreEmptyState className="py-6">
                Nenhuma hipótese ainda.
              </CoreEmptyState>
            ) : (
              state.problemTree.map((node) => (
                <Card
                  key={node.id}
                  className="border-border bg-muted/20 shadow-none hover:shadow-none"
                >
                  <CardContent className="pt-6 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <Select
                        disabled={isSigned}
                        value={node.pilar}
                        onValueChange={(v) =>
                          setState((s) => ({
                            ...s,
                            problemTree: s.problemTree.map((n) =>
                              n.id === node.id
                                ? { ...n, pilar: v as Pilar }
                                : n,
                            ),
                          }))
                        }
                      >
                        <SelectTrigger className="w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PILARES.map((p) => (
                            <SelectItem key={p} value={p}>
                              {PILAR_LABELS[p]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={isSigned}
                        onClick={() =>
                          setState((s) => ({
                            ...s,
                            problemTree: s.problemTree.filter(
                              (n) => n.id !== node.id,
                            ),
                          }))
                        }
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                    <div className="space-y-2">
                      <Label>Problema percebido</Label>
                      <Input
                        disabled={isSigned}
                        value={node.problem}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            problemTree: s.problemTree.map((n) =>
                              n.id === node.id
                                ? { ...n, problem: e.target.value }
                                : n,
                            ),
                          }))
                        }
                        placeholder="Ex.: Taxa de conversão está caindo"
                      />
                    </div>
                    {[1, 2, 3].map((i) => {
                      const key = `why${i}` as "why1" | "why2" | "why3";
                      return (
                        <div key={i} className="space-y-2">
                          <Label>Por quê? ({i})</Label>
                          <Input
                            disabled={isSigned}
                            value={node[key]}
                            onChange={(e) =>
                              setState((s) => ({
                                ...s,
                                problemTree: s.problemTree.map((n) =>
                                  n.id === node.id
                                    ? { ...n, [key]: e.target.value }
                                    : n,
                                ),
                              }))
                            }
                          />
                        </div>
                      );
                    })}
                    <div className="space-y-2 pt-2 border-t">
                      <Label>Causa raiz identificada</Label>
                      <Textarea
                        disabled={isSigned}
                        rows={2}
                        value={node.root_cause}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            problemTree: s.problemTree.map((n) =>
                              n.id === node.id
                                ? { ...n, root_cause: e.target.value }
                                : n,
                            ),
                          }))
                        }
                        placeholder="Ex.: Ausência de playbook comercial e de rotina de cobrança."
                      />
                    </div>
                  </CardContent>
                </Card>
              ))
            )}
          </CorePanel>
        </TabsContent>

      </Tabs>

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
            disabled={upsert.isPending || sign.isPending}
          >
            <Send className="h-4 w-4 mr-2" />
            Validar diagnóstico
          </Button>
        </div>
      ) : null}
    </div>
  );
}
