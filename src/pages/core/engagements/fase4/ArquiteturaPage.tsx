import { Link, Navigate, useParams } from "react-router-dom";
import { useState, useEffect, useMemo } from "react";
import {
  useActiveCycle,
  useSetArquiteturaPublished,
} from "@/hooks/core/useCycles";
import {
  useArtifactByType,
  useArtifacts,
  useUpsertArtifact,
  useSignArtifact,
} from "@/hooks/core/useArtifacts";
import { useParticipants } from "@/hooks/core/useParticipants";
import { useSyncPlanoKanban } from "@/hooks/core/usePlanProgress";
import { planoParaKanban } from "@/lib/core/plano-kanban";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToolsContext } from "@/lib/core/toolRoutes";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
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
  Loader2,
  Lock,
  Plus,
  Save,
  Send,
  Sparkles,
  Trash2,
  Users,
} from "lucide-react";
import { PILAR_LABELS, type Pilar } from "@/lib/core-methodology";
import { PLANO_EXECUCAO_WEEKS } from "@/lib/core-methodology";
import { ReportActions } from "@/components/core/ReportActions";
import { CardAjuda } from "@/components/core/CardAjuda";
import { ArquiteturaClienteView } from "@/components/core/ArquiteturaClienteView";
import {
  ArquiteturaView,
} from "@/components/core/arquitetura/ArquiteturaView";
import { useArquiteturaView } from "@/hooks/core/useArquiteturaView";
import { isEmptyArquitetura } from "@/lib/core/arquitetura-view";
import { OKRPdf } from "@/components/core/pdf/OKRPdf";
import { Plano16SemanasPdf } from "@/components/core/pdf/Plano16SemanasPdf";
import { useEngagement } from "@/hooks/core/useEngagements";
import type {
  OKRReport,
  Plano16SemanasReport,
} from "@/types/core/ai-reports";

// ── OKR ───────────────────────────────────────────────────────────────

interface KR {
  id: string;
  text: string;
  baseline: string;
  target: string;
  deadline: string;
}

interface OKRContent {
  pilar: Pilar;
  objetivo: string;
  krs: KR[];
}

function newKR(): KR {
  return {
    id: crypto.randomUUID(),
    text: "",
    baseline: "",
    target: "",
    deadline: "",
  };
}

/**
 * Very basic SMART-ish validation heuristic for KRs:
 * must have a numeric baseline or target and a deadline to pass.
 */
function krIsSmart(kr: KR): boolean {
  const hasNumeric =
    /\d/.test(kr.baseline) || /\d/.test(kr.target) || /\d/.test(kr.text);
  const hasDeadline = kr.deadline.trim().length > 0;
  return hasNumeric && hasDeadline && kr.text.trim().length >= 10;
}

// ── KPI ───────────────────────────────────────────────────────────────

interface KPI {
  id: string;
  name: string;
  definition: string;
  formula: string;
  frequency: "diaria" | "semanal" | "quinzenal" | "mensal";
  source: string;
  owner: string;
  /**
   * Baseline, meta e unidade — o que a tela de Arquitetura e a Consolidação
   * usam pra desenhar "baseline → atual → meta" e o progresso de cada KR.
   * Opcionais: sem eles, a tela cai na primeira/última medição.
   */
  baseline?: string;
  target?: string;
  unit?: string;
}

interface KPIContent {
  pilar: Pilar;
  kpis: KPI[];
}

function newKPI(): KPI {
  return {
    id: crypto.randomUUID(),
    name: "",
    definition: "",
    formula: "",
    frequency: "quinzenal",
    source: "",
    owner: "",
    baseline: "",
    target: "",
    unit: "",
  };
}

// ── RACI ──────────────────────────────────────────────────────────────

type RaciValue = "R" | "A" | "C" | "I" | "";
interface RaciRow {
  id: string;
  activity: string;
  assignments: Record<string, RaciValue>; // participant_id → role
}
interface RaciContent {
  pilar: Pilar;
  rows: RaciRow[];
}

function newRaciRow(): RaciRow {
  return { id: crypto.randomUUID(), activity: "", assignments: {} };
}

// ── Plano de 16 Semanas ───────────────────────────────────────────────

interface PlanAction {
  id: string;
  text: string;
  owner: string;
  done: boolean;
}
interface PlanWeek {
  week: number;
  actions: PlanAction[];
}
interface PlanContent {
  pilar: Pilar;
  weeks: PlanWeek[];
}

function emptyPlan(pilar: Pilar): PlanContent {
  return {
    pilar,
    weeks: Array.from({ length: PLANO_EXECUCAO_WEEKS }, (_, i) => ({
      week: i + 1,
      actions: [],
    })),
  };
}

function newAction(): PlanAction {
  return { id: crypto.randomUUID(), text: "", owner: "", done: false };
}

// ── Page (rota do engagement — sempre a visão do cliente) ────────────

/**
 * `/core/engagements/:id/arquitetura` — o que o cliente vê, para todo
 * mundo (staff incluso). A ferramenta do consultor (editores + publicar)
 * vive em `ArquiteturaEditorPage` (rota `/editor`), acessada pelo console
 * de engagement na aba Empresas.
 *
 * Toda a montagem visual mora em `ArquiteturaView` (puro); aqui só buscamos
 * os dados (`useArquiteturaView`) e decidimos entre a tela publicada e o
 * "em construção".
 */
