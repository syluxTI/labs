import { Navigate, useParams, useSearchParams } from "react-router-dom";
import { useState, useEffect, useMemo } from "react";
import {
  useActiveCycle,
  useSetCyclePilares,
  useSetPriorizacaoPublished,
} from "@/hooks/core/useCycles";
import {
  useParticipants,
  useDonoAssumePilar,
} from "@/hooks/core/useParticipants";
import {
  useArtifactByType,
  useUpsertArtifact,
  useSignArtifact,
  useReopenArtifact,
} from "@/hooks/core/useArtifacts";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  useMatrizDecisao,
  useSubcriterioScores,
} from "@/hooks/core/useMatrizDecisao";
import { useToolsContext } from "@/lib/core/toolRoutes";
import { MatrizDecisaoCard } from "@/components/core/diagnostico/MatrizDecisaoCard";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
  Circle,
  Loader2,
  Lock,
  Plus,
  Save,
  Send,
  Sparkles,
  Target,
  Trash2,
  TreePine,
  Undo2,
  Users,
} from "lucide-react";
import { FasesToolsCard } from "@/components/core/FasesToolsCard";
import { CardAjuda } from "@/components/core/CardAjuda";
import {
  mapReportToDecisao,
  mapReportToHipoteses,
  unwrapReport,
} from "@/lib/core/ia-seed-mappers";
import {
  PriorizacaoView,
  PriorizacaoEmRevisao,
} from "@/components/core/priorizacao/PriorizacaoView";
import {
  resolvePriorizacaoView,
  type ArvoreContent,
  type MapaDecisaoContent,
  type PriorizacaoViewModel,
} from "@/lib/core/priorizacao-view";
import { PRIORIZACAO_MOCK } from "@/data/core/priorizacao-mock";
import { parseMatrizJustificativa } from "@/lib/core/matriz-justificativa";
import {
  calculateImpactScore,
  calculateViabilityScore,
  decidePilares,
  evaluateHypothesis,
  CICLO_LABELS,
  type CicloMaturidade,
  PILAR_LABELS,
  PILARES,
  REAL_PRIORITY_MAX,
  SECONDARY_THRESHOLD_PCT,
  type ImpactLevel,
  type Pilar,
  type PriorityHypothesis,
  type ViabilityLevel,
} from "@/lib/core-methodology";
import { ReportActions } from "@/components/core/ReportActions";
import { MapaDecisaoPdf } from "@/components/core/pdf/MapaDecisaoPdf";
import { useEngagement } from "@/hooks/core/useEngagements";
import { SetCicloMaturidadeDialog } from "@/components/core/SetCicloMaturidadeDialog";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { Chip } from "@/components/core/ui/dense";
import type { MapaDecisaoReport, ReportWrapper } from "@/types/core/ai-reports";

// ── Content types ────────────────────────────────────────────────────

interface HypothesisRow {
  id: string;
  pilar: Pilar;
  titulo: string;
  descricao: string;
  impactoReceita: ImpactLevel;
  impactoEntrega: ImpactLevel;
  dependenciaDono: ImpactLevel;
  efeitoDomino: ImpactLevel;
  clarezaProblema: ViabilityLevel;
  acessoDados: ViabilityLevel;
  capacidadeExecucao: ViabilityLevel;
}

interface PriorityContent {
  hypotheses: HypothesisRow[];
}

interface DecisionContent {
  pilar_principal: Pilar | null;
  pilar_secundario: Pilar | null;
  justificativa: string;
  riscos: string;
  proximos_passos: string;
  ownership: Array<{ pilar: Pilar; participant_id: string | null }>;
}

function newHypothesis(): HypothesisRow {
  return {
    id: crypto.randomUUID(),
    pilar: "receita",
    titulo: "",
    descricao: "",
    impactoReceita: 3,
    impactoEntrega: 3,
    dependenciaDono: 3,
    efeitoDomino: 3,
    clarezaProblema: 2,
    acessoDados: 2,
    capacidadeExecucao: 2,
  };
}

function toPriorityHypothesis(h: HypothesisRow): PriorityHypothesis {
  return {
    pilar: h.pilar,
    titulo: h.titulo,
    impact: {
      impactoReceita: h.impactoReceita,
      impactoEntrega: h.impactoEntrega,
      dependenciaDono: h.dependenciaDono,
      efeitoDomino: h.efeitoDomino,
    },
    viability: {
      clarezaProblema: h.clarezaProblema,
      acessoDados: h.acessoDados,
      capacidadeExecucao: h.capacidadeExecucao,
    },
  };
}

// ── Page (rota do engagement — sempre a visão do cliente) ────────────

/**
 * `/core/engagements/:id/priorizacao` — o que o cliente vê, para todo
 * mundo (staff incluso). A ferramenta do consultor (matriz, mapa de
 * decisão, publicar) vive em `PriorizacaoEditorPage` (rota `/editor`),
 * acessada pelo console de engagement na aba Empresas.
 *
 * Toda a montagem visual mora em `PriorizacaoView` (puro); aqui só buscamos
 * os dados, normalizamos o conteúdo dos artefatos e decidimos se a prévia
 * com dados de exemplo pode aparecer.
 */
