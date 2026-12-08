import { Navigate, useParams } from "react-router-dom";
import { Users } from "lucide-react";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useParticipants } from "@/hooks/core/useParticipants";
import { useLeaderContacts } from "@/hooks/core/useLeaderContacts";
import { useArtifactByType } from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useCoreJourneyProgress } from "@/hooks/core/useCoreJourneyProgress";
import { useAuthContext } from "@/contexts/AuthContext";
import { Skeleton } from "@/components/ui/skeleton";
import {
  CICLO_LABELS,
  FASE_LABELS,
  PILAR_LABELS,
  type Pilar,
} from "@/lib/core-methodology";
import { membrosDoTime, type MembroDoTime } from "@/lib/core/time-do-ciclo";
import { MapaDoCliente } from "@/components/core/cliente/MapaDoCliente";
import { faseAlcancada, journeyFraction } from "@/lib/core/journey";
import {
  CoreDashboardOverview,
  FocoDoCiclo,
} from "@/components/core/dashboard/CoreDashboardOverview";
import { ClienteAtasCard } from "@/components/core/dashboard/ClienteAtasCard";
import { DocumentosDoCicloCard } from "@/components/core/dashboard/DocumentosDoCicloCard";
import { JourneyStepper } from "@/components/core/dashboard/JourneyStepper";
import { NextStepCard } from "@/components/core/dashboard/NextStepCard";
import { Meter } from "@/components/core/ui/dense";
import { CorePanel } from "@/components/core/ui/CorePanel";

/**
 * O **Mapa do CORE** — a página de entrada do cliente
 * (`/core/engagements/:id`), que até 21/10/2026 se chamava "Início".
 *
 * Uma página só, de cima pra baixo, respondendo às perguntas do dono na
 * ordem em que ele as faz:
 *   1. Onde estou? — saudação + trilha das 6 fases
 *   2. O que faço agora? — próximo passo da fase atual + o time
 *   3. Como está indo? — foco do ciclo e, na execução, o painel do plano
 *   4. O que já foi entregue? — atas e documentos do ciclo
 *
 * É uma tela de LEITURA, sem saída para o cliente: a outra porta dele, o
 * Plano de execução, fica na barra (`escopo-do-cliente.ts`). O próximo passo
 * só diz em que fase o ciclo está, a trilha não é clicável, o cartão de
 * líderes não gerencia e o foco do ciclo não tem botão — as telas por trás
 * disso são conduzidas pelo time BRL.
 *
 * DONO e LÍDER veem esta tela no design system da visão do cliente
 * (`MapaDoCliente`); staff (pela "Visão do Cliente") segue com o desenho
 * abaixo. Quem precisa operar usa o console de Empresas.
 */
