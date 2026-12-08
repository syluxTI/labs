import { useState, type ReactNode } from "react";
import {
  Link,
  Navigate,
  useLocation,
  useNavigate,
  useOutlet,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  CalendarClock,
  Crown,
  ExternalLink,
  Eye,
  FileText,
  FolderOpen,
  Globe,
  MessageSquareText,
  UserPen,
  Users,
  Video,
  Wrench,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CoreVincularStaffDialog } from "@/components/core/CoreVincularStaffDialog";
import { DocumentosPendentesCard } from "@/components/core/DocumentosPendentesCard";
import { DOC_FOCUS_PARAMS } from "@/lib/core/doc-focus-link";
import { EmpresaAtasTab } from "@/components/core/EmpresaAtasTab";
import { EmpresaDocumentosExternosTab } from "@/components/core/EmpresaDocumentosExternosTab";
import { useExternalDocuments } from "@/hooks/core/useExternalDocuments";
import { RoteiroRespostas } from "@/components/core/RoteiroRespostas";
import { differenceInDays, format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useAuthContext } from "@/contexts/AuthContext";
import { useCoreEmpresa } from "@/hooks/core/useCoreEmpresas";
import {
  coerceCargos,
  FASE_LABELS,
  LEADER_CARGO_LABELS,
  PILAR_LABELS,
  type Fase,
  type Pilar,
} from "@/lib/core-methodology";
import { openLeaderMeetWithRoteiro } from "@/lib/core/openLeaderMeet";
import { isExtractionStale } from "@/lib/core-extraction-status";
import {
  CoreMeetingRow,
  CORE_MEETING_KIND_LABELS as KIND_LABELS,
} from "@/components/core/CoreMeetingRow";
import { EngagementConsole } from "@/components/core/console/EngagementConsole";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useCoreJourneyProgress } from "@/hooks/core/useCoreJourneyProgress";
import {
  TOTAL_FASES,
  faseNumero,
  journeyFraction,
} from "@/lib/core/journey";
import {
  CoreEmptyState,
  CorePanel,
} from "@/components/core/ui/CorePanel";
import { Chip, Meter } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import { cn } from "@/lib/utils";

/**
 * Rótulo da ferramenta do consultor mostrado na barra abaixo do header
 * quando uma rota-filha (`/core/empresas/:companyId/engagements/:id/<tool>`)
 * está aberta. Casado por sufixo do pathname.
 */
const TOOL_LABELS: Array<{ match: RegExp; label: string }> = [
  { match: /\/matrizes$/, label: "Matrizes (Coerência + Validação)" },
  { match: /\/diagnostico-estrutural$/, label: "Diagnóstico Estrutural" },
  { match: /\/arvore-problema$/, label: "Árvore de Problema" },
  { match: /\/priorizacao\/editor$/, label: "Priorização + Mapa de Decisão" },
  { match: /\/arquitetura\/editor$/, label: "Arquitetura (OKR, KPIs, RACI, Plano)" },
  { match: /\/atas\/[^/]+$/, label: "Ata quinzenal" },
  { match: /\/avaliacao-lideranca$/, label: "Avaliação de Liderança" },
  { match: /\/roteiro$/, label: "Roteiro da entrevista" },
  { match: /\/registro-reunioes$/, label: "Registro de Reuniões" },
  { match: /\/direcionamento$/, label: "Direcionamento" },
];

/** Status do engagement em PT-BR (mesmo vocabulário da lista de clientes). */
const ENGAGEMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  onboarding: { label: "Aguardando início", tone: "blue" },
  active: { label: "Ativo", tone: "green" },
  paused: { label: "Pausado", tone: "amber" },
  completed: { label: "Encerrado", tone: "neutral" },
  cancelled: { label: "Cancelado", tone: "red" },
};

function EngagementStatusChip({ status }: { status: string }) {
  const meta = ENGAGEMENT_STATUS[status];
  return <Chip tone={meta?.tone ?? "neutral"}>{meta?.label ?? status}</Chip>;
}

/**
 * Detalhe de uma empresa do CORE — o "Cliente 360" do staff: um herói com a
 * identidade da empresa (dono, CS, consultor, fase e jornada do ciclo ativo)
 * e, abaixo, as abas de operação. Também é o LAYOUT das ferramentas do
 * consultor: com uma rota-filha aberta, o herói encolhe para uma barra de
 * contexto e a ferramenta ocupa a página como uma sub-seção da empresa.
 */