export default function PriorizacaoPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const [searchParams] = useSearchParams();
  const { isStaff } = useAuthContext();

  /**
   * `?demo=1` mostra a tela completa com dados de exemplo — é como se revisa
   * o layout inteiro sem depender de um ciclo que tenha todos os artefatos.
   * Força o mock em vez de mesclar: meia tela real + meia inventada produz
   * números que não fecham entre si (total 18 com parcelas somando 16).
   */
  const forceDemo = searchParams.get("demo") === "1";

  /**
   * Fora do `?demo=1`, dados de exemplo só aparecem para staff — assim um
   * ciclo sem matriz calculada nunca mostra números inventados ao dono no
   * lugar do diagnóstico dele.
   */
  const allowMock = isStaff || forceDemo;

  return (
    <PriorizacaoViewBody
      engagementId={engagementId}
      allowMock={allowMock}
      forceDemo={forceDemo}
    />
  );
}

/**
 * Montagem da visão do cliente, route-free — usada pela rota acima e pela
 * aba "Priorização" do PriorizacaoPanel no console de Empresas (lá sempre
 * com `allowMock={false}`: o console nunca mostra dados de exemplo).
 */
export function PriorizacaoViewBody({
  engagementId,
  allowMock,
  forceDemo = false,
}: {
  engagementId: string | undefined;
  allowMock: boolean;
  forceDemo?: boolean;
}) {
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: engagement } = useEngagement(engagementId);

  const cycleId = cycle?.id;

  const { data: matriz } = useMatrizDecisao(cycleId);
  const { data: scores } = useSubcriterioScores(cycleId);
  const { data: arvoreArtifact } = useArtifactByType(
    cycleId,
    "arvore_problema",
  );
  const { data: mapaArtifact } = useArtifactByType(cycleId, "mapa_decisao");
  const { data: reportArtifact } = useArtifactByType(
    cycleId,
    "mapa_decisao_report",
  );
  const { data: justificativaArtifact } = useArtifactByType(
    cycleId,
    "matriz_justificativa",
  );

  const reportWrapper = asObject<ReportWrapper<MapaDecisaoReport>>(
    reportArtifact?.content,
  );

  const vm = useMemo(() => {
    if (!cycle) return null;
    if (forceDemo) return PRIORIZACAO_MOCK;
    return resolvePriorizacaoView({
      cycle: {
        cycle_number: cycle.cycle_number,
        pilar_principal: cycle.pilar_principal,
        pilar_secundario: cycle.pilar_secundario,
      },
      matriz: matriz ?? null,
      arvore: asObject<ArvoreContent>(arvoreArtifact?.content),
      mapa: asObject<MapaDecisaoContent>(mapaArtifact?.content),
      report: reportWrapper?.report ?? null,
      reportMeta: reportWrapper
        ? {
            generated_at: reportWrapper.generated_at,
            model: reportWrapper.model,
          }
        : null,
      scores: scores ?? [],
      allowMock,
      mock: PRIORIZACAO_MOCK,
      justificativa: parseMatrizJustificativa(justificativaArtifact?.content),
    });
  }, [
    cycle,
    matriz,
    arvoreArtifact?.content,
    mapaArtifact?.content,
    reportWrapper,
    scores,
    allowMock,
    forceDemo,
    justificativaArtifact?.content,
  ]);

  if (cycleLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }
  // Só cai no "em revisão" quando não há absolutamente nada pra mostrar — e
  // uma matriz calculada já é algo: o card "Diagnóstico CORE" tem índice,
  // pilares e subcritérios mesmo antes de §A6/§A7, do mapa de decisão e da
  // árvore existirem. Esse estado parcial aparecia na aba Diagnóstico do
  // console; sem esta guarda ele sumiria da tela inteira depois da mudança.
  if (!vm || (isEmptyView(vm) && !matriz)) return <PriorizacaoEmRevisao />;

  return (
    <PriorizacaoView
      vm={vm}
      /* Só monta o card quando há matriz de verdade. Sem essa guarda, o estado
         vazio do painel ("use o Checklist de Maturidade abaixo") apareceria
         aqui apontando pra um checklist que não existe nesta tela — e, pior,
         engoliria a Síntese Estratégica: ela vem do artefato
         `matriz_justificativa`, que existe independente da matriz. */
      cycleId={matriz ? cycle.id : null}
      cycleNumber={cycle.cycle_number}
      footer={
        reportWrapper?.report ? (
          <ReportActions<MapaDecisaoReport>
            title="Relatório do Mapa de Decisão"
            description="Documento executivo com a decisão estratégica do ciclo, justificativa, riscos e compromissos."
            functionName="generate-core-mapa-decisao"
            artifactType="mapa_decisao_report"
            cycleId={cycle.id}
            canGenerate={false}
            filenameBase={`mapa-decisao-${(engagement?.company_name ?? "cliente")
              .replace(/\s+/g, "-")
              .toLowerCase()}`}
            renderPdf={(report) => (
              <MapaDecisaoPdf
                report={report}
                empresa={engagement?.company_name ?? "Empresa"}
              />
            )}
          />
        ) : null
      }
    />
  );
}

/** Nada calculado, nada decidido, nada escrito — não há tela pra mostrar. */
function isEmptyView(vm: PriorizacaoViewModel): boolean {
  // Só o que a view ainda exibe sem matriz: os cards de viabilidade e
  // sustentação, a árvore e a síntese. Pilares definidos e a narrativa da
  // decisão saíram da tela — contá-los aqui deixaria a página em branco.
  return (
    !vm.viabilidade &&
    !vm.sustentacao &&
    !vm.sintese &&
    vm.arvore.nodes.length === 0
  );
}

/** Artifact `content` is `Json`; narrow it before handing it to the selector. */
function asObject<T>(content: unknown): T | null {
  return content && typeof content === "object" && !Array.isArray(content)
    ? (content as T)
    : null;
}