export default function EngagementDetail() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { profile } = useAuthContext();
  const { isStaff, isOwner, isLeader, pilaresResponsaveis } = useCoreRole();
  const { data: engagement, isLoading: engLoading } = useEngagement(engagementId);
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { phaseStates, currentFase } = useCoreJourneyProgress(engagementId);
  const { data: participants } = useParticipants(engagementId);
  const { data: leaderContacts } = useLeaderContacts(engagementId);
  const { data: termoArtifact, isLoading: termoLoading } = useArtifactByType(
    cycle?.id,
    "termo_alinhamento",
  );

  const loading = engLoading || cycleLoading || termoLoading;

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Skeleton className="h-72 w-full rounded-xl" />
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
      </div>
    );
  }
  if (!engagement) {
    return <p className="text-muted-foreground">Acompanhamento não encontrado.</p>;
  }

  // Hard gate: a dono entering the program for the first time MUST sign
  // the Termo de Alinhamento before seeing anything else. Once signed,
  // the gate releases and never appears again. Staff bypass — they need
  // to be able to see the engagement state regardless.
  const termoSigned = termoArtifact?.status === "signed";
  if (isOwner && !isStaff && cycle && !termoSigned) {
    return (
      <Navigate
        to={`/core/engagements/${engagementId}/termo`}
        replace
      />
    );
  }

  const leaderView = isLeader && !isStaff;
  const clienteView = isOwner && !isStaff;
  const companyName = engagement.company_name ?? "Sua empresa";
  const firstName = profile?.full_name?.trim().split(/\s+/)[0] ?? null;
  const time = membrosDoTime(
    (participants ?? []).filter((p) => p.active),
    leaderContacts ?? [],
  );

  // Dono e líder (a visão do cliente) têm o Mapa no design system deles. O
  // líder lê o mesmo Mapa, com a semana e os alertas recortados aos pilares
  // que lidera — o mesmo recorte do quadro dele.
  if (clienteView || leaderView) {
    return (
      <MapaDoCliente
        engagementId={engagementId}
        primeiroNome={firstName}
        empresa={companyName}
        cycle={cycle}
        phaseStates={phaseStates}
        currentFase={currentFase}
        time={time}
        pilaresDoLider={clienteView ? undefined : pilaresResponsaveis}
      />
    );
  }

  // Daqui para baixo, só staff ("Visão do Cliente").
  const pilarPrincipal = (cycle?.pilar_principal as Pilar | null) ?? null;
  const pilarSecundario = (cycle?.pilar_secundario as Pilar | null) ?? null;
  const journeyPct = Math.round(journeyFraction(phaseStates) * 100);
  const execucaoIniciada = faseAlcancada(currentFase, "execucao_guiada");
  const cicloLabel = cycle?.ciclo_maturidade
    ? CICLO_LABELS[cycle.ciclo_maturidade as keyof typeof CICLO_LABELS]
    : null;

  return (
    <div className="space-y-8">
      {/* ── Onde estou ─────────────────────────────────────────── */}
      <section className="relative overflow-hidden rounded-2xl border border-border bg-card">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,hsl(var(--primary)/0.13),transparent_60%)]"
        />
        <div className="relative space-y-8 p-6 md:p-8">
          <div className="flex flex-wrap items-start justify-between gap-6">
            <div className="min-w-0 space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-primary">
                {isStaff ? "Jornada do cliente" : "Seu ciclo CORE"}
                {cycle?.cycle_number ? ` · Ciclo ${cycle.cycle_number}` : ""}
              </p>
              <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
                {isStaff || !firstName ? companyName : `Olá, ${firstName}`}
              </h1>
              <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
                {isStaff ? (
                  <>
                    Dono:{" "}
                    {engagement.owner_name ?? engagement.owner_email ?? "—"}
                    {currentFase
                      ? ` · em ${FASE_LABELS[currentFase]}`
                      : ""}
                  </>
                ) : currentFase ? (
                  <>
                    Acompanhe aqui a jornada da{" "}
                    <span className="text-foreground">{companyName}</span>. O
                    ciclo está na fase de{" "}
                    <span className="text-foreground">
                      {FASE_LABELS[currentFase]}
                    </span>
                    .
                  </>
                ) : (
                  <>Acompanhe aqui a jornada da {companyName}.</>
                )}
              </p>
            </div>

            <div className="w-full space-y-2 sm:w-56">
              <div className="flex items-baseline justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                  Jornada
                </span>
                <span className="text-sm font-semibold tabular-nums">
                  {journeyPct}%
                </span>
              </div>
              {/* No mobile a barra segmentada do stepper já mostra o avanço. */}
              <Meter
                value={journeyPct}
                max={100}
                label="Progresso da jornada CORE"
                className="hidden h-1.5 sm:block"
              />
              <p className="text-xs text-muted-foreground">
                {cicloLabel ? (
                  <>
                    Ciclo de{" "}
                    <span className="text-foreground">{cicloLabel}</span>
                  </>
                ) : (
                  "Ciclo de maturidade em definição"
                )}
              </p>
            </div>
          </div>

          <JourneyStepper phaseStates={phaseStates} />
        </div>
      </section>

      {/* ── O que faço agora ───────────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <NextStepCard
          engagementId={engagementId}
          currentFase={currentFase}
          isStaff={isStaff}
        />
        <TeamCard members={time} />
      </div>

      {/* ── Como está indo ─────────────────────────────────────── */}
      {execucaoIniciada ? (
        <CoreDashboardOverview engagementId={engagementId} />
      ) : cycle ? (
        <FocoDoCiclo
          pilarPrincipal={pilarPrincipal}
          pilarSecundario={pilarSecundario}
        />
      ) : null}

      {/* ── O que já foi entregue ──────────────────────────────── */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ClienteAtasCard cycleId={cycle?.id} companyName={companyName} />
        <DocumentosDoCicloCard
          cycleId={cycle?.id}
          companyName={companyName}
          pilares={[pilarPrincipal, pilarSecundario].filter(
            (p): p is Pilar => !!p,
          )}
          priorizacaoPublicada={!!cycle?.priorizacao_published_at}
          arquiteturaPublicada={!!cycle?.arquitetura_published_at}
        />
      </div>
    </div>
  );
}

// ───────────────────────────── Time ─────────────────────────────

/**
 * Quem está no ciclo — cartão de LEITURA. A apresentação dos líderes é a
 * mesma; o que saiu foi o botão "Gerenciar líderes": o cadastro e a troca
 * moram na Imersão e na tela de Líderes, conduzidas pelo time BRL e fora do
 * alcance do cliente. Essas telas seguem de pé para staff e líder.
 */
function TeamCard({ members }: { members: MembroDoTime[] }) {
  const visible = members.slice(0, 5);

  return (
    <CorePanel
      icon={Users}
      title="Líderes do time"
      description={
        members.length === 0
          ? "Quem vai tocar os pilares com você."
          : `${members.length} ${members.length === 1 ? "pessoa" : "pessoas"} no ciclo`
      }
    >
      {members.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
          Nenhum líder cadastrado ainda.
        </p>
      ) : (
        <ul className="space-y-3">
          {visible.map((m) => (
            <li key={m.id} className="flex items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold uppercase text-secondary-foreground">
                {initials(m.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{m.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {m.pilares.length > 0
                    ? m.pilares.map((p) => PILAR_LABELS[p]).join(" · ")
                    : (m.detail ?? "—")}
                </p>
              </div>
            </li>
          ))}
          {members.length > visible.length ? (
            <li className="pl-12 text-xs text-muted-foreground">
              +{members.length - visible.length} no time
            </li>
          ) : null}
        </ul>
      )}
    </CorePanel>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2);
  return `${parts[0][0]}${parts[parts.length - 1][0]}`;
}
