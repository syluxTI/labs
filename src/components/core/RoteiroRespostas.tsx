import { useMemo } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  CheckCircle2,
  ChevronDown,
  FileText,
  ListTree,
  Loader2,
  Scale,
  Sparkles,
  Star,
  Target,
  Video,
  Zap,
} from "lucide-react";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/core/ui/dense";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  useCoreMeeting,
  useExtractInterview,
  useFetchMeetingArtifacts,
} from "@/hooks/core/useCoreMeetings";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useLeaderContacts } from "@/hooks/core/useLeaderContacts";
import {
  PILAR_LABELS,
  LEADER_CARGO_LABELS,
  coerceCargos,
  type Pilar,
  type LeaderCargo,
} from "@/lib/core-methodology";
import { cn } from "@/lib/utils";
import {
  isExtractionRunning,
  isExtractionStale,
} from "@/lib/core-extraction-status";
import {
  ENTREVISTA_DONO_ROTEIRO,
  INTERVIEW_OUTCOMES,
  INTERVIEW_PREFLIGHT,
  type InterviewExtraction as DonoExtraction,
  type InterviewBlock as DonoBlock,
} from "@/data/core/entrevista-dono-roteiro";
import {
  ENTREVISTA_LIDER_ROTEIRO,
  INTERVIEW_LIDER_PREFLIGHT,
  INTERVIEW_LIDER_OUTCOMES,
  LEADER_MATURITY_CRITERIA,
  LEADER_MATURITY_SCALE,
  type InterviewLiderExtraction,
  type InterviewBlock as LiderBlock,
} from "@/data/core/entrevista-lider-roteiro";

type AnyBlock = DonoBlock | LiderBlock;
type AnyExtraction = DonoExtraction | InterviewLiderExtraction;

/**
 * Roteiro estruturado de Entrevista em modo LEITURA — funciona tanto para o
 * dono quanto para os líderes. Seleciona a estrutura (perguntas, condução,
 * extração) baseado em `meeting.kind`.
 *
 * As respostas, a síntese e o nível do líder saem todos da extração da IA
 * (`core-extract-interview`) e são exibidos como estão. NADA nesta tela é
 * editável à mão — nem a extração, nem a transcrição. Digitar por cima dava a
 * ilusão de controle e três problemas reais: a próxima re-extração sobrescrevia
 * em silêncio, não ficava registro de que um humano mexeu, e o salvar carimbava
 * `extraction_status: 'ready'`, mascarando extração que havia falhado. O
 * status já é marcado pela própria função de extração.
 *
 * Quando algo sai errado, os dois caminhos são automáticos e rastreáveis:
 * re-buscar a transcrição no Meet (o cron falhou ou o texto veio pela metade)
 * ou re-extrair (a transcrição está certa, a leitura da IA não).
 *
 * Usado pela página de roteiro (dentro de Empresas), pela aba "Respostas" do
 * detalhe da empresa e pela auditoria da fase Diagnóstico.
 */
