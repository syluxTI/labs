import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Building2,
  Calendar,
  CalendarClock,
  Crown,
  ExternalLink,
  FileText,
  Globe,
  Headset,
  KanbanSquare,
  Mail,
  Phone,
  RefreshCw,
  User,
  Video,
  X,
} from "lucide-react";
import { CoreVincularStaffDialog } from "@/components/core/CoreVincularStaffDialog";
import { CoreClientePerfilTab } from "@/components/core/CoreClientePerfilTab";
import { CoreClienteRespostasTab } from "@/components/core/CoreClienteRespostasTab";
import { UserPen } from "lucide-react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { cn } from "@/lib/utils";
import { useCoreClienteDetalhe } from "@/hooks/core/useCoreClienteDetalhe";
import {
  FASE_BG_COLORS,
  FASE_LABELS,
  type Fase,
} from "@/lib/core-methodology";
import { useNavigate } from "react-router-dom";
import { openLeaderMeetWithRoteiro } from "@/lib/core/openLeaderMeet";
import { formatBrPhoneDisplay } from "@/lib/br-phone";

/** Fase como ponto colorido + rótulo — o fundo sólido com texto branco
 *  destoava do tema escuro do CORE. */
function FaseTag({ fase }: { fase: Fase }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-border px-2 py-0.5 text-[11px] font-medium">
      <span
        aria-hidden
        className={cn("h-2 w-2 rounded-full", FASE_BG_COLORS[fase] ?? "bg-muted-foreground")}
      />
      {FASE_LABELS[fase] ?? fase}
    </span>
  );
}

const KIND_LABELS: Record<string, string> = {
  entrevista_dono: "Entrevista — Dono",
  entrevista_lider: "Entrevista — Líder",
  reuniao_quinzenal: "Quinzenal",
  devolutiva: "Devolutiva",
  consolidacao: "Consolidação",
  other: "Reunião",
};

const PILAR_LABELS: Record<string, string> = {
  gestao: "Gestão",
  pessoas: "Pessoas",
  operacao: "Operação",
  receita: "Receita",
};

interface CoreClientePanelProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  engagementId: string | null;
}

/**
 * Gaveta lateral (Sheet) com o resumo do cliente CORE escopado ao
 * engagement clicado. Largura dinâmica (cresce com o breakpoint pra
 * acomodar mais conteúdo sem quebrar). 4 abas: Info / Engagement /
 * Reuniões / Equipe.
 *
 * Padrão visual herdado do `CarteiraClientePanel` do Vanguard mas
 * com fonte de dados `core.*` e UI adaptada (sem NPS/devolutiva).
 */