export default function ArquiteturaPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { cycle, engagement, vm, isLoading } = useArquiteturaView(engagementId);

  const pilaresDoCiclo = useMemo<Pilar[]>(() => {
    if (!cycle) return [];
    const list: Pilar[] = [];
    if (cycle.pilar_principal) list.push(cycle.pilar_principal as Pilar);
    if (cycle.pilar_secundario) list.push(cycle.pilar_secundario as Pilar);
    return list;
  }, [cycle]);

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  const published = !!cycle.arquitetura_published_at;
  // Antes de publicar (ou sem nada desenhado) o cliente vê o "em construção".
  // Prévia de exemplo foi removida do produto — a tela é sempre real.
  

  return (
    <ArquiteturaView
      vm={vm}
      footer={
        published ? (
          <section className="space-y-3 border-t border-border pt-6">
            <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-muted-foreground">
              Relatórios para download
            </h2>
            <ArquiteturaClienteView
              cycleId={cycle.id}
              pilares={pilaresDoCiclo}
              companyName={engagement?.company_name ?? undefined}
              published
            />
          </section>
        ) : null
      }
    />
  );
}

// ── Editor (staff-only, aberto pelo console em Empresas) ─────────────

/** Aba interna do editor da Arquitetura. */
export type ArquiteturaEditorTab = "okr" | "kpi" | "raci" | "plano";

/**
 * Rota `/arquitetura/editor` — wrapper fino: params, guarda de papel e estado
 * de navegação local. O corpo vive em `ArquiteturaEditorBody`, também
 * embutido pela aba Editor do ArquiteturaPanel no console de Empresas.
 */
export function ArquiteturaEditorPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { toolsBase } = useToolsContext();
  const { isStaff } = useAuthContext();
  const [pilar, setPilar] = useState<Pilar | null>(null);
  const [tab, setTab] = useState<ArquiteturaEditorTab>("okr");

  // Ferramenta do consultor — cliente (dono/líder) vai para a visão dele.
  if (!isStaff) {
    return (
      <Navigate to={`/core/engagements/${engagementId}/arquitetura`} replace />
    );
  }

  return (
    <ArquiteturaEditorBody
      engagementId={engagementId}
      toolsBase={toolsBase}
      pilar={pilar}
      onPilarChange={setPilar}
      tab={tab}
      onTabChange={setTab}
    />
  );
}

/**
 * Corpo do editor da Arquitetura, route-free — usado pela rota acima e
 * embutido pela aba Editor do ArquiteturaPanel (console de Empresas). Pilar
 * e aba são estado do dono: o card de pendências navega pelos callbacks.
 * `pilar === null` significa "ainda não escolhido" — cai no principal.
 */