export default function CoreEmpresaDetalhe() {
  const { isStaff } = useAuthContext();
  // Numa rota-filha (ferramenta), os params incluem o engagement da ferramenta.
  const { companyId, engagementId: toolEngagementId } = useParams<{
    companyId: string;
    engagementId?: string;
  }>();
  const { data, isLoading } = useCoreEmpresa(companyId);
  // Contagem da aba "Documentos externos" (a aba usa a mesma query).
  const { data: documentosExternos } = useExternalDocuments(companyId);
  const [vincularOpen, setVincularOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const outlet = useOutlet();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") ?? "visao-geral";
  // Deep-link da fila de pendências: qual accordion abrir. Ver doc-focus-link.
  const focusEngagementId = searchParams.get(DOC_FOCUS_PARAMS.engagement);

  if (!isStaff) {
    return <Navigate to="/core" replace />;
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-56 w-full rounded-2xl" />
        <Skeleton className="h-10 w-full max-w-lg" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="space-y-6">
        <BackLink to="/core/empresas" label="Empresas" />
        <CoreEmptyState icon={Building2} title="Empresa não encontrada">
          Empresa não encontrada no CORE.
        </CoreEmptyState>
      </div>
    );
  }

  const { company, engagements, cycles, meetings, participants, profiles } = data;
  const activeEngagement = engagements[0] ?? null;
  const activeCycle = activeEngagement
    ? cycles.find((c) => c.engagement_id === activeEngagement.id) ?? null
    : null;
  const ownerProfile = activeEngagement
    ? profiles.get(activeEngagement.owner_user_id)
    : null;
  // CS responsável agora vive em engagements.cs_user_id (não mais cycles.*)
  const engagementCsId =
    (activeEngagement as (typeof activeEngagement & { cs_user_id?: string | null }))
      ?.cs_user_id ?? activeCycle?.cs_user_id ?? null;
  const csProfile = engagementCsId ? profiles.get(engagementCsId) : null;
  const consultantId =
    (activeCycle as (typeof activeCycle & { consultant_user_id?: string | null }))
      ?.consultant_user_id ?? null;
  const consultantProfile = consultantId ? profiles.get(consultantId) : null;

  const diasComoCliente = company.created_at
    ? differenceInDays(new Date(), parseISO(company.created_at))
    : null;

  const upcomingMeetings = meetings.filter((m) => {
    const dt = new Date(`${m.session_date}T${m.start_time}`);
    return (
      dt >= new Date() &&
      (m.status === "scheduled" || m.status === "confirmed")
    );
  });
  const pastMeetings = meetings.filter((m) => {
    const dt = new Date(`${m.session_date}T${m.start_time}`);
    return dt < new Date() || m.status === "completed";
  });

  const activeParticipants = participants.filter((p) => p.active);
  const respostasCount = meetings.filter(
    (m) =>
      m.extraction_status === "ready" &&
      (m.kind === "entrevista_dono" || m.kind === "entrevista_lider") &&
      m.extraction != null,
  ).length;

  const toolLabel = outlet
    ? TOOL_LABELS.find((t) => t.match.test(location.pathname))?.label ?? null
    : null;

  const companyName = company.trading_name || company.name || "(sem nome)";
  const legalName =
    company.trading_name && company.name && company.trading_name !== company.name
      ? company.name
      : null;
  const logo = (size: "lg" | "sm") => (
    <Avatar
      className={cn(
        "shrink-0",
        size === "lg" ? "h-14 w-14 rounded-xl" : "h-9 w-9 rounded-lg",
      )}
    >
      <AvatarImage src={company.logo_url ?? undefined} />
      <AvatarFallback
        className={cn(
          "bg-primary/10 font-semibold text-primary",
          size === "lg" ? "rounded-xl text-lg" : "rounded-lg text-xs",
        )}
      >
        {(company.name ?? "??").substring(0, 2).toUpperCase()}
      </AvatarFallback>
    </Avatar>
  );

  // ── Modo ferramenta: rota-filha aberta como sub-seção da empresa ──
  // O herói vira uma barra de contexto (quem é a empresa, em que fase está,
  // como voltar); o título da página é o `CorePageHeader` da ferramenta.
  if (outlet) {
    const faseEngagementId = toolEngagementId ?? activeEngagement?.id;
    return (
      <div className="space-y-6">
        <section
          aria-label="Empresa"
          className="relative overflow-hidden rounded-xl border border-border bg-card"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,hsl(var(--primary)/0.10),transparent_55%)]"
          />
          <div className="relative flex flex-wrap items-center gap-x-4 gap-y-3 px-4 py-3 md:px-5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              {logo("sm")}
              <div className="min-w-0">
                <Link
                  to={`/core/empresas/${companyId}?tab=engagements`}
                  className="group inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0 transition-transform group-hover:-translate-x-0.5" />
                  <span className="truncate">{companyName}</span>
                  <span aria-hidden className="text-muted-foreground/40">
                    /
                  </span>
                  <span className="shrink-0">Acompanhamentos</span>
                </Link>
                <p className="truncate text-sm font-semibold">
                  {toolLabel ?? "Ferramenta do consultor"}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {faseEngagementId ? (
                <EngagementFaseBadge engagementId={faseEngagementId} />
              ) : null}
              <Chip tone="yellow">
                <Wrench className="h-3 w-3" /> Ferramenta do consultor
              </Chip>
            </div>
          </div>
        </section>
        {outlet}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <BackLink to="/core/empresas" label="Empresas" />

      {/* ── Quem é a empresa e onde está na jornada ─────────────── */}
      <section className="relative overflow-hidden rounded-2xl border border-border bg-card">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,hsl(var(--primary)/0.13),transparent_60%)]"
        />
        <div className="relative space-y-6 p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="flex min-w-0 flex-1 items-start gap-4">
              {logo("lg")}
              <div className="min-w-0 space-y-2">
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
                  <Building2 className="h-3.5 w-3.5" aria-hidden />
                  Empresa
                  {activeCycle ? (
                    <>
                      <span aria-hidden className="text-primary/40">
                        ·
                      </span>
                      Ciclo {activeCycle.cycle_number}
                    </>
                  ) : null}
                </p>
                <h1 className="break-words text-2xl font-semibold tracking-tight md:text-3xl">
                  {companyName}
                </h1>
                {legalName ? (
                  <p className="truncate text-sm text-muted-foreground">
                    {legalName}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                  {company.cnpj ? (
                    <span className="font-mono">CNPJ {company.cnpj}</span>
                  ) : null}
                  {company.segment ? (
                    <Chip tone="neutral">{company.segment}</Chip>
                  ) : null}
                  {diasComoCliente != null ? (
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Calendar className="h-3 w-3" />
                      Cliente há {diasComoCliente} dias
                    </span>
                  ) : null}
                  {company.website ? (
                    <a
                      href={company.website}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 transition-colors hover:text-foreground"
                    >
                      <Globe className="h-3 w-3" />
                      Website
                      <ExternalLink className="h-2.5 w-2.5" />
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            {activeEngagement ? (
              <div className="w-full space-y-3 sm:w-60">
                <EmpresaJornada engagementId={activeEngagement.id} />
                <Button asChild variant="outline" size="sm" className="w-full">
                  <Link to={`/core/engagements/${activeEngagement.id}`}>
                    <Eye className="h-3.5 w-3.5" />
                    Abrir jornada do cliente
                  </Link>
                </Button>
              </div>
            ) : null}
          </div>

          {/* Quem responde por esta empresa — o contato do dono sempre à mão. */}
          <div className="grid grid-cols-1 gap-4 border-t border-border pt-5 sm:grid-cols-3">
            <HeroPessoa
              label="Dono"
              name={ownerProfile?.name ?? null}
              email={ownerProfile?.email ?? null}
              owner
            />
            <HeroPessoa
              label="CS responsável"
              name={csProfile?.name ?? null}
              email={csProfile?.email ?? null}
            />
            <HeroPessoa
              label="Consultor"
              name={consultantProfile?.name ?? null}
              email={consultantProfile?.email ?? null}
            />
          </div>
        </div>
      </section>

      <Tabs
        value={tab}
        onValueChange={(v) => setSearchParams({ tab: v }, { replace: true })}
      >
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="visao-geral">Visão geral</TabsTrigger>
          <TabsTrigger value="engagements">
            Acompanhamentos <TabCount n={engagements.length} />
          </TabsTrigger>
          <TabsTrigger value="reunioes">
            Reuniões <TabCount n={meetings.length} />
          </TabsTrigger>
          <TabsTrigger value="respostas">
            <MessageSquareText className="h-3.5 w-3.5 mr-1.5" />
            Respostas <TabCount n={respostasCount} />
          </TabsTrigger>
          <TabsTrigger value="atas">
            <FileText className="h-3.5 w-3.5 mr-1.5" />
            Atas
          </TabsTrigger>
          <TabsTrigger value="documentos-externos">
            <FolderOpen className="h-3.5 w-3.5 mr-1.5" />
            Documentos externos <TabCount n={documentosExternos?.length ?? 0} />
          </TabsTrigger>
        </TabsList>

        <TabsContent value="visao-geral" className="mt-0 pt-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <CorePanel
              icon={FolderOpen}
              title="Acompanhamento ativo"
              description={
                activeEngagement
                  ? `Iniciado em ${
                      activeEngagement.started_at
                        ? format(parseISO(activeEngagement.started_at), "dd/MM/yyyy", { locale: ptBR })
                        : "—"
                    }`
                  : "Sem acompanhamento ativo."
              }
              action={
                activeEngagement ? (
                  <EngagementStatusChip status={activeEngagement.status} />
                ) : undefined
              }
              className="lg:col-span-2"
            >
              {activeCycle ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Chip tone="yellow">
                    Ciclo {activeCycle.cycle_number} ·{" "}
                    {FASE_LABELS[activeCycle.current_fase as Fase] ?? activeCycle.current_fase}
                  </Chip>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-foreground"
                    onClick={() =>
                      setSearchParams({ tab: "engagements" }, { replace: true })
                    }
                  >
                    Abrir console do ciclo
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">Sem ciclo ativo.</p>
              )}
            </CorePanel>

            <CorePanel
              icon={Users}
              title="Equipe responsável"
              action={
                activeEngagement ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setVincularOpen(true)}
                    className="shrink-0 gap-1.5"
                  >
                    <UserPen className="h-3.5 w-3.5" />
                    {engagementCsId ? "Trocar CS" : "Vincular CS"}
                  </Button>
                ) : undefined
              }
              bodyClassName="space-y-3"
            >
              <TeamRow
                role="Dono"
                name={ownerProfile?.name ?? null}
                email={ownerProfile?.email ?? null}
                highlight
              />
              <TeamRow
                role="CS responsável"
                name={csProfile?.name ?? null}
                email={csProfile?.email ?? null}
              />
              {consultantProfile ? (
                <TeamRow
                  role="Consultor"
                  name={consultantProfile.name ?? null}
                  email={consultantProfile.email ?? null}
                />
              ) : null}
              {activeParticipants.length > 0 ? (
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Líderes ({activeParticipants.length})
                  </p>
                  {activeParticipants.map((p) => {
                    const prof = profiles.get(p.user_id);
                    return (
                      <div key={p.id} className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">
                            {prof?.name ?? "Participante"}
                          </p>
                          <p className="text-xs text-muted-foreground truncate">
                            {prof?.email ?? ""}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1 justify-end shrink-0">
                          {(p.pilar_responsavel ?? []).map((pp) => (
                            <Chip key={pp} tone="neutral">
                              {PILAR_LABELS[pp as Pilar] ?? pp}
                            </Chip>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </CorePanel>

            <CorePanel
              icon={CalendarClock}
              title="Próximas reuniões"
              description={
                upcomingMeetings.length > 0
                  ? `${upcomingMeetings.length} agendada${upcomingMeetings.length === 1 ? "" : "s"}`
                  : undefined
              }
            >
              {upcomingMeetings.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
                  Nenhuma reunião agendada.
                </p>
              ) : (
                <ul className="space-y-2">
                  {upcomingMeetings.slice(0, 5).map((m) => {
                    const dt = new Date(`${m.session_date}T${m.start_time}`);
                    return (
                      <li
                        key={m.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border p-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">
                            {KIND_LABELS[m.kind] ?? m.kind}
                          </p>
                          <p className="text-xs tabular-nums text-muted-foreground">
                            {format(dt, "EEE, dd 'de' MMM 'às' HH:mm", { locale: ptBR })}
                          </p>
                        </div>
                        {m.meeting_url ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="shrink-0"
                            onClick={() => {
                              const leader = m.leader_contact_id
                                ? data.leader_contacts.find(
                                    (c) => c.id === m.leader_contact_id,
                                  )
                                : null;
                              openLeaderMeetWithRoteiro(
                                {
                                  kind: m.kind ?? "",
                                  meeting_url: m.meeting_url,
                                  leader_contact_id: m.leader_contact_id,
                                },
                                leader?.cargo ?? null,
                                navigate,
                              );
                            }}
                          >
                            <Video className="h-3 w-3 mr-1" />
                            Entrar
                          </Button>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CorePanel>
          </div>
        </TabsContent>

        <TabsContent value="engagements" className="mt-0 space-y-4 pt-4">
          {engagements.length === 0 ? (
            <CoreEmptyState icon={FolderOpen}>
              Sem acompanhamentos registrados.
            </CoreEmptyState>
          ) : (
            <>
            <DocumentosPendentesCard
              companyId={companyId!}
              engagementIds={engagements.map((e) => e.id)}
            />
            <Accordion
              type="multiple"
              // Abre o engagement do deep-link (fila de pendências) ou,
              // sem ele, o ativo.
              defaultValue={[focusEngagementId, activeEngagement?.id].filter(
                (id): id is string => !!id,
              )}
              className="space-y-3"
            >
              {engagements.map((e) => (
                <AccordionItem
                  key={e.id}
                  value={e.id}
                  className="rounded-xl border border-border bg-card px-4 last:border-b md:px-5"
                >
                  <div className="flex items-center gap-3">
                    <AccordionTrigger className="min-w-0 flex-1 hover:no-underline">
                      <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-left">
                        <span className="text-sm font-semibold">
                          Acompanhamento
                        </span>
                        <EngagementStatusChip status={e.status} />
                        <EngagementFaseBadge engagementId={e.id} />
                        <span className="text-xs font-normal tabular-nums text-muted-foreground">
                          Início:{" "}
                          {e.started_at
                            ? format(parseISO(e.started_at), "dd/MM/yyyy", { locale: ptBR })
                            : "—"}
                          {e.completed_at
                            ? ` · Encerrado em ${format(parseISO(e.completed_at), "dd/MM/yyyy", { locale: ptBR })}`
                            : ""}
                        </span>
                      </div>
                    </AccordionTrigger>
                    <Button size="sm" variant="outline" className="shrink-0" asChild>
                      <Link to={`/core/engagements/${e.id}`}>
                        <Eye className="h-3.5 w-3.5 sm:mr-1" />
                        <span className="hidden sm:inline">Jornada do cliente</span>
                      </Link>
                    </Button>
                  </div>
                  <AccordionContent>
                    <EngagementConsole
                      engagementId={e.id}
                      profiles={profiles}
                      leaderContacts={data.leader_contacts}
                    />
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
            </>
          )}
        </TabsContent>

        <TabsContent value="reunioes" className="mt-0 space-y-2 pt-4">
          {meetings.length === 0 ? (
            <CoreEmptyState icon={CalendarClock}>
              Nenhuma reunião registrada.
            </CoreEmptyState>
          ) : (
            <>
              {upcomingMeetings.length > 0 ? (
                <>
                  <MeetingsGroupLabel>Próximas</MeetingsGroupLabel>
                  {upcomingMeetings.map((m) => (
                    <CoreMeetingRow
                      key={m.id}
                      m={m}
                      profiles={profiles}
                      leaderContacts={data.leader_contacts}
                      showRoteiro
                      companyId={companyId}
                      onReagendar={(id) =>
                        navigate(`/core/agenda/reagendar/${id}`)
                      }
                    />
                  ))}
                </>
              ) : null}
              {pastMeetings.length > 0 ? (
                <>
                  <MeetingsGroupLabel className="pt-4">Passadas</MeetingsGroupLabel>
                  {pastMeetings.slice(0, 20).map((m) => (
                    <CoreMeetingRow
                      key={m.id}
                      m={m}
                      profiles={profiles}
                      leaderContacts={data.leader_contacts}
                      showRoteiro
                      companyId={companyId}
                      onReagendar={(id) =>
                        navigate(`/core/agenda/reagendar/${id}`)
                      }
                    />
                  ))}
                </>
              ) : null}
            </>
          )}
        </TabsContent>

        <TabsContent value="respostas" className="mt-0 pt-4">
          <RespostasTab
            meetings={meetings}
            leaderContacts={data.leader_contacts as Array<{
              id: string;
              full_name: string;
              cargo: string | string[] | null;
            }>}
            ownerName={ownerProfile?.name ?? null}
          />
        </TabsContent>

        <TabsContent value="atas" className="mt-0">
          <EmpresaAtasTab
            engagementId={activeEngagement?.id}
            cycleId={activeCycle?.id ?? null}
            meetings={meetings}
          />
        </TabsContent>

        <TabsContent value="documentos-externos" className="mt-0">
          <EmpresaDocumentosExternosTab
            companyId={company.id}
            engagementId={activeEngagement?.id ?? null}
            cycleId={activeCycle?.id ?? null}
          />
        </TabsContent>
      </Tabs>

      {activeEngagement ? (
        <CoreVincularStaffDialog
          open={vincularOpen}
          onOpenChange={setVincularOpen}
          engagementId={activeEngagement.id}
          currentCSId={engagementCsId}
          companyName={company.trading_name || company.name || "esta empresa"}
        />
      ) : null}
    </div>
  );
}

/** Link discreto de volta ao hub pai — mesmo visual do `back` do CorePageHeader. */
function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="group inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
      {label}
    </Link>
  );
}

/** Contador ao lado do rótulo da aba. */
function TabCount({ n }: { n: number }) {
  return (
    <span className="ml-1 text-xs font-normal tabular-nums text-muted-foreground">
      {n}
    </span>
  );
}

function MeetingsGroupLabel({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "pt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground",
        className,
      )}
    >
      {children}
    </p>
  );
}

/**
 * Jornada do ciclo ativo no herói: % percorrido + fase atual. Lê de
 * `useActiveCycle` (mesma cache que o console invalida ao avançar fase).
 */
function EmpresaJornada({ engagementId }: { engagementId: string }) {
  const { phaseStates, currentFase } = useCoreJourneyProgress(engagementId);
  const journeyPct = Math.round(journeyFraction(phaseStates) * 100);
  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          Jornada
        </span>
        <span className="text-sm font-semibold tabular-nums">{journeyPct}%</span>
      </div>
      <Meter
        value={journeyPct}
        max={100}
        label="Progresso da jornada CORE"
        className="h-1.5"
      />
      <p className="text-xs text-muted-foreground">
        {currentFase ? (
          <>
            Fase {faseNumero(currentFase)} de {TOTAL_FASES} ·{" "}
            <span className="text-foreground">{FASE_LABELS[currentFase]}</span>
          </>
        ) : (
          "Sem ciclo ativo"
        )}
      </p>
    </div>
  );
}

/** Pessoa do herói (dono / CS / consultor): papel, nome e e-mail. */
function HeroPessoa({
  label,
  name,
  email,
  owner = false,
}: {
  label: string;
  name: string | null;
  email: string | null;
  /** O dono ganha a coroa e o e-mail clicável (contato sempre à mão). */
  owner?: boolean;
}) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold uppercase",
          owner
            ? "bg-primary/15 text-primary"
            : "bg-secondary text-secondary-foreground",
        )}
      >
        {owner ? <Crown className="h-4 w-4" /> : initials(name)}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {label}
        </p>
        <p className="truncate text-sm font-medium">{name ?? "—"}</p>
        {email ? (
          owner ? (
            <a
              href={`mailto:${email}`}
              className="block truncate text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              {email}
            </a>
          ) : (
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          )
        ) : null}
      </div>
    </div>
  );
}

function initials(name: string | null): string {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "—";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[parts.length - 1][0]}`;
}

const EXTRACTION_STATUS_BADGE: Record<string, { label: string; tone: Tone }> = {
  ready: { label: "Extração concluída", tone: "green" },
  processing: { label: "Processando", tone: "blue" },
  failed: { label: "Extração falhou", tone: "red" },
};

/** `processing` que passou do prazo — a corrida morreu sem gravar `failed`. */
const STALLED_EXTRACTION_BADGE: { label: string; tone: Tone } = {
  label: "Extração interrompida",
  tone: "red",
};

/**
 * Aba "Respostas" — seletor de entrevistas + roteiro completo com as
 * respostas extraídas, editáveis e aprováveis (mesmo visual da página de
 * roteiro). O consultor revisa e corrige o que a IA extraiu sem sair da
 * empresa.
 */
function RespostasTab({
  meetings,
  leaderContacts,
  ownerName,
}: {
  meetings: Array<{
    id: string;
    kind: string;
    session_date: string;
    start_time: string;
    leader_contact_id: string | null;
    extraction_status: string | null;
    extraction_started_at: string | null;
  }>;
  leaderContacts: Array<{
    id: string;
    full_name: string;
    cargo: string | string[] | null;
  }>;
  ownerName: string | null;
}) {
  const entrevistas = meetings
    .filter(
      (m) => m.kind === "entrevista_dono" || m.kind === "entrevista_lider",
    )
    .sort((a, b) => {
      // Dono primeiro, depois líderes por data.
      if (a.kind !== b.kind) return a.kind === "entrevista_dono" ? -1 : 1;
      return `${a.session_date}T${a.start_time}`.localeCompare(
        `${b.session_date}T${b.start_time}`,
      );
    });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected =
    entrevistas.find((m) => m.id === selectedId) ?? entrevistas[0] ?? null;

  if (entrevistas.length === 0) {
    return (
      <CoreEmptyState icon={MessageSquareText}>
        Nenhuma entrevista registrada ainda.
      </CoreEmptyState>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {entrevistas.map((m) => {
          const isDono = m.kind === "entrevista_dono";
          const leader = m.leader_contact_id
            ? leaderContacts.find((c) => c.id === m.leader_contact_id)
            : null;
          const cargos = coerceCargos(leader?.cargo);
          const nome = isDono
            ? ownerName ?? "Dono"
            : leader?.full_name ?? "Líder";
          // Um `processing` velho não está rodando — é corrida que morreu no
          // meio. Mostrar "Processando" nesses casos escondia o problema.
          const statusMeta = isExtractionStale(
              m.extraction_status,
              m.extraction_started_at,
            )
            ? STALLED_EXTRACTION_BADGE
            : m.extraction_status
              ? EXTRACTION_STATUS_BADGE[m.extraction_status]
              : undefined;
          const isSelected = selected?.id === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedId(m.id)}
              aria-pressed={isSelected}
              className={cn(
                "min-w-0 max-w-full rounded-lg border p-3 text-left transition-colors sm:min-w-44 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
              <div className="mt-1.5">
                <Chip tone={statusMeta?.tone ?? "neutral"}>
                  {statusMeta?.label ?? "Pendente"}
                </Chip>
              </div>
            </button>
          );
        })}
      </div>

      {selected ? (
        <RoteiroRespostas
          key={selected.id}
          meetingId={selected.id}
          showPreflight={false}
          showOutcomes={false}
        />
      ) : null}
    </div>
  );
}

/** Linha da equipe responsável (papel + nome + email). */
function TeamRow({
  role,
  name,
  email,
  highlight = false,
}: {
  role: string;
  name: string | null;
  email: string | null;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-start gap-2.5">
      {highlight ? (
        <Crown className="h-4 w-4 text-primary mt-0.5 shrink-0" />
      ) : (
        <span className="h-4 w-4 mt-0.5 shrink-0 rounded-full bg-muted" />
      )}
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          {role}
        </p>
        <p className="text-sm font-medium truncate">{name ?? "—"}</p>
        {email ? (
          <p className="text-xs text-muted-foreground truncate">{email}</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Chip "Ciclo N · Fase" do header do accordion (e da barra de ferramenta).
 * Lê a fase de `useActiveCycle` (mesma cache que o console invalida ao
 * avançar/voltar fase) — a fase vinda do `useCoreEmpresa` ficaria stale após
 * a mutation.
 */
function EngagementFaseBadge({ engagementId }: { engagementId: string }) {
  const { data: cycle } = useActiveCycle(engagementId);
  if (!cycle) return null;
  return (
    <Chip tone="yellow">
      Ciclo {cycle.cycle_number} ·{" "}
      {FASE_LABELS[cycle.current_fase as Fase] ?? cycle.current_fase}
    </Chip>
  );
}
