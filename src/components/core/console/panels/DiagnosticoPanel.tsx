/**
 * Painel da fase Diagnóstico no console de Empresas — leitura + auditoria.
 *
 * Duas ABAS, não uma pilha. Empilhado, o painel passava de quatro telas de
 * rolagem e o consultor perdia o resultado (o que a fase entrega) no meio do
 * trilho de evidência (como se chegou nele):
 *
 *  - `Diagnóstico` — o resultado: o Relatório de Inteligência, que é o
 *    documento que o cliente recebe. É o que se abre por padrão. O card
 *    `MatrizDiagnosticoPanel` (Índice CORE + pilares + subcritérios) saiu
 *    daqui: hoje vive na aba Priorização, colado à decisão que ele embasa.
 *  - `Auditoria` — o trilho de evidência, consultado sob demanda: um card por
 *    entrevista (dono + cada líder) que mostra as NOTAS que o agente derivou
 *    dela (nota + confiança + raciocínio) junto da própria entrevista
 *    (`RoteiroRespostas`), mais as notas que o consultor deu aos documentos.
 *    Junto porque respondem à mesma pergunta: de onde veio esta nota?
 *  - `Diagnóstico Estrutural` — a ferramenta inteira do consultor embutida
 *    (síntese, Preencher com IA, Validar) — era um atalho dentro de
 *    "Ferramentas"; virou aba própria a pedido do produto.
 *  - `Score de Maturidade` — idem: a leitura do score como aba própria.
 *
 * Route-free: recebe `engagement` + `cycle` e consulta pelos ids (não usa
 * useParams), igual ao `ImersaoPanel`.
 */
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, ListChecks, MessagesSquare, PenLine } from "lucide-react";

import { Button } from "@/components/ui/button";

import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { Chip } from "@/components/core/ui/dense";
import {
  CoreEmptyState,
  CorePanel,
  CoreSectionHeader,
} from "@/components/core/ui/CorePanel";
import type { Tone } from "@/lib/core/priorizacao-view";
import { empresaEngagementBase } from "@/lib/core/toolRoutes";
import type { Cycle } from "@/hooks/core/useCycles";
import type { EngagementWithRelations } from "@/hooks/core/useEngagements";
import type { ConsoleNavRequest } from "../EngagementConsole";
import { DiagnosticoEstruturalBody } from "@/pages/core/engagements/fase2/DiagnosticoEstruturalPage";
import { ScoreMaturidadeBody } from "@/pages/core/engagements/fase2/ScoreMaturidadePage";
import { useCoreMeetings, type CoreMeeting } from "@/hooks/core/useCoreMeetings";
import { useLeaderContacts } from "@/hooks/core/useLeaderContacts";
import {
  useSubcriterioScores,
  type SubcriterioScoreRow,
} from "@/hooks/core/useMatrizDecisao";
import {
  PILAR_LABELS,
  SUBCRITERIO_LABELS,
  SUBCRITERIOS_BY_PILAR,
  coerceCargos,
  LEADER_CARGO_LABELS,
  type SubcriterioPilar,
} from "@/lib/core-methodology";
import { DiagnosticoReportCard } from "@/components/core/diagnostico/DiagnosticoReportCard";
import { useDiagnosticoDocumento } from "@/hooks/core/useDiagnosticoDocumento";
import { RoteiroRespostas } from "@/components/core/RoteiroRespostas";

const SUBCRITERIO_PILAR_LABELS: Record<SubcriterioPilar, string> = {
  ...(PILAR_LABELS as Record<string, string>),
  financeiro: "Financeiro",
} as Record<SubcriterioPilar, string>;

const PILAR_ORDER = Object.keys(SUBCRITERIOS_BY_PILAR) as SubcriterioPilar[];

const CONFIDENCE_META: Record<string, { label: string; tone: Tone }> = {
  high: { label: "confiança alta", tone: "green" },
  medium: { label: "confiança média", tone: "amber" },
  low: { label: "confiança baixa", tone: "red" },
};

const EXTRACTION_BADGE: Record<string, { label: string; tone: Tone }> = {
  ready: { label: "Extraída", tone: "green" },
  processing: { label: "Processando", tone: "blue" },
  pending: { label: "Pendente", tone: "neutral" },
  failed: { label: "Falhou", tone: "red" },
};