export function CoreClientePanel({
  open,
  onOpenChange,
  engagementId,
}: CoreClientePanelProps) {
  const { data, isLoading } = useCoreClienteDetalhe(engagementId);
  const navigate = useNavigate();
  const [vincularOpen, setVincularOpen] = useState(false);

  const companyName = data?.company
    ? data.company.trading_name || data.company.name || "(sem empresa)"
    : "—";

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className="w-[92vw] sm:w-auto sm:max-w-xl lg:max-w-2xl xl:max-w-3xl p-0 flex flex-col gap-0 overflow-hidden"
      >
        {/* ───────── Header ───────── */}
        <SheetHeader className="px-6 py-4 border-b shrink-0 space-y-0">
          {isLoading || !data ? (
            <>
              {/* Fallback acessível durante o loading — Radix exige SheetTitle/
                  Description sempre presentes (a11y). sr-only mantém invisível. */}
              <SheetTitle className="sr-only">Detalhes do cliente</SheetTitle>
              <SheetDescription className="sr-only">
                Carregando informações do cliente…
              </SheetDescription>
              <div className="flex items-start gap-3">
                <Skeleton className="h-14 w-14 rounded-xl" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
            </>
          ) : (
            <ClienteHeaderInner
              data={data}
              companyName={companyName}
            />
          )}
        </SheetHeader>

        {/* ───────── Conteúdo (Tabs) ───────── */}
        {isLoading || !data ? (
          <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <Tabs defaultValue="info" className="flex-1 min-h-0 flex flex-col">
            <TabsList className="mx-6 mt-3 shrink-0 self-start">
              <TabsTrigger value="info">Info</TabsTrigger>
              <TabsTrigger value="engagement">Acompanhamento</TabsTrigger>
              <TabsTrigger value="reunioes">
                Reuniões
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 ml-1.5">
                  {data.meetings.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="equipe">
                Equipe
                <Badge variant="secondary" className="text-[10px] px-1.5 py-0 ml-1.5">
                  {data.participants.filter((p) => p.active).length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="respostas">Respostas</TabsTrigger>
              {/* <TabsTrigger value="perfil">Perfil</TabsTrigger> */}
            </TabsList>

            <div className="flex-1 overflow-y-auto px-6 pb-6 pt-4">
              <TabsContent value="info" className="mt-0 space-y-4">
                <InfoTab data={data} onVincular={() => setVincularOpen(true)} />
              </TabsContent>
              <TabsContent value="engagement" className="mt-0 space-y-4">
                <EngagementTab data={data} />
              </TabsContent>
              <TabsContent value="reunioes" className="mt-0 space-y-3">
                <ReunioesTab
                  data={data}
                  onReagendar={(id) => {
                    onOpenChange(false);
                    navigate(`/core/agenda/reagendar/${id}`);
                  }}
                />
              </TabsContent>
              <TabsContent value="equipe" className="mt-0 space-y-3">
                <EquipeTab data={data} />
              </TabsContent>
              <TabsContent value="respostas" className="mt-0 space-y-3">
                <CoreClienteRespostasTab engagementId={data.engagement.id} />
              </TabsContent>
              {/* <TabsContent value="perfil" className="mt-0 space-y-3">
                <CoreClientePerfilTab engagementId={data.engagement.id} />
              </TabsContent> */}
            </div>
          </Tabs>
        )}
        {/* ───────── Footer ───────── */}
        {data ? (
          <div className="px-6 py-3 border-t shrink-0 flex items-center justify-end gap-2 flex-wrap">
            {data.company ? (
              <Button variant="outline" size="sm" asChild>
                <Link to={`/core/empresas/${data.company.id}`}>
                  <Building2 className="h-3.5 w-3.5 mr-1.5" />
                  Ver empresa
                </Link>
              </Button>
            ) : null}
            <Button variant="outline" size="sm" asChild>
              <Link to={`/core/engagements/${data.engagement.id}/kanban`}>
                <KanbanSquare className="h-3.5 w-3.5 mr-1.5" />
                Kanban
              </Link>
            </Button>
            <Button size="sm" asChild>
              <Link to={`/core/engagements/${data.engagement.id}`}>
                <ExternalLink className="h-3.5 w-3.5 mr-1.5" />
                Abrir acompanhamento
              </Link>
            </Button>
          </div>
        ) : null}
      </SheetContent>

      {data?.engagement ? (
        <CoreVincularStaffDialog
          open={vincularOpen}
          onOpenChange={setVincularOpen}
          engagementId={data.engagement.id}
          currentCSId={
            ((data.engagement as typeof data.engagement & {
              cs_user_id?: string | null;
            }).cs_user_id ?? data.active_cycle?.cs_user_id ?? null)
          }
          companyName={
            data.company?.trading_name ||
            data.company?.name ||
            "esta empresa"
          }
        />
      ) : null}
    </Sheet>
  );
}

// ─────────────── Header ───────────────

function ClienteHeaderInner({
  data,
  companyName,
}: {
  data: NonNullable<ReturnType<typeof useCoreClienteDetalhe>["data"]>;
  companyName: string;
}) {
  const fase = (data.active_cycle?.current_fase ?? null) as Fase | null;
  return (
    <div className="flex items-start gap-3">
      <Avatar className="h-14 w-14 rounded-xl shrink-0">
        <AvatarImage src={data.company?.logo_url ?? undefined} />
        <AvatarFallback className="rounded-xl bg-primary/10 text-primary text-lg">
          {(data.company?.name ?? "??").substring(0, 2).toUpperCase()}
        </AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1 pr-6">
        <SheetTitle className="text-lg truncate text-left">{companyName}</SheetTitle>
        {data.company?.cnpj ? (
          <SheetDescription className="font-mono text-xs">
            CNPJ {data.company.cnpj}
          </SheetDescription>
        ) : (
          <SheetDescription className="sr-only">
            Painel de detalhes do cliente
          </SheetDescription>
        )}
        <div className="flex items-center gap-1.5 mt-2 flex-wrap">
          {fase ? <FaseTag fase={fase} /> : null}
          <Badge variant="outline" className="text-[10px]">
            {data.engagement.status}
          </Badge>
          {data.active_cycle?.cycle_number ? (
            <Badge variant="secondary" className="text-[10px]">
              Ciclo {data.active_cycle.cycle_number}
            </Badge>
          ) : null}
          {data.company?.segment ? (
            <Badge variant="outline" className="text-[10px]">
              {data.company.segment}
            </Badge>
          ) : null}
        </div>
      </div>
    </div>
  );
}

// ─────────────── Aba: Info ───────────────

function InfoTab({
  data,
  onVincular,
}: {
  data: NonNullable<ReturnType<typeof useCoreClienteDetalhe>["data"]>;
  onVincular: () => void;
}) {
  const navigate = useNavigate();
  const owner = data.profiles.get(data.engagement.owner_user_id);
  // CS responsável vive em engagements.cs_user_id (novo modelo). Fallback
  // pra cycles.cs_user_id pra dados legados.
  const engCsId = (data.engagement as typeof data.engagement & {
    cs_user_id?: string | null;
  }).cs_user_id ?? data.active_cycle?.cs_user_id ?? null;
  const cs = engCsId ? data.profiles.get(engCsId) : null;
  const cycle = data.active_cycle;

  const upcoming = useMemo(
    () =>
      data.meetings
        .filter((m) => {
          const dt = new Date(`${m.session_date}T${m.start_time}`);
          return (
            dt >= new Date() &&
            (m.status === "scheduled" || m.status === "confirmed")
          );
        })
        .slice(-3)
        .reverse(),
    [data.meetings],
  );

  const lastPast = useMemo(
    () =>
      data.meetings.find((m) => {
        const dt = new Date(`${m.session_date}T${m.start_time}`);
        return dt < new Date() || m.status === "completed";
      }) ?? null,
    [data.meetings],
  );

  return (
    <>
      {/* Dono */}
      <SectionCard title="Dono">
        <PersonRow
          name={owner?.name ?? "—"}
          email={owner?.email}
          phone={owner?.phone}
        />
      </SectionCard>

      {/* CS responsável */}
      <SectionCard title="CS responsável">
        <div className="space-y-2">
          {cs ? (
            <PersonRow
              icon={<Headset className="h-3.5 w-3.5 text-muted-foreground" />}
              role="CS"
              name={cs.name ?? "—"}
              email={cs.email}
            />
          ) : (
            <p className="text-xs text-muted-foreground">CS não vinculado.</p>
          )}
          <Button
            variant="outline"
            size="sm"
            className="mt-2 gap-1.5"
            onClick={onVincular}
          >
            <UserPen className="h-3.5 w-3.5" />
            {cs ? "Trocar CS" : "Vincular CS"}
          </Button>
        </div>
      </SectionCard>

      {/* Ciclo ativo */}
      {cycle ? (
        <SectionCard title="Ciclo ativo">
          <div className="text-sm space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                Maturidade
              </span>
              <span className="font-medium">{cycle.ciclo_maturidade}</span>
            </div>
            {cycle.pilar_principal ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Pilar principal
                </span>
                <Badge variant="outline" className="text-[10px]">
                  {PILAR_LABELS[cycle.pilar_principal] ?? cycle.pilar_principal}
                </Badge>
              </div>
            ) : null}
            {cycle.pilar_secundario ? (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Pilar secundário
                </span>
                <Badge variant="outline" className="text-[10px]">
                  {PILAR_LABELS[cycle.pilar_secundario] ??
                    cycle.pilar_secundario}
                </Badge>
              </div>
            ) : null}
          </div>
        </SectionCard>
      ) : null}

      {/* Próximas reuniões */}
      <SectionCard
        title="Próximas reuniões"
        icon={<CalendarClock className="h-3.5 w-3.5 text-muted-foreground" />}
      >
        {upcoming.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nenhuma agendada.</p>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((m) => {
              const dt = new Date(`${m.session_date}T${m.start_time}`);
              return (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-sm truncate">
                      {KIND_LABELS[m.kind] ?? m.kind}
                    </p>
                    <p className="text-xs text-muted-foreground">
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
      </SectionCard>

      {/* Última reunião */}
      {lastPast ? (
        <SectionCard
          title="Última reunião"
          icon={<Calendar className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <p className="text-sm font-medium">
            {KIND_LABELS[lastPast.kind] ?? lastPast.kind}
          </p>
          <p className="text-xs text-muted-foreground">
            {format(
              new Date(`${lastPast.session_date}T${lastPast.start_time}`),
              "dd 'de' MMM, HH:mm",
              { locale: ptBR },
            )}
            {" · "}
            {lastPast.status}
          </p>
        </SectionCard>
      ) : null}
    </>
  );
}

// ─────────────── Aba: Engagement ───────────────

function EngagementTab({
  data,
}: {
  data: NonNullable<ReturnType<typeof useCoreClienteDetalhe>["data"]>;
}) {
  return (
    <>
      <SectionCard title="Status do acompanhamento">
        <div className="space-y-2 text-sm">
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant="outline">{data.engagement.status}</Badge>
            {data.engagement.started_at ? (
              <span className="text-xs text-muted-foreground">
                Iniciado em{" "}
                {format(parseISO(data.engagement.started_at), "dd/MM/yyyy", {
                  locale: ptBR,
                })}
              </span>
            ) : null}
            {data.engagement.completed_at ? (
              <span className="text-xs text-muted-foreground">
                · Encerrado em{" "}
                {format(parseISO(data.engagement.completed_at), "dd/MM/yyyy", {
                  locale: ptBR,
                })}
              </span>
            ) : null}
          </div>
        </div>
      </SectionCard>

      {data.engagement.notes ? (
        <SectionCard
          title="Notas internas"
          icon={<FileText className="h-3.5 w-3.5 text-muted-foreground" />}
        >
          <p className="text-sm text-muted-foreground whitespace-pre-wrap">
            {data.engagement.notes}
          </p>
        </SectionCard>
      ) : null}

      <SectionCard title="Histórico de ciclos">
        {data.cycles.length === 0 ? (
          <p className="text-xs text-muted-foreground">Sem ciclos.</p>
        ) : (
          <ul className="space-y-2">
            {data.cycles.map((c) => {
              const fase = c.current_fase as Fase;
              return (
                <li
                  key={c.id}
                  className="flex items-center justify-between gap-2 text-sm"
                >
                  <Badge variant="secondary" className="text-[10px] tabular-nums">
                    Ciclo {c.cycle_number}
                  </Badge>
                  <FaseTag fase={fase} />
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      {data.company ? (
        <SectionCard title="Sobre a empresa">
          <div className="space-y-1.5 text-sm">
            {data.company.segment ? (
              <p className="text-xs text-muted-foreground">
                Segmento: <span className="text-foreground">{data.company.segment}</span>
              </p>
            ) : null}
            {data.company.cnpj ? (
              <p className="text-xs text-muted-foreground font-mono">
                CNPJ: <span className="text-foreground">{data.company.cnpj}</span>
              </p>
            ) : null}
            {data.company.website ? (
              <a
                href={data.company.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
              >
                <Globe className="h-3 w-3" />
                {data.company.website}
              </a>
            ) : null}
          </div>
        </SectionCard>
      ) : null}
    </>
  );
}

// ─────────────── Aba: Reuniões ───────────────

function ReunioesTab({
  data,
  onReagendar,
}: {
  data: NonNullable<ReturnType<typeof useCoreClienteDetalhe>["data"]>;
  onReagendar: (meetingId: string) => void;
}) {
  const { upcoming, past } = useMemo(() => {
    const up: typeof data.meetings = [];
    const pa: typeof data.meetings = [];
    for (const m of data.meetings) {
      const dt = new Date(`${m.session_date}T${m.start_time}`);
      const isFuture =
        dt >= new Date() &&
        (m.status === "scheduled" || m.status === "confirmed");
      if (isFuture) up.push(m);
      else pa.push(m);
    }
    return { upcoming: up, past: pa };
  }, [data]);

  if (data.meetings.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border py-6 text-center text-sm text-muted-foreground">
        Nenhuma reunião registrada.
      </p>
    );
  }

  return (
    <>
      {upcoming.length > 0 ? (
        <>
          <p className="pt-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Próximas ({upcoming.length})
          </p>
          {upcoming.map((m) => (
            <MeetingRow
              key={m.id}
              meeting={m}
              data={data}
              onReagendar={onReagendar}
            />
          ))}
        </>
      ) : null}
      {past.length > 0 ? (
        <>
          <p className="pt-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            Passadas ({past.length})
          </p>
          {past.slice(0, 15).map((m) => (
            <MeetingRow
              key={m.id}
              meeting={m}
              data={data}
              onReagendar={onReagendar}
            />
          ))}
        </>
      ) : null}
    </>
  );
}

function MeetingRow({
  meeting,
  data,
  onReagendar,
}: {
  meeting: NonNullable<
    ReturnType<typeof useCoreClienteDetalhe>["data"]
  >["meetings"][number];
  data: NonNullable<ReturnType<typeof useCoreClienteDetalhe>["data"]>;
  onReagendar: (meetingId: string) => void;
}) {
  const navigate = useNavigate();
  const dt = new Date(`${meeting.session_date}T${meeting.start_time}`);
  // Reagendar/Cancelar fica disponível enquanto a meeting estiver
  // scheduled/confirmed — independente da hora do dia. Permite remarcar
  // mesmo uma reunião do mesmo dia que já passou do horário (caso o
  // cliente faltou e a consultora quer remarcar).
  const isActive =
    meeting.status === "scheduled" || meeting.status === "confirmed";
  const participantProfile = meeting.participant_user_id
    ? data.profiles.get(meeting.participant_user_id)
    : null;
  const leaderContact = meeting.leader_contact_id
    ? data.leader_contacts.find((c) => c.id === meeting.leader_contact_id)
    : null;
  const participantLabel =
    participantProfile?.name ?? leaderContact?.full_name ?? "—";
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border bg-card p-3">
      <div className="min-w-0">
        <p className="text-sm font-medium truncate">
          {KIND_LABELS[meeting.kind] ?? meeting.kind}
          {meeting.pilar
            ? ` · ${PILAR_LABELS[meeting.pilar] ?? meeting.pilar}`
            : ""}
        </p>
        <p className="text-xs text-muted-foreground truncate">
          {format(dt, "EEE, dd/MM, HH:mm", { locale: ptBR })} · {participantLabel}
        </p>
        <Badge
          variant={meeting.status === "cancelled" ? "destructive" : "outline"}
          className="text-[10px] mt-1"
        >
          {meeting.status}
        </Badge>
      </div>
      <div className="flex items-center gap-1.5 flex-wrap shrink-0">
        {meeting.meeting_url ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() =>
              openLeaderMeetWithRoteiro(
                {
                  kind: meeting.kind ?? "",
                  meeting_url: meeting.meeting_url,
                  leader_contact_id: meeting.leader_contact_id,
                },
                leaderContact?.cargo ?? null,
                navigate,
              )
            }
          >
            <Video className="h-3 w-3 mr-1" />
            Entrar
          </Button>
        ) : null}
        {isActive ? (
          <Button
            size="sm"
            variant="outline"
            className="h-7 text-xs"
            onClick={() => onReagendar(meeting.id)}
          >
            <RefreshCw className="h-3 w-3 mr-1" />
            Reagendar
          </Button>
        ) : null}
      </div>
    </div>
  );
}

// ─────────────── Aba: Equipe ───────────────

function EquipeTab({
  data,
}: {
  data: NonNullable<ReturnType<typeof useCoreClienteDetalhe>["data"]>;
}) {
  const activeParticipants = data.participants.filter((p) => p.active);
  const blockedParticipants = data.participants.filter((p) => !p.active);

  return (
    <>
      <SectionCard title={`Participantes ativos (${activeParticipants.length})`}>
        {activeParticipants.length === 0 ? (
          <p className="text-xs text-muted-foreground">Nenhum participante ativo.</p>
        ) : (
          <ul className="space-y-2">
            {activeParticipants.map((p) => {
              const prof = data.profiles.get(p.user_id);
              return (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Crown className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {prof?.name ?? "—"}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {prof?.email ?? ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1 justify-end shrink-0">
                    {(p.pilar_responsavel ?? []).map((pp) => (
                      <Badge key={pp} variant="outline" className="text-[10px]">
                        {PILAR_LABELS[pp] ?? pp}
                      </Badge>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </SectionCard>

      {blockedParticipants.length > 0 ? (
        <SectionCard title={`Bloqueados (${blockedParticipants.length})`}>
          <ul className="space-y-2 opacity-70">
            {blockedParticipants.map((p) => {
              const prof = data.profiles.get(p.user_id);
              return (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm line-through truncate">
                      {prof?.name ?? "—"}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">
                      {prof?.email ?? ""}
                    </p>
                  </div>
                  <Badge variant="outline" className="text-[10px] shrink-0">
                    Bloqueado
                  </Badge>
                </li>
              );
            })}
          </ul>
        </SectionCard>
      ) : null}

      {data.leader_contacts.length > 0 ? (
        <SectionCard
          title={`Imersão · contatos (${data.leader_contacts.length})`}
        >
          <ul className="space-y-2">
            {data.leader_contacts.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{c.full_name}</p>
                  <p className="text-xs text-muted-foreground truncate">
                    {c.email}
                  </p>
                </div>
                <Badge variant="outline" className="text-[10px] shrink-0">
                  {c.status}
                </Badge>
              </li>
            ))}
          </ul>
        </SectionCard>
      ) : null}
    </>
  );
}

// ─────────────── Helpers de UI ───────────────

function SectionCard({
  title,
  icon,
  children,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
        {icon}
        {title}
      </p>
      {children}
    </div>
  );
}

function PersonRow({
  icon,
  role,
  name,
  email,
  phone,
}: {
  icon?: React.ReactNode;
  role?: string;
  name: string;
  email?: string | null;
  phone?: string | null;
}) {
  return (
    <div className="flex items-start gap-2">
      {icon ?? <User className="h-3.5 w-3.5 text-muted-foreground mt-0.5" />}
      <div className="min-w-0 flex-1">
        {role ? (
          <p className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {role}
          </p>
        ) : null}
        <p className="text-sm font-medium truncate">{name}</p>
        {email ? (
          <p className="text-xs text-muted-foreground inline-flex items-center gap-1 truncate">
            <Mail className="h-3 w-3 shrink-0" />
            {email}
          </p>
        ) : null}
        {phone ? (
          <p className="text-xs text-muted-foreground inline-flex items-center gap-1">
            <Phone className="h-3 w-3 shrink-0" />
            {formatBrPhoneDisplay(phone)}
          </p>
        ) : null}
      </div>
    </div>
  );
}