// ── Editor (staff-only, aberto pelo console em Empresas) ─────────────

/** Aba interna do editor da Priorização. */
export type PriorizacaoEditorTab = "matriz" | "decisao";

/**
 * Rota `/priorizacao/editor` — wrapper fino: resolve params, guarda de papel
 * e mantém o deep-link `?tab=` vivo (trocar de aba atualiza a URL). O corpo
 * vive em `PriorizacaoEditorBody`, também embutido pela aba Editor do
 * PriorizacaoPanel no console de Empresas.
 */
export function PriorizacaoEditorPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { toolsBase } = useToolsContext();
  const { isStaff } = useAuthContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: PriorizacaoEditorTab =
    searchParams.get("tab") === "decisao" ? "decisao" : "matriz";

  // Ferramenta do consultor — cliente (dono/líder) vai para a visão dele.
  if (!isStaff) {
    return (
      <Navigate to={`/core/engagements/${engagementId}/priorizacao`} replace />
    );
  }

  return (
    <PriorizacaoEditorBody
      engagementId={engagementId}
      toolsBase={toolsBase}
      tab={tab}
      onTabChange={(t) =>
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.set("tab", t);
            return next;
          },
          { replace: true },
        )
      }
    />
  );
}

/**
 * Corpo do editor da Priorização, route-free — usado pela rota acima e
 * embutido pela aba Editor do PriorizacaoPanel (console de Empresas). A aba
 * interna (matriz/decisao) é estado do dono: a rota espelha em `?tab=`, o
 * painel guarda em useState (N engagements dividem a URL de Empresas).
 */