export function RoteiroRespostas({
  meetingId,
  showPreflight = true,
  showOutcomes = true,
  collapsibleBlocks = false,
  showSinteseCruzada = true,
  pageHeader = false,
}: {
  meetingId: string;
  /**
   * Abre com o `CorePageHeader` (h1 + "Fase 1 de 6 · Imersão") — só na
   * página do roteiro. Embutido (aba Respostas, auditoria) o cabeçalho é de
   * seção (h2), para não competir com o título da página que o contém.
   */
  pageHeader?: boolean;
  /** Card de princípios de condução (útil pré-entrevista). */
  showPreflight?: boolean;
  /** Card "O que precisa sair daqui". */
  showOutcomes?: boolean;
  /** Colapsa cada bloco (perguntas/respostas) num accordion — útil na
   * auditoria, onde a entrevista é referência e não formulário de preenchimento. */
  collapsibleBlocks?: boolean;
  /**
   * Card "Síntese cruzada" (só entrevista do dono). Desligado na auditoria do
   * Diagnóstico, onde é redundante: a Matriz de Validação da Imersão já entrega
   * a mesma leitura cruzada, e mais segmentada (dono × líder × dados).
   *
   * Fica ligado onde o consultor EDITA a entrevista — os 3 campos continuam
   * alimentando o `core-analyze-imersao` (que monta a própria Matriz) e o
   * `core-derive-signals`, então precisam seguir corrigíveis em algum lugar.
   */
  showSinteseCruzada?: boolean;
}) {
  const { isStaff } = useCoreRole();
  const { data: meeting, isLoading } = useCoreMeeting(meetingId);

  const isLider = meeting?.kind === "entrevista_lider";
  const engagementId = meeting?.engagement_id ?? undefined;

  // Resolve the leader's cargos so we can filter the roteiro to only show
  // universal blocos + the blocos das áreas do líder. `leader_contacts.cargo`
  // é TEXT[] — um líder pode acumular áreas; `coerceCargos` normaliza.
  const { data: leaderContacts } = useLeaderContacts(
    isLider ? engagementId : undefined,
  );
  const leaderContact = isLider && meeting?.leader_contact_id
    ? leaderContacts?.find((c) => c.id === meeting.leader_contact_id)
    : undefined;
  const leaderCargos: LeaderCargo[] = coerceCargos(leaderContact?.cargo);

  const blocks: AnyBlock[] = isLider
    ? ENTREVISTA_LIDER_ROTEIRO.filter((b) => {
        if (!b.pilares || b.pilares.length === 0) return true;
        return b.pilares.some((p) => leaderCargos.includes(p));
      })
    : ENTREVISTA_DONO_ROTEIRO;
  const preflight = isLider ? INTERVIEW_LIDER_PREFLIGHT : INTERVIEW_PREFLIGHT;
  const outcomes = isLider ? INTERVIEW_LIDER_OUTCOMES : INTERVIEW_OUTCOMES;

  /**
   * A extração é SAÍDA da IA, não formulário — renderiza direto do que está
   * gravado, sem cópia editável em state.
   *
   * Corrigir uma extração ruim é re-extrair (card "Transcrição da reunião"
   * acima). Digitar por cima da saída era pior que inútil: a próxima
   * re-extração sobrescrevia em silêncio, não sobrava registro de que um
   * humano mexeu, e salvar carimbava `extraction_status: 'ready'` —
   * mascarando uma extração que falhou.
   */
  const extraction: AnyExtraction = useMemo(
    () =>
      (meeting?.extraction as unknown as AnyExtraction | null) ??
      emptyExtraction(),
    [meeting?.extraction],
  );

  if (isLoading) return <Skeleton className="h-96 w-full" />;
  if (!meeting) {
    return <p className="text-muted-foreground">Reunião não encontrada.</p>;
  }

  const sessionDate = new Date(`${meeting.session_date}T${meeting.start_time}`);
  const totalQuestions = blocks.reduce((n, b) => n + b.questions.length, 0);
  const answeredCount = blocks.reduce((n, b) => {
    const block = extraction.blocks[b.id];
    if (!block?.answers) return n;
    return (
      n +
      b.questions.filter((q) => (block.answers?.[q.id] ?? "").trim().length > 0)
        .length
    );
  }, 0);

  const meetingPilar = (meeting.pilar as Pilar | null) ?? null;

  const titulo = isLider
    ? "Roteiro — entrevista do líder"
    : "Roteiro — entrevista do dono";
  const extractionChip =
    meeting.extraction_status === "ready" ? (
      <Chip tone="green">Extração concluída</Chip>
    ) : meeting.extraction_status === "processing" ? (
      <Chip tone="blue">Processando</Chip>
    ) : meeting.extraction_status === "failed" ? (
      <Chip tone="red">Extração falhou</Chip>
    ) : (
      <Chip tone="neutral">Pendente</Chip>
    );
  const headerMeta = (
    <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
      <span>{meeting.title}</span>
      {isLider && leaderCargos.length > 0 ? (
        <Chip tone="neutral">
          {leaderCargos.length === 1 ? "Área" : "Áreas"}:{" "}
          {leaderCargos.map((c) => LEADER_CARGO_LABELS[c]).join(" · ")}
        </Chip>
      ) : meetingPilar ? (
        <Chip tone="neutral">{PILAR_LABELS[meetingPilar]}</Chip>
      ) : null}
      <span aria-hidden>·</span>
      <span>
        {format(sessionDate, "EEE, dd 'de' MMM 'às' HH:mm", { locale: ptBR })}
      </span>
    </span>
  );
  const headerActions = (
    <>
      <Chip tone="neutral" className="tabular-nums">
        {answeredCount}/{totalQuestions} respondidas
      </Chip>
      {extractionChip}
      {meeting.meeting_url ? (
        <Button asChild size="sm" variant="outline">
          <a href={meeting.meeting_url} target="_blank" rel="noreferrer">
            <Video className="h-4 w-4 mr-1" /> Meet
          </a>
        </Button>
      ) : null}
    </>
  );

  return (
    <div className="space-y-6">
      {pageHeader ? (
        <CorePageHeader
          fase="imersao"
          title={titulo}
          description={headerMeta}
          actions={headerActions}
        />
      ) : (
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg font-semibold leading-snug">{titulo}</h2>
            <p className="text-sm text-muted-foreground">{headerMeta}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {headerActions}
          </div>
        </header>
      )}

      {/* Preflight */}
      {showPreflight ? (
        <PreflightCard
          title={preflight.title}
          intro={"intro" in preflight ? preflight.intro : undefined}
          principles={preflight.principles as unknown as PreflightPrinciple[]}
        />
      ) : null}

      {/* Transcript card. Auto-pulled by the cron post-meeting; extraction
          fires automatically when the transcript lands. Somente leitura — o
          recovery é re-buscar no Meet ou re-extrair, nunca digitar por cima. */}
      {isStaff ? (
        <TranscriptCard
          meetingId={meeting.id}
          transcript={meeting.transcript ?? ""}
          extractionStatus={meeting.extraction_status}
          extractionStartedAt={meeting.extraction_started_at}
        />
      ) : null}

      {/* 8/10 blocos de roteiro */}
      <CorePanel
        icon={ListTree}
        title={`Estrutura — ${blocks.length} blocos`}
        description="As respostas podem ser preenchidas pela IA a partir da transcrição da reunião e ajustadas manualmente pelo consultor."
      >
        <div className="space-y-4">
          {blocks.map((block) => (
            <BlockCard
              key={block.id}
              block={block}
              extraction={extraction.blocks[block.id]}
              collapsible={collapsibleBlocks}
              pilarHighlight={
                // The lider roteiro is already filtered to only show
                // relevant blocos, so highlighting one over another adds
                // no signal. Keep the dono variant's meeting-pilar
                // highlight as before.
                !isLider &&
                meetingPilar !== null &&
                "pilares" in block &&
                Array.isArray(block.pilares) &&
                (block.pilares as readonly string[]).includes(meetingPilar)
              }
            />
          ))}
        </div>
      </CorePanel>

      {/* Síntese. A do líder (5 critérios + nível da área) não tem equivalente
          na Matriz de Validação, então não é aparável. */}
      {isLider ? (
        <LiderSummary extraction={extraction as InterviewLiderExtraction} />
      ) : showSinteseCruzada ? (
        <DonoSummary extraction={extraction as DonoExtraction} />
      ) : null}

      {/* Resultado esperado */}
      {showOutcomes ? (
        <CorePanel
          className="border-dashed"
          icon={Target}
          title="O que precisa sair daqui"
          description={
            isLider
              ? "Se a entrevista ficou superficial, você não consegue responder isso."
              : "Se você sair só com “entendimento do negócio”, errou."
          }
        >
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {outcomes.map((o) => (
              <li
                key={o}
                className="flex items-start gap-2 rounded-lg border border-border bg-muted/20 p-3 text-sm"
              >
                <CheckCircle2 className="h-4 w-4 mt-0.5 text-primary shrink-0" />
                <span>{o}</span>
              </li>
            ))}
          </ul>
        </CorePanel>
      ) : null}

    </div>
  );
}