export function ArquiteturaEditorBody({
  engagementId,
  toolsBase,
  pilar: activePilar,
  onPilarChange: setActivePilar,
  tab: activeTab,
  onTabChange: setActiveTab,
  showHeader = true,
}: {
  engagementId: string | undefined;
  toolsBase: string;
  pilar: Pilar | null;
  onPilarChange: (p: Pilar) => void;
  tab: ArquiteturaEditorTab;
  onTabChange: (t: ArquiteturaEditorTab) => void;
  showHeader?: boolean;
}) {
  const { isStaff, isCS } = useAuthContext();
  // Consultor + admin + director editam; CS é staff porém somente-leitura.
  const canEdit = isStaff && !isCS;
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: participants } = useParticipants(engagementId);
  const { data: engagement } = useEngagement(engagementId);
  const setPublished = useSetArquiteturaPublished();

  useEffect(() => {
    if (cycle?.pilar_principal && !activePilar) {
      setActivePilar(cycle.pilar_principal as Pilar);
    }
  }, [cycle, activePilar]);

  const pilaresDoCiclo = useMemo<Pilar[]>(() => {
    if (!cycle) return [];
    const list: Pilar[] = [];
    if (cycle.pilar_principal) list.push(cycle.pilar_principal as Pilar);
    if (cycle.pilar_secundario) list.push(cycle.pilar_secundario as Pilar);
    return list;
  }, [cycle]);

  const published = !!cycle?.arquitetura_published_at;

  if (!isStaff) return null;

  if (cycleLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }
  if (pilaresDoCiclo.length === 0) {
    return (
      <CoreEmptyState
        className="max-w-2xl"
        action={
          <Button variant="outline" asChild>
            <Link to={`${toolsBase}/priorizacao/editor`}>
              Ir para Priorização
            </Link>
          </Button>
        }
      >
        Os pilares deste ciclo ainda não foram decididos. Volte à Fase 3 e
        finalize o Mapa de Decisão primeiro.
      </CoreEmptyState>
    );
  }

  const pilar = activePilar ?? pilaresDoCiclo[0];

  return (
    <div className="space-y-6">

      {showHeader ? (
        // Ferramenta do consultor dentro da empresa — o link de volta é o da
        // barra da empresa, não do header.
        <CorePageHeader
          fase="arquitetura"
          title="Editor da Arquitetura"
          description="Desenhe como cada pilar escolhido vai funcionar ao final do ciclo. OKR, KPIs, RACI e Plano de 16 Semanas por pilar."
          actions={
            isCS ? (
              <Chip tone="neutral">
                <Lock className="h-3 w-3" /> Modo somente-leitura (CS)
              </Chip>
            ) : undefined
          }
        />
      ) : null}

      {canEdit ? (
        <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card p-5">
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
              <Users className="h-4 w-4 shrink-0 text-primary" /> Publicar
              para o cliente
              <CardAjuda id="publicar_arquitetura" />
              {published ? (
                <Chip tone="green">
                  Publicado{" "}
                  {cycle.arquitetura_published_at
                    ? `em ${new Date(cycle.arquitetura_published_at).toLocaleDateString("pt-BR")}`
                    : ""}
                </Chip>
              ) : (
                <Chip tone="neutral">Não publicado</Chip>
              )}
            </h2>
            <p className="text-xs text-muted-foreground">
              Ao publicar, o dono passa a ver no portal os relatórios da
              Arquitetura (OKR e Plano de 16 Semanas) de cada pilar, para
              download. Os editores internos continuam só para a equipe.
            </p>
          </div>
          <Button
            variant={published ? "outline" : "default"}
            className="shrink-0"
            onClick={() =>
              setPublished.mutate({
                cycleId: cycle.id,
                published: !published,
              })
            }
            disabled={setPublished.isPending}
          >
            {setPublished.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : null}
            {published ? "Despublicar" : "Publicar para o cliente"}
          </Button>
        </section>
      ) : null}

      <ArquiteturaPendencias
        cycleId={cycle.id}
        pilares={pilaresDoCiclo}
        pilarPrincipal={(cycle.pilar_principal as Pilar | null) ?? null}
        published={published}
        onNavigate={(p, tab) => {
          setActivePilar(p);
          setActiveTab(tab as ArquiteturaEditorTab);
        }}
      />

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted-foreground">Pilar em edição:</span>
        {pilaresDoCiclo.map((p) => (
          <Button
            key={p}
            size="sm"
            variant={p === pilar ? "default" : "outline"}
            onClick={() => setActivePilar(p)}
          >
            {PILAR_LABELS[p]}
            {p === cycle.pilar_principal ? " · principal" : ""}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 md:grid-cols-2">
        <ReportActions<OKRReport>
          title="Relatório do OKR"
          editavel
          titleAjuda={<CardAjuda id="relatorio_okr" />}
          description="KRs SMART derivados do Diagnóstico, da decisão do ciclo e do rascunho do consultor. Gerar também preenche OKR, KPIs e RACI para revisão."
          functionName="generate-core-okr"
          artifactType="okr_report"
          cycleId={cycle.id}
          pilar={pilar}
          canGenerate={canEdit}
          filenameBase={`okr-${pilar}-${(engagement?.company_name ?? "cliente").replace(/\s+/g, "-").toLowerCase()}`}
          renderPdf={(report) => (
            <OKRPdf
              report={report}
              empresa={engagement?.company_name ?? "Empresa"}
            />
          )}
        />
        <ReportActions<Plano16SemanasReport>
          title="Relatório do Plano de 16 Semanas"
          editavel
          titleAjuda={<CardAjuda id="relatorio_plano" />}
          description="Plano em 4 fases × 4 semanas, ações com dono e entregável. Gerar também preenche o Plano editável para revisão."
          functionName="generate-core-plano-16-semanas"
          artifactType="plano_16_semanas_report"
          cycleId={cycle.id}
          pilar={pilar}
          canGenerate={canEdit}
          filenameBase={`plano-16-semanas-${pilar}-${(engagement?.company_name ?? "cliente").replace(/\s+/g, "-").toLowerCase()}`}
          renderPdf={(report) => (
            <Plano16SemanasPdf
              report={report}
              empresa={engagement?.company_name ?? "Empresa"}
            />
          )}
        />
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as ArquiteturaEditorTab)}
      >
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="okr">OKR</TabsTrigger>
          <TabsTrigger value="kpi">KPIs</TabsTrigger>
          <TabsTrigger value="raci">RACI</TabsTrigger>
          <TabsTrigger value="plano">Plano 16 semanas</TabsTrigger>
        </TabsList>

        <TabsContent value="okr" className="pt-6">
          <OKREditor cycleId={cycle.id} pilar={pilar} canEdit={canEdit} />
        </TabsContent>
        <TabsContent value="kpi" className="pt-6">
          <KPIEditor cycleId={cycle.id} pilar={pilar} canEdit={canEdit} />
        </TabsContent>
        <TabsContent value="raci" className="pt-6">
          <RACIEditor
            cycleId={cycle.id}
            pilar={pilar}
            participants={participants ?? []}
            canEdit={canEdit}
          />
        </TabsContent>
        <TabsContent value="plano" className="pt-6">
          <PlanEditor
            cycleId={cycle.id}
            pilar={pilar}
            participants={participants ?? []}
            canEdit={canEdit}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// ── OKR editor ────────────────────────────────────────────────────────

function OKREditor({
  cycleId,
  pilar,
  canEdit,
}: {
  cycleId: string;
  pilar: Pilar;
  canEdit: boolean;
}) {
  const { data: artifact, isLoading } = useArtifactByType(cycleId, "okr", {
    pilar,
  });
  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();
  const [state, setState] = useState<OKRContent>({
    pilar,
    objetivo: "",
    krs: [newKR()],
  });
  const isSigned = artifact?.status === "signed";

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const c = artifact.content as Partial<OKRContent>;
      setState({
        pilar,
        objetivo: c.objetivo ?? "",
        krs: c.krs && c.krs.length > 0 ? c.krs : [newKR()],
      });
    } else {
      setState({ pilar, objetivo: "", krs: [newKR()] });
    }
    // updated_at na dependência: regerar o seed com a página aberta
    // re-hidrata (a invalidação do useGenerateReport já refetcha a query).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact?.id, artifact?.updated_at, pilar]);

  async function save(status: "draft" | "review" | "approved" = "draft") {
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycleId,
      artifact_type: "okr",
      pilar,
      content: state as unknown as Record<string, unknown>,
      status,
    });
    if (status === "approved") await sign.mutateAsync(saved.id);
  }

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const smartCount = state.krs.filter(krIsSmart).length;
  const readOnly = isSigned || !canEdit;

  return (
    <div className="space-y-4">
      <SeedBanner artifact={artifact} />
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              OKR — {PILAR_LABELS[pilar]}
              <CardAjuda id="okr_pilar" />
            </CardTitle>
            <CardDescription>
              {pilar === "receita" || pilar === "pessoas" ? "1 objetivo + 3 KRs" : "1 objetivo + 2 KRs"} é a meta. Cada KR precisa ser SMART: numérico, com prazo, específico.
            </CardDescription>
          </div>
          <StatusBadge status={artifact?.status ?? "draft"} />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>Objetivo</Label>
            <Textarea
              disabled={readOnly}
              rows={2}
              value={state.objetivo}
              onChange={(e) =>
                setState((s) => ({ ...s, objetivo: e.target.value }))
              }
              placeholder="Ex.: Sair de vendas inconsistentes para previsibilidade de faturamento."
            />
          </div>

          {state.krs.map((kr, i) => {
            const smart = krIsSmart(kr);
            return (
              <Card key={kr.id} className="border-muted">
                <CardContent className="pt-6 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm font-medium">KR #{i + 1}</p>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={smart ? "default" : "outline"}
                        className={smart ? "" : "border-amber-400 text-amber-300"}
                      >
                        {smart ? "SMART ✓" : "Falta SMART"}
                      </Badge>
                      {!readOnly && state.krs.length > 1 ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setState((s) => ({
                              ...s,
                              krs: s.krs.filter((k) => k.id !== kr.id),
                            }))
                          }
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      ) : null}
                    </div>
                  </div>
                  <Textarea
                    disabled={readOnly}
                    rows={2}
                    value={kr.text}
                    onChange={(e) =>
                      setState((s) => ({
                        ...s,
                        krs: s.krs.map((k) =>
                          k.id === kr.id ? { ...k, text: e.target.value } : k,
                        ),
                      }))
                    }
                    placeholder="Ex.: Aumentar taxa de conversão de 8% para 14%."
                  />
                  <div className="grid gap-3 md:grid-cols-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Baseline</Label>
                      <Input
                        disabled={readOnly}
                        value={kr.baseline}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            krs: s.krs.map((k) =>
                              k.id === kr.id
                                ? { ...k, baseline: e.target.value }
                                : k,
                            ),
                          }))
                        }
                        placeholder="8%"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Alvo</Label>
                      <Input
                        disabled={readOnly}
                        value={kr.target}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            krs: s.krs.map((k) =>
                              k.id === kr.id
                                ? { ...k, target: e.target.value }
                                : k,
                            ),
                          }))
                        }
                        placeholder="14%"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Prazo</Label>
                      <Input
                        disabled={readOnly}
                        value={kr.deadline}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            krs: s.krs.map((k) =>
                              k.id === kr.id
                                ? { ...k, deadline: e.target.value }
                                : k,
                            ),
                          }))
                        }
                        placeholder="Fim do ciclo"
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {!readOnly ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setState((s) => ({ ...s, krs: [...s.krs, newKR()] }))
              }
            >
              <Plus className="h-4 w-4 mr-1" /> Adicionar KR
            </Button>
          ) : null}

          <p className="text-xs text-muted-foreground">
            {smartCount}/{state.krs.length} KRs satisfazem SMART.
          </p>
        </CardContent>
      </Card>

      {!isSigned && canEdit ? (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => save("draft")}
            disabled={upsert.isPending}
          >
            <Save className="h-4 w-4 mr-2" /> Salvar rascunho
          </Button>
          <Button
            variant="outline"
            onClick={() => save("review")}
            disabled={upsert.isPending}
          >
            Enviar para revisão
          </Button>
          <Button
            onClick={() => save("approved")}
            disabled={upsert.isPending || smartCount !== state.krs.length}
          >
            <Send className="h-4 w-4 mr-2" />
            Aprovar OKR
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ── KPI editor ────────────────────────────────────────────────────────

function KPIEditor({
  cycleId,
  pilar,
  canEdit,
}: {
  cycleId: string;
  pilar: Pilar;
  canEdit: boolean;
}) {
  const { data: artifact, isLoading } = useArtifactByType(cycleId, "kpis", {
    pilar,
  });
  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();
  const [state, setState] = useState<KPIContent>({ pilar, kpis: [newKPI()] });
  const isSigned = artifact?.status === "signed";

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const c = artifact.content as Partial<KPIContent>;
      setState({
        pilar,
        kpis: c.kpis && c.kpis.length > 0 ? c.kpis : [newKPI()],
      });
    } else {
      setState({ pilar, kpis: [newKPI()] });
    }
    // updated_at na dependência: regerar o seed com a página aberta
    // re-hidrata (a invalidação do useGenerateReport já refetcha a query).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact?.id, artifact?.updated_at, pilar]);

  async function save(status: "draft" | "approved" = "draft") {
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycleId,
      artifact_type: "kpis",
      pilar,
      content: state as unknown as Record<string, unknown>,
      status,
    });
    if (status === "approved") await sign.mutateAsync(saved.id);
  }

  if (isLoading) return <Skeleton className="h-64 w-full" />;
  const readOnly = isSigned || !canEdit;

  return (
    <div className="space-y-4">
      <SeedBanner artifact={artifact} />
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              KPIs — {PILAR_LABELS[pilar]}
              <CardAjuda id="kpis_pilar" />
            </CardTitle>
            <CardDescription>
              Até 5 indicadores por pilar. Cada KPI tem definição, fórmula,
              baseline, meta, frequência de medição e responsável pela coleta.
              Baseline e meta alimentam o progresso dos KRs e o antes × depois
              da Consolidação.
            </CardDescription>
          </div>
          <StatusBadge status={artifact?.status ?? "draft"} />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="min-w-[160px]">Nome</TableHead>
                  <TableHead className="min-w-[200px]">Definição</TableHead>
                  <TableHead className="min-w-[160px]">Fórmula</TableHead>
                  <TableHead className="min-w-[90px]">Baseline</TableHead>
                  <TableHead className="min-w-[90px]">Meta</TableHead>
                  <TableHead className="min-w-[70px]">Unid.</TableHead>
                  <TableHead>Frequência</TableHead>
                  <TableHead className="min-w-[140px]">Fonte</TableHead>
                  <TableHead className="min-w-[120px]">Responsável</TableHead>
                  <TableHead className="w-10" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {state.kpis.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell>
                      <Input
                        disabled={readOnly}
                        value={k.name}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            kpis: s.kpis.map((x) =>
                              x.id === k.id ? { ...x, name: e.target.value } : x,
                            ),
                          }))
                        }
                        placeholder="Taxa de conversão"
                      />
                    </TableCell>
                    <TableCell>
                      <Textarea
                        rows={2}
                        disabled={readOnly}
                        value={k.definition}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            kpis: s.kpis.map((x) =>
                              x.id === k.id
                                ? { ...x, definition: e.target.value }
                                : x,
                            ),
                          }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        disabled={readOnly}
                        value={k.formula}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            kpis: s.kpis.map((x) =>
                              x.id === k.id
                                ? { ...x, formula: e.target.value }
                                : x,
                            ),
                          }))
                        }
                        placeholder="vendas / leads"
                      />
                    </TableCell>
                    {(
                      [
                        { key: "baseline", placeholder: "40%" },
                        { key: "target", placeholder: "10%" },
                        { key: "unit", placeholder: "%" },
                      ] as const
                    ).map((col) => (
                      <TableCell key={col.key}>
                        <Input
                          disabled={readOnly}
                          value={k[col.key] ?? ""}
                          onChange={(e) =>
                            setState((s) => ({
                              ...s,
                              kpis: s.kpis.map((x) =>
                                x.id === k.id
                                  ? { ...x, [col.key]: e.target.value }
                                  : x,
                              ),
                            }))
                          }
                          placeholder={col.placeholder}
                        />
                      </TableCell>
                    ))}
                    <TableCell>
                      <Select
                        disabled={readOnly}
                        value={k.frequency}
                        onValueChange={(v) =>
                          setState((s) => ({
                            ...s,
                            kpis: s.kpis.map((x) =>
                              x.id === k.id
                                ? { ...x, frequency: v as KPI["frequency"] }
                                : x,
                            ),
                          }))
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="diaria">Diária</SelectItem>
                          <SelectItem value="semanal">Semanal</SelectItem>
                          <SelectItem value="quinzenal">Quinzenal</SelectItem>
                          <SelectItem value="mensal">Mensal</SelectItem>
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Input
                        disabled={readOnly}
                        value={k.source}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            kpis: s.kpis.map((x) =>
                              x.id === k.id
                                ? { ...x, source: e.target.value }
                                : x,
                            ),
                          }))
                        }
                        placeholder="CRM"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        disabled={readOnly}
                        value={k.owner}
                        onChange={(e) =>
                          setState((s) => ({
                            ...s,
                            kpis: s.kpis.map((x) =>
                              x.id === k.id
                                ? { ...x, owner: e.target.value }
                                : x,
                            ),
                          }))
                        }
                      />
                    </TableCell>
                    <TableCell>
                      {!readOnly && state.kpis.length > 1 ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setState((s) => ({
                              ...s,
                              kpis: s.kpis.filter((x) => x.id !== k.id),
                            }))
                          }
                        >
                          <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </Button>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          {!readOnly && state.kpis.length < 5 ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setState((s) => ({ ...s, kpis: [...s.kpis, newKPI()] }))
              }
            >
              <Plus className="h-4 w-4 mr-1" /> Adicionar KPI
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {!isSigned && canEdit ? (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => save("draft")}
            disabled={upsert.isPending}
          >
            <Save className="h-4 w-4 mr-2" /> Salvar rascunho
          </Button>
          <Button
            onClick={() => save("approved")}
            disabled={upsert.isPending || state.kpis.length === 0}
          >
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Aprovar KPIs
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ── RACI editor ───────────────────────────────────────────────────────

function RACIEditor({
  cycleId,
  pilar,
  participants,
  canEdit,
}: {
  cycleId: string;
  pilar: Pilar;
  participants: ReturnType<typeof useParticipants>["data"] extends infer R
    ? NonNullable<R>
    : never;
  canEdit: boolean;
}) {
  const { data: artifact, isLoading } = useArtifactByType(
    cycleId,
    "matriz_raci",
    { pilar },
  );
  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();
  const [state, setState] = useState<RaciContent>({
    pilar,
    rows: [newRaciRow()],
  });
  const isSigned = artifact?.status === "signed";
  const readOnly = isSigned || !canEdit;

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const c = artifact.content as Partial<RaciContent>;
      setState({
        pilar,
        rows: c.rows && c.rows.length > 0 ? c.rows : [newRaciRow()],
      });
    } else {
      setState({ pilar, rows: [newRaciRow()] });
    }
    // updated_at na dependência: regerar o seed com a página aberta
    // re-hidrata (a invalidação do useGenerateReport já refetcha a query).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact?.id, artifact?.updated_at, pilar]);

  async function save(status: "draft" | "approved" = "draft") {
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycleId,
      artifact_type: "matriz_raci",
      pilar,
      content: state as unknown as Record<string, unknown>,
      status,
    });
    if (status === "approved") await sign.mutateAsync(saved.id);
  }

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const peopleCols = (participants ?? []).filter((p) => p.active);

  return (
    <div className="space-y-4">
      <SeedBanner artifact={artifact} />
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              RACI — {PILAR_LABELS[pilar]}
              <CardAjuda id="raci_pilar" />
            </CardTitle>
            <CardDescription>
              Cada atividade precisa de exatamente um A (Accountable). R, C, I
              são múltiplos conforme o caso.
            </CardDescription>
          </div>
          <StatusBadge status={artifact?.status ?? "draft"} />
        </CardHeader>
        <CardContent className="space-y-3">
          {peopleCols.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Sem participantes cadastrados no engagement. Convide líderes
              antes de preencher a RACI.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[220px]">Atividade</TableHead>
                    {peopleCols.map((p) => (
                      <TableHead key={p.id} className="text-center">
                        {(p.full_name ?? p.email ?? "—").split(" ")[0]}
                      </TableHead>
                    ))}
                    <TableHead className="w-10" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {state.rows.map((row) => {
                    const accountableCount = Object.values(
                      row.assignments,
                    ).filter((v) => v === "A").length;
                    return (
                      <TableRow key={row.id}>
                        <TableCell>
                          <Input
                            disabled={readOnly}
                            value={row.activity}
                            onChange={(e) =>
                              setState((s) => ({
                                ...s,
                                rows: s.rows.map((r) =>
                                  r.id === row.id
                                    ? { ...r, activity: e.target.value }
                                    : r,
                                ),
                              }))
                            }
                            placeholder="Definir meta comercial mensal"
                          />
                          {accountableCount !== 1 && row.activity ? (
                            <p className="text-xs text-amber-400 mt-1">
                              Atividade precisa de exatamente 1 Accountable.
                            </p>
                          ) : null}
                        </TableCell>
                        {peopleCols.map((p) => (
                          <TableCell key={p.id}>
                            <Select
                              disabled={readOnly}
                              value={row.assignments[p.id] ?? "__none__"}
                              onValueChange={(v) =>
                                setState((s) => ({
                                  ...s,
                                  rows: s.rows.map((r) =>
                                    r.id === row.id
                                      ? {
                                          ...r,
                                          assignments: {
                                            ...r.assignments,
                                            [p.id]:
                                              v === "__none__"
                                                ? ""
                                                : (v as RaciValue),
                                          },
                                        }
                                      : r,
                                  ),
                                }))
                              }
                            >
                              <SelectTrigger className="w-16 h-8">
                                <SelectValue placeholder="—" />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__none__">—</SelectItem>
                                <SelectItem value="R">R</SelectItem>
                                <SelectItem value="A">A</SelectItem>
                                <SelectItem value="C">C</SelectItem>
                                <SelectItem value="I">I</SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                        ))}
                        <TableCell>
                          {!readOnly && state.rows.length > 1 ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                setState((s) => ({
                                  ...s,
                                  rows: s.rows.filter((r) => r.id !== row.id),
                                }))
                              }
                            >
                              <Trash2 className="h-4 w-4 text-muted-foreground" />
                            </Button>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
          {!readOnly ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setState((s) => ({ ...s, rows: [...s.rows, newRaciRow()] }))
              }
            >
              <Plus className="h-4 w-4 mr-1" /> Adicionar atividade
            </Button>
          ) : null}
        </CardContent>
      </Card>

      {!isSigned && canEdit ? (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => save("draft")}
            disabled={upsert.isPending}
          >
            <Save className="h-4 w-4 mr-2" /> Salvar rascunho
          </Button>
          <Button
            onClick={() => save("approved")}
            disabled={upsert.isPending || peopleCols.length === 0}
          >
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Aprovar RACI
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ── Plan editor ───────────────────────────────────────────────────────

function PlanEditor({
  cycleId,
  pilar,
  participants,
  canEdit,
}: {
  cycleId: string;
  pilar: Pilar;
  participants: ReturnType<typeof useParticipants>["data"] extends infer R
    ? NonNullable<R>
    : never;
  canEdit: boolean;
}) {
  const { data: artifact, isLoading } = useArtifactByType(
    cycleId,
    "plano_16_semanas",
    { pilar },
  );
  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();
  const syncKanban = useSyncPlanoKanban();
  const [state, setState] = useState<PlanContent>(emptyPlan(pilar));
  const isSigned = artifact?.status === "signed";
  const readOnly = isSigned || !canEdit;

  useEffect(() => {
    if (artifact?.content && typeof artifact.content === "object") {
      const c = artifact.content as Partial<PlanContent>;
      if (c.weeks && c.weeks.length === PLANO_EXECUCAO_WEEKS) {
        setState({ pilar, weeks: c.weeks });
      } else {
        setState(emptyPlan(pilar));
      }
    } else {
      setState(emptyPlan(pilar));
    }
    // updated_at na dependência: regerar o seed com a página aberta
    // re-hidrata (a invalidação do useGenerateReport já refetcha a query).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artifact?.id, artifact?.updated_at, pilar]);

  async function save(status: "draft" | "approved" = "draft") {
    const saved = await upsert.mutateAsync({
      id: artifact?.id,
      cycle_id: cycleId,
      artifact_type: "plano_16_semanas",
      pilar,
      content: state as unknown as Record<string, unknown>,
      status,
    });
    if (status === "approved") {
      await sign.mutateAsync(saved.id);
      // O plano aprovado É o Kanban da Execução Guiada: cada ação vira um
      // card, aqui mesmo, sem passo manual. Re-aprovar re-sincroniza sem
      // perder o progresso já feito (chave estável por ação).
      const nomesPorId = new Map(
        (participants ?? []).map((p) => [
          p.user_id,
          p.full_name ?? p.email ?? "",
        ]),
      );
      await syncKanban.mutateAsync({
        cycleId,
        rows: planoParaKanban(state.weeks, { cycleId, pilar, nomesPorId }),
      });
    }
  }

  if (isLoading) return <Skeleton className="h-64 w-full" />;

  const peopleById = new Map(
    (participants ?? []).map((p) => [p.user_id, p]),
  );

  const totalActions = state.weeks.reduce((acc, w) => acc + w.actions.length, 0);

  return (
    <div className="space-y-4">
      <SeedBanner artifact={artifact} />
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="text-base flex items-center gap-2">
              Plano de 16 semanas — {PILAR_LABELS[pilar]}
              <CardAjuda id="plano_16_semanas" />
            </CardTitle>
            <CardDescription>
              1 a 3 ações por semana. Cada ação tem dono e estado. Excesso de
              ações destrói foco.
            </CardDescription>
          </div>
          <StatusBadge status={artifact?.status ?? "draft"} />
        </CardHeader>
        <CardContent className="space-y-3">
          {state.weeks.map((week) => (
            <Card key={week.week} className="border-muted">
              <CardContent className="pt-5 space-y-2">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium">
                      Semana {week.week}
                      <span className="text-muted-foreground text-xs ml-2">
                        {week.week <= 4
                          ? "Estruturação base"
                          : week.week <= 8
                            ? "Operação com disciplina"
                            : week.week <= 12
                              ? "Otimização"
                              : "Consolidação"}
                      </span>
                    </p>
                  </div>
                  {!readOnly && week.actions.length < 3 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setState((s) => ({
                          ...s,
                          weeks: s.weeks.map((w) =>
                            w.week === week.week
                              ? { ...w, actions: [...w.actions, newAction()] }
                              : w,
                          ),
                        }))
                      }
                    >
                      <Plus className="h-3 w-3 mr-1" /> Ação
                    </Button>
                  ) : null}
                </div>
                {week.actions.length === 0 ? (
                  <p className="text-xs text-muted-foreground pl-1">
                    Sem ações.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {week.actions.map((action) => (
                      <li
                        key={action.id}
                        className="flex gap-2 items-start"
                      >
                        <div className="flex-1 grid gap-2 md:grid-cols-[1fr_160px]">
                          <Input
                            disabled={readOnly}
                            value={action.text}
                            onChange={(e) =>
                              setState((s) => ({
                                ...s,
                                weeks: s.weeks.map((w) =>
                                  w.week === week.week
                                    ? {
                                        ...w,
                                        actions: w.actions.map((a) =>
                                          a.id === action.id
                                            ? { ...a, text: e.target.value }
                                            : a,
                                        ),
                                      }
                                    : w,
                                ),
                              }))
                            }
                            placeholder="Ação concreta"
                          />
                          <Select
                            disabled={readOnly}
                            value={action.owner || "__none__"}
                            onValueChange={(v) =>
                              setState((s) => ({
                                ...s,
                                weeks: s.weeks.map((w) =>
                                  w.week === week.week
                                    ? {
                                        ...w,
                                        actions: w.actions.map((a) =>
                                          a.id === action.id
                                            ? {
                                                ...a,
                                                owner:
                                                  v === "__none__" ? "" : v,
                                              }
                                            : a,
                                        ),
                                      }
                                    : w,
                                ),
                              }))
                            }
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Dono" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="__none__">Sem dono</SelectItem>
                              {(participants ?? [])
                                .filter((p) => p.active)
                                .map((p) => (
                                  <SelectItem key={p.user_id} value={p.user_id}>
                                    {p.full_name ?? p.email ?? "—"}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        </div>
                        {action.owner && peopleById.has(action.owner) ? (
                          <Badge variant="outline" className="text-xs shrink-0">
                            {(peopleById
                              .get(action.owner)
                              ?.full_name ?? "—")
                              .split(" ")[0]}
                          </Badge>
                        ) : null}
                        {!readOnly ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() =>
                              setState((s) => ({
                                ...s,
                                weeks: s.weeks.map((w) =>
                                  w.week === week.week
                                    ? {
                                        ...w,
                                        actions: w.actions.filter(
                                          (a) => a.id !== action.id,
                                        ),
                                      }
                                    : w,
                                ),
                              }))
                            }
                          >
                            <Trash2 className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
          <p className="text-xs text-muted-foreground">
            {totalActions} ação(ões) planejadas.
          </p>
        </CardContent>
      </Card>

      {!isSigned && canEdit ? (
        <div className="flex justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => save("draft")}
            disabled={upsert.isPending}
          >
            <Save className="h-4 w-4 mr-2" /> Salvar rascunho
          </Button>
          <Button
            onClick={() => save("approved")}
            disabled={upsert.isPending || totalActions === 0}
          >
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Aprovar plano
          </Button>
        </div>
      ) : null}
    </div>
  );
}

// ── Shared sub-components ─────────────────────────────────────────────

function Field({
  label,
  value,
  onChange,
  rows = 3,
  readOnly,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  readOnly?: boolean;
}) {
  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      <Textarea
        disabled={readOnly}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

// Os 4 documentos da fase e a aba de cada um no editor.
const PENDENCIAS_DOCS: Array<{ type: string; label: string; tab: string }> = [
  { type: "okr", label: "OKR", tab: "okr" },
  { type: "kpis", label: "KPIs", tab: "kpi" },
  { type: "matriz_raci", label: "RACI", tab: "raci" },
  { type: "plano_16_semanas", label: "Plano de 16 semanas", tab: "plano" },
];

/**
 * "O que falta para avançar" — o mapa da fase, por pilar, com navegação
 * direta para o documento. A verdade do gate está dita no card: 1 Plano de
 * 16 Semanas assinado (qualquer pilar) avança a fase; publicar não bloqueia.
 */
function ArquiteturaPendencias({
  cycleId,
  pilares,
  pilarPrincipal,
  published,
  onNavigate,
}: {
  cycleId: string;
  pilares: Pilar[];
  pilarPrincipal: Pilar | null;
  published: boolean;
  onNavigate: (pilar: Pilar, tab: string) => void;
}) {
  const { data: artifacts } = useArtifacts(cycleId, { fase: "arquitetura" });
  // Cast: os typings gerados do schema core quebram nas linhas de artifacts
  // (backlog conhecido) — mesmo contorno documentado em academiaDb.ts.
  const linhas = (artifacts ?? []) as unknown as Array<{
    artifact_type: string;
    pilar: string | null;
    status: string;
  }>;
  const statusDe = (tipo: string, p: Pilar): string | undefined =>
    linhas.find((a) => a.artifact_type === tipo && a.pilar === p)?.status ??
    undefined;
  const planoAssinado = linhas.some(
    (a) => a.artifact_type === "plano_16_semanas" && a.status === "signed",
  );
  const nadaProduzido = linhas.every(
    (a) => !PENDENCIAS_DOCS.some((d) => d.type === a.artifact_type),
  );

  return (
    <Card className={planoAssinado ? "border-emerald-500/40" : "border-amber-500/40"}>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          O que falta para avançar
          <CardAjuda id="pendencias_arquitetura" />
        </CardTitle>
        <CardDescription>
          {planoAssinado ? (
            <>
              <CheckCircle2 className="inline h-3.5 w-3.5 mr-1 text-emerald-400" />
              Plano de 16 Semanas assinado — a fase avançou para a Execução
              Guiada. {published ? "Arquitetura publicada para o cliente." : "Lembrete: publique a Arquitetura para o cliente ver os documentos (não bloqueia nada)."}
            </>
          ) : (
            <>
              <strong>Para avançar: aprovar o Plano de 16 Semanas.</strong> O
              plano de 1 pilar basta (na prática, o principal). Publicar para
              o cliente é independente e não bloqueia.
              {nadaProduzido
                ? " Ordem sugerida: gerar o Relatório do OKR (preenche OKR, KPIs e RACI) e depois o Relatório do Plano."
                : ""}
            </>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {pilares.map((p) => (
          <div key={p}>
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground mb-1">
              {PILAR_LABELS[p]}
              {p === pilarPrincipal ? " · principal" : ""}
            </p>
            <ul className="divide-y rounded-md border">
              {PENDENCIAS_DOCS.map((doc) => {
                const st = statusDe(doc.type, p);
                const isGate = doc.type === "plano_16_semanas";
                return (
                  <li key={doc.type}>
                    <button
                      type="button"
                      onClick={() => onNavigate(p, doc.tab)}
                      className="w-full px-3 py-2 flex items-center justify-between gap-3 text-sm hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring text-left"
                    >
                      <span className="min-w-0 truncate">
                        {doc.label}
                        {isGate ? (
                          <span className="ml-1.5 text-[10px] uppercase tracking-wide text-amber-300">
                            gate
                          </span>
                        ) : null}
                      </span>
                      {!st ? (
                        <Badge variant="outline" className="text-muted-foreground">
                          Não iniciado
                        </Badge>
                      ) : st === "approved" ? (
                        // No editor, "Aprovar" vira signed na hora — approved
                        // persistente é o rascunho da IA aguardando revisão.
                        <Badge variant="secondary">
                          <Sparkles className="h-3 w-3 mr-1" />
                          IA — revisar
                        </Badge>
                      ) : (
                        <StatusBadge status={st} />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

/**
 * Aviso "rascunho escrito pela IA" — aparece enquanto o documento ainda é
 * seed (status approved + procedência). Some no primeiro save humano, que
 * assume a autoria e trava a IA (contrato dos seeds das fases 2-4).
 */
function SeedBanner({
  artifact,
}: {
  artifact: { status?: string | null; content?: unknown } | null | undefined;
}) {
  const generatedAt =
    artifact?.status === "approved" &&
    artifact.content &&
    typeof artifact.content === "object"
      ? ((artifact.content as { generated_at?: string }).generated_at ?? null)
      : null;
  if (!generatedAt) return null;
  return (
    <Card className="border-primary/40 bg-primary/5">
      <CardContent className="flex items-start gap-2.5 py-4">
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
        <div className="space-y-1">
          <p className="text-sm font-medium">
            Rascunho escrito pela IA em{" "}
            {new Date(generatedAt).toLocaleString("pt-BR")}
          </p>
          <p className="text-sm text-muted-foreground">
            Revise antes de aprovar — ao salvar qualquer alteração você assume
            a autoria e a IA deixa de sobrescrever este documento.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; variant: "default" | "outline" | "secondary" }> = {
    draft: { label: "Rascunho", variant: "outline" },
    review: { label: "Em revisão", variant: "secondary" },
    approved: { label: "Aprovado", variant: "default" },
    signed: { label: "Assinado", variant: "default" },
    archived: { label: "Arquivado", variant: "outline" },
  };
  const entry = map[status] ?? { label: status, variant: "outline" as const };
  return <Badge variant={entry.variant}>{entry.label}</Badge>;
}