export function PriorizacaoEditorBody({
  engagementId,
  toolsBase,
  tab,
  onTabChange,
  showHeader = true,
}: {
  engagementId: string | undefined;
  toolsBase: string;
  tab: PriorizacaoEditorTab;
  onTabChange: (t: PriorizacaoEditorTab) => void;
  showHeader?: boolean;
}) {
  const { isStaff, isCS } = useAuthContext();
  // Consultor + admin + director editam; CS é staff porém somente-leitura.
  const canEdit = isStaff && !isCS;
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: participants } = useParticipants(engagementId);
  const { data: engagement } = useEngagement(engagementId);

  const { data: matrixArtifact } = useArtifactByType(
    cycle?.id,
    "matriz_priorizacao",
  );
  const { data: decisionArtifact } = useArtifactByType(
    cycle?.id,
    "mapa_decisao",
  );
  const { data: ownershipArtifact } = useArtifactByType(
    cycle?.id,
    "termo_ownership",
  );
  const { data: reportArtifact } = useArtifactByType(
    cycle?.id,
    "mapa_decisao_report",
  );
  // CORE Diagnostic Pipeline (Phases 4-5). Shows pilar_principal/secundário
  // computed from interview data; falls back to the manual matriz when empty.
  const { data: matrizPipeline } = useMatrizDecisao(cycle?.id);

  const upsert = useUpsertArtifact();
  const sign = useSignArtifact();
  const reopen = useReopenArtifact();
  const donoAssume = useDonoAssumePilar();
  // O dono pode ser o owner de qualquer pilar (inclusive de todos): ao
  // escolhê-lo no dropdown, a participação dele é criada/atualizada na hora.
  const { owner_user_id: ownerUserId, owner_name: ownerName } =
    (engagement ?? {}) as { owner_user_id?: string; owner_name?: string | null };
  const setPilares = useSetCyclePilares();
  const setPublished = useSetPriorizacaoPublished();

  const [cicloDialogOpen, setCicloDialogOpen] = useState(false);
  const [hypotheses, setHypotheses] = useState<HypothesisRow[]>([]);
  const [decision, setDecision] = useState<DecisionContent>({
    pilar_principal: null,
    pilar_secundario: null,
    justificativa: "",
    riscos: "",
    proximos_passos: "",
    ownership: [],
  });

  // Hydrate from existing artifacts.
  useEffect(() => {
    if (matrixArtifact?.content && typeof matrixArtifact.content === "object") {
      const c = matrixArtifact.content as Partial<PriorityContent>;
      if (c.hypotheses) setHypotheses(c.hypotheses);
    }
  }, [matrixArtifact?.id]);

  useEffect(() => {
    if (
      decisionArtifact?.content &&
      typeof decisionArtifact.content === "object"
    ) {
      const c = decisionArtifact.content as Partial<DecisionContent>;
      // Pick explícito, não spread: o seed da IA carrega procedência
      // (generated_at/seeded_from/model) que não pode vazar pro state — o
      // save humano a re-persistiria e o artifact seguiria "parecendo" IA.
      setDecision((d) => ({
        pilar_principal: c.pilar_principal ?? d.pilar_principal,
        pilar_secundario: c.pilar_secundario ?? d.pilar_secundario,
        justificativa: c.justificativa ?? d.justificativa,
        riscos: c.riscos ?? d.riscos,
        proximos_passos: c.proximos_passos ?? d.proximos_passos,
        ownership: c.ownership ?? d.ownership,
      }));
    }
    // updated_at na dependência: regerar o seed com a página aberta re-hidrata.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [decisionArtifact?.id, decisionArtifact?.updated_at]);

  /**
   * A IA semeia este artifact com status "approved" (seed em
   * generate-core-mapa-decisao). Save humano vira draft/review e a IA para
   * de sobrescrever — o aviso torna a regra visível.
   */
  const decisionAiGeneratedAt =
    decisionArtifact?.status === "approved" &&
    decisionArtifact.content &&
    typeof decisionArtifact.content === "object"
      ? ((decisionArtifact.content as { generated_at?: string }).generated_at ??
        null)
      : null;

  const matrixSigned = matrixArtifact?.status === "signed";
  const decisionSigned = decisionArtifact?.status === "signed";
  // Inputs ficam travados quando o artefato está assinado OU quando o usuário
  // não pode editar (CS). Botões de escrita são escondidos via `canEdit`.
  const matrixReadOnly = matrixSigned || !canEdit;
  const decisionReadOnly = decisionSigned || !canEdit;
  const published = !!cycle?.priorizacao_published_at;

  // Compute real priority for every hypothesis (live).
  const evaluated = useMemo(() => {
    return hypotheses
      .filter((h) => h.titulo.trim())
      .map((h) => ({
        id: h.id,
        hypothesis: h,
        result: evaluateHypothesis(toPriorityHypothesis(h)),
      }))
      .sort((a, b) => b.result.realPriority - a.result.realPriority);
  }, [hypotheses]);

  const recommendation = useMemo(() => {
    if (evaluated.length === 0) return null;
    try {
      return decidePilares(evaluated.map((e) => toPriorityHypothesis(e.hypothesis)));
    } catch {
      return null;
    }
  }, [evaluated]);

  if (!isStaff) return null;

  if (cycleLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  // Handlers

  async function saveMatrix(status: "draft" | "review" = "draft") {
    const saved = await upsert.mutateAsync({
      id: matrixArtifact?.id,
      cycle_id: cycle!.id,
      artifact_type: "matriz_priorizacao",
      content: { hypotheses } as Record<string, unknown>,
      status,
    });
    if (status === "review") await sign.mutateAsync(saved.id);
  }

  async function saveDecision(status: "draft" | "review" = "draft") {
    if (!decision.pilar_principal) return;
    const saved = await upsert.mutateAsync({
      id: decisionArtifact?.id,
      cycle_id: cycle!.id,
      artifact_type: "mapa_decisao",
      content: decision as unknown as Record<string, unknown>,
      status,
    });
    if (status === "review") {
      await sign.mutateAsync(saved.id);
      // Persist the pilar decisions directly on the cycle row.
      await setPilares.mutateAsync({
        cycleId: cycle!.id,
        pilar_principal: decision.pilar_principal!,
        pilar_secundario: decision.pilar_secundario,
      });
      // Upsert ownership artifact alongside.
      await upsert.mutateAsync({
        id: ownershipArtifact?.id,
        cycle_id: cycle!.id,
        artifact_type: "termo_ownership",
        content: { ownership: decision.ownership } as Record<string, unknown>,
        status: "signed",
      });
    }
  }


  return (
    <div className="space-y-6">

      {showHeader ? (
        // Ferramenta do consultor dentro da empresa — o link de volta é o da
        // barra da empresa, não do header.
        <CorePageHeader
          fase="priorizacao"
          title="Matriz e Mapa de Decisão"
          description="Aplique a Matriz de Priorização CORE e feche o Mapa de Decisão com owner definido por pilar."
          actions={
            isCS ? (
              <Chip tone="neutral">
                <Lock className="h-3 w-3" /> Modo somente-leitura (CS)
              </Chip>
            ) : undefined
          }
        />
      ) : null}

      {/* Publicar para o cliente */}
      {canEdit ? (
        <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card p-5">
          <div className="min-w-0 flex-1 space-y-2">
            <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
              <Users className="h-4 w-4 shrink-0 text-primary" /> Publicar
              para o cliente
              <CardAjuda id="publicar_priorizacao" />
              {published ? (
                <Chip tone="green">
                  Publicado{" "}
                  {cycle.priorizacao_published_at
                    ? `em ${new Date(cycle.priorizacao_published_at).toLocaleDateString("pt-BR")}`
                    : ""}
                </Chip>
              ) : (
                <Chip tone="neutral">Não publicado</Chip>
              )}
            </h2>
            <p className="text-xs text-muted-foreground">
              Ao publicar, o dono passa a ver no portal: ciclo de maturidade,
              Matriz de Decisão CORE e o Relatório do Mapa de Decisão. As
              ferramentas internas continuam visíveis só para a equipe.
            </p>
            <ul className="space-y-1 pt-1 text-xs text-muted-foreground">
              <ChecklistItem
                done={!!cycle.ciclo_maturidade}
                label="Ciclo de maturidade definido"
              />
              <ChecklistItem
                done={decisionSigned}
                label="Mapa de Decisão assinado"
              />
              <ChecklistItem
                done={!!reportArtifact}
                label="Relatório do Mapa de Decisão gerado"
              />
            </ul>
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
            disabled={setPublished.isPending || (!published && !decisionSigned)}
          >
            {setPublished.isPending ? (
              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            ) : null}
            {published ? "Despublicar" : "Publicar para o cliente"}
          </Button>
        </section>
      ) : null}

      {isStaff ? (
        <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card p-5">
          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Target className="h-4 w-4 shrink-0 text-primary" /> Ciclo de
              maturidade
              <CardAjuda id="ciclo_maturidade" />
            </h2>
            {cycle.ciclo_maturidade ? (
              <p className="text-sm font-medium text-primary">
                {CICLO_LABELS[cycle.ciclo_maturidade as CicloMaturidade]}
              </p>
            ) : (
              <p className="text-xs text-muted-foreground">
                Ainda em definição. Classifique o momento do negócio após a
                primeira reunião com o dono.
              </p>
            )}
          </div>
          {canEdit ? (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0"
              onClick={() => setCicloDialogOpen(true)}
            >
              {cycle.ciclo_maturidade ? "Ajustar" : "Definir ciclo"}
            </Button>
          ) : null}
        </section>
      ) : null}

      <SetCicloMaturidadeDialog
        open={cicloDialogOpen}
        onOpenChange={setCicloDialogOpen}
        cycleId={cycle.id}
        currentValue={cycle.ciclo_maturidade as CicloMaturidade | null}
        companyName={engagement?.company_name ?? undefined}
      />

      <MatrizDecisaoCard
        matriz={matrizPipeline ?? null}
        cycleId={cycle.id}
        canRecompute={canEdit}
      />

      {/* Sempre visível para o staff (antes só aparecia com a decisão
          assinada): o relatório virou a FONTE dos preenchimentos por IA —
          gerar primeiro, revisar os campos semeados, assinar depois. */}
      <ReportActions<MapaDecisaoReport>
        title="Relatório do Mapa de Decisão"
        editavel
        titleAjuda={<CardAjuda id="relatorio_mapa_decisao" />}
        description="Agente IA consolida a Matriz de Priorização + decisão do consultor em documento executivo com justificativa, riscos e compromissos. Gerar também preenche a Matriz e a Decisão para você revisar."
        functionName="generate-core-mapa-decisao"
        artifactType="mapa_decisao_report"
        cycleId={cycle.id}
        canGenerate={canEdit}
        filenameBase={`mapa-decisao-${(engagement?.company_name ?? "cliente").replace(/\s+/g, "-").toLowerCase()}`}
        renderPdf={(report) => (
          <MapaDecisaoPdf
            report={report}
            empresa={engagement?.company_name ?? "Empresa"}
          />
        )}
      />

      <Tabs
        value={tab}
        onValueChange={(v) => onTabChange(v as PriorizacaoEditorTab)}
      >
        <TabsList>
          <TabsTrigger value="matriz">
            Matriz de Priorização{" "}
            {matrixSigned ? (
              <CheckCircle2 className="h-3 w-3 ml-1 text-emerald-400" />
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="decisao">
            Mapa de Decisão{" "}
            {decisionSigned ? (
              <CheckCircle2 className="h-3 w-3 ml-1 text-emerald-400" />
            ) : null}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="matriz" className="pt-6 space-y-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  Hipóteses de gargalo
                  <CardAjuda id="hipoteses_gargalo" />
                </CardTitle>
                <CardDescription>
                  Cada hipótese recebe impacto (4–20) × viabilidade (3–9) =
                  prioridade real (12–{REAL_PRIORITY_MAX}).
                </CardDescription>
              </div>
              {!matrixReadOnly ? (
                <div className="flex items-center gap-2">
                  {reportArtifact ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        const report = unwrapReport(reportArtifact.content);
                        if (!report) return;
                        const rows = mapReportToHipoteses(report);
                        if (rows.length === 0) return;
                        // Os agregados de impacto/viabilidade da IA são
                        // distribuídos nos componentes (a soma bate com o
                        // ranking do relatório); a divisão fina é uniforme e
                        // fica para o consultor calibrar. Só o formulário —
                        // nada persiste até Finalizar Matriz.
                        setHypotheses(rows as unknown as HypothesisRow[]);
                      }}
                      title="Escreve uma hipótese por item do ranking do Relatório do Mapa de Decisão, com as notas distribuídas a partir dos scores da IA. Substitui as hipóteses do formulário; nada é salvo até finalizar."
                    >
                      <Sparkles className="h-4 w-4 mr-1" /> Preencher com IA
                    </Button>
                  ) : null}
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setHypotheses((hs) => [...hs, newHypothesis()])
                    }
                  >
                    <Plus className="h-4 w-4 mr-1" /> Adicionar hipótese
                  </Button>
                </div>
              ) : null}
            </CardHeader>
            <CardContent>
              {hypotheses.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  Comece adicionando hipóteses levantadas no diagnóstico.
                </p>
              ) : (
                <div className="space-y-4">
                  {hypotheses.map((h) => {
                    const impactScore = calculateImpactScore({
                      impactoReceita: h.impactoReceita,
                      impactoEntrega: h.impactoEntrega,
                      dependenciaDono: h.dependenciaDono,
                      efeitoDomino: h.efeitoDomino,
                    });
                    const viabilityScore = calculateViabilityScore({
                      clarezaProblema: h.clarezaProblema,
                      acessoDados: h.acessoDados,
                      capacidadeExecucao: h.capacidadeExecucao,
                    });
                    const realPriority = impactScore * viabilityScore;

                    return (
                      <Card key={h.id} className="border-muted">
                        <CardContent className="pt-6 space-y-3">
                          <div className="flex items-start justify-between gap-3 flex-wrap">
                            <div className="flex-1 min-w-[220px] space-y-2">
                              <div className="flex gap-2 items-center">
                                <Select
                                  disabled={matrixReadOnly}
                                  value={h.pilar}
                                  onValueChange={(v) =>
                                    setHypotheses((hs) =>
                                      hs.map((x) =>
                                        x.id === h.id
                                          ? { ...x, pilar: v as Pilar }
                                          : x,
                                      ),
                                    )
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
                                <Input
                                  disabled={matrixReadOnly}
                                  value={h.titulo}
                                  onChange={(e) =>
                                    setHypotheses((hs) =>
                                      hs.map((x) =>
                                        x.id === h.id
                                          ? { ...x, titulo: e.target.value }
                                          : x,
                                      ),
                                    )
                                  }
                                  placeholder="Título curto da hipótese"
                                  className="flex-1"
                                />
                              </div>
                              <Textarea
                                disabled={matrixReadOnly}
                                rows={2}
                                value={h.descricao}
                                onChange={(e) =>
                                  setHypotheses((hs) =>
                                    hs.map((x) =>
                                      x.id === h.id
                                        ? { ...x, descricao: e.target.value }
                                        : x,
                                    ),
                                  )
                                }
                                placeholder="Contexto: o que sustenta essa hipótese."
                              />
                            </div>
                            <div className="shrink-0 text-right space-y-1 min-w-[140px]">
                              <p className="text-xs text-muted-foreground">
                                Prioridade real
                              </p>
                              <p className="text-3xl font-semibold">
                                {realPriority}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                impacto {impactScore} × viab {viabilityScore}
                              </p>
                              {!matrixReadOnly ? (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    setHypotheses((hs) =>
                                      hs.filter((x) => x.id !== h.id),
                                    )
                                  }
                                >
                                  <Trash2 className="h-4 w-4 text-muted-foreground" />
                                </Button>
                              ) : null}
                            </div>
                          </div>

                          <div className="grid gap-4 md:grid-cols-2">
                            <CriteriaGroup
                              title="Impacto (cada 1-5)"
                              disabled={matrixReadOnly}
                              items={[
                                {
                                  label: "Receita",
                                  key: "impactoReceita",
                                  value: h.impactoReceita,
                                  max: 5,
                                },
                                {
                                  label: "Entrega",
                                  key: "impactoEntrega",
                                  value: h.impactoEntrega,
                                  max: 5,
                                },
                                {
                                  label: "Dependência do dono",
                                  key: "dependenciaDono",
                                  value: h.dependenciaDono,
                                  max: 5,
                                },
                                {
                                  label: "Efeito dominó",
                                  key: "efeitoDomino",
                                  value: h.efeitoDomino,
                                  max: 5,
                                },
                              ]}
                              onChange={(k, v) =>
                                setHypotheses((hs) =>
                                  hs.map((x) =>
                                    x.id === h.id ? { ...x, [k]: v } : x,
                                  ),
                                )
                              }
                            />
                            <CriteriaGroup
                              title="Viabilidade (cada 1-3)"
                              disabled={matrixReadOnly}
                              items={[
                                {
                                  label: "Clareza do problema",
                                  key: "clarezaProblema",
                                  value: h.clarezaProblema,
                                  max: 3,
                                },
                                {
                                  label: "Acesso a dados",
                                  key: "acessoDados",
                                  value: h.acessoDados,
                                  max: 3,
                                },
                                {
                                  label: "Capacidade de executar",
                                  key: "capacidadeExecucao",
                                  value: h.capacidadeExecucao,
                                  max: 3,
                                },
                              ]}
                              onChange={(k, v) =>
                                setHypotheses((hs) =>
                                  hs.map((x) =>
                                    x.id === h.id ? { ...x, [k]: v } : x,
                                  ),
                                )
                              }
                            />
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {recommendation ? (
            <Card className="border-primary/40 bg-primary/5">
              <CardHeader>
                <CardTitle className="text-base">Recomendação da Matriz</CardTitle>
                <CardDescription>
                  Threshold para pilar secundário:{" "}
                  {Math.round(SECONDARY_THRESHOLD_PCT * 100)}% da prioridade do
                  principal.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="p-4 rounded-md border bg-background">
                    <p className="text-xs text-muted-foreground mb-1">
                      Pilar principal
                    </p>
                    <p className="text-lg font-semibold">
                      {PILAR_LABELS[recommendation.primary.pilar]}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      "{recommendation.primary.titulo}" · prioridade{" "}
                      {recommendation.primary.realPriority}
                    </p>
                  </div>
                  <div className="p-4 rounded-md border bg-background">
                    <p className="text-xs text-muted-foreground mb-1">
                      Pilar secundário
                    </p>
                    {recommendation.secondary ? (
                      <>
                        <p className="text-lg font-semibold">
                          {PILAR_LABELS[recommendation.secondary.pilar]}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          "{recommendation.secondary.titulo}" · prioridade{" "}
                          {recommendation.secondary.realPriority}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-lg font-semibold text-muted-foreground">
                          —
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Nenhuma hipótese secundária ultrapassa{" "}
                          {Math.round(SECONDARY_THRESHOLD_PCT * 100)}% do
                          principal. Foco em pilar único.
                        </p>
                      </>
                    )}
                  </div>
                </div>
                {recommendation.descartados.length > 0 ? (
                  <div className="text-xs text-muted-foreground">
                    <strong>Descartados neste ciclo:</strong>{" "}
                    {recommendation.descartados
                      .map(
                        (d) =>
                          `${PILAR_LABELS[d.pilar]} (${d.realPriority})`,
                      )
                      .join(" · ")}
                  </div>
                ) : null}
                {!decisionArtifact && canEdit ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setDecision((d) => ({
                        ...d,
                        pilar_principal: recommendation.primary.pilar,
                        pilar_secundario:
                          recommendation.secondary?.pilar ?? null,
                      }))
                    }
                  >
                    Aplicar recomendação no Mapa de Decisão
                  </Button>
                ) : null}
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Ranking (tabela)</CardTitle>
            </CardHeader>
            <CardContent>
              {evaluated.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Adicione hipóteses com título para ver o ranking.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8">#</TableHead>
                      <TableHead>Hipótese</TableHead>
                      <TableHead>Pilar</TableHead>
                      <TableHead>Impacto</TableHead>
                      <TableHead>Viabilidade</TableHead>
                      <TableHead>Prioridade real</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {evaluated.map((e, i) => (
                      <TableRow key={e.id}>
                        <TableCell>{i + 1}</TableCell>
                        <TableCell className="font-medium">
                          {e.result.titulo}
                        </TableCell>
                        <TableCell>{PILAR_LABELS[e.result.pilar]}</TableCell>
                        <TableCell>{e.result.impactScore}</TableCell>
                        <TableCell>{e.result.viabilityScore}</TableCell>
                        <TableCell className="font-semibold">
                          {e.result.realPriority}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>

          {!matrixReadOnly ? (
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => saveMatrix("draft")}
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
                onClick={() => saveMatrix("review")}
                disabled={upsert.isPending || hypotheses.length === 0}
              >
                <Send className="h-4 w-4 mr-2" />
                Finalizar Matriz
              </Button>
            </div>
          ) : null}
        </TabsContent>

        <TabsContent value="decisao" className="pt-6 space-y-4">
          {decisionAiGeneratedAt ? (
            <Card className="border-primary/40 bg-primary/5">
              <CardContent className="flex items-start gap-2.5 py-4">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div className="space-y-1">
                  <p className="text-sm font-medium">
                    Rascunho escrito pela IA em{" "}
                    {new Date(decisionAiGeneratedAt).toLocaleString("pt-BR")}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Preenchido a partir do Relatório do Mapa de Decisão. Revise
                    a decisão, os riscos e os próximos passos antes de assinar —
                    ao salvar qualquer alteração você assume a autoria e a IA
                    deixa de sobrescrever.
                  </p>
                </div>
              </CardContent>
            </Card>
          ) : null}

          <Card>
            <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
              <div>
                <CardTitle className="text-base flex items-center gap-2">
                  Decisão estratégica
                  <CardAjuda id="decisao_estrategica" />
                </CardTitle>
                <CardDescription>
                  Escolha formal dos pilares, justificativa e designação de
                  owners internos.
                </CardDescription>
              </div>
              {!decisionReadOnly && reportArtifact ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const report = unwrapReport(reportArtifact.content);
                    if (!report) return;
                    const p = mapReportToDecisao(report);
                    // Só o formulário — nada persiste até salvar/assinar.
                    setDecision((d) => ({ ...d, ...p }));
                  }}
                  title="Refaz justificativa, riscos, próximos passos e pilares a partir do Relatório do Mapa de Decisão. Substitui o que está no formulário; nada é salvo até você salvar."
                >
                  <Sparkles className="h-4 w-4 mr-1" />
                  Preencher com IA
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Pilar principal</Label>
                  <Select
                    disabled={decisionReadOnly}
                    value={decision.pilar_principal ?? ""}
                    onValueChange={(v) =>
                      setDecision((d) => ({ ...d, pilar_principal: v as Pilar }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Escolha..." />
                    </SelectTrigger>
                    <SelectContent>
                      {PILARES.map((p) => (
                        <SelectItem key={p} value={p}>
                          {PILAR_LABELS[p]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Pilar secundário (opcional)</Label>
                  <Select
                    disabled={decisionReadOnly}
                    value={decision.pilar_secundario ?? "__none__"}
                    onValueChange={(v) =>
                      setDecision((d) => ({
                        ...d,
                        pilar_secundario: v === "__none__" ? null : (v as Pilar),
                      }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">
                        Nenhum — foco em pilar único
                      </SelectItem>
                      {PILARES.filter((p) => p !== decision.pilar_principal).map(
                        (p) => (
                          <SelectItem key={p} value={p}>
                            {PILAR_LABELS[p]}
                          </SelectItem>
                        ),
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-2">
                <Label>Justificativa</Label>
                <Textarea
                  disabled={decisionReadOnly}
                  rows={3}
                  value={decision.justificativa}
                  onChange={(e) =>
                    setDecision((d) => ({ ...d, justificativa: e.target.value }))
                  }
                  placeholder="Por que esses pilares? Qual a narrativa da escolha para o cliente?"
                />
              </div>

              <div className="space-y-2">
                <Label>Riscos desta escolha</Label>
                <Textarea
                  disabled={decisionReadOnly}
                  rows={3}
                  value={decision.riscos}
                  onChange={(e) =>
                    setDecision((d) => ({ ...d, riscos: e.target.value }))
                  }
                  placeholder="O que pode travar essa decisão na prática?"
                />
              </div>

              <div className="space-y-2">
                <Label>Próximos passos</Label>
                <Textarea
                  disabled={decisionReadOnly}
                  rows={3}
                  value={decision.proximos_passos}
                  onChange={(e) =>
                    setDecision((d) => ({
                      ...d,
                      proximos_passos: e.target.value,
                    }))
                  }
                  placeholder="O que precisa acontecer nos próximos 15 dias."
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                Ownership por pilar
                <CardAjuda id="ownership_por_pilar" />
              </CardTitle>
              <CardDescription>
                Quem responde por cada pilar na Execução Guiada — um líder
                interno ou o próprio dono. Não trava o avanço de fase.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {[decision.pilar_principal, decision.pilar_secundario]
                .filter((p): p is Pilar => !!p)
                .map((pilar) => {
                  const current = decision.ownership.find(
                    (o) => o.pilar === pilar,
                  );
                  const candidates = (participants ?? []).filter((p) => {
                    if (!p.active) return false;
                    const pilares = p.pilar_responsavel ?? [];
                    return pilares.length === 0 || pilares.includes(pilar);
                  });
                  // O dono como opção sintética: quando ainda não é
                  // participante deste pilar, escolher "__dono__" cria a
                  // participação dele na hora e designa o ownership.
                  const donoCandidate = ownerUserId
                    ? candidates.find((c) => c.user_id === ownerUserId)
                    : undefined;
                  const setOwnership = (v: string) =>
                    setDecision((d) => {
                      const existing = d.ownership.find(
                        (o) => o.pilar === pilar,
                      );
                      const ownership = existing
                        ? d.ownership.map((o) =>
                            o.pilar === pilar
                              ? { ...o, participant_id: v }
                              : o,
                          )
                        : [...d.ownership, { pilar, participant_id: v }];
                      return { ...d, ownership };
                    });
                  return (
                    <div
                      key={pilar}
                      className="flex items-center gap-3 p-3 border rounded-md"
                    >
                      <Badge variant="outline" className="gap-1">
                        <Target className="h-3 w-3" /> {PILAR_LABELS[pilar]}
                      </Badge>
                      <Select
                        disabled={decisionReadOnly || donoAssume.isPending}
                        value={current?.participant_id ?? ""}
                        onValueChange={(v) => {
                          if (v === "__dono__") {
                            if (!engagementId || !ownerUserId) return;
                            donoAssume.mutate(
                              { engagementId, ownerUserId, pilar },
                              {
                                onSuccess: ({ participantId }) =>
                                  setOwnership(participantId),
                              },
                            );
                            return;
                          }
                          setOwnership(v);
                        }}
                      >
                        <SelectTrigger className="flex-1">
                          <SelectValue placeholder="Designar owner..." />
                        </SelectTrigger>
                        <SelectContent>
                          {candidates.map((c) => (
                            <SelectItem key={c.id} value={c.id}>
                              {c.full_name ?? c.email}
                              {ownerUserId && c.user_id === ownerUserId
                                ? " (dono)"
                                : ""}
                            </SelectItem>
                          ))}
                          {!donoCandidate && ownerUserId ? (
                            <SelectItem value="__dono__">
                              👑 {ownerName ?? "Dono"} — dono assume o pilar
                            </SelectItem>
                          ) : null}
                          {candidates.length === 0 && !ownerUserId ? (
                            <div className="px-2 py-1.5 text-sm text-muted-foreground">
                              Nenhum líder disponível — convidar primeiro.
                            </div>
                          ) : null}
                        </SelectContent>
                      </Select>
                    </div>
                  );
                })}
              {!decision.pilar_principal ? (
                <p className="text-sm text-muted-foreground">
                  Escolha o pilar principal para designar owner.
                </p>
              ) : null}
            </CardContent>
          </Card>

          {!decisionReadOnly ? (
            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                onClick={() => saveDecision("draft")}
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
                onClick={() => saveDecision("review")}
                disabled={
                  upsert.isPending ||
                  sign.isPending ||
                  setPilares.isPending ||
                  !decision.pilar_principal ||
                  !matrixSigned
                }
              >
                <Send className="h-4 w-4 mr-2" />
                Assinar Mapa de Decisão
              </Button>
            </div>
          ) : null}

          {decisionSigned && canEdit && decisionArtifact ? (
            <div className="flex justify-end">
              <Button
                variant="outline"
                onClick={() => reopen.mutate(decisionArtifact.id)}
                disabled={reopen.isPending}
                title="Volta o Mapa de Decisão a rascunho para editar e reassinar. A fase do ciclo já avançada não regride."
              >
                {reopen.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Undo2 className="h-4 w-4 mr-2" />
                )}
                Reabrir para edição
              </Button>
            </div>
          ) : null}
        </TabsContent>
      </Tabs>

      <FasesToolsCard
        items={[
          {
            label: "Árvore de Problema",
            description:
              "Sintoma → Estrutura → Causa raiz por pilar. Aprofunda cada problema priorizado.",
            to: `${toolsBase}/arvore-problema`,
            icon: TreePine,
          },
        ]}
      />
    </div>
  );
}

// ── Publish checklist item ────────────────────────────────────────────

function ChecklistItem({ done, label }: { done: boolean; label: string }) {
  return (
    <li className="flex items-center gap-2">
      {done ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
      ) : (
        <Circle className="h-3.5 w-3.5 text-muted-foreground/50 shrink-0" />
      )}
      <span className={done ? "text-foreground" : ""}>{label}</span>
    </li>
  );
}

// ── Criteria group control ────────────────────────────────────────────

interface CriteriaItem<K extends string> {
  label: string;
  key: K;
  value: number;
  max: 3 | 5;
}

function CriteriaGroup<K extends string>({
  title,
  items,
  disabled,
  onChange,
}: {
  title: string;
  items: CriteriaItem<K>[];
  disabled?: boolean;
  onChange: (key: K, value: number) => void;
}) {
  return (
    <div className="space-y-2 p-3 rounded-md border">
      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
        {title}
      </p>
      <div className="space-y-1.5">
        {items.map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-2"
          >
            <span className="text-sm">{item.label}</span>
            <div className="flex gap-1">
              {Array.from({ length: item.max }).map((_, i) => {
                const n = i + 1;
                const active = item.value === n;
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(item.key, n)}
                    className={`w-7 h-7 rounded-md text-xs font-medium border transition-colors ${
                      active
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background hover:bg-accent"
                    } disabled:opacity-50 disabled:cursor-not-allowed`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
