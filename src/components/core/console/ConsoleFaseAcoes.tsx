import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { addDays, format } from "date-fns";
import {
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Compass,
  FileCheck,
  FileStack,
  FileText,
  LineChart,
  ListChecks,
  Loader2,
  PenLine,
  Plus,
  MessagesSquare,
  TreePine,
  Users,
} from "lucide-react";

import { Button } from "@/components/ui/button";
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
import { Chip } from "@/components/core/ui/dense";
import { CoreEmptyState, CorePanel } from "@/components/core/ui/CorePanel";
import { CoreMeetingRow } from "@/components/core/CoreMeetingRow";
import { QuinzenalMeetingRow } from "@/components/core/QuinzenalMeetingRow";
import { QuinzenalScheduleDialog } from "@/components/core/QuinzenalScheduleDialog";
import { FasesToolsCard } from "@/components/core/FasesToolsCard";
import { CardAjuda } from "@/components/core/CardAjuda";
import { ReportActions } from "@/components/core/ReportActions";
import { RelatorioEvolucaoPdf } from "@/components/core/pdf/RelatorioEvolucaoPdf";
import { RelatorioFinalPdf } from "@/components/core/pdf/RelatorioFinalPdf";
import { useArtifactByType, useArtifacts } from "@/hooks/core/useArtifacts";
import { empresaEngagementBase } from "@/lib/core/toolRoutes";
import { faseAlcancada } from "@/lib/core/journey";
import {
  QUINZENAL_INTERVAL_DAYS,
  useCoreMeetings,
} from "@/hooks/core/useCoreMeetings";
import {
  useConcluirExecucao,
  useSetArquiteturaPublished,
  useSetPriorizacaoPublished,
  type Cycle,
} from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";
import type { Participant } from "@/hooks/core/useParticipants";
import {
  CICLO_LABELS,
  PILAR_LABELS,
  type CicloMaturidade,
  type Fase,
  type Pilar,
} from "@/lib/core-methodology";
import type {
  RelatorioEvolucaoReport,
  RelatorioFinalReport,
} from "@/types/core/ai-reports";
import type { Tone } from "@/lib/core/priorizacao-view";

/**
 * Ações operacionais de uma fase do ciclo — o coração do console de
 * engagement na aba Empresas. Cada fase expõe aqui as ferramentas que o
 * consultor usava dentro do portal do cliente (roteiros, agenda quinzenal,
 * revisão de atas, relatórios de IA), sem precisar navegar pela visão do
 * cliente. O Controle (sub-fase da Execução Guiada) fica em
 * `ConsoleControleAcoes`, logo abaixo.
 *
 * `fase` é a fase SELECIONADA no console, não necessariamente a atual do
 * ciclo: os chips da jornada deixam abrir uma fase já concluída pra consultar
 * o que ela produziu. Sem o parâmetro, cai na fase corrente.
 */
