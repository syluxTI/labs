import { useState } from "react";
import { useParams, Link, useSearchParams, useNavigate } from "react-router-dom";
import { openLeaderMeetWithRoteiro } from "@/lib/core/openLeaderMeet";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useActiveCycle, useToggleLideresSkipped, type Cycle } from "@/hooks/core/useCycles";
import { useEngagement, type EngagementWithRelations } from "@/hooks/core/useEngagements";
import { useArtifactByType } from "@/hooks/core/useArtifacts";
import DocumentosFriosPage from "@/pages/core/engagements/fase1/DocumentosFriosPage";
import {
  useLeaderContacts,
  useAddLeaderContact,
  useRemoveLeaderContact,
  useSendLeaderInvites,
  useConfirmImersaoDocs,
  type LeaderContact,
} from "@/hooks/core/useLeaderContacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { AgendarDevolutivaCard } from "@/components/core/diagnostico/AgendarDevolutivaCard";
import { LeaderAccessTermDialog } from "@/components/core/LeaderAccessTermDialog";
import {
  useCoreMeetings,
  useCancelCoreMeeting,
  useRetryCoreMeetingLink,
  type CoreMeeting,
} from "@/hooks/core/useCoreMeetings";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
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
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  PILAR_LABELS,
  LEADER_CARGOS,
  LEADER_CARGO_LABELS,
  SUBCRITERIOS_BY_PILAR,
  coerceCargos,
  type Pilar,
  type LeaderCargo,
  type SubcriterioPilar,
} from "@/lib/core-methodology";
import { supabase } from "@/integrations/supabase/client";
import {
  AlertCircle,
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Circle,
  Clock,
  FolderUp,
  Info,
  Loader2,
  Mail,
  MessagesSquare,
  Send,
  RefreshCw,
  Sparkles,
  Timer,
  Trash2,
  Users,
  UserPlus,
  Video,
  X,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";
import { cn } from "@/lib/utils";
import {
  isNotAvailableMarker,
  useOnboardingDocuments,
} from "@/hooks/core/useOnboardingDocuments";
import {
  ONBOARDING_DOCUMENT_SLOTS,
  ALL_SLOT_IDS,
  type OnboardingDocumentSlotId,
} from "@/data/core/onboarding-documents";
import {
  STAGE_META,
  STAGE_ORDER,
  buildLeaderGroups,
  getInviteState,
  type LeaderStage,
  type LeaderGroups,
} from "./imersaoModel";
import {
  useLeaderInviteStatus,
  useResendLeaderInvite,
  type LeaderInviteStatusRow,
} from "@/hooks/core/useLeaderInviteStatus";
import { useSubcriterioScores } from "@/hooks/core/useMatrizDecisao";
import { AgendarReuniaoDialog } from "@/components/core/console/AgendarReuniaoDialog";
import {
  useMatrizCoerencia,
  useMatrizValidacao,
  useGenerateImersaoAnalise,
  type CoerenciaRow,
  type ValidacaoRow,
  type ImersaoMatrizContent,
} from "@/hooks/core/useImersaoAnalise";

const PILAR_BADGE_CLASSES: Record<Pilar, string> = {
  gestao: "bg-secondary text-secondary-foreground ring-1 ring-border",
  pessoas: "bg-secondary text-secondary-foreground ring-1 ring-border",
  operacao: "bg-secondary text-secondary-foreground ring-1 ring-border",
  receita: "bg-secondary text-secondary-foreground ring-1 ring-border",
};

const PILAR_DOT_CLASSES: Record<Pilar, string> = {
  gestao: "bg-amber-400",
  pessoas: "bg-sky-400",
  operacao: "bg-violet-400",
  receita: "bg-emerald-400",
};

function getContactInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// The three "columns" of the Imersão. Driven by the `?view=` query param;
// when null, the natural state-machine step (`currentStep`) is shown.
type ImersaoView = "leaders" | "documents" | "interview";

/**
 * Imersão — ponto de entrada do ciclo CORE.
 *
 * Reúne todos os preparativos de Fase 1 num único hub:
 *   • Sua entrevista — sessão do dono com o time CS (1 reunião por ciclo).
 *   • Documentos do negócio — Documentos Frios (playbook 14.7).
 *   • Líderes do seu time — contatos stage-1 + kanban de progresso das
 *     entrevistas (convite → agendada → concluída → acesso liberado).
 *
 * Reuniões vivem em core.meetings e o link é criado pela edge function
 * `core-create-meeting` (Workspace OAuth + Google Meet).
 */
export default function ImersaoPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { data: engagement, isLoading: engLoading } = useEngagement(engagementId);
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);

  // The selected "column" — either driven by the sidebar sub-items or the
  // stepper chips. When set, it overrides the natural `currentStep` for
  // rendering. Lives in the URL so it survives reloads and is sharable.
  const [searchParams, setSearchParams] = useSearchParams();
  const rawView = searchParams.get("view");
  const selectedView: ImersaoView | null =
    rawView === "leaders" || rawView === "documents" || rawView === "interview"
      ? rawView
      : null;
  const setSelectedView = (v: ImersaoView | null) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === null) next.delete("view");
        else next.set("view", v);
        return next;
      },
      { replace: false },
    );
  };

  if (engLoading || cycleLoading) return <Skeleton className="h-96 w-full" />;
  if (!engagement || !cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  return (
    <div className="space-y-6">
      {/*
        Esta rota É a tela do cliente sobre a fase: o fluxo dele, com o avanço
        preso aos requisitos que ele precisa cumprir. Quem abre aqui age COMO
        cliente — inclusive o staff, que pode subir documento no lugar do dono.

        Exceção: a aba Documentos. Aprovar/reprovar o que o cliente enviou é
        operação de consultor, mas é aqui que ele está quando os arquivos
        chegam — então os controles de revisão aparecem também nesta rota,
        sempre gateados por `isStaff` (o cliente nunca os vê). A mesma
        validação continua disponível no console de Empresas (`ImersaoPanel`).

        `asClientView` segue valendo para o resto da fase (agendamento manual,
        geração de análise): mantém as mutações do cliente (upload, "não
        possui", concluir etapa) e tira do caminho o que é só chapéu de
        consultor fora dos documentos.
      */}
      <ImersaoBody
        engagement={engagement}
        cycle={cycle} 
        selectedView={selectedView}
        onSelectView={setSelectedView}
        asClientView
      />
    </div>
  );
}

/**
 * Corpo reutilizável da Imersão: header + prazo + stepper + conteúdo da etapa.
 * Renderizado tanto pela rota do cliente (`ImersaoPage`) quanto pelo painel do
 * consultor no console de Empresas (`ImersaoPanel`) — mesma interface, sem
 * código duplicado, garantindo que as telas fiquem idênticas.
 *
 * Quem faz o quê:
 *   • console (`ImersaoPanel`) — sem flag: é onde o consultor OPERA. Aprova e
 *     pontua documento, agenda entrevista, gerencia líderes.
 *   • rota do cliente (`ImersaoPage`) — passa `asClientView`: é a tela do
 *     cliente sobre a fase, onde o avanço depende dos requisitos que ele
 *     cumpre. Quem entra ali age como cliente; staff inclusive pode subir
 *     documento pelo dono. A revisão dos documentos (aprovar/reprovar +
 *     nota) aparece nas duas entradas, sempre só para staff.
 *
 * As duas flags são independentes de propósito:
 *   • `readOnly` suprime TODAS as mutações (`canMutate = canManage &&
 *     !readOnly`) sem esconder conteúdo — NÃO usar `canManage=false`, que
 *     esconde conteúdo atrás dos EmptyHints. Também desliga a revisão de
 *     staff (`staffReview = isStaff && !readOnly`).
 *   • `asClientView` mantém as mutações do cliente e tira o que é operação de
 *     consultor FORA dos documentos (agendamento manual, gerar análise).
 *
 * `showHeader` some com o título quando o container já tem um.
 */