interface PreflightPrinciple {
  title: string;
  bullets: string[];
}

function PreflightCard({
  title,
  intro,
  principles,
}: {
  title: string;
  intro?: string;
  principles: PreflightPrinciple[];
}) {
  return (
    <CorePanel
      className="border-primary/25 bg-[radial-gradient(ellipse_at_top_left,hsl(var(--primary)/0.08),transparent_60%)]"
      icon={Sparkles}
      title={title}
      description={
        intro ??
        "Releia antes de abrir o Meet. A entrevista é uma investigação, não uma conversa."
      }
      bodyClassName={cn(
        "grid grid-cols-1 gap-4",
        principles.length <= 3 ? "md:grid-cols-3" : "md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5",
      )}
    >
      {principles.map((p) => (
        <div key={p.title} className="space-y-1.5">
          <p className="text-sm font-medium">{p.title}</p>
          <ul className="text-xs text-muted-foreground space-y-1">
            {p.bullets.map((b) => (
              <li key={b} className="flex items-start gap-1.5">
                <span className="h-1 w-1 mt-1.5 rounded-full bg-primary shrink-0" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </CorePanel>
  );
}

function BlockCard({
  block,
  extraction,
  pilarHighlight,
  collapsible = false,
}: {
  block: AnyBlock;
  extraction:
    | { answers?: Record<string, string>; notes?: string }
    | undefined;
  pilarHighlight: boolean;
  collapsible?: boolean;
}) {
  const answeredHere = useMemo(() => {
    if (!extraction?.answers) return 0;
    return block.questions.filter(
      (q) => (extraction.answers?.[q.id] ?? "").trim().length > 0,
    ).length;
  }, [block.questions, extraction]);

  const isHighlight = ("highlight" in block && block.highlight) || pilarHighlight;

  // Área canônica do bloco — usada como badge de identificação. LIDER usa
  // `pilares: LeaderCargo[]` (única posição); DONO usa `pilar: Pilar`. Quando
  // o bloco for universal (sem pilar/pilares definidos), badge mostra "Geral".
  const liderPilares = "pilares" in block && Array.isArray(block.pilares)
    ? (block.pilares as readonly LeaderCargo[])
    : null;
  const donoPilar = "pilar" in block && block.pilar && !liderPilares
    ? (block.pilar as Pilar | LeaderCargo)
    : null;
  const isUniversal = "universal" in block && block.universal === true;

  let areaLabel: string;
  if (liderPilares && liderPilares.length > 0) {
    areaLabel = liderPilares.map((c) => LEADER_CARGO_LABELS[c]).join(" · ");
  } else if (donoPilar) {
    areaLabel =
      donoPilar in PILAR_LABELS
        ? PILAR_LABELS[donoPilar as Pilar]
        : LEADER_CARGO_LABELS[donoPilar as LeaderCargo];
  } else if (isUniversal) {
    areaLabel = "Geral";
  } else {
    areaLabel = "Geral";
  }

  const headerLeft = (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2 flex-wrap">
        <Chip tone="yellow">{areaLabel}</Chip>
        {("highlight" in block && block.highlight) ? (
          <Chip tone="amber">
            <Star className="h-3 w-3 fill-amber-300" /> Bloco principal
          </Chip>
        ) : null}
        {pilarHighlight ? <Chip tone="neutral">Pilar do líder</Chip> : null}
      </div>
      <CardTitle className="text-base mt-2 flex items-center gap-2">
        <span className="text-primary font-mono text-sm">
          {String(block.number).padStart(2, "0")}
        </span>
        {block.title}
      </CardTitle>
      {block.note ? (
        <p className="text-xs italic text-muted-foreground mt-1">
          {block.note}
        </p>
      ) : null}
    </div>
  );

  const answeredBadge = (
    <Chip tone="neutral" className="font-mono tabular-nums">
      {answeredHere}/{block.questions.length}
    </Chip>
  );

  const questions = (
    <div className="space-y-3">
      {block.questions.map((q) => (
        <div key={q.id} className="space-y-1.5">
          <Label
            htmlFor={`${block.id}-${q.id}`}
            className="text-sm leading-snug"
          >
            {q.text}
          </Label>
          {/* `readOnly` em vez de `disabled`: mantém contraste e deixa o
              consultor selecionar/copiar a resposta, que é o uso real numa
              tela de leitura. */}
          <Textarea
            id={`${block.id}-${q.id}`}
            rows={2}
            readOnly
            value={extraction?.answers?.[q.id] ?? ""}
            placeholder="—"
            className="bg-muted/30 cursor-default"
          />
        </div>
      ))}
    </div>
  );

  if (collapsible) {
    return (
      <Card
        className={cn(
          "shadow-none hover:shadow-none",
          isHighlight && "border-primary/40",
        )}
      >
        <Collapsible defaultOpen={false}>
          <CollapsibleTrigger asChild>
            <CardHeader className="pb-3 cursor-pointer select-none rounded-t-lg hover:bg-muted/40 transition-colors [&[data-state=open]_.chev]:rotate-180">
              <div className="flex items-start justify-between gap-3">
                {headerLeft}
                <div className="flex items-center gap-2 shrink-0">
                  {answeredBadge}
                  <ChevronDown className="chev h-4 w-4 text-muted-foreground transition-transform shrink-0" />
                </div>
              </div>
            </CardHeader>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <CardContent>{questions}</CardContent>
          </CollapsibleContent>
        </Collapsible>
      </Card>
    );
  }

  return (
    <Card
        className={cn(
          "shadow-none hover:shadow-none",
          isHighlight && "border-primary/40",
        )}
      >
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-3">
          {headerLeft}
          {answeredBadge}
        </div>
      </CardHeader>
      <CardContent>{questions}</CardContent>
    </Card>
  );
}

/**
 * Síntese da entrevista do dono — 3 filtros (percepção × dado, padrão ×
 * episódio, causa × sintoma).
 */
function DonoSummary({ extraction }: { extraction: DonoExtraction }) {
  return (
    <CorePanel
      icon={Scale}
      title="Síntese cruzada"
      description="Os 3 filtros aplicados pela IA à entrevista inteira. Alimentam a Matriz de Validação e a derivação dos sinais; pra mudar, re-extraia."
      bodyClassName="grid grid-cols-1 gap-4 md:grid-cols-3"
    >
      <SummaryField
        label="Percepção × Dado"
        value={extraction.summary?.percepcao_vs_dado ?? ""}
      />
      <SummaryField
        label="Padrão × Episódio"
        value={extraction.summary?.padrao_vs_episodio ?? ""}
      />
      <SummaryField
        label="Causa × Sintoma"
        value={extraction.summary?.causa_vs_sintoma ?? ""}
      />
    </CorePanel>
  );
}

/**
 * Síntese da entrevista do líder — 5 critérios objetivos (clareza,
 * processo, indicador, responsabilidade, execução) + nível 0–5 da
 * escala consolidada.
 */
function LiderSummary({
  extraction,
}: {
  extraction: InterviewLiderExtraction;
}) {
  const currentLevel = extraction.summary?.maturity_level;
  return (
    <>
      <CorePanel
        icon={Scale}
        title="Síntese — 5 critérios de maturidade"
        description="Avaliação técnica do líder e da área. Não é simpatia nem tempo de casa — é leitura objetiva."
        bodyClassName="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3"
      >
        {LEADER_MATURITY_CRITERIA.map((c) => (
          <SummaryField
            key={c.id}
            label={c.label}
            hint={c.description}
            value={(extraction.summary?.[c.id] as string | undefined) ?? ""}
          />
        ))}
      </CorePanel>

      <CorePanel
        icon={Zap}
        title="Nível consolidado da área"
        description="Posição na escala 0–5 derivada pela IA. O card destacado abaixo é o nível atribuído."
        bodyClassName="space-y-3"
      >
        <p className="text-sm font-medium">
          {currentLevel === undefined ? (
            <span className="text-muted-foreground">
              Nível ainda não atribuído.
            </span>
          ) : (
            <>
              <span className="font-mono text-primary mr-1.5">
                Nível {currentLevel}
              </span>
              {
                LEADER_MATURITY_SCALE.find((s) => s.level === currentLevel)
                  ?.label
              }
            </>
          )}
        </p>

        <div className="grid grid-cols-1 gap-2 pt-2 md:grid-cols-2 lg:grid-cols-3">
          {LEADER_MATURITY_SCALE.map((s) => {
            const selected = currentLevel === s.level;
            return (
              <div
                key={s.level}
                className={cn(
                  "space-y-1.5 rounded-lg border p-3 text-xs transition-colors",
                  selected
                    ? "border-primary/50 bg-primary/10"
                    : "border-border bg-muted/30",
                )}
              >
                <p className="font-medium text-sm">
                  <span className="text-primary font-mono mr-1.5">
                    {s.level}
                  </span>
                  {s.label}
                </p>
                <ul className="space-y-1 text-muted-foreground">
                  {s.bullets.map((b) => (
                    <li key={b} className="flex items-start gap-1.5">
                      <span className="h-1 w-1 mt-1.5 rounded-full bg-muted-foreground shrink-0" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </CorePanel>
    </>
  );
}

function SummaryField({
  label,
  hint,
  value,
}: {
  label: string;
  hint?: string;
  value: string;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </Label>
      {hint ? (
        <p className="text-[11px] text-muted-foreground italic leading-snug">
          {hint}
        </p>
      ) : null}
      <Textarea
        rows={4}
        readOnly
        value={value}
        placeholder="—"
        className="bg-muted/30 cursor-default"
      />
    </div>
  );
}

function emptyExtraction(): AnyExtraction {
  return { blocks: {}, summary: {} };
}

/**
 * Transcrição da reunião — SOMENTE LEITURA — + gatilho da extração. Staff-only.
 *
 * Não existe edição manual. O transcript é o registro do que foi dito, e é ele
 * que sustenta cada nota do Diagnóstico: a auditoria da fase cruza nota ↔
 * trecho da entrevista. Digitar por cima apagaria a evidência sem deixar
 * rastro — e a próxima re-extração sobrescreveria a correção em silêncio.
 *
 * Quando algo sai errado há dois caminhos, ambos automáticos e repetíveis:
 *  - `Re-buscar transcrição` — o cron não achou o arquivo no Meet, ou o texto
 *    veio pela metade. Repuxa da origem.
 *  - `Re-extrair respostas` — a transcrição está certa, a leitura da IA não.
 *
 * O botão de extrair some enquanto a extração roda, pra não disparar duas
 * corridas na mesma reunião. "Enquanto roda" é medido no relógio
 * (`extraction_started_at`), não no status puro: um `processing` velho é
 * corrida que morreu no meio, e esconder o botão nesse caso deixava a reunião
 * sem saída nenhuma — foi o que prendeu a entrevista do dono da Vitacow por
 * duas semanas.
 */
function TranscriptCard({
  meetingId,
  transcript,
  extractionStatus,
  extractionStartedAt,
}: {
  meetingId: string;
  transcript: string;
  extractionStatus: string;
  extractionStartedAt: string | null;
}) {
  const extract = useExtractInterview();
  const fetchArtifacts = useFetchMeetingArtifacts();

  const hasTranscript = transcript.trim().length > 0;
  const running = isExtractionRunning(extractionStatus, extractionStartedAt);
  const stalled = isExtractionStale(extractionStatus, extractionStartedAt);

  return (
    <CorePanel
      icon={FileText}
      title="Transcrição da reunião"
      description="Capturada automaticamente do Google Meet pelo cron, e a extração via IA roda sozinha logo depois. Registro de leitura — não é editável. Se a extração saiu errada, re-extraia; se o texto veio errado ou incompleto, re-busque a transcrição."
      action={
        // `shrink whitespace-normal`: os rótulos longos quebram em vez de
        // estourar a largura no mobile.
        extractionStatus === "ready" ? (
          <Chip tone="green" className="shrink whitespace-normal">
            <CheckCircle2 className="h-3 w-3" /> Extração feita
          </Chip>
        ) : running ? (
          <Chip tone="blue" className="shrink whitespace-normal">
            <Loader2 className="h-3 w-3 animate-spin" /> Processando…
          </Chip>
        ) : stalled ? (
          <Chip tone="red" className="shrink whitespace-normal">
            Extração interrompida — re-execute
          </Chip>
        ) : extractionStatus === "failed" ? (
          <Chip tone="red" className="shrink whitespace-normal">
            Extração falhou — investigar logs
          </Chip>
        ) : extractionStatus === "pending" ? (
          <Chip tone="neutral" className="shrink whitespace-normal">
            Aguardando processamento
          </Chip>
        ) : undefined
      }
      bodyClassName="space-y-3"
    >
      <Textarea
        rows={8}
        placeholder="O transcript será preenchido automaticamente após a reunião…"
        value={transcript}
        readOnly
        className="bg-muted/30 cursor-default"
      />
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-[11px] tabular-nums text-muted-foreground">
          {hasTranscript
            ? `${transcript.length} caracteres`
            : "Nenhum transcript salvo ainda."}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchArtifacts.mutate(meetingId)}
            disabled={fetchArtifacts.isPending}
            title="Tenta puxar a transcrição do Google Meet agora (re-busca sob demanda)"
          >
            {fetchArtifacts.isPending ? (
              <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Video className="h-3.5 w-3.5 mr-1.5" />
            )}
            {hasTranscript ? "Re-buscar transcrição" : "Buscar transcrição"}
          </Button>
          {hasTranscript && !running ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => extract.mutate(meetingId)}
              disabled={extract.isPending}
              title="Roda a IA sobre a transcrição e preenche as respostas do roteiro"
            >
              {extract.isPending ? (
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              )}
              {extractionStatus === "ready"
                ? "Re-extrair respostas"
                : stalled
                  ? "Re-executar extração"
                  : "Executar extração"}
            </Button>
          ) : null}
        </div>
      </div>
    </CorePanel>
  );
}