export function DiagnosticoPanel({
  engagement,
  cycle,
  canEdit,
  navTarget,
}: {
  engagement: EngagementWithRelations;
  cycle: Cycle;
  canEdit: boolean;
  navTarget?: ConsoleNavRequest | null;
}) {
  // Linhas do core chegam destipadas (genérico do coreClient) — mesmo cast do
  // ArquiteturaPanel.
  const { id: engagementId, company_id: companyId } = engagement as unknown as {
    id: string;
    company_id: string;
  };
  const [tab, setTab] = useState("diagnostico");
  // Navegação dirigida (banner "Próximo passo" / gate): abre a aba pedida.
  useEffect(() => {
    if (navTarget?.tab) setTab(navTarget.tab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [navTarget?.nonce]);
  const toolsBase = empresaEngagementBase(companyId, engagementId);
  const { data: scores = [] } = useSubcriterioScores(cycle.id);
  // Notas que o consultor deu aos documentos (respondent_kind='document').
  // Não pertencem a nenhuma entrevista, então têm auditoria própria.
  const documentScores = scores.filter((s) => s.respondent_kind === "document");
  // Memória de cálculo do PDF — números direto do banco.
  const documento = useDiagnosticoDocumento(cycle.id);

  // Contagem na aba: sem isso "Auditoria" é uma porta fechada — o consultor não
  // sabe se há entrevista atrás dela sem clicar. Mesma query do filho (React
  // Query dedupe), sem ida extra à rede.
  const { data: meetings } = useCoreMeetings(cycle.id);
  const entrevistasCount = (meetings ?? []).filter(isEntrevista).length;

  return (
    <Tabs
      value={tab}
      onValueChange={setTab}
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="diagnostico">Diagnóstico</TabsTrigger>
          <TabsTrigger value="auditoria">
            Auditoria
            {entrevistasCount > 0 ? (
              <span className="ml-1.5 text-xs font-normal text-muted-foreground tabular-nums">
                {entrevistasCount}
              </span>
            ) : null}
          </TabsTrigger>
          <TabsTrigger value="estrutural">Diagnóstico Estrutural</TabsTrigger>
          <TabsTrigger value="score">Score de Maturidade</TabsTrigger>
        </TabsList>
        {canEdit ? (
          <Button size="sm" variant="outline" className="shrink-0" asChild>
            <Link to={`${toolsBase}/diagnostico-estrutural`}>
              <PenLine className="mr-1 h-4 w-4" />
              Abrir editor
            </Link>
          </Button>
        ) : null}
      </div>

      {/* O resultado da fase: o documento que o cliente recebe. O Diagnóstico
          CORE saiu daqui — vive na aba Priorização. */}
      <TabsContent value="diagnostico" className="mt-0 space-y-6">
        {/* Gerar, revisar, aprovar e baixar o Relatório de Inteligência — no
            console, que é onde o consultor opera a fase. A tela do cliente só
            mostra o documento depois de aprovado. */}
        <DiagnosticoReportCard
          cycleId={cycle.id}
          empresa={engagement.company_name ?? "Empresa"}
          documento={documento}
          modo="consultor"
        />
      </TabsContent>

      {/* De onde veio cada nota — entrevistas e documentos, as duas fontes. */}
      <TabsContent value="auditoria" className="mt-0 space-y-6">
        <div className="space-y-4">
          <CoreSectionHeader
            icon={MessagesSquare}
            title="Entrevistas"
            description="Cada card é uma entrevista. Abra pra conferir as respostas extraídas e as notas que o agente derivou delas (nota, confiança e raciocínio) e validar contra a evidência."
          />
          <DiagnosticoAuditoria
            engagement={engagement}
            cycle={cycle}
            scores={scores}
          />
        </div>

        {documentScores.length > 0 ? (
          <div className="space-y-4 border-t border-border pt-6">
            <CoreSectionHeader
              icon={FileText}
              title="Documentos"
              description="Notas 1–5 que o consultor atribuiu aos documentos aprovados (§B4: o dado manda: evidência de peso máximo na matriz)."
            />
            <RespondentScoresCard name="Documentos" scores={documentScores} />
          </div>
        ) : null}
      </TabsContent>

      {/* A ferramenta inteira do consultor, embutida — síntese, Preencher
          com IA e "Validar diagnóstico" sem sair do console. */}
      <TabsContent value="estrutural" className="mt-0">
        <DiagnosticoEstruturalBody
          engagementId={engagementId}
          showHeader={false}
        />
      </TabsContent>

      <TabsContent value="score" className="mt-0">
        <ScoreMaturidadeBody engagementId={engagementId} />
      </TabsContent>
    </Tabs>
  );
}

/** Entrevista de imersão — do dono ou de um líder. */
function isEntrevista(m: CoreMeeting): boolean {
  return m.kind === "entrevista_dono" || m.kind === "entrevista_lider";
}

/**
 * Card por entrevista → abre a entrevista + as notas derivadas dela. O trilho
 * de auditoria: entrevista (evidência) ↔ nota (subcritério) ↔ raciocínio.
 */
function DiagnosticoAuditoria({
  engagement,
  cycle,
  scores,
}: {
  engagement: EngagementWithRelations;
  cycle: Cycle;
  scores: SubcriterioScoreRow[];
}) {
  const { data: meetings, isLoading } = useCoreMeetings(cycle.id);
  const { data: leaderContacts } = useLeaderContacts(engagement.id);

  const entrevistas = (meetings ?? [])
    .filter(isEntrevista)
    .sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "entrevista_dono" ? -1 : 1;
      return `${a.session_date}T${a.start_time}`.localeCompare(
        `${b.session_date}T${b.start_time}`,
      );
    });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    entrevistas.find((m) => m.id === selectedId) ?? entrevistas[0] ?? null;

  const ownerName =
    engagement.owner_name ?? engagement.owner_email ?? "Dono";

  const contactsById = new Map(
    (leaderContacts ?? []).map((c) => [c.id, c]),
  );

  if (isLoading) return <Skeleton className="h-72 w-full" />;

  if (entrevistas.length === 0) {
    return (
      <CoreEmptyState icon={MessagesSquare} title="Nenhuma entrevista registrada ainda." />
    );
  }

  // Notas do respondente da entrevista selecionada.
  const respondentScores = selected
    ? scoresForMeeting(scores, selected)
    : [];
  const selectedName = selected
    ? meetingName(selected, ownerName, contactsById)
    : "";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {entrevistas.map((m) => {
          const isDono = m.kind === "entrevista_dono";
          const contact = m.leader_contact_id
            ? contactsById.get(m.leader_contact_id)
            : null;
          const cargos = coerceCargos(contact?.cargo);
          const nome = isDono ? ownerName : contact?.full_name ?? "Líder";
          const statusMeta = m.extraction_status
            ? EXTRACTION_BADGE[m.extraction_status]
            : undefined;
          const notasCount = scoresForMeeting(scores, m).length;
          const isSelected = selected?.id === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedId(m.id)}
              aria-pressed={isSelected}
              className={cn(
                "min-w-0 max-w-full rounded-lg border p-3 text-left transition-colors sm:min-w-48 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isSelected
                  ? "border-primary/50 bg-primary/10"
                  : "border-border bg-card hover:border-primary/30",
              )}
            >
              <p className="text-sm font-medium truncate">{nome}</p>
              <p className="text-xs text-muted-foreground truncate">
                {isDono
                  ? "Entrevista do dono"
                  : cargos.length > 0
                    ? cargos.map((c) => LEADER_CARGO_LABELS[c]).join(" · ")
                    : "Entrevista do líder"}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                {statusMeta ? (
                  <Chip tone={statusMeta.tone}>{statusMeta.label}</Chip>
                ) : null}
                <span className="text-[10px] tabular-nums text-muted-foreground">
                  {notasCount} nota{notasCount === 1 ? "" : "s"}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {selected ? (
        <div className="space-y-4">
          <RespondentScoresCard name={selectedName} scores={respondentScores} />
          <RoteiroRespostas
            meetingId={selected.id}
            showPreflight={false}
            showOutcomes={false}
            collapsibleBlocks
            // A Matriz de Validação da Imersão já entrega essa leitura cruzada,
            // e mais segmentada. Segue editável na aba Respostas.
            showSinteseCruzada={false}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Notas atribuídas ao respondente de uma reunião (dono ou líder). */
function scoresForMeeting(
  scores: SubcriterioScoreRow[],
  meeting: CoreMeeting,
): SubcriterioScoreRow[] {
  if (meeting.kind === "entrevista_dono") {
    return scores.filter((s) => s.respondent_kind === "dono");
  }
  if (meeting.kind === "entrevista_lider" && meeting.leader_contact_id) {
    return scores.filter(
      (s) =>
        s.respondent_kind === "leader" &&
        s.respondent_id === meeting.leader_contact_id,
    );
  }
  return [];
}

function meetingName(
  meeting: CoreMeeting,
  ownerName: string,
  contactsById: Map<string, { full_name: string }>,
): string {
  if (meeting.kind === "entrevista_dono") return ownerName;
  const contact = meeting.leader_contact_id
    ? contactsById.get(meeting.leader_contact_id)
    : null;
  return contact?.full_name ?? "Líder";
}

/**
 * As notas de subcritério que o agente derivou desta entrevista, agrupadas por
 * pilar. É a peça de auditoria: nota + confiança + raciocínio por subcritério.
 */
function RespondentScoresCard({
  name,
  scores,
}: {
  name: string;
  scores: SubcriterioScoreRow[];
}) {
  if (scores.length === 0) {
    return (
      <CorePanel icon={ListChecks} title={`Notas derivadas · ${name}`}>
        <p className="text-sm text-muted-foreground">
          Nenhuma nota atribuída a esta entrevista ainda. Rode o cálculo do
          Diagnóstico (score-pilar) para gerar as notas.
        </p>
      </CorePanel>
    );
  }

  const byPilar = new Map<SubcriterioPilar, SubcriterioScoreRow[]>();
  for (const s of scores) {
    const list = byPilar.get(s.pilar) ?? [];
    list.push(s);
    byPilar.set(s.pilar, list);
  }

  const pilaresPresentes = PILAR_ORDER.filter((p) => byPilar.has(p));

  return (
    <CorePanel
      icon={ListChecks}
      title={`Notas derivadas · ${name}`}
      description="Abra cada pilar pra conferir a nota (1–5), a confiança e o raciocínio por subcritério. Valide contra a entrevista abaixo."
    >
      <Accordion type="multiple" className="w-full">
        {pilaresPresentes.map((pilar) => {
          const rows = byPilar
            .get(pilar)!
            .slice()
            .sort((a, b) => a.subcriterio.localeCompare(b.subcriterio));
          const media =
            rows.reduce((acc, r) => acc + r.nota, 0) / rows.length;
          return (
            <AccordionItem key={pilar} value={pilar}>
              <AccordionTrigger className="hover:no-underline">
                <span className="flex items-center gap-2 flex-wrap text-left">
                  <span className="text-sm font-semibold">
                    {SUBCRITERIO_PILAR_LABELS[pilar]}
                  </span>
                  <span className="text-xs font-normal text-muted-foreground">
                    {rows.length} nota{rows.length === 1 ? "" : "s"} · média{" "}
                    {media.toFixed(1)}/5
                  </span>
                </span>
              </AccordionTrigger>
              <AccordionContent>
                <div className="space-y-2 pb-1">
                  {rows.map((s) => {
                    const conf = CONFIDENCE_META[s.confidence];
                    return (
                      <div
                        key={s.id}
                        className="space-y-1.5 rounded-lg border border-border bg-muted/20 p-3"
                      >
                        <div className="flex items-center justify-between gap-3 flex-wrap">
                          <p className="text-sm font-medium">
                            {SUBCRITERIO_LABELS[s.subcriterio] ??
                              s.subcriterio}
                          </p>
                          <div className="flex items-center gap-2 shrink-0">
                            {conf ? (
                              <Chip tone={conf.tone}>{conf.label}</Chip>
                            ) : null}
                            <span className="text-sm tabular-nums font-semibold">
                              {s.nota}
                              <span className="text-xs text-muted-foreground">
                                {" "}
                                / 5
                              </span>
                            </span>
                          </div>
                        </div>
                        {s.rationale ? (
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {s.rationale}
                          </p>
                        ) : (
                          <p className="text-xs text-muted-foreground italic">
                            Sem raciocínio registrado.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </AccordionContent>
            </AccordionItem>
          );
        })}
      </Accordion>
    </CorePanel>
  );
}