export function ImersaoBody({
  engagement,
  cycle,
  selectedView,
  onSelectView,
  readOnly = false,
  showHeader = true,
  asClientView = false,
}: {
  engagement: EngagementWithRelations;
  cycle: Cycle;
  selectedView: ImersaoView | null;
  onSelectView: (v: ImersaoView | null) => void;
  readOnly?: boolean;
  showHeader?: boolean;
  /** Tela do cliente: mantém as mutações dele, tira a revisão de staff. */
  asClientView?: boolean;
}) {
  const { isStaff, isOwner } = useCoreRole();
  const { data: termoArtifact } = useArtifactByType(cycle.id, "termo_alinhamento");
  const { data: leaderContacts } = useLeaderContacts(engagement.id);
  const { data: meetings, isLoading: meetingsLoading } = useCoreMeetings(cycle.id);
  const { data: onboardingDocs } = useOnboardingDocuments(engagement.id);

  const donoMeetings = (meetings ?? []).filter((m) => m.kind === "entrevista_dono");
  const liderMeetings = (meetings ?? []).filter((m) => m.kind === "entrevista_lider");
  const activeContacts = (leaderContacts ?? []).filter((c) => !c.removed_at);

  const donoDone = donoMeetings.some((m) => m.extraction_status === "ready");
  const donoScheduled = donoMeetings.some((m) => m.status !== "cancelled");

  // Qualquer linha resolve o slot — arquivo (mesmo reprovado, que é avaliado
  // e não pede reenvio) ou o marker "não possui".
  const filledRequiredSlots = new Set<OnboardingDocumentSlotId>();
  for (const doc of onboardingDocs ?? []) {
    if (ALL_SLOT_IDS.includes(doc.slot as OnboardingDocumentSlotId)) {
      filledRequiredSlots.add(doc.slot as OnboardingDocumentSlotId);
    }
  }
  const requiredFilledCount = filledRequiredSlots.size;
  const requiredDocsTotal = ALL_SLOT_IDS.length;
  // Markers "não possui" (BRL-314) contam para os obrigatórios acima, mas
  // não são arquivos — fora do texto "N documentos enviados".
  const documentsCount = (onboardingDocs ?? []).filter(
    (doc) => !isNotAvailableMarker(doc),
  ).length;

  // Forced-flow state machine. The wizard renders exactly one step at a
  // time and advances only after the owner confirms each gate.
  const lideresSkipped =
    ((cycle as typeof cycle & { lideres_skipped?: boolean }).lideres_skipped) === true;
  const leadersInvited =
    activeContacts.some((c) => c.invited_at !== null) || lideresSkipped;
  const docsConfirmed = cycle.imersao_docs_confirmed_at !== null;
  const allRequiredDocsUploaded = requiredFilledCount >= requiredDocsTotal;
  const currentStep: "interview" | "leaders" | "documents" = !donoScheduled
    ? "interview"
    : !leadersInvited
      ? "leaders"
      : "documents";
  const imersaoDone = false;

  const grouped = buildLeaderGroups(activeContacts, liderMeetings);

  // Imersão finalizada: o ciclo já avançou de fase (o consultor validou o
  // último documento → `advance_fase_if_complete` moveu `current_fase` para
  // 'diagnostico'). A partir daí a landing da página vira a análise
  // consolidada (Índice CORE + matrizes) — mas os 3 sub-itens (entrevista,
  // líderes, documentos) CONTINUAM acessíveis pelo stepper e pelos links da
  // sidebar (?view=...): cliente revê o que enviou, consultor consulta a
  // informação. Vale para as duas superfícies, que renderizam este corpo.
  const imersaoFinished =
    !!cycle.current_fase && cycle.current_fase !== "imersao";
  if (imersaoFinished && selectedView === null) {
    // O cabeçalho da página abre a tela; a trilha das etapas vem logo abaixo
    // dele (dentro de `ImersaoConcluida`), como no wizard.
    return (
      <ImersaoConcluida
        cycle={cycle}
        showHeader={showHeader}
        asClientView={asClientView}
        stepper={
          <ImersaoProgress
            currentStep={currentStep}
            leadersInvited={leadersInvited}
            docsConfirmed={docsConfirmed}
            donoScheduled={donoScheduled}
            donoDone={donoDone}
            requiredDocsFilled={requiredFilledCount}
            requiredDocsTotal={requiredDocsTotal}
            selectedView={selectedView}
            onSelectView={onSelectView}
            finished
          />
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        {/* Com a fase concluída este caminho só renderiza revisita de
            sub-item — o texto do wizard e o prazo não fazem mais sentido. */}
        {showHeader && !imersaoFinished ? (
          <CorePageHeader
            fase="imersao"
            title="Ponto de entrada do ciclo"
            description="Três etapas em sequência: agende sua entrevista com o time CS, cadastre os líderes do seu time e, por fim, envie os documentos do negócio. Cada etapa só libera a próxima depois que você confirma."
          />
        ) : null}

        {!imersaoFinished ? (
          <ImersaoDeadline
            startedAt={termoArtifact?.signed_at ?? null}
            allDone={donoDone}
          />
        ) : null}

        <ImersaoProgress
          currentStep={currentStep}
          leadersInvited={leadersInvited}
          docsConfirmed={docsConfirmed}
          donoScheduled={donoScheduled}
          donoDone={donoDone}
          requiredDocsFilled={requiredFilledCount}
          requiredDocsTotal={requiredDocsTotal}
          selectedView={selectedView}
          onSelectView={onSelectView}
          finished={imersaoFinished}
        />
      </header>

      {meetingsLoading ? (
        <Skeleton className="h-72 w-full" />
      ) : (
        <ImersaoStepContent
          view={selectedView ?? currentStep}
          // Fase concluída: todo sub-item aberto é revisita — ganha o painel
          // com "Voltar à análise" mesmo quando coincide com o currentStep
          // residual (que resolve "documents" após o fim).
          isOverride={
            selectedView !== null &&
            (imersaoFinished || selectedView !== currentStep)
          }
          finished={imersaoFinished}
          onClearOverride={() => onSelectView(null)}
          engagementId={engagement.id}
          cycleId={cycle.id}
          lideresSkipped={lideresSkipped}
          activeContacts={activeContacts}
          leadersInvited={leadersInvited}
          docsConfirmed={docsConfirmed}
          filledRequiredSlots={filledRequiredSlots}
          requiredFilledCount={requiredFilledCount}
          requiredDocsTotal={requiredDocsTotal}
          allRequiredDocsUploaded={allRequiredDocsUploaded}
          documentsCount={documentsCount}
          imersaoDone={imersaoDone}
          donoMeetings={donoMeetings}
          grouped={grouped}
          isOwner={isOwner}
          isStaff={isStaff}
          canManage={isStaff || isOwner}
          ownerLabel={engagement.owner_name ?? engagement.owner_email ?? "o dono"}
          ownerUserId={(engagement as { owner_user_id?: string | null }).owner_user_id ?? null}
          companyName={engagement.company_name ?? null}
          activeContactsFull={activeContacts}
          asClientView={asClientView}
          readOnly={readOnly}
        />
      )}
    </div>
  );
}

// ─────────────────────── Imersão concluída — análise ───────────────────────

const IMERSAO_PILARES: { key: SubcriterioPilar; label: string }[] = [
  { key: "receita", label: "Receita" },
  { key: "operacao", label: "Operação" },
  { key: "pessoas", label: "Pessoas" },
  { key: "gestao", label: "Gestão" },
  { key: "financeiro", label: "Financeiro" },
];

type CoverageState = "done" | "partial" | "none";
interface CoverageRow {
  label: string;
  state: CoverageState;
  n: number;
  total: number;
}

/** Cobertura por pilar de um tipo de respondente (dono/líder): quantos
 * subcritérios já foram pontuados vs. o total. Alimenta os checklists. */
function coverageByPilar(
  scores: { pilar: string; subcriterio: string; respondent_kind: string }[],
  kind: "dono" | "leader",
): CoverageRow[] {
  return IMERSAO_PILARES.map(({ key, label }) => {
    const total = SUBCRITERIOS_BY_PILAR[key].length;
    const scored = new Set(
      scores
        .filter((s) => s.pilar === key && s.respondent_kind === kind)
        .map((s) => s.subcriterio),
    );
    const n = scored.size;
    const state: CoverageState =
      n === 0 ? "none" : n >= total ? "done" : "partial";
    return { label, state, n, total };
  });
}

function ChecklistCard({ title, rows }: { title: string; rows: CoverageRow[] }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-1.5">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center gap-2 text-xs">
            <span
              className={cn(
                "h-4 w-4 rounded flex items-center justify-center text-[10px] shrink-0 font-bold",
                r.state === "done"
                  ? "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30"
                  : r.state === "partial"
                    ? "bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30"
                    : "bg-muted text-muted-foreground ring-1 ring-border",
              )}
            >
              {r.state === "done" ? "✓" : r.state === "partial" ? "!" : ""}
            </span>
            <span className="text-foreground/90">{r.label}</span>
            <span className="ml-auto tabular-nums text-[11px] text-muted-foreground">
              {r.state === "none"
                ? "pendente"
                : r.state === "partial"
                  ? `parcial · ${r.n}/${r.total}`
                  : "concluído"}
            </span>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function CoerenciaBadge({ v }: { v: CoerenciaRow["coerencia"] }) {
  const map: Record<CoerenciaRow["coerencia"], { label: string; cls: string }> =
    {
      coerente: {
        label: "✓ Coerente",
        cls: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30",
      },
      parcial: {
        label: "⚠ Parcial",
        cls: "bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30",
      },
      divergente: {
        label: "✗ Divergente",
        cls: "bg-destructive/15 text-destructive ring-1 ring-destructive/30",
      },
    };
  const m = map[v] ?? map.divergente;
  return (
    <span
      className={cn(
        "text-[11px] font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 whitespace-nowrap",
        m.cls,
      )}
    >
      {m.label}
    </span>
  );
}

function ClassificacaoBadge({ v }: { v: ValidacaoRow["classificacao"] }) {
  const map: Record<
    ValidacaoRow["classificacao"],
    { label: string; cls: string }
  > = {
    problema_real: {
      label: "Problema real",
      cls: "bg-destructive/15 text-destructive ring-1 ring-destructive/30",
    },
    risco_alto: {
      label: "Risco alto",
      cls: "bg-amber-500/15 text-amber-400 ring-1 ring-amber-500/30",
    },
    saudavel: {
      label: "Saudável",
      cls: "bg-emerald-500/15 text-emerald-400 ring-1 ring-emerald-500/30",
    },
  };
  const m = map[v] ?? map.problema_real;
  return (
    <span
      className={cn(
        "text-[10px] font-semibold uppercase tracking-wide rounded-full px-2 py-0.5 whitespace-nowrap",
        m.cls,
      )}
    >
      {m.label}
    </span>
  );
}

/**
 * Estado do filtro por área, compartilhado pelas duas matrizes. Não existe
 * opção "Todas": a primeira área das linhas é a seleção inicial, e enquanto o
 * consultor não escolhe outra o filtro acompanha os dados que chegarem.
 */
function useAreaFilter<T extends { area: string }>(rows: T[]) {
  const [areaEscolhida, setAreaEscolhida] = useState<string | null>(null);
  const areas = Array.from(new Set(rows.map((r) => r.area)));
  const areaAtiva =
    areaEscolhida && areas.includes(areaEscolhida)
      ? areaEscolhida
      : (areas[0] ?? null);
  const rowsFiltradas = areaAtiva
    ? rows.filter((r) => r.area === areaAtiva)
    : rows;
  return { areas, areaAtiva, setAreaAtiva: setAreaEscolhida, rowsFiltradas };
}

/** Pílulas de área — uma área sempre ativa (a primeira, por padrão). */
function AreaFilterPills({
  areas,
  areaAtiva,
  onSelect,
}: {
  areas: string[];
  areaAtiva: string | null;
  onSelect: (area: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 mb-4">
      {areas.map((area) => (
        <button
          key={area}
          type="button"
          onClick={() => onSelect(area)}
          className={cn(
            "rounded-full px-6 py-2.5 text-sm font-semibold border transition-all duration-200 whitespace-nowrap",
            area === areaAtiva
              ? "bg-primary border-primary text-primary-foreground"
              : "bg-transparent border-border text-muted-foreground hover:bg-muted/50 hover:text-foreground",
          )}
        >
          {area}
        </button>
      ))}
    </div>
  );
}

function MatrizCoerenciaCard({ rows }: { rows: CoerenciaRow[] }) {
  const { areas, areaAtiva, setAreaAtiva, rowsFiltradas } = useAreaFilter(rows);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Matriz de Coerência</CardTitle>
        <CardDescription>
          Contexto: O que o dono diz vs. o que os dados mostram.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AreaFilterPills
          areas={areas}
          areaAtiva={areaAtiva}
          onSelect={setAreaAtiva}
        />
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-xs border-collapse min-w-[640px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
                <th className="py-2 pr-3 font-medium">Dono disse</th>
                <th className="py-2 pr-3 font-medium">Dados mostram</th>
                <th className="py-2 pr-3 font-medium">Risco identificado</th>
                <th className="py-2 font-medium">Coerência</th>
              </tr>
            </thead>
            <tbody>
              {rowsFiltradas.map((r, i) => (
                <tr key={i} className="border-b border-border/60 align-top">
                  <td className="py-2.5 pr-3 text-muted-foreground italic">
                    “{r.dono_disse}”
                  </td>
                  <td className="py-2.5 pr-3 text-muted-foreground">
                    {r.dados_mostram}
                  </td>
                  <td className="py-2.5 pr-3 text-muted-foreground">
                    {r.risco}
                  </td>
                  <td className="py-2.5">
                    <CoerenciaBadge v={r.coerencia} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function MatrizValidacaoCard({ rows }: { rows: ValidacaoRow[] }) {
  const { areas, areaAtiva, setAreaAtiva, rowsFiltradas } = useAreaFilter(rows);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Matriz de Validação</CardTitle>
        <CardDescription>
          Contexto: Dono vs. líder vs. dados — realidade consolidada.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <AreaFilterPills
          areas={areas}
          areaAtiva={areaAtiva}
          onSelect={setAreaAtiva}
        />
        <div className="overflow-x-auto -mx-2 px-2">
          <table className="w-full text-xs border-collapse min-w-[720px]">
            <thead>
              <tr className="text-left text-[10px] uppercase tracking-wider text-muted-foreground border-b border-border">
                <th className="py-2 pr-3 font-medium">Dono</th>
                <th className="py-2 pr-3 font-medium">Líder</th>
                <th className="py-2 pr-3 font-medium">Dados</th>
                <th className="py-2 pr-3 font-medium">Realidade consolidada</th>
                <th className="py-2 font-medium">Classificação</th>
              </tr>
            </thead>
            <tbody>
              {rowsFiltradas.map((r, i) => (
                <tr key={i} className="border-b border-border/60 align-top">
                  <td className="py-2.5 pr-3 text-muted-foreground italic">
                    “{r.dono}”
                  </td>
                  <td className="py-2.5 pr-3 text-muted-foreground italic">
                    “{r.lider}”
                  </td>
                  <td className="py-2.5 pr-3 text-muted-foreground">{r.dados}</td>
                  <td className="py-2.5 pr-3 text-foreground/90">{r.realidade}</td>
                  <td className="py-2.5">
                    <ClassificacaoBadge v={r.classificacao} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Estado final da Imersão. Assim que o consultor valida o último documento,
 * `advance_fase_if_complete` avança o ciclo e a Imersão deixa de mostrar o
 * wizard: passa a exibir a ANÁLISE consolidada do cliente — os checklists de
 * cobertura + as Matrizes de Coerência e Validação geradas por IA
 * (`core-analyze-imersao`, artifacts `matriz_coerencia`/`matriz_validacao`).
 *
 * O consultor (staff) dispara/regenera a análise pelo console; o cliente vê o
 * resultado. Na tela do cliente (`asClientView`) o botão de gerar não aparece
 * nem pra staff — disparar a análise é operação de consultor.
 */
function ImersaoConcluida({
  cycle,
  showHeader,
  asClientView = false,
  stepper,
}: {
  cycle: Cycle;
  showHeader: boolean;
  asClientView?: boolean;
  /** Trilha das etapas (entrevista, líderes, documentos) — logo após o cabeçalho. */
  stepper?: React.ReactNode;
}) {
  const { isStaff: isStaffRole } = useCoreRole();
  const isStaff = isStaffRole && !asClientView;
  const { data: coerenciaArt, isLoading: coeLoading } = useMatrizCoerencia(
    cycle.id,
  );
  const { data: validacaoArt, isLoading: valLoading } = useMatrizValidacao(
    cycle.id,
  );
  const { data: scores = [] } = useSubcriterioScores(cycle.id);
  const generate = useGenerateImersaoAnalise();

  const coeContent = coerenciaArt?.content as
    | ImersaoMatrizContent<CoerenciaRow>
    | undefined;
  const valContent = validacaoArt?.content as
    | ImersaoMatrizContent<ValidacaoRow>
    | undefined;
  const coerencia = coeContent?.rows ?? [];
  const validacao = valContent?.rows ?? [];
  const hasAnalysis = coerencia.length > 0 || validacao.length > 0;
  const generatedAt = coeContent?.generated_at ?? valContent?.generated_at;
  const loadingAnalysis = coeLoading || valLoading;

  const donoRows = coverageByPilar(scores, "dono");
  const leaderRows = coverageByPilar(scores, "leader");

  return (
    <div className="space-y-6">
      {(showHeader || isStaff) && (
        <div className="flex items-start justify-between gap-3 flex-wrap">
          {showHeader ? (
            <CorePageHeader
              eyebrow="Imersão concluída"
              eyebrowIcon={CheckCircle2}
              title="Análise do cliente"
              description="O cruzamento do que você disse, do que os líderes disseram e do que os dados mostram. É a base do Diagnóstico."
            />
          ) : (
            <div />
          )}
          {isStaff ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => generate.mutate(cycle.id)}
              disabled={generate.isPending}
            >
              {generate.isPending ? (
                <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4 mr-1.5" />
              )}
              {hasAnalysis ? "Regerar análise" : "Gerar análise"}
            </Button>
          ) : null}
        </div>
      )}

      {stepper}

      {/* O cliente cai aqui no instante em que a Imersão fecha — é o lugar
          natural pra convidar ao próximo passo. O card decide sozinho se
          mostra "escolher horário", o motivo do bloqueio ou a data marcada. */}
      {!isStaff && cycle.engagement_id ? (
        <AgendarDevolutivaCard engagementId={cycle.engagement_id} />
      ) : null}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <ChecklistCard title="Checklist de Maturidade — Dono" rows={donoRows} />
        <ChecklistCard title="Entrevista com Líderes" rows={leaderRows} />
      </div>

      {loadingAnalysis ? (
        <Skeleton className="h-64 w-full" />
      ) : hasAnalysis ? (
        <>
          {coerencia.length > 0 ? <MatrizCoerenciaCard rows={coerencia} /> : null}
          {validacao.length > 0 ? <MatrizValidacaoCard rows={validacao} /> : null}
          {generatedAt ? (
            <p className="text-[11px] text-muted-foreground">
              Análise gerada por IA em{" "}
              {format(new Date(generatedAt), "dd/MM/yyyy 'às' HH:mm", {
                locale: ptBR,
              })}
              .
            </p>
          ) : null}
        </>
      ) : (
        <CoreEmptyState
          icon={Sparkles}
          title="Análise ainda não gerada"
          action={
            isStaff ? (
              <Button
                size="sm"
                onClick={() => generate.mutate(cycle.id)}
                disabled={generate.isPending}
              >
                {generate.isPending ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4 mr-1.5" />
                )}
                Gerar análise com IA
              </Button>
            ) : undefined
          }
        >
          A análise cruzada da Imersão — Matriz de Coerência e Matriz de
          Validação — ainda não foi gerada.
          {isStaff ? null : (
            <span className="mt-1 block text-xs">
              Aguardando o consultor gerar a análise.
            </span>
          )}
        </CoreEmptyState>
      )}
    </div>
  );
}

/**
 * Switchboard between the three Imersão "columns". When `isOverride` is
 * true (sidebar sub-item or past stepper chip selected something other
 * than the natural `currentStep`), wraps the content in `PastStepPanel`
 * with a "Voltar à etapa atual" affordance.
 */
function ImersaoStepContent({
  view,
  ownerUserId,
  companyName,
  activeContactsFull,
  isOverride,
  finished = false,
  onClearOverride,
  engagementId,
  cycleId,
  lideresSkipped,
  activeContacts,
  leadersInvited,
  docsConfirmed,
  filledRequiredSlots,
  requiredFilledCount,
  requiredDocsTotal,
  allRequiredDocsUploaded,
  documentsCount,
  imersaoDone,
  donoMeetings,
  grouped,
  isOwner,
  isStaff,
  canManage,
  ownerLabel,
  readOnly,
  asClientView,
}: {
  view: "leaders" | "documents" | "interview";
  ownerUserId?: string | null;
  companyName?: string | null;
  activeContactsFull?: Array<{ id: string; full_name?: string | null; cargo?: string | null }>;
  isOverride: boolean;
  /** Fase já avançou: a revisita volta pra análise, não pra "etapa atual". */
  finished?: boolean;
  onClearOverride: () => void;
  engagementId: string;
  cycleId: string;
  lideresSkipped: boolean;
  activeContacts: LeaderContact[];
  leadersInvited: boolean;
  docsConfirmed: boolean;
  filledRequiredSlots: Set<OnboardingDocumentSlotId>;
  requiredFilledCount: number;
  requiredDocsTotal: number;
  allRequiredDocsUploaded: boolean;
  documentsCount: number;
  imersaoDone: boolean;
  donoMeetings: CoreMeeting[];
  grouped: Record<LeaderStage, Array<{ contact: LeaderContact; meetings: CoreMeeting[] }>>;
  isOwner: boolean;
  isStaff: boolean;
  canManage: boolean;
  ownerLabel: string;
  readOnly: boolean;
  asClientView: boolean;
}) {
  // Read-only (console do consultor) mantém o conteúdo visível mas desliga as
  // mutações: canMutate suprime dialogs/botões sem esconder cards.
  const canMutate = canManage && !readOnly;
  // A revisão de documento (aprovar/reprovar + nota) é operação de consultor e
  // é gateada por `isStaff` — o cliente nunca vê esses controles. Vale nas DUAS
  // entradas: no console de Empresas (`ImersaoPanel`) e também aqui, na aba
  // Documentos da rota da Imersão, que é onde o consultor está no momento em
  // que o cliente acaba de enviar os arquivos — sem ela ele teria que sair da
  // fase e reabrir o engagement no console só pra clicar em Aprovar.
  // `asClientView` deixou de desligar a revisão; `readOnly` (console em modo
  // leitura) segue suprimindo tudo.
  const staffReview = isStaff && !readOnly;

  // Agendamento manual do staff, na aba a que pertence: líder na aba de
  // líderes, dono na aba da entrevista. `ImersaoBody` é o MESMO componente da
  // tela do cliente — daí o gate por isStaff/asClientView, senão o dono veria
  // um botão para marcar a própria entrevista fora da grade.
  const agendarManual =
    isStaff && !asClientView && !readOnly && (view === "leaders" || view === "interview") ? (
      <div className="flex justify-end">
        <AgendarReuniaoDialog
          engagementId={engagementId}
          cycleId={cycleId}
          ownerUserId={ownerUserId}
          ownerName={ownerLabel}
          companyName={companyName}
          leaderContacts={activeContactsFull ?? []}
          apenas={view === "leaders" ? "lider" : "dono"}
        />
      </div>
    ) : null;

  const inner =
    view === "leaders" ? (
      lideresSkipped && activeContacts.length === 0 ? (
        // Cliente marcou "Não tenho líder" e ainda não cadastrou nenhum.
        // Mostra estado skipped + botão de reverter.
        <LideresSkippedCard
          cycleId={cycleId}
          canManage={canMutate}
        />
      ) : leadersInvited ? (
        <LeaderProgressInline
          grouped={grouped}
          engagementId={engagementId}
          canManage={canManage}
          isStaff={isStaff}
          imersaoDone={imersaoDone}
          readOnly={readOnly}
        />
      ) : (
        <LeadersStepCard
          engagementId={engagementId}
          activeContacts={activeContacts}
          canManage={canMutate}
          cycleId={cycleId}
        />
      )
    ) : view === "documents" ? (
      // When viewing docs explicitly outside the natural docs step, render
      // the upload page without the "Concluir esta etapa" gate — the dono
      // already confirmed (or hasn't reached this step yet); either way the
      // gate doesn't belong here.
      isOverride || docsConfirmed ? (
        <DocumentosFriosPage
          embedded
          viewOnly={readOnly}
          staffReview={staffReview}
          engagementId={engagementId}
        />
      ) : (
        <DocumentsStepCard
          engagementId={engagementId}
          filledRequiredSlots={filledRequiredSlots}
          requiredFilledCount={requiredFilledCount}
          requiredDocsTotal={requiredDocsTotal}
          allRequiredUploaded={allRequiredDocsUploaded}
          documentsCount={documentsCount}
          grouped={grouped}
          canManage={canMutate}
          readOnly={readOnly}
          staffReview={staffReview}
        />
      )
    ) : (
      <InterviewStepCard
        engagementId={engagementId}
        isOwner={isOwner}
        isStaff={isStaff}
        donoMeetings={donoMeetings}
        ownerLabel={ownerLabel}
        readOnly={readOnly}
      />
    );

  const comAcao = agendarManual ? (
    <div className="space-y-3">
      {agendarManual}
      {inner}
    </div>
  ) : (
    inner
  );

  if (!isOverride) return comAcao;

  const title =
    view === "leaders"
      ? "Líderes do seu time"
      : view === "documents"
        ? "Documentos do negócio"
        : "Sua entrevista";
  return (
    <PastStepPanel
      title={title}
      onBack={onClearOverride}
      backLabel={finished ? "Voltar à análise" : "Voltar à etapa atual"}
    >
      {comAcao}
    </PastStepPanel>
  );
}

/**
 * Passo 2 — Adicionar os líderes do seu time.
 *
 * Sub-states (computed at render time):
 *   - "adding": activeContacts may be empty or already populated, but no
 *     invite has been sent yet (`invited_at` is NULL on every contact).
 *     Show a flat list + the AddLeaderContactDialog + a primary
 *     "Confirmar líderes e enviar convites" button.
 *
 * Once invites are sent, `leadersInvited` flips true at the parent, so
 * the wizard moves to "documents" and this card unmounts.
 */
function LeadersStepCard({
  engagementId,
  activeContacts,
  canManage,
  cycleId,
}: {
  engagementId: string;
  activeContacts: LeaderContact[];
  canManage: boolean;
  cycleId: string;
}) {
  const toggleSkipped = useToggleLideresSkipped();
  return renderLeadersStepCard({
    engagementId,
    activeContacts,
    canManage,
    onSkip: canManage
      ? () =>
          toggleSkipped.mutate({ cycleId, skipped: true })
      : undefined,
    isSkipping: toggleSkipped.isPending,
  });
}

function renderLeadersStepCard({
  engagementId,
  activeContacts,
  canManage,
  onSkip,
  isSkipping,
}: {
  engagementId: string;
  activeContacts: LeaderContact[];
  canManage: boolean;
  onSkip?: () => void;
  isSkipping: boolean;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 shrink-0 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-base">
              <span className="text-xs font-normal text-muted-foreground mr-2">
                Etapa 2 de 3
              </span>
              Adicione os líderes do seu time
              {activeContacts.length > 0 ? (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  · {activeContacts.length} cadastrado
                  {activeContacts.length === 1 ? "" : "s"}
                </span>
              ) : null}
            </CardTitle>
            <CardDescription>
              Cada líder recebe automaticamente o convite por e-mail assim
              que você o adiciona. Cadastre um por vez — um por pilar.
            </CardDescription>
          </div>
        </div>
        {canManage && activeContacts.length > 0 ? (
          <AddLeaderContactDialog engagementId={engagementId} />
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        {activeContacts.length === 0 ? (
          canManage ? (
            <div className="rounded-lg border border-dashed bg-muted/30 p-6 text-center">
              <div className="mx-auto h-10 w-10 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center mb-3">
                <UserPlus className="h-5 w-5" />
              </div>
              <p className="text-sm font-medium">Nenhum líder cadastrado</p>
              <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                Adicione cada líder que será entrevistado. O convite é
                disparado por e-mail assim que você confirma o cadastro.
              </p>
              <div className="mt-4 inline-flex items-center gap-3 flex-wrap justify-center">
                <AddLeaderContactDialog engagementId={engagementId} />
                {onSkip ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={onSkip}
                    disabled={isSkipping}
                  >
                    Não tenho líder no momento
                  </Button>
                ) : null}
              </div>
              {onSkip ? (
                <p className="mt-3 text-[11px] text-muted-foreground max-w-md mx-auto">
                  Você pode pular essa etapa agora. Caso consiga um líder
                  depois, dá pra reverter e adicionar normalmente.
                </p>
              ) : null}
            </div>
          ) : (
            <EmptyHint message="Nenhum contato cadastrado." />
          )
        ) : (
          <AddedLeadersList
            contacts={activeContacts}
            engagementId={engagementId}
            canManage={canManage}
          />
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Card mostrado quando o cliente marcou "Não tenho líder" e ainda não
 * cadastrou ninguém. Confirma a escolha e dá o botão pra reverter
 * (volta o flag pra false; o card de cadastro volta a aparecer).
 */
function LideresSkippedCard({
  cycleId,
  canManage,
}: {
  cycleId: string;
  canManage: boolean;
}) {
  const toggleSkipped = useToggleLideresSkipped();
  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 shrink-0 rounded-md bg-emerald-500/20 text-emerald-500 flex items-center justify-center">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-base">
              <span className="text-xs font-normal text-muted-foreground mr-2">
                Etapa 2 de 3
              </span>
              Sem líder no momento
            </CardTitle>
            <CardDescription>
              Você marcou que não tem líder pra adicionar. A etapa está
              concluída e o ciclo avança normalmente.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Conseguiu um líder agora? Reverta a escolha pra voltar a
          adicionar contatos.
        </p>
        {canManage ? (
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              toggleSkipped.mutate({ cycleId, skipped: false })
            }
            disabled={toggleSkipped.isPending}
          >
            Voltar a adicionar líder
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

/**
 * Passo 3 — Envio e confirmação dos documentos do negócio.
 *
 * The page links out to `/documentos` for the actual upload UI; here we
 * render the slot checklist + the "Concluir esta etapa" button, which
 * appears only once every required slot is filled.
 *
 * Also surfaces the leader-interview kanban so the owner can keep tabs on
 * the parallel track that started in Passo 1.
 */
function DocumentsStepCard({
  engagementId,
  requiredFilledCount,
  requiredDocsTotal,
  allRequiredUploaded,
  canManage,
  readOnly = false,
  staffReview = false,
}: {
  engagementId: string;
  filledRequiredSlots: Set<OnboardingDocumentSlotId>;
  requiredFilledCount: number;
  requiredDocsTotal: number;
  allRequiredUploaded: boolean;
  documentsCount: number;
  grouped: Record<LeaderStage, Array<{ contact: LeaderContact; meetings: CoreMeeting[] }>>;
  canManage: boolean;
  readOnly?: boolean;
  staffReview?: boolean;
}) {
  const confirm = useConfirmImersaoDocs();
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 shrink-0 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
              <FolderUp className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base">
                <span className="text-xs font-normal text-muted-foreground mr-2">
                  Etapa 3 de 3
                </span>
                Documentos do negócio
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  · {requiredFilledCount}/{requiredDocsTotal} documentos
                </span>
              </CardTitle>
              <CardDescription>
                Envie faturamento, DRE, organograma, processos e indicadores —
                o time CS chega na entrevista do dono com esses dados na mesa.
                Esta é a última etapa: ao concluir, a Imersão é fechada.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <DocumentosFriosPage
            embedded
            viewOnly={readOnly}
            staffReview={staffReview}
            engagementId={engagementId}
          />

          {allRequiredUploaded ? (
            <div className="rounded-md border bg-muted/30 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-muted-foreground max-w-md">
                Todos os documentos estão resolvidos. Confirme
                para avançar para a geração do diagnóstico.
              </div>
              <Button
                size="sm"
                disabled={confirm.isPending || !canManage}
                onClick={() =>
                  confirm.mutate({ engagement_id: engagementId })
                }
              >
                {confirm.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1.5" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 mr-1.5" />
                )}
                Concluir esta etapa
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Leader-interview kanban is hidden here on purpose — it lives on the
          "Cadastrar líderes" step (Passo 2) and the sidebar sub-item. */}
    </div>
  );
}

/**
 * Passo 1 — Agendar a entrevista do dono.
 *
 * The opening step of the wizard. The kanban remains
 * visible below so the owner keeps tabs on the leader-interview track.
 */
export function InterviewStepCard({
  engagementId,
  isOwner,
  isStaff,
  donoMeetings,
  ownerLabel,
  readOnly = false,
}: {
  engagementId: string;
  isOwner: boolean;
  isStaff: boolean;
  donoMeetings: CoreMeeting[];
  ownerLabel: string;
  readOnly?: boolean;
}) {
  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 shrink-0 rounded-md bg-primary text-primary-foreground flex items-center justify-center">
              <MessagesSquare className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-base">
                <span className="text-xs font-normal text-muted-foreground mr-2">
                  Etapa 1 de 3
                </span>
                Sua entrevista
              </CardTitle>
              <CardDescription>
                Comece agendando a sessão com {ownerLabel} e o time CS.
                Depois de marcar o horário, as próximas etapas — líderes e
                documentos — são liberadas.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {donoMeetings.length === 0 ? (
            (isOwner || isStaff) && !readOnly ? (
              <div className="rounded-lg border border-dashed bg-muted/30 p-6 text-center">
                <div className="mx-auto h-10 w-10 rounded-full bg-primary text-primary-foreground flex items-center justify-center mb-3">
                  <CalendarClock className="h-5 w-5" />
                </div>
                <p className="text-sm font-medium">Escolha um horário</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-md mx-auto">
                  Selecione o dia e horário que melhor encaixa na sua agenda
                  para conversar com o time CS.
                </p>
                <Button size="sm" asChild className="mt-4">
                  <Link to={`/core/engagements/${engagementId}/agendar-entrevista`}>
                    <CalendarClock className="h-4 w-4 mr-1.5" /> Abrir calendário
                  </Link>
                </Button>
              </div>
            ) : (
              <EmptyHint message="Nenhuma entrevista agendada ainda." />
            )
          ) : (
            <ul className="space-y-2">
              {donoMeetings.map((m) => (
                <MeetingRow
                  key={m.id}
                  meeting={m}
                  canManage={isStaff || isOwner}
                  isStaff={isStaff}
                  engagementId={engagementId}
                  readOnly={readOnly}
                />
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Kanban of leader interview progress — reused in Passo 2 + Passo 3 so the
 * owner can keep tabs on the parallel track that started when invites were
 * sent in Passo 1.
 */
export function LeaderProgressInline({
  grouped,
  engagementId,
  canManage,
  isStaff,
  imersaoDone,
  readOnly = false,
}: {
  grouped: LeaderGroups;
  engagementId: string;
  canManage: boolean;
  // Reagendar é exclusivo da equipe interna — o dono não remarca no CORE.
  isStaff: boolean;
  imersaoDone: boolean;
  readOnly?: boolean;
}) {
  // Antes do early-return: hook não pode ficar atrás de condicional.
  const inviteStatus = useLeaderInviteStatus(engagementId);
  const totalLeaders =
    grouped.awaiting_booking.length +
    grouped.scheduled.length +
    grouped.interviewed.length;
  if (totalLeaders === 0) return null;

  const canEdit = canManage && !imersaoDone && !readOnly;

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4 text-muted-foreground" />
            Entrevistas dos líderes em andamento
          </CardTitle>
          <CardDescription>
            {canEdit
              ? "Você pode adicionar ou remover líderes enquanto a Imersão estiver em andamento. O convite é enviado automaticamente ao cadastrar."
              : "Convites enviados. Cada líder escolhe o próprio horário com o time CS."}
          </CardDescription>
        </div>
        {canEdit ? (
          <div className="flex items-center gap-2 shrink-0">
            <AddLeaderContactDialog engagementId={engagementId} />
          </div>
        ) : null}
      </CardHeader>
      <CardContent>
        <LeaderInterviewKanban
          grouped={grouped}
          engagementId={engagementId}
          canManage={canManage}
          isStaff={isStaff}
          imersaoDone={imersaoDone}
          readOnly={readOnly}
          inviteStatusByContact={inviteStatus.data}
          inviteStatusFailed={inviteStatus.isError}
        />
      </CardContent>
    </Card>
  );
}

/**
 * Flat list of added contacts before invites are sent (Passo 1 "Adding"
 * sub-state). Mirrors `ImersaoLeaderCard` styling without the kanban
 * columns.
 */
function AddedLeadersList({
  contacts,
  engagementId,
  canManage,
}: {
  contacts: LeaderContact[];
  engagementId: string;
  canManage: boolean;
}) {
  const remove = useRemoveLeaderContact();
  return (
    <ul className="space-y-2">
      {contacts.map((contact) => {
        const pilarKeys = coerceCargos(contact.cargo).filter(
          (c): c is Pilar => c in PILAR_LABELS,
        );
        const initials = getContactInitials(contact.full_name);
        return (
          <li
            key={contact.id}
            className="flex items-center gap-3 rounded-md border bg-card px-3 py-2.5"
          >
            <div className="h-8 w-8 shrink-0 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center text-[11px] font-semibold">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-semibold truncate">
                  {contact.full_name}
                </p>
                {pilarKeys.map((pilarKey) => (
                  <span
                    key={pilarKey}
                    className={cn(
                      "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium",
                      PILAR_BADGE_CLASSES[pilarKey],
                    )}
                  >
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        PILAR_DOT_CLASSES[pilarKey],
                      )}
                    />
                    {PILAR_LABELS[pilarKey]}
                  </span>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground truncate flex items-center gap-1">
                <Mail className="h-3 w-3" /> {contact.email}
              </p>
            </div>
            {canManage ? (
              <Button
                size="icon"
                variant="ghost"
                className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive"
                aria-label="Remover líder"
                title="Remover líder"
                disabled={remove.isPending}
                onClick={() =>
                  remove.mutate({
                    contactId: contact.id,
                    engagementId,
                  })
                }
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Countdown banner above the stepper. Imersão has a 5-day SLA starting from
 * cycle.started_at — surfaces remaining/overdue days, a progress bar, and a
 * tonal switch (success → warning → destructive) so the urgency is visible
 * without reading any copy.
 */
const IMERSAO_SLA_DAYS = 5;

function ImersaoDeadline({
  startedAt,
  allDone,
}: {
  startedAt: string | null;
  allDone: boolean;
}) {
  if (!startedAt) return null;

  const start = new Date(startedAt);
  const deadline = new Date(start.getTime() + IMERSAO_SLA_DAYS * 86_400_000);
  const now = new Date();

  const totalMs = deadline.getTime() - start.getTime();
  const elapsedMs = now.getTime() - start.getTime();
  const remainingMs = deadline.getTime() - now.getTime();
  const remainingDays = Math.ceil(remainingMs / 86_400_000);
  const elapsedPct = Math.min(100, Math.max(0, (elapsedMs / totalMs) * 100));

  const deadlineLabel = format(deadline, "dd 'de' MMM", { locale: ptBR });

  let tone: "done" | "ok" | "warn" | "danger";
  if (allDone) tone = "done";
  else if (remainingMs < 0) tone = "danger";
  else if (remainingDays <= 1) tone = "danger";
  else if (remainingDays <= 2) tone = "warn";
  else tone = "ok";

  const palette: Record<typeof tone, { ring: string; bar: string; chip: string; icon: string; iconBg: string; }> = {
    done: {
      ring: "border-emerald-500/40 bg-emerald-500/5",
      bar: "bg-emerald-500",
      chip: "bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30",
      icon: "text-emerald-400",
      iconBg: "bg-emerald-500/10",
    },
    ok: {
      ring: "border-primary/30 bg-primary/5",
      bar: "bg-primary",
      chip: "bg-primary/15 text-primary ring-1 ring-primary/30",
      icon: "text-primary",
      iconBg: "bg-primary/10",
    },
    warn: {
      ring: "border-amber-500/40 bg-amber-500/5",
      bar: "bg-amber-500",
      chip: "bg-amber-500/15 text-amber-300 ring-1 ring-amber-500/30",
      icon: "text-amber-400",
      iconBg: "bg-amber-500/10",
    },
    danger: {
      ring: "border-destructive/40 bg-destructive/10",
      bar: "bg-destructive",
      chip: "bg-destructive/15 text-destructive ring-1 ring-destructive/30",
      icon: "text-destructive",
      iconBg: "bg-destructive/10",
    },
  };
  const p = palette[tone];

  let headline: string;
  let subtitle: string;
  if (allDone) {
    headline = "Imersão concluída no prazo";
    subtitle = `Prazo era até ${deadlineLabel}. Próximas etapas liberadas.`;
  } else if (remainingMs < 0) {
    const overdueDays = Math.ceil(-remainingMs / 86_400_000);
    headline = `Imersão atrasada · ${overdueDays} ${overdueDays === 1 ? "dia" : "dias"}`;
    subtitle = `Prazo encerrou em ${deadlineLabel}. Finalize as etapas pendentes para liberar a próxima fase.`;
  } else if (remainingDays === 0) {
    headline = "Último dia da Imersão";
    subtitle = `Conclua todas as etapas hoje (até ${deadlineLabel}).`;
  } else {
    headline = `Faltam ${remainingDays} ${remainingDays === 1 ? "dia" : "dias"} para concluir a Imersão`;
    subtitle = `Prazo final: ${deadlineLabel} · SLA de ${IMERSAO_SLA_DAYS} dias a partir do início do ciclo.`;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "rounded-lg border px-4 py-3.5 flex items-center gap-4",
        p.ring,
      )}
    >
      <div
        className={cn(
          "h-10 w-10 shrink-0 rounded-full flex items-center justify-center",
          p.iconBg,
        )}
      >
        {allDone ? (
          <CheckCircle2 className={cn("h-5 w-5", p.icon)} />
        ) : tone === "danger" ? (
          <AlertCircle className={cn("h-5 w-5", p.icon)} />
        ) : tone === "warn" ? (
          <Clock className={cn("h-5 w-5", p.icon)} />
        ) : (
          <Timer className={cn("h-5 w-5", p.icon)} />
        )}
      </div>

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-semibold leading-tight">{headline}</p>
          {!allDone ? (
            <span
              className={cn(
                "text-[10px] font-semibold uppercase tracking-wider rounded-full px-2 py-0.5",
                p.chip,
              )}
            >
              {remainingMs < 0
                ? "Atrasado"
                : remainingDays <= 1
                  ? "Urgente"
                  : remainingDays <= 2
                    ? "Atenção"
                    : "No prazo"}
            </span>
          ) : null}
        </div>
        <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
        <div className="mt-2 h-1.5 w-full rounded-full bg-muted overflow-hidden">
          <div
            className={cn("h-full transition-all duration-500 ease-out", p.bar)}
            style={{ width: `${elapsedPct}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function ImersaoProgress({
  currentStep,
  leadersInvited,
  docsConfirmed,
  donoScheduled,
  donoDone,
  requiredDocsFilled,
  requiredDocsTotal,
  selectedView,
  onSelectView,
  finished = false,
}: {
  currentStep: "leaders" | "documents" | "interview";
  leadersInvited: boolean;
  docsConfirmed: boolean;
  donoScheduled: boolean;
  donoDone: boolean;
  requiredDocsFilled: number;
  requiredDocsTotal: number;
  selectedView: ImersaoView | null;
  onSelectView: (v: ImersaoView | null) => void;
  /** Fase concluída: nada é "etapa atual" — os chips viram navegação pura
   * (Concluído ⇄ Visualizando) e o clique sempre abre/fecha o item. */
  finished?: boolean;
}) {
  type StepState = "done" | "active" | "pending";

  const steps: {
    key: ImersaoView | "analise";
    label: string;
    state: StepState;
  }[] = [
    // Fase concluída: a análise é o "resultado" e vira destino explícito —
    // sem isso, voltar dependia do botão dentro do painel (que some do
    // campo de visão em listas longas como a de documentos).
    ...(finished
      ? [{ key: "analise" as const, label: "Análise da Imersão", state: "done" as StepState }]
      : []),
    {
      key: "interview",
      label: "Sua entrevista",
      // The gate is *scheduling* the dono interview — the actual session
      // and extraction happen async. donoDone reinforces "done" but
      // doesn't change the visual.
      state: finished || donoScheduled || donoDone
        ? "done"
        : currentStep === "interview"
          ? "active"
          : "pending",
    },
    {
      key: "leaders",
      label: "Cadastrar líderes",
      state: finished || leadersInvited
        ? "done"
        : currentStep === "leaders"
          ? "active"
          : "pending",
    },
    {
      key: "documents",
      label: `Documentos (${requiredDocsFilled}/${requiredDocsTotal})`,
      state: finished || docsConfirmed
        ? "done"
        : currentStep === "documents"
          ? "active"
          : "pending",
    },
  ];

  return (
    <ol
      className={cn(
        "grid grid-cols-1 gap-3",
        finished ? "sm:grid-cols-4" : "sm:grid-cols-3",
      )}
    >
      {steps.map((step, i) => {
        const Icon = step.state === "done" ? CheckCircle2 : Circle;
        // A etapa "sendo vista" é selectedView quando setada, senão o
        // currentStep (a etapa atual do progresso). Com a fase concluída
        // NÃO há fallback: na landing (análise) nenhum chip está ativo, e
        // clicar em qualquer um abre o item — sem isso, o chip que coincide
        // com o currentStep residual viraria um no-op.
        const activeView = finished ? selectedView : (selectedView ?? currentStep);
        const isPreviewing =
          step.key === "analise" ? selectedView === null : activeView === step.key;
        // Click na etapa atualmente vista tira o override (volta pra
        // current step). Só relevante quando selectedView !== null.
        const clearsPreview = isPreviewing && selectedView !== null;
        const body = (
          <>
            <div
              className={cn(
                "h-8 w-8 shrink-0 rounded-full flex items-center justify-center text-xs font-semibold",
                step.state === "done"
                  ? "bg-primary text-primary-foreground"
                  : isPreviewing
                    ? "bg-primary/15 text-primary ring-1 ring-primary/40"
                    : step.state === "active"
                      ? "bg-secondary text-secondary-foreground ring-1 ring-border"
                      : "bg-muted text-muted-foreground",
              )}
            >
              {step.state === "done" ? (
                <Icon className="h-4 w-4" />
              ) : (
                i + 1 - (finished ? 1 : 0)
              )}
            </div>
            <div className="min-w-0 text-left">
              <p className="text-xs font-semibold truncate">{step.label}</p>
              <p className="text-[11px] text-muted-foreground">
                {step.key === "analise"
                  ? isPreviewing
                    ? "Visualizando"
                    : "Resultado"
                  : isPreviewing
                    ? "Visualizando"
                    : step.state === "done"
                      ? "Concluído"
                      : step.state === "active"
                        ? "Em andamento"
                        : "Pendente"}
              </p>
            </div>
          </>
        );
        return (
          <li key={step.key} className="min-w-0">
            <button
              type="button"
              onClick={() => {
                if (step.key === "analise" || clearsPreview || isPreviewing) {
                  onSelectView(null);
                } else {
                  onSelectView(step.key);
                }
              }}
              aria-pressed={isPreviewing}
              className={cn(
                "w-full h-full flex items-center gap-3 min-w-0 rounded-lg border px-3 py-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isPreviewing
                  ? "border-primary/40 bg-primary/10 ring-1 ring-primary/30"
                  : step.state === "done"
                    ? "border-primary/25 bg-primary/5 hover:bg-primary/10"
                    : step.state === "active"
                      ? "border-border bg-background hover:bg-muted/60"
                      : "border-dashed border-border/70 bg-muted/20 hover:bg-muted/40",
              )}
              title={
                step.key === "analise"
                  ? "Ver a análise da Imersão"
                  : isPreviewing || clearsPreview
                    ? finished
                      ? "Voltar à análise"
                      : "Voltar à etapa atual"
                    : step.key === "documents"
                      ? "Ver documentos"
                      : step.key === "leaders"
                        ? "Ver líderes"
                        : "Ver entrevista"
              }
            >
              {body}
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Wraps an embedded past-step view (Líderes / Documentos) below the stepper,
 * showing a "Voltar à etapa atual" affordance that stays visible regardless
 * of scroll position inside the embedded page.
 */
function PastStepPanel({
  title,
  onBack,
  backLabel = "Voltar à etapa atual",
  children,
}: {
  title: string;
  onBack: () => void;
  backLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="rounded-lg border bg-card p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-primary" />
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Visualização · {title}
          </p>
        </div>
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="h-4 w-4 mr-1.5" /> {backLabel}
        </Button>
      </div>
      {children}
    </section>
  );
}

function EmptyHint({ message }: { message: string }) {
  return <p className="text-sm text-muted-foreground py-2">{message}</p>;
}

/**
 * Kanban inside "Líderes do seu time": one column per stage of the
 * leader-interview flow (convite → agendada → concluída → acesso liberado).
 */
function LeaderInterviewKanban({
  grouped,
  engagementId,
  canManage,
  isStaff,
  imersaoDone,
  readOnly = false,
  inviteStatusByContact,
  inviteStatusFailed = false,
}: {
  grouped: LeaderGroups;
  engagementId: string;
  canManage: boolean;
  isStaff: boolean;
  imersaoDone: boolean;
  readOnly?: boolean;
  inviteStatusByContact?: Map<string, LeaderInviteStatusRow>;
  /** RPC falhou: melhor não dizer nada do que dizer "não enviado" por engano. */
  inviteStatusFailed?: boolean;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
      {STAGE_ORDER.map((stage) => {
        const meta = STAGE_META[stage];
        const items = grouped[stage];
        return (
          <div
            key={stage}
            className="rounded-lg bg-muted/40 border border-border flex flex-col min-h-[220px]"
          >
            <div className="px-3 pt-3 pb-2 border-b border-border">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn("h-2 w-2 rounded-full shrink-0", meta.accent)} />
                  <p className="text-xs font-semibold text-foreground truncate">
                    {meta.title}
                  </p>
                </div>
                <span className="text-[11px] tabular-nums px-1.5 py-0.5 rounded bg-secondary text-secondary-foreground">
                  {items.length}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1 leading-tight">
                {meta.subtitle}
              </p>
            </div>
            <div className="p-2 space-y-2 flex-1">
              {items.length === 0 ? (
                <div className="rounded-md border border-dashed border-border px-3 py-6 text-center">
                  <p className="text-[11px] text-muted-foreground">
                    Nenhum líder nesta etapa
                  </p>
                </div>
              ) : (
                items.map(({ contact, meetings }) => (
                  <ImersaoLeaderCard
                    key={contact.id}
                    contact={contact}
                    meetings={meetings}
                    engagementId={engagementId}
                    canManage={canManage}
                    isStaff={isStaff}
                    imersaoDone={imersaoDone}
                    readOnly={readOnly}
                    inviteStatus={inviteStatusByContact?.get(contact.id)}
                    inviteStatusFailed={inviteStatusFailed}
                  />
                ))
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Paleta do strip de convite — mesma escala tonal do `ImersaoDeadline`. */
const INVITE_TONE_CLASSES: Record<"ok" | "warn" | "danger" | "muted", string> = {
  muted: "bg-muted/40 text-muted-foreground",
  ok: "bg-primary/10 text-primary ring-1 ring-primary/20",
  warn: "bg-amber-500/10 text-amber-300 ring-1 ring-amber-500/25",
  danger: "bg-destructive/10 text-destructive ring-1 ring-destructive/25",
};

function ImersaoLeaderCard({
  contact,
  meetings,
  engagementId,
  canManage,
  isStaff,
  imersaoDone,
  readOnly = false,
  inviteStatus,
  inviteStatusFailed = false,
}: {
  contact: LeaderContact;
  meetings: CoreMeeting[];
  engagementId: string;
  canManage: boolean;
  // Reagendar entrevista de líder é exclusivo da equipe interna.
  isStaff: boolean;
  imersaoDone: boolean;
  readOnly?: boolean;
  inviteStatus?: LeaderInviteStatusRow;
  inviteStatusFailed?: boolean;
}) {
  const remove = useRemoveLeaderContact();
  const retry = useRetryCoreMeetingLink();
  const resend = useResendLeaderInvite();
  const navigate = useNavigate();
  const canEdit = canManage && !imersaoDone && !readOnly;
  // Cargo cru — `openLeaderMeetWithRoteiro` normaliza array/string/null.
  const contactCargo = contact.cargo ?? null;

  const pilarKeys = coerceCargos(contact.cargo).filter(
    (c): c is Pilar => c in PILAR_LABELS,
  );
  const initials = getContactInitials(contact.full_name);

  const activeMeetings = meetings
    .filter((m) => m.status !== "cancelled")
    .sort((a, b) =>
      `${a.session_date}T${a.start_time}`.localeCompare(
        `${b.session_date}T${b.start_time}`,
      ),
    );
  const upcoming = activeMeetings[0];
  // Se não há reunião ativa mas existe uma cancelada, mostramos a cancelada
  // (mais recente) para que o staff possa reagendá-la — senão o líder ficaria
  // preso em "aguardando agendamento" sem ação possível.
  const lastCancelled = meetings
    .filter((m) => m.status === "cancelled")
    .sort((a, b) =>
      `${b.session_date}T${b.start_time}`.localeCompare(
        `${a.session_date}T${a.start_time}`,
      ),
    )[0];
  const displayMeeting = upcoming ?? lastCancelled;

  // Estado do link de agendamento. `activeMeetings.length > 0` (e não o
  // `consumed_at` do token) é o que define "já agendou": entrevista cancelada
  // deixa o token consumido para sempre e é o caso que mais pede reenvio.
  const inviteState = getInviteState(inviteStatus, activeMeetings.length > 0);
  const resendBlockedUntil = inviteState.resendAvailableAt;
  const inCooldown =
    resendBlockedUntil !== null && resendBlockedUntil.getTime() > Date.now();

  return (
    <div className="rounded-md bg-card border border-border p-3 space-y-2 transition-colors hover:border-primary/40">
      {/* Identity */}
      <div className="flex items-start gap-2.5">
        <div className="h-8 w-8 shrink-0 rounded-full bg-secondary text-secondary-foreground flex items-center justify-center text-[11px] font-semibold">
          {initials}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-semibold truncate leading-tight">
            {contact.full_name}
          </p>
          {pilarKeys.length > 0 ? (
            <div className="flex flex-wrap gap-1 mt-1">
              {pilarKeys.map((pilarKey) => (
                <span
                  key={pilarKey}
                  className={cn(
                    "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-medium",
                    PILAR_BADGE_CLASSES[pilarKey],
                  )}
                >
                  <span className={cn("h-1.5 w-1.5 rounded-full", PILAR_DOT_CLASSES[pilarKey])} />
                  {PILAR_LABELS[pilarKey]}
                </span>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      {/* Email */}
      <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0">
        <Mail className="h-3 w-3 shrink-0" />
        <span className="truncate">{contact.email}</span>
      </div>

      {/* Meetings detail */}
      {displayMeeting ? (
        <div className="space-y-1.5 rounded-md bg-muted/40 px-2 py-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 text-[11px] text-foreground/90 min-w-0">
              <CalendarClock className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {format(
                  new Date(
                    `${displayMeeting.session_date}T${displayMeeting.start_time}`,
                  ),
                  "EEE, dd 'de' MMM 'às' HH:mm",
                  { locale: ptBR },
                )}
              </span>
            </div>
            <MeetingStatusBadge meeting={displayMeeting} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {displayMeeting.meeting_url ? (
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[10px]"
                onClick={() =>
                  openLeaderMeetWithRoteiro(
                    {
                      kind: displayMeeting.kind ?? "",
                      meeting_url: displayMeeting.meeting_url,
                      leader_contact_id: displayMeeting.leader_contact_id,
                    },
                    contactCargo,
                    navigate,
                  )
                }
              >
                <Video className="h-3 w-3 mr-1" /> Entrar no Meet
              </Button>
            ) : !readOnly && canManage && displayMeeting.status !== "cancelled" ? (
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[10px]"
                onClick={() => retry.mutate(displayMeeting.id)}
                disabled={retry.isPending}
              >
                {retry.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <RefreshCw className="h-3 w-3 mr-1" />
                )}
                Gerar link
              </Button>
            ) : null}
            {!readOnly && isStaff && displayMeeting.status !== "completed" ? (
              <Button
                size="sm"
                variant="outline"
                className="h-6 px-2 text-[10px]"
                asChild
              >
                <Link to={`/core/agenda/reagendar/${displayMeeting.id}`}>
                  <CalendarClock className="h-3 w-3 mr-1" />
                  Reagendar
                </Link>
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Estado do convite: só aparece enquanto não há entrevista marcada. */}
      {inviteState.label === null ? null : inviteStatusFailed ? (
        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground bg-muted/40 rounded-md px-2 py-1.5">
          <CalendarClock className="h-3 w-3 shrink-0" />
          <span>Aguardando agendamento via email.</span>
        </div>
      ) : (
        <div
          className={cn(
            "rounded-md px-2 py-1.5 space-y-1.5",
            INVITE_TONE_CLASSES[inviteState.tone],
          )}
        >
          <div className="flex items-start gap-1.5 text-[11px] leading-snug">
            {inviteState.tone === "danger" ? (
              <AlertCircle className="h-3 w-3 shrink-0 mt-px" />
            ) : (
              <Timer className="h-3 w-3 shrink-0 mt-px" />
            )}
            <span>{inviteState.label}</span>
          </div>
          {canEdit && inviteState.canResend ? (
            <Button
              size="sm"
              variant="outline"
              className="h-6 px-2 text-[10px] w-full bg-background/60"
              disabled={resend.isPending || inCooldown}
              title={
                inCooldown
                  ? "O convite acabou de ser enviado. Aguarde alguns minutos."
                  : "Envia um link novo por email — o link anterior deixa de valer."
              }
              onClick={() =>
                resend.mutate({
                  leader_contact_id: contact.id,
                  engagement_id: engagementId,
                })
              }
            >
              {resend.isPending ? (
                <Loader2 className="h-3 w-3 animate-spin mr-1" />
              ) : (
                <Send className="h-3 w-3 mr-1" />
              )}
              {inviteState.kind === "not_sent"
                ? "Enviar convite"
                : inCooldown
                  ? "Convite enviado agora"
                  : "Reenviar convite"}
            </Button>
          ) : null}
        </div>
      )}

      {canEdit ? (
        <div className="flex justify-end pt-1">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button
                size="sm"
                variant="ghost"
                className="h-6 px-2 text-[10px] text-muted-foreground hover:text-destructive"
                disabled={remove.isPending}
              >
                {remove.isPending ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <Trash2 className="h-3 w-3 mr-1" />
                )}
                Remover líder
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Remover {contact.full_name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  {activeMeetings.length > 0
                    ? `O contato será removido e ${activeMeetings.length === 1 ? "a reunião agendada" : `as ${activeMeetings.length} reuniões agendadas`} ${activeMeetings.length === 1 ? "será cancelada" : "serão canceladas"}. Essa ação não pode ser desfeita.`
                    : "O contato será removido da lista de entrevistas. Essa ação não pode ser desfeita."}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() =>
                    remove.mutate({
                      contactId: contact.id,
                      engagementId,
                      cancelMeetingIds: activeMeetings.map((m) => m.id),
                    })
                  }
                >
                  Remover
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      ) : null}
    </div>
  );
}

function MeetingStatusBadge({ meeting }: { meeting: CoreMeeting }) {
  const dt = new Date(`${meeting.session_date}T${meeting.start_time}`);
  const isPast = dt < new Date();
  if (meeting.status === "cancelled") {
    return (
      <Badge variant="destructive" className="text-[10px] h-5 px-1.5">
        Cancelada
      </Badge>
    );
  }
  if (meeting.extraction_status === "ready") {
    return (
      <Badge variant="secondary" className="text-[10px] h-5 px-1.5">
        Concluída
      </Badge>
    );
  }
  if (isPast) {
    return (
      <Badge variant="outline" className="text-[10px] h-5 px-1.5">
        Passada
      </Badge>
    );
  }
  return (
    <Badge className="text-[10px] h-5 px-1.5">
      Agendada
    </Badge>
  );
}

/**
 * "Adicionar líder" button + dialog. Captures name/email/phone/cargo
 * and creates a stage-1 contact via `useAddLeaderContact`. The contact
 * receives a tokenized booking email; no platform account is created.
 */
// Loose RFC-5322-style check. Catches typos like "joao@empresa" or trailing
// spaces, doesn't try to verify deliverability — that's the email provider's
// job. We treat the user's own current input as authoritative.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function mapAddLeaderError(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  const code = (err as { code?: string })?.code;
  // Server-emitted structured codes (set by core-add-leader-contact).
  if (code === "config_missing") {
    return "Serviço de e-mail indisponível no momento. Avise o time interno antes de cadastrar líderes.";
  }
  if (code === "delivery_failed" || code === "unreachable") {
    return "Não conseguimos entregar o e-mail para esse endereço. Verifique se está escrito corretamente e tente novamente.";
  }
  const m = message.toLowerCase();
  if (m.includes("já existe um contato ativo")) {
    return "Esse e-mail já foi adicionado para essa entrevista.";
  }
  if (m.includes("ciclo ativo não encontrado")) {
    return "Não encontramos um ciclo ativo para este acompanhamento. Fale com o consultor.";
  }
  if (m.includes("engagement não encontrado")) {
    return "Engagement não encontrado. Recarregue a página e tente novamente.";
  }
  if (m.includes("apenas staff ou o dono")) {
    return "Você não tem permissão para cadastrar contatos neste acompanhamento.";
  }
  if (m.includes("rate") || m.includes("too many")) {
    return "Muitas tentativas. Aguarde alguns segundos e tente novamente.";
  }
  return message;
}

// The five fixed cargo buckets surfaced in the dropdown. See
// `LeaderCargo` em `lib/core-methodology` para a definição canônica
// (separada de `Pilar`, que continua com 4 valores na metodologia).
const LEADER_PILAR_OPTIONS: ReadonlyArray<{ value: LeaderCargo; label: string }> =
  LEADER_CARGOS.map((c) => ({ value: c, label: LEADER_CARGO_LABELS[c] }));

export function AddLeaderContactDialog({ engagementId }: { engagementId: string }) {
  const add = useAddLeaderContact();
  const sendInvites = useSendLeaderInvites();
  const { data: existingContacts } = useLeaderContacts(engagementId);
  const { isStaff } = useCoreRole();
  // O dono aceita o termo de ciência antes do cadastro; o consultor, que
  // cadastra em nome da empresa, segue direto.
  const requiresTerm = !isStaff;
  const [open, setOpen] = useState(false);
  const [termOpen, setTermOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [pilares, setPilares] = useState<LeaderCargo[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);

  function resetForm() {
    setFullName("");
    setEmail("");
    setPhone("");
    setPilares([]);
    setFormError(null);
    setEmailError(null);
  }

  function validateEmailField(value: string): string | null {
    const trimmed = value.trim().toLowerCase();
    if (!trimmed) return "Informe o e-mail do líder.";
    if (!EMAIL_RE.test(trimmed)) {
      return "E-mail inválido. Confira se está no formato nome@dominio.com.";
    }
    const duplicate = (existingContacts ?? []).some(
      (c) => !c.removed_at && c.email.toLowerCase() === trimmed,
    );
    if (duplicate) {
      return "Esse e-mail já foi adicionado para essa entrevista.";
    }
    return null;
  }

  // One leader per cargo per engagement — collect active cargos to gate the
  // checkboxes and the submit. Cargo agora é TEXT[] (BRL-32) então agregamos
  // todos os pilares de todos os líderes ativos. Constraint enforced here
  // since the DB doesn't enforce "1 pilar = 1 líder".
  const takenCargos = new Set<LeaderCargo>();
  for (const c of existingContacts ?? []) {
    if (c.removed_at) continue;
    for (const cargo of coerceCargos(c.cargo)) {
      takenCargos.add(cargo);
    }
  }
  const allCargosTaken = takenCargos.size >= LEADER_CARGOS.length;

  function togglePilar(pilar: LeaderCargo) {
    setPilares((prev) =>
      prev.includes(pilar)
        ? prev.filter((p) => p !== pilar)
        : [...prev, pilar],
    );
    if (formError) setFormError(null);
  }

  /** Valida o formulário; com erro, mostra a mensagem e devolve false. */
  function validate(): boolean {
    const eErr = validateEmailField(email);
    setEmailError(eErr);
    if (eErr) return false;
    if (!fullName.trim()) {
      setFormError("Informe o nome completo do líder.");
      return false;
    }
    if (pilares.length === 0) {
      setFormError("Selecione pelo menos um pilar que essa pessoa representa.");
      return false;
    }
    const conflicting = pilares.filter((p) => takenCargos.has(p));
    if (conflicting.length > 0) {
      setFormError(
        `Já existe líder cadastrado para: ${conflicting.map((p) => LEADER_CARGO_LABELS[p]).join(", ")}.`,
      );
      return false;
    }
    return true;
  }

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!validate()) return;
    if (requiresTerm) {
      setTermOpen(true);
      return;
    }
    void submit();
  }

  /** Cadastra o líder e dispara o e-mail de convite. */
  async function submit() {
    try {
      await add.mutateAsync({
        engagement_id: engagementId,
        full_name: fullName.trim(),
        email: email.trim().toLowerCase(),
        phone: phone.trim() || null,
        cargo: pilares,
      });
      // Fire-and-forget: invite e-mail goes out as soon as the contact
      // lands. The edge function is idempotent and only processes
      // `invited_at IS NULL` rows, so the just-inserted contact is the
      // only one that gets a fresh token.
      sendInvites.mutate({ engagement_id: engagementId });
      setTermOpen(false);
      setOpen(false);
      resetForm();
    } catch (err) {
      // Volta ao formulário, onde o erro aparece.
      setTermOpen(false);
      setFormError(mapAddLeaderError(err));
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) resetForm();
      }}
    >
      <DialogTrigger asChild>
        <Button size="sm">
          <UserPlus className="h-4 w-4 mr-1" /> Adicionar líder
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Adicionar líder para entrevista</DialogTitle>
          <DialogDescription>
            Preencha os dados do líder que será entrevistado pelo time CS.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border bg-muted/40 px-3 py-2 flex gap-2 text-xs text-muted-foreground">
          <Info className="h-4 w-4 shrink-0 text-foreground/70 mt-0.5" />
          <p>
            O líder receberá por e-mail um link para escolher a melhor data e
            horário para a entrevista com o time de Sucesso do Cliente. Vale
            destacar que esse convite se refere exclusivamente à entrevista; a
            <strong className="text-foreground"> liberação do acesso à plataforma</strong> acontece em uma etapa
            seguinte, junto com os líderes dos pilares que entrarão como prioridade.
          </p>
        </div>

        {formError ? (
          <div
            role="alert"
            className="rounded-md border border-destructive/40 bg-destructive/10 text-destructive px-3 py-2 flex items-start gap-2 text-xs"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{formError}</span>
          </div>
        ) : null}

        <form onSubmit={handleAdd} className="space-y-4" noValidate>
          <div className="space-y-2">
            <Label htmlFor="leader-fullname">Nome completo</Label>
            <Input
              id="leader-fullname"
              value={fullName}
              onChange={(e) => {
                setFullName(e.target.value);
                if (formError) setFormError(null);
              }}
              required
              placeholder="Maria Silva"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="leader-email">Email</Label>
              <Input
                id="leader-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError(null);
                  if (formError) setFormError(null);
                }}
                onBlur={() => setEmailError(validateEmailField(email))}
                required
                placeholder="lider@empresa.com"
                aria-invalid={emailError ? "true" : undefined}
                className={cn(
                  emailError &&
                    "border-destructive focus-visible:ring-destructive",
                )}
              />
              {emailError ? (
                <p className="text-[11px] text-destructive flex items-center gap-1">
                  <AlertCircle className="h-3 w-3" />
                  {emailError}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="leader-phone">
                Telefone <span className="text-muted-foreground">(opcional)</span>
              </Label>
              <Input
                id="leader-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="(11) 99999-9999"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label>
              Pilares do negócio <span className="text-destructive">*</span>
            </Label>
            <p className="text-[11px] text-muted-foreground">
              Marque todos os pilares que essa pessoa será responsável. Cada
              pilar aceita apenas um líder por Imersão.
            </p>
            <div
              className="rounded-md border bg-card/50 divide-y"
              aria-invalid={
                formError && pilares.length === 0 ? "true" : undefined
              }
            >
              {LEADER_PILAR_OPTIONS.map((opt) => {
                const taken = takenCargos.has(opt.value) && !pilares.includes(opt.value);
                const checked = pilares.includes(opt.value);
                const id = `leader-pilar-${opt.value}`;
                return (
                  <label
                    key={opt.value}
                    htmlFor={id}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5 cursor-pointer",
                      taken && "opacity-50 cursor-not-allowed",
                    )}
                  >
                    <Checkbox
                      id={id}
                      checked={checked}
                      disabled={taken}
                      onCheckedChange={() => !taken && togglePilar(opt.value)}
                    />
                    <span className="text-sm flex-1">{opt.label}</span>
                    {taken ? (
                      <span className="text-[10px] text-muted-foreground">
                        (já cadastrado)
                      </span>
                    ) : null}
                  </label>
                );
              })}
            </div>
            {allCargosTaken ? (
              <p className="text-[11px] text-muted-foreground flex items-start gap-1.5">
                <Info className="h-3 w-3 shrink-0 mt-0.5" />
                Todos os 5 pilares já têm um líder cadastrado para essa
                Imersão. Remova um líder antes de adicionar outro.
              </p>
            ) : null}
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={add.isPending || pilares.length === 0 || allCargosTaken}
            >
              {add.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Mail className="h-4 w-4 mr-2" />
              )}
              Adicionar e enviar email
            </Button>
          </DialogFooter>
        </form>

        <LeaderAccessTermDialog
          open={termOpen}
          onOpenChange={setTermOpen}
          leaderName={fullName}
          onConfirm={() => void submit()}
          isPending={add.isPending}
        />
      </DialogContent>
    </Dialog>
  );
}

function MeetingRow({
  meeting,
  canManage,
  isStaff,
  engagementId,
  readOnly = false,
}: {
  meeting: CoreMeeting;
  canManage: boolean;
  // Reagendar/Cancelar são exclusivos da equipe interna — o dono não remarca
  // no CORE (só a 1ª marcação da entrevista é self-service).
  isStaff: boolean;
  engagementId: string;
  readOnly?: boolean;
}) {
  const cancel = useCancelCoreMeeting();
  const retry = useRetryCoreMeetingLink();
  const navigate = useNavigate();
  const { data: leaderContacts } = useLeaderContacts(
    meeting.kind === "entrevista_lider" ? engagementId : undefined,
  );
  const leaderCargo = (() => {
    if (meeting.kind !== "entrevista_lider" || !meeting.leader_contact_id) {
      return null;
    }
    const lc = leaderContacts?.find((c) => c.id === meeting.leader_contact_id);
    // Cargo é TEXT[] desde 20260524000000 — repassa cru (string|string[]|null);
    // `openLeaderMeetWithRoteiro` normaliza via `coerceCargos`.
    return lc?.cargo ?? null;
  })();

  const dt = new Date(`${meeting.session_date}T${meeting.start_time}`);
  const isPast = dt < new Date();
  const statusBadge =
    meeting.status === "cancelled"
      ? <Badge variant="destructive">Cancelada</Badge>
      : meeting.status === "completed"
      ? <Badge variant="outline">Concluída</Badge>
      : isPast
      ? <Badge variant="outline">Passada</Badge>
      : <Badge>Agendada</Badge>;

  return (
    <li className="flex items-center justify-between gap-3 p-3 rounded-md border bg-card">
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{meeting.title}</p>
        <p className="text-xs text-muted-foreground">
          {format(dt, "EEE, dd 'de' MMM 'às' HH:mm", { locale: ptBR })} ·{" "}
          {meeting.start_time.slice(0, 5)}–{meeting.end_time.slice(0, 5)}
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {statusBadge}
        {meeting.meeting_url ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              openLeaderMeetWithRoteiro(
                {
                  kind: meeting.kind ?? "",
                  meeting_url: meeting.meeting_url,
                  leader_contact_id: meeting.leader_contact_id,
                },
                leaderCargo,
                navigate,
              )
            }
          >
            <Video className="h-4 w-4 mr-1" /> Entrar no Meet
          </Button>
        ) : !readOnly && meeting.status !== "cancelled" && canManage ? (
          <Button
            size="sm"
            variant="outline"
            onClick={() => retry.mutate(meeting.id)}
            disabled={retry.isPending}
          >
            {retry.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-1" />
            ) : (
              <RefreshCw className="h-4 w-4 mr-1" />
            )}
            Gerar link
          </Button>
        ) : null}
        {!readOnly && isStaff && meeting.status !== "completed" ? (
          <Button size="sm" variant="outline" asChild>
            {/* Reagendamento é exclusivo da equipe: o dono não remarca no CORE
                (cliente remarcando causava problemas). Staff remarca pela aba
                Empresas → Reuniões (CoreReagendar). Tem que ir para a tela
                de reagendamento (mesma reunião), não para o fluxo de
                agendar-entrevista — esse cria uma segunda reunião. */}
            <Link to={`/core/agenda/reagendar/${meeting.id}`}>
              <CalendarClock className="h-4 w-4 mr-1" />
              Reagendar
            </Link>
          </Button>
        ) : null}
        {!readOnly && isStaff && meeting.status !== "cancelled" ? (
          <Button
            size="icon"
            variant="ghost"
            onClick={() => cancel.mutate(meeting.id)}
            disabled={cancel.isPending}
            aria-label="Cancelar"
          >
            <X className="h-4 w-4" />
          </Button>
        ) : null}
      </div>
    </li>
  );
}