export function ConsoleFaseAcoes({
  engagement,
  cycle,
  fase: faseProp,
  participants,
  profiles,
  leaderContacts,
  canEdit,
  onOpenDoc,
}: {
  engagement: EngagementWithRelations;
  cycle: Cycle;
  /** Fase a exibir. Default: a fase corrente do ciclo. */
  fase?: Fase;
  participants: Participant[];
  profiles: Map<string, { name: string | null; email: string | null }>;
  leaderContacts: Array<{ id: string; cargo: string | null }>;
  canEdit: boolean;
  /**
   * Fornecido pelos painéis que embutem o editor da fase (Priorização e
   * Arquitetura): clicar num documento abre o editor ali mesmo (troca de
   * aba) em vez de navegar para a rota-filha.
   */
  onOpenDoc?: (target: { tab?: string; pilar?: Pilar }) => void;
}) {
  const navigate = useNavigate();
  const fase = faseProp ?? (cycle.current_fase as Fase);
  const engagementId = engagement.id;
  // Páginas do PORTAL DO CLIENTE (o staff abre para ver o que o cliente vê).
  const base = `/core/engagements/${engagementId}`;
  // Ferramentas do consultor — vivem DENTRO da seção Empresas.
  const toolsBase = empresaEngagementBase(engagement.company_id, engagementId);

  const { data: meetings } = useCoreMeetings(cycle.id);
  const { data: execArtifacts } = useArtifacts(cycle.id, {
    fase: "execucao_guiada",
  });
  const [scheduleOpen, setScheduleOpen] = useState(false);

  const filenameSlug = (engagement.company_name ?? "cliente")
    .replace(/\s+/g, "-")
    .toLowerCase();

  if (fase === "imersao") {
    const entrevistas = (meetings ?? []).filter(
      (m) => m.kind === "entrevista_dono" || m.kind === "entrevista_lider",
    );
    return (
      <div className="space-y-4">
        <CorePanel
          icon={MessagesSquare}
          title="Entrevistas da Imersão"
          description="Entrar com roteiro, ver o roteiro da entrevista e reagendar: sem passar pela visão do cliente."
          bodyClassName="space-y-2"
        >
          {entrevistas.length === 0 ? (
            <CoreEmptyState className="py-6">
              Nenhuma entrevista registrada ainda.
            </CoreEmptyState>
          ) : (
            entrevistas.map((m) => (
              <CoreMeetingRow
                key={m.id}
                m={m}
                profiles={profiles}
                leaderContacts={leaderContacts}
                showRoteiro
                companyId={engagement.company_id}
                onReagendar={(id) =>
                  navigate(`/core/agenda/reagendar/${id}`)
                }
              />
            ))
          )}
        </CorePanel>

        <FasesToolsCard
          title="Ferramentas da Imersão"
          description="Ferramentas do consultor para conduzir a Fase 1."
          items={[
            {
              label: "Termo de Alinhamento",
              description: "Status da assinatura do dono.",
              to: `${base}/termo`,
              icon: FileCheck,
            },
            {
              label: "Checklist de Maturidade (todos os pilares)",
              description: "Visão consolidada das respostas do dono.",
              to: `${base}/diagnostico`,
              icon: ClipboardList,
            },
            {
              label: "Matrizes (Coerência + Validação)",
              description: "Cruzamento das entrevistas com o checklist.",
              to: `${toolsBase}/matrizes`,
              icon: ListChecks,
            },
          ]}
        />
      </div>
    );
  }

  // Fase "diagnostico" não cai mais aqui: o DiagnosticoPanel embute o
  // Diagnóstico Estrutural e o Score de Maturidade como abas próprias.
  if (fase === "priorizacao") {
    return (
      <ConsolePriorizacaoAcoes
        cycle={cycle}
        toolsBase={toolsBase}
        canEdit={canEdit}
        onOpenDoc={onOpenDoc}
      />
    );
  }

  if (fase === "arquitetura") {
    return (
      <ConsoleArquiteturaAcoes
        cycle={cycle}
        toolsBase={toolsBase}
        canEdit={canEdit}
        onOpenDoc={onOpenDoc}
      />
    );
  }

  if (fase === "execucao_guiada") {
    const quinzenais = (meetings ?? []).filter(
      (m) => m.kind === "reuniao_quinzenal",
    );
    // Uma quinzenal aberta por vez (BRL-240): a próxima só pode ser marcada
    // depois que a atual for concluída (transcrição puxada ou conclusão manual).
    const openQuinzenal = quinzenais.some(
      (m) => m.status === "scheduled" || m.status === "confirmed",
    );
    // Sugestão pra próxima: última quinzenal não cancelada + 14 dias, mesmo horário.
    const lastQuinzenal = quinzenais
      .filter((m) => m.status !== "cancelled")
      .reduce<(typeof quinzenais)[number] | null>(
        (last, m) =>
          !last || m.session_date > last.session_date ? m : last,
        null,
      );
    const suggestedDate = lastQuinzenal
      ? format(
          addDays(
            new Date(`${lastQuinzenal.session_date}T00:00:00`),
            QUINZENAL_INTERVAL_DAYS,
          ),
          "yyyy-MM-dd",
        )
      : undefined;
    const atasDraft = (execArtifacts ?? []).filter(
      (a) => a.artifact_type === "ata_quinzenal" && a.status !== "signed",
    );
    const activeLeaderCount = participants.filter((p) => p.active).length;
    const defaultHost = engagement.cs_user_id
      ? { id: engagement.cs_user_id, name: engagement.cs_full_name ?? null }
      : null;

    return (
      <div className="space-y-4">
        <CorePanel
          icon={CalendarClock}
          title={
            <>
              Agenda quinzenal
              <CardAjuda id="agenda_quinzenal" />
            </>
          }
          description="Reuniões de acompanhamento do ciclo, uma por vez: a próxima só pode ser marcada depois que a atual for concluída (a conclusão acontece quando a transcrição é puxada)."
          action={
            canEdit ? (
              <Button
                size="sm"
                variant="outline"
                className="shrink-0"
                onClick={() => setScheduleOpen(true)}
                disabled={openQuinzenal}
                title={
                  openQuinzenal
                    ? "Já existe uma reunião quinzenal aberta. Conclua (ou cancele) antes de agendar a próxima."
                    : undefined
                }
              >
                <Plus className="h-4 w-4 mr-1" />
                {quinzenais.length > 0
                  ? "Agendar próxima reunião"
                  : "Agendar reunião quinzenal"}
              </Button>
            ) : undefined
          }
        >
          {quinzenais.length === 0 ? (
            <CoreEmptyState className="py-6">
              Nenhuma reunião quinzenal agendada.
            </CoreEmptyState>
          ) : (
            <ul className="divide-y divide-border">
              {quinzenais.map((m) => (
                <QuinzenalMeetingRow
                  key={m.id}
                  meeting={m}
                  canManage={canEdit}
                />
              ))}
            </ul>
          )}
        </CorePanel>

        {canEdit ? (
          <QuinzenalScheduleDialog
            open={scheduleOpen}
            onOpenChange={setScheduleOpen}
            cycleId={cycle.id}
            engagementId={engagementId}
            ownerUserId={engagement.owner_user_id ?? null}
            ownerName={engagement.owner_name ?? null}
            leaderCount={activeLeaderCount}
            defaultHost={defaultHost}
            defaultDate={suggestedDate}
            defaultTime={lastQuinzenal?.start_time}
          />
        ) : null}

        <CorePanel
          icon={FileText}
          title={
            <>
              Atas para revisão
              <CardAjuda id="atas_quinzenais" />
            </>
          }
          description="Rascunhos gerados a partir das transcrições: revise e aprove para liberar ao cliente."
        >
          {atasDraft.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhuma ata pendente de revisão.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {atasDraft.map((a) => (
                <li
                  key={a.id}
                  className="py-3 flex items-center justify-between gap-3 flex-wrap"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{a.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(a.updated_at).toLocaleDateString("pt-BR")}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Chip tone="neutral">Rascunho</Chip>
                    {canEdit ? (
                      <Button asChild size="sm" variant="outline">
                        <Link to={`${toolsBase}/atas/${a.id}`}>Revisar</Link>
                      </Button>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CorePanel>
      </div>
    );
  }

  if (fase !== "consolidacao") return null;

  return (
    <div className="space-y-4">
      {/* PESTEL desativado por decisão de produto (set/2026) — a function
          generate-core-pestel-completo segue deployada, sem superfície. */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <ReportActions<RelatorioFinalReport>
          title="Relatório Final"
          editavel
          assinavel={canEdit}
          titleAjuda={<CardAjuda id="relatorio_final" />}
          description="O grande entregável do ciclo: antes × depois, KRs, aprendizados, próximos passos."
          functionName="generate-core-relatorio-final"
          artifactType="relatorio_final_report"
          cycleId={cycle.id}
          filenameBase={`relatorio-final-${filenameSlug}`}
          canGenerate={canEdit}
          renderPdf={(report) => (
            <RelatorioFinalPdf
              report={report}
              empresa={engagement.company_name ?? "Empresa"}
            />
          )}
        />
      </div>
      <FasesToolsCard
        title="Ferramentas desta fase"
        description="Fase 6, Consolidação."
        items={[
          {
            label: "Avaliação de Maturidade de Liderança",
            description: "Aplique sobre cada líder, é a base da progressão.",
            to: `${toolsBase}/avaliacao-lideranca`,
            icon: FileText,
          },
          {
            label: "Direcionamento",
            description: "Próximo ciclo + 1–2 novos pilares com rationale.",
            to: `${toolsBase}/direcionamento`,
            icon: Compass,
          },
        ]}
      />
    </div>
  );
}

/**
 * Ações do Controle — sub-fase da Execução Guiada (aba "Controle" do
 * `ExecucaoPanel`): o Relatório de Evolução mensal, os atalhos para o
 * dashboard de KPIs e o Registro de Reuniões e, no fim, a conclusão da fase
 * pelo consultor — o gate que avança o ciclo para a Consolidação.
 */
export function ConsoleControleAcoes({
  engagement,
  cycle,
  canEdit,
}: {
  engagement: EngagementWithRelations;
  cycle: Cycle;
  canEdit: boolean;
}) {
  // Linhas do core chegam destipadas (genérico do coreClient) — mesmo cast
  // do `ExecucaoPanel`.
  const { id: engagementId, company_id: companyId } = engagement as unknown as {
    id: string;
    company_id: string;
  };
  const base = `/core/engagements/${engagementId}`;
  const toolsBase = empresaEngagementBase(companyId, engagementId);
  const filenameSlug = (engagement.company_name ?? "cliente")
    .replace(/\s+/g, "-")
    .toLowerCase();

  return (
    <div className="space-y-4">
      <ReportActions<RelatorioEvolucaoReport>
        title="Relatório de Evolução"
        editavel
        assinavel={canEdit}
        titleAjuda={<CardAjuda id="relatorio_evolucao" />}
        description="Consolida medições + atas do mês em narrativa executiva."
        functionName="generate-core-relatorio-evolucao"
        artifactType="relatorio_evolucao_report"
        cycleId={cycle.id}
        filenameBase={`relatorio-evolucao-${filenameSlug}`}
        canGenerate={canEdit}
        renderPdf={(report) => (
          <RelatorioEvolucaoPdf
            report={report}
            empresa={engagement.company_name ?? "Empresa"}
          />
        )}
      />
      <FasesToolsCard
        title="Ferramentas do Controle"
        description="Controle, dentro da Execução Guiada (fase 5)."
        items={[
          {
            label: "Controle (dashboard de KPIs)",
            description: "Medições quinzenais dos KPIs do ciclo.",
            to: `${base}/controle`,
            icon: LineChart,
          },
          {
            label: "Registro de Reuniões",
            description: "Decisões e ajustes do ritmo quinzenal.",
            to: `${toolsBase}/registro-reunioes`,
            icon: CalendarClock,
          },
        ]}
      />
      <ConcluirExecucaoCard cycle={cycle} canEdit={canEdit} />
    </div>
  );
}

/**
 * Gate da Execução Guiada: o consultor conclui a fase quando o Plano de 16
 * Semanas termina. Não é o Relatório de Evolução — ele é mensal, e a primeira
 * aprovação encerraria a fase no mês 1.
 */
function ConcluirExecucaoCard({
  cycle,
  canEdit,
}: {
  cycle: Cycle;
  canEdit: boolean;
}) {
  const concluir = useConcluirExecucao();
  const concluidaEm = cycle.execucao_concluida_at;
  // Ciclo que chegou à Consolidação antes deste gate existir não tem data.
  const jaConcluida =
    !!concluidaEm ||
    faseAlcancada(cycle.current_fase as Fase, "consolidacao");

  return (
    <CorePanel
      icon={CheckCircle2}
      title={
        <>
          Concluir a Execução Guiada
          <CardAjuda id="concluir_execucao" />
        </>
      }
      description="Quando o Plano de 16 Semanas terminar, conclua a fase: o ciclo avança para a Consolidação na hora. Os Relatórios de Evolução mensais não mexem na fase."
      action={
        jaConcluida ? (
          <Chip tone="green">
            {concluidaEm
              ? `Concluída em ${new Date(concluidaEm).toLocaleDateString("pt-BR")}`
              : "Concluída"}
          </Chip>
        ) : canEdit ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" className="shrink-0" disabled={concluir.isPending}>
                {concluir.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-1" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 mr-1" />
                )}
                Concluir Execução Guiada
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Concluir a Execução Guiada?</AlertDialogTitle>
                <AlertDialogDescription>
                  O ciclo avança para a Consolidação e o cliente passa a ver a
                  fase 6. Não dá para desfazer pelo sistema: confirme só com o
                  plano encerrado.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => concluir.mutate({ cycleId: cycle.id })}
                >
                  Concluir e avançar
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        ) : undefined
      }
    />
  );
}

// ── Fase 3 — Priorização ──────────────────────────────────────────────

/**
 * Documentos da Priorização no console: status da matriz/mapa de decisão,
 * publicar para o cliente e atalho para o editor do consultor
 * (`/priorizacao/editor`). A rota do engagement mostra só a visão do
 * cliente, então a aprovação vive aqui.
 */
function ConsolePriorizacaoAcoes({
  cycle,
  toolsBase,
  canEdit,
  onOpenDoc,
}: {
  cycle: Cycle;
  toolsBase: string;
  canEdit: boolean;
  /** Painel do console: abre o editor embutido em vez de navegar. */
  onOpenDoc?: (target: { tab?: string; pilar?: Pilar }) => void;
}) {
  const { data: matrixArtifact } = useArtifactByType(
    cycle.id,
    "matriz_priorizacao",
  );
  const { data: decisionArtifact } = useArtifactByType(
    cycle.id,
    "mapa_decisao",
  );
  const { data: reportArtifact } = useArtifactByType(
    cycle.id,
    "mapa_decisao_report",
  );
  const setPublished = useSetPriorizacaoPublished();
  const published = !!cycle.priorizacao_published_at;
  const decisionSigned = decisionArtifact?.status === "signed";

  return (
    <div className="space-y-4">
      <CorePanel
        icon={FileStack}
        title={
          <>
            Documentos da Priorização
            <CardAjuda id="documentos_priorizacao" />
          </>
        }
        description="Matriz, Mapa de Decisão e relatório: edite e assine no editor do consultor."
        action={
          onOpenDoc ? (
            <Button size="sm" className="shrink-0" onClick={() => onOpenDoc({})}>
              <PenLine className="h-4 w-4 mr-1" />
              Abrir editor
            </Button>
          ) : (
            <Button size="sm" className="shrink-0" asChild>
              <Link to={`${toolsBase}/priorizacao/editor`}>
                <PenLine className="h-4 w-4 mr-1" />
                Abrir editor
              </Link>
            </Button>
          )
        }
      >
        <ul className="divide-y divide-border">
          <DocStatusRow
            label="Matriz de Priorização"
            status={matrixArtifact?.status}
            to={`${toolsBase}/priorizacao/editor?tab=matriz`}
            onOpen={onOpenDoc ? () => onOpenDoc({ tab: "matriz" }) : undefined}
          />
          <DocStatusRow
            label="Mapa de Decisão"
            status={decisionArtifact?.status}
            to={`${toolsBase}/priorizacao/editor?tab=decisao`}
            onOpen={onOpenDoc ? () => onOpenDoc({ tab: "decisao" }) : undefined}
          />
          <DocStatusRow
            label="Relatório do Mapa de Decisão"
            status={reportArtifact ? "signed" : undefined}
            doneLabel="Gerado"
            missingLabel="Não gerado"
            to={`${toolsBase}/priorizacao/editor`}
            onOpen={onOpenDoc ? () => onOpenDoc({}) : undefined}
          />
          <DocStatusRow
            label="Ciclo de maturidade"
            status={cycle.ciclo_maturidade ? "signed" : undefined}
            doneLabel={
              cycle.ciclo_maturidade
                ? CICLO_LABELS[cycle.ciclo_maturidade as CicloMaturidade]
                : undefined
            }
            missingLabel="Em definição"
            to={`${toolsBase}/priorizacao/editor`}
            onOpen={onOpenDoc ? () => onOpenDoc({}) : undefined}
          />
        </ul>
      </CorePanel>

      <PublishFaseCard
        description="Ao publicar, o dono passa a ver no portal: ciclo de maturidade, Matriz de Decisão CORE e o Relatório do Mapa de Decisão."
        ajuda={<CardAjuda id="publicar_priorizacao" />}
        published={published}
        publishedAt={cycle.priorizacao_published_at}
        canEdit={canEdit}
        disabled={!published && !decisionSigned}
        requirementHint="Requer o Mapa de Decisão assinado."
        isPending={setPublished.isPending}
        onToggle={() =>
          setPublished.mutate({ cycleId: cycle.id, published: !published })
        }
      />

      <FasesToolsCard
        title="Ferramentas desta fase"
        description="Fase 3, Priorização."
        items={[
          {
            label: "Árvore de Problema",
            description: "Ferramenta do consultor para a causa raiz.",
            to: `${toolsBase}/arvore-problema`,
            icon: TreePine,
          },
        ]}
      />
    </div>
  );
}

// ── Fase 4 — Arquitetura ──────────────────────────────────────────────

// Blueprint removido do produto (set/2026, padrão PESTEL) — dados antigos
// permanecem no banco, sem superfície.
const ARQUITETURA_DOCS: Array<{ type: string; label: string; tab: string }> = [
  { type: "okr", label: "OKR", tab: "okr" },
  { type: "kpis", label: "KPIs", tab: "kpi" },
  { type: "matriz_raci", label: "RACI", tab: "raci" },
  { type: "plano_16_semanas", label: "Plano 16 semanas", tab: "plano" },
];

/**
 * Documentos da Arquitetura no console: status dos 4 documentos por pilar
 * do ciclo, publicar para o cliente e atalho para o editor do consultor
 * (`/arquitetura/editor`).
 */
function ConsoleArquiteturaAcoes({
  cycle,
  toolsBase,
  canEdit,
  onOpenDoc,
}: {
  cycle: Cycle;
  toolsBase: string;
  canEdit: boolean;
  /** Painel do console: abre o editor embutido no pilar+doc em vez de navegar. */
  onOpenDoc?: (target: { tab?: string; pilar?: Pilar }) => void;
}) {
  const { data: artifacts } = useArtifacts(cycle.id);
  const setPublished = useSetArquiteturaPublished();
  const published = !!cycle.arquitetura_published_at;

  const pilares: Pilar[] = [];
  if (cycle.pilar_principal) pilares.push(cycle.pilar_principal as Pilar);
  if (cycle.pilar_secundario) pilares.push(cycle.pilar_secundario as Pilar);

  return (
    <div className="space-y-4">
      <CorePanel
        icon={FileStack}
        title={
          <>
            Documentos da Arquitetura
            <CardAjuda id="documentos_arquitetura" />
          </>
        }
        description="OKR, KPIs, RACI e Plano de 16 Semanas por pilar: edite e aprove no editor do consultor."
        action={
          onOpenDoc ? (
            <Button size="sm" className="shrink-0" onClick={() => onOpenDoc({})}>
              <PenLine className="h-4 w-4 mr-1" />
              Abrir editor
            </Button>
          ) : (
            <Button size="sm" className="shrink-0" asChild>
              <Link to={`${toolsBase}/arquitetura/editor`}>
                <PenLine className="h-4 w-4 mr-1" />
                Abrir editor
              </Link>
            </Button>
          )
        }
      >
        {pilares.length === 0 ? (
          <CoreEmptyState className="py-6">
            Os pilares deste ciclo ainda não foram decididos. Finalize o
            Mapa de Decisão na Priorização.
          </CoreEmptyState>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {pilares.map((p) => (
              <div key={p} className="min-w-0">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  {PILAR_LABELS[p]}
                  {p === cycle.pilar_principal ? (
                    <span className="text-primary"> · principal</span>
                  ) : (
                    ""
                  )}
                </p>
                <ul className="divide-y divide-border">
                  {ARQUITETURA_DOCS.map((doc) => (
                    <DocStatusRow
                      key={doc.type}
                      label={doc.label}
                      to={`${toolsBase}/arquitetura/editor`}
                      onOpen={
                        onOpenDoc
                          ? () => onOpenDoc({ pilar: p, tab: doc.tab })
                          : undefined
                      }
                      status={
                        (artifacts ?? []).find(
                          (a) =>
                            a.artifact_type === doc.type && a.pilar === p,
                        )?.status ?? undefined
                      }
                    />
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
      </CorePanel>

      <PublishFaseCard
        description="Ao publicar, o dono passa a ver no portal os relatórios da Arquitetura (OKR e Plano de 16 Semanas) de cada pilar, para download."
        ajuda={<CardAjuda id="publicar_arquitetura" />}
        published={published}
        publishedAt={cycle.arquitetura_published_at}
        canEdit={canEdit}
        isPending={setPublished.isPending}
        onToggle={() =>
          setPublished.mutate({ cycleId: cycle.id, published: !published })
        }
      />
    </div>
  );
}

// ── Helpers compartilhados (status de documento + publicar) ──────────

const DOC_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Rascunho", tone: "neutral" },
  review: { label: "Em revisão", tone: "amber" },
  approved: { label: "Aprovado", tone: "blue" },
  signed: { label: "Assinado", tone: "green" },
};

function DocStatusRow({
  label,
  status,
  doneLabel,
  missingLabel = "Não iniciado",
  to,
  onOpen,
}: {
  label: string;
  status?: string;
  /** Sobrescreve o rótulo quando o documento existe (ex.: "Gerado"). */
  doneLabel?: string;
  missingLabel?: string;
  /** Quando setado, a linha vira link para onde o documento é trabalhado. */
  to?: string;
  /**
   * Abre o documento ali mesmo (troca de aba/estado no painel), sem navegar.
   * Tem precedência sobre `to` — é o modo dos painéis do console.
   */
  onOpen?: () => void;
}) {
  const meta = status ? DOC_STATUS[status] : undefined;
  const badge = meta ? (
    <Chip tone={meta.tone}>{doneLabel ?? meta.label}</Chip>
  ) : (
    <Chip tone="neutral" className="opacity-80">
      {missingLabel}
    </Chip>
  );

  if (onOpen) {
    return (
      <li>
        <button
          type="button"
          onClick={onOpen}
          className="group -mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 py-2 text-left text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 truncate">{label}</span>
          <span className="flex items-center gap-2 shrink-0">
            {badge}
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 transition-colors group-hover:text-primary" />
          </span>
        </button>
      </li>
    );
  }

  if (to) {
    return (
      <li>
        <Link
          to={to}
          className="group -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 truncate">{label}</span>
          <span className="flex items-center gap-2 shrink-0">
            {badge}
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/50 transition-colors group-hover:text-primary" />
          </span>
        </Link>
      </li>
    );
  }

  return (
    <li className="py-2 flex items-center justify-between gap-3 text-sm">
      <span className="min-w-0 truncate">{label}</span>
      {badge}
    </li>
  );
}

/**
 * Card "Publicar para o cliente" — espelho do card que vivia nas páginas
 * de Priorização/Arquitetura; o gating de requisito vem por prop.
 */
function PublishFaseCard({
  description,
  published,
  publishedAt,
  canEdit,
  disabled = false,
  requirementHint,
  isPending,
  onToggle,
  ajuda,
}: {
  description: string;
  published: boolean;
  publishedAt: string | null;
  canEdit: boolean;
  disabled?: boolean;
  requirementHint?: string;
  isPending: boolean;
  onToggle: () => void;
  /** Ícone "?" de ajuda ao lado do título (ex.: <CardAjuda/>). */
  ajuda?: React.ReactNode;
}) {
  return (
    <section className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-border bg-card p-5">
      <div className="min-w-0 flex-1 space-y-1.5">
        <h2 className="flex flex-wrap items-center gap-2 text-base font-semibold">
          <Users className="h-4 w-4 shrink-0 text-primary" /> Publicar para o
          cliente
          {ajuda}
          {published ? (
            <Chip tone="green">
              Publicado{" "}
              {publishedAt
                ? `em ${new Date(publishedAt).toLocaleDateString("pt-BR")}`
                : ""}
            </Chip>
          ) : (
            <Chip tone="neutral">Não publicado</Chip>
          )}
        </h2>
        <p className="text-xs text-muted-foreground">
          {description}
          {!published && disabled && requirementHint
            ? ` ${requirementHint}`
            : ""}
        </p>
      </div>
      {canEdit ? (
        <Button
          variant={published ? "outline" : "default"}
          className="shrink-0"
          onClick={onToggle}
          disabled={isPending || disabled}
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : null}
          {published ? "Despublicar" : "Publicar para o cliente"}
        </Button>
      ) : null}
    </section>
  );
}
