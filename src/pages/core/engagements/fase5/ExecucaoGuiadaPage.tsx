import { useParams, Link } from "react-router-dom";
import { useMemo } from "react";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useEngagement } from "@/hooks/core/useEngagements";
import { useArtifacts } from "@/hooks/core/useArtifacts";
import {
  usePlanProgress,
  summarizeProgress,
} from "@/hooks/core/usePlanProgress";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { useAuthContext } from "@/contexts/AuthContext";
import { useParticipants } from "@/hooks/core/useParticipants";
import { useCoreMeetings, type CoreMeeting } from "@/hooks/core/useCoreMeetings";
import { QuinzenalMeetingRow } from "@/components/core/QuinzenalMeetingRow";
import { AtaDownloadButton } from "@/components/core/AtaDownloadButton";
import type { AtaContent } from "@/components/core/CoreAtaEditor";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ArrowRight,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Crown,
  FileText,
  KanbanSquare,
  LineChart,
  Lock,
  TrendingUp,
  UserPlus,
} from "lucide-react";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CorePanel, CoreSectionHeader } from "@/components/core/ui/CorePanel";
import { Chip, Meter } from "@/components/core/ui/dense";
import type { Tone } from "@/lib/core/priorizacao-view";
import { cn } from "@/lib/utils";
import { FasesToolsCard } from "@/components/core/FasesToolsCard";
import {
  EXECUCAO_META,
  EXECUCAO_PISO,
  PILARES,
  PILAR_LABELS,
  type Pilar,
} from "@/lib/core-methodology";

export default function ExecucaoGuiadaPage() {
  const { engagementId } = useParams<{ engagementId: string }>();
  const { isStaff, isOwner } = useCoreRole();
  const { isCS } = useAuthContext();
  // Fase colaborativa: o dono participa (confirma líderes, entra nas reuniões,
  // baixa atas). CS é staff porém somente-leitura — não confirma líder.
  // canEdit = consultor/admin/director. Agenda e atas são
  // operados pelo staff no console de engagement (Empresas).
  const canEdit = isStaff && !isCS;
  // Confirmar líder definitivo: staff-editor ou o próprio dono.
  const canManageLeaders = canEdit || isOwner;
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: engagement } = useEngagement(engagementId);
  const { data: progress } = usePlanProgress(cycle?.id);
  const { data: atas } = useArtifacts(cycle?.id, { fase: "execucao_guiada" });
  const { data: participants } = useParticipants(engagementId);
  const { data: quinzenais } = useCoreMeetings(cycle?.id, "reuniao_quinzenal");

  const pilaresDoCiclo = useMemo<Pilar[]>(() => {
    if (!cycle) return [];
    const list: Pilar[] = [];
    if (cycle.pilar_principal) list.push(cycle.pilar_principal as Pilar);
    if (cycle.pilar_secundario) list.push(cycle.pilar_secundario as Pilar);
    return list;
  }, [cycle]);

  const summariesByPilar = useMemo(() => {
    if (!progress) return {};
    const out: Partial<Record<Pilar, ReturnType<typeof summarizeProgress>>> = {};
    for (const p of pilaresDoCiclo) {
      out[p] = summarizeProgress(progress.filter((r) => r.pilar === p));
    }
    return out;
  }, [progress, pilaresDoCiclo]);

  const leaderByPilar = useMemo(() => {
    const map = new Map<
      Pilar,
      { full_name: string | null; email: string | null }
    >();
    for (const p of participants ?? []) {
      if (!p.active) continue;
      const pilares = (p.pilar_responsavel ?? []) as Pilar[];
      for (const pilar of pilares) {
        // Conflito (>1 líder pro mesmo pilar): pega o primeiro ativo.
        if (map.has(pilar)) continue;
        map.set(pilar, {
          full_name: p.full_name ?? null,
          email: p.email ?? null,
        });
      }
    }
    return map;
  }, [participants]);

  // Só atas aprovadas (signed) aparecem aqui — rascunhos são revisados pelo
  // staff no console de engagement (Empresas → Acompanhamentos).
  const visibleAtas = (atas ?? []).filter(
    (a) => a.artifact_type === "ata_quinzenal" && a.status === "signed",
  );

  const todayStr = new Date().toISOString().slice(0, 10);
  const { upcomingMeetings, pastMeetings } = useMemo(() => {
    const upcoming: CoreMeeting[] = [];
    const past: CoreMeeting[] = [];
    for (const m of quinzenais ?? []) {
      const isUpcoming =
        m.session_date >= todayStr &&
        (m.status === "scheduled" || m.status === "confirmed");
      (isUpcoming ? upcoming : past).push(m);
    }
    // useCoreMeetings já vem ascendente; passado fica mais recente primeiro.
    past.reverse();
    return { upcomingMeetings: upcoming, pastMeetings: past };
  }, [quinzenais, todayStr]);

  if (cycleLoading) return <Skeleton className="h-96 w-full" />;
  if (!cycle) {
    return <p className="text-muted-foreground">Ciclo ativo não encontrado.</p>;
  }

  return (
    <div className="space-y-6">
      <CorePageHeader
        fase="execucao_guiada"
        title="Execução Guiada"
        description="O plano sai do papel: acompanhamento quinzenal com o time BRL, o progresso do Plano de 16 Semanas e os indicadores no Controle."
      />

      {/* Líderes definitivos — staff/dono confirmam quem assume cada pilar */}
      {(isStaff || isOwner) ? (
        <section className="space-y-4">
          <CoreSectionHeader
            icon={Crown}
            title="Líderes definitivos"
            description="Confirme quem vai ser o responsável por cada pilar no CORE. Quem você confirma aqui recebe um e-mail para criar a senha e acessar a plataforma."
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {PILARES.map((p) => (
              <LiderDefinitivoCard
                key={p}
                engagementId={engagementId!}
                pilar={p}
                isFoco={pilaresDoCiclo.includes(p)}
                leader={leaderByPilar.get(p) ?? null}
                canManage={canManageLeaders}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Progresso por pilar */}
      {pilaresDoCiclo.some((p) => summariesByPilar[p]) ? (
        <section className="space-y-4">
          <CoreSectionHeader
            icon={TrendingUp}
            title="Progresso do plano"
            description="Quanto do Plano de 16 Semanas já foi executado em cada pilar em foco."
            actionTo={`/core/engagements/${engagementId}/kanban`}
            actionLabel="Abrir Kanban"
          />
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {pilaresDoCiclo.map((p) => {
              const s = summariesByPilar[p];
              if (!s) return null;
              const rate = Math.round(s.execution_rate * 100);
              const tone: Tone =
                s.execution_rate >= EXECUCAO_META
                  ? "green"
                  : s.execution_rate >= EXECUCAO_PISO
                    ? "amber"
                    : "red";
              const color =
                tone === "green"
                  ? "text-emerald-400"
                  : tone === "amber"
                    ? "text-amber-300"
                    : "text-red-400";
              return (
                <article
                  key={p}
                  className="flex flex-col rounded-xl border border-border bg-card p-5"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    {PILAR_LABELS[p]}
                  </p>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className={cn("text-3xl font-semibold tabular-nums", color)}>
                      {rate}%
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {s.done}/{s.total} ações concluídas
                    </span>
                  </div>
                  <Meter
                    value={rate}
                    max={100}
                    tone={tone}
                    label={`Execução do pilar ${PILAR_LABELS[p]}`}
                    className="mt-3 h-1.5"
                  />
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Chip tone="neutral">{s.pending} pendentes</Chip>
                    <Chip tone="blue">{s.in_progress} em andamento</Chip>
                    {s.blocked > 0 ? (
                      <Chip tone="red">{s.blocked} bloqueadas</Chip>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Agenda quinzenal — reuniões de acompanhamento (CS/consultor + dono +
          líderes), a cada 2 semanas, 1h30. O staff gera a série de uma vez;
          cada reunião vira ata automaticamente a partir da transcrição. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <CorePanel
          icon={CalendarClock}
          title="Agenda quinzenal"
          description="Encontros de 1h30 a cada 2 semanas entre o consultor, você e os líderes. A ata de cada um é gerada a partir da transcrição."
        >
          {upcomingMeetings.length === 0 && pastMeetings.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              Aguardando o consultor agendar as reuniões quinzenais.
            </p>
          ) : (
            <div className="space-y-4">
              {upcomingMeetings.length > 0 ? (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Próximas ({upcomingMeetings.length})
                  </p>
                  <ul className="divide-y divide-border">
                    {upcomingMeetings.map((m) => (
                      <QuinzenalMeetingRow
                        key={m.id}
                        meeting={m}
                        canManage={false}
                      />
                    ))}
                  </ul>
                </div>
              ) : null}
              {pastMeetings.length > 0 ? (
                <div>
                  <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
                    Anteriores
                  </p>
                  <ul className="divide-y divide-border opacity-80">
                    {pastMeetings.slice(0, 5).map((m) => (
                      <QuinzenalMeetingRow
                        key={m.id}
                        meeting={m}
                        canManage={false}
                      />
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </CorePanel>

        {/* Atas quinzenais */}
        <CorePanel
          icon={FileText}
          title="Atas das reuniões"
          description={`O resumo de cada reunião, em PDF, depois da aprovação do time BRL · ${visibleAtas.length} ${visibleAtas.length === 1 ? "ata" : "atas"}`}
        >
          {visibleAtas.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              Nenhuma ata disponível ainda. Elas ficam disponíveis para
              download assim que a equipe BRL aprová-las.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {visibleAtas.map((a) => {
                const isSigned = a.status === "signed";
                return (
                  <li
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-medium">
                        <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" />
                        <span className="truncate">{a.title}</span>
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {new Date(a.updated_at).toLocaleDateString("pt-BR")}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <Chip tone={isSigned ? "green" : "neutral"}>
                        {isSigned ? "Aprovada" : "Rascunho"}
                      </Chip>
                      {isSigned ? (
                        <AtaDownloadButton
                          content={a.content as AtaContent}
                          companyName={engagement?.company_name ?? "Empresa"}
                        />
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CorePanel>
      </div>

      {isOwner && engagement?.status === "active" ? (
        <p className="text-xs text-muted-foreground text-center">
          Você é o dono deste acompanhamento. O consultor conduz as
          reuniões quinzenais.
        </p>
      ) : null}

      <FasesToolsCard
        items={[
          {
            label: "Plano de Execução",
            description:
              "A fazer · Em execução · Concluído",
            to: `/core/engagements/${engagementId}/kanban`,
            icon: KanbanSquare,
            highlight: true,
          },
          {
            label: "Checklists de Tarefas",
            description: "Etapas de aplicação e critério de conclusão por tarefa.",
            to: `/core/engagements/${engagementId}/checklists`,
            icon: ClipboardCheck,
          },
          {
            label: "Guia de Implementação",
            description: "Instrução, exemplo e observações por tarefa.",
            to: `/core/engagements/${engagementId}/guia-implementacao`,
            icon: BookOpen,
          },
          {
            label: "Controle",
            description:
              "Indicadores do ciclo a cada quinzena e o Relatório de Evolução.",
            to: `/core/engagements/${engagementId}/controle`,
            icon: LineChart,
          },
        ]}
      />
    </div>
  );
}

const PILAR_BG_CLASSES: Record<Pilar, string> = {
  gestao: "bg-amber-500/[0.04] border-amber-500/25",
  pessoas: "bg-sky-500/[0.04] border-sky-500/25",
  operacao: "bg-violet-500/[0.04] border-violet-500/25",
  receita: "bg-emerald-500/[0.04] border-emerald-500/25",
};

const PILAR_DOT_CLASSES: Record<Pilar, string> = {
  gestao: "bg-amber-400",
  pessoas: "bg-sky-400",
  operacao: "bg-violet-400",
  receita: "bg-emerald-400",
};

/**
 * Card de status do líder definitivo de um pilar. Mostra quem é o líder
 * confirmado (se já houver) ou estado vazio. Card inteiro linka pra
 * `/execucao/lider-definitivo/<pilar>` onde dono/staff confirmam ou
 * trocam o líder.
 *
 * Pilares fora do foco do ciclo (`isFoco === false`) ficam bloqueados: o
 * card não é clicável e mostra um cadeado. Só os pilares-foco do ciclo
 * (principal/secundário) ficam liberados para confirmar líder.
 */
function LiderDefinitivoCard({
  engagementId,
  pilar,
  isFoco,
  leader,
  canManage,
}: {
  engagementId: string;
  pilar: Pilar;
  isFoco: boolean;
  leader: { full_name: string | null; email: string | null } | null;
  /** Pode confirmar/trocar o líder (staff-editor ou dono). CS: false. */
  canManage: boolean;
}) {
  const header = (
    <div className="flex items-start justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        <span
          className={cn(
            "h-2.5 w-2.5 rounded-full shrink-0",
            PILAR_DOT_CLASSES[pilar],
          )}
          aria-hidden
        />
        <h3 className="truncate text-sm font-semibold">{PILAR_LABELS[pilar]}</h3>
      </div>
      {isFoco ? (
        <Chip tone="yellow">Foco deste ciclo</Chip>
      ) : (
        <Chip tone="neutral">
          <Lock className="h-2.5 w-2.5" aria-hidden /> Fora do foco
        </Chip>
      )}
    </div>
  );

  // Bloqueado: pilar não é foco do ciclo. Card não-clicável, em cinza.
  if (!isFoco) {
    return (
      <div
        className={cn(
          "block rounded-xl border p-5 opacity-60 cursor-not-allowed select-none",
          PILAR_BG_CLASSES[pilar],
        )}
        aria-disabled="true"
        title="Pilar fora do foco deste ciclo — bloqueado"
      >
        {header}
        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
          Bloqueado — fora do foco deste ciclo
        </div>
      </div>
    );
  }

  const body = (
    <>
      {header}

      <div className="mt-3">
        {leader ? (
          <div className="flex items-start gap-2">
            <Crown className="h-3.5 w-3.5 text-amber-400 mt-0.5 shrink-0" />
            <div className="min-w-0 text-xs">
              <p className="font-medium text-sm truncate">
                {leader.full_name ?? "Líder confirmado"}
              </p>
              <p className="text-muted-foreground truncate">
                {leader.email ?? "—"}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <UserPlus className="h-3.5 w-3.5" />
            Nenhum líder definitivo ainda
          </div>
        )}
      </div>
    </>
  );

  // CS (somente-leitura): card não-clicável, sem CTA "Gerenciar".
  if (!canManage) {
    return (
      <div
        className={cn(
          "block rounded-xl border p-5",
          PILAR_BG_CLASSES[pilar],
        )}
      >
        {body}
      </div>
    );
  }

  return (
    <Link
      to={`/core/engagements/${engagementId}/execucao/lider-definitivo/${pilar}`}
      className={cn(
        "block rounded-xl border p-5 transition-colors hover:border-primary/40",
        PILAR_BG_CLASSES[pilar],
      )}
    >
      {body}

      <div className="mt-3 text-xs text-primary inline-flex items-center gap-1">
        Gerenciar
        <ArrowRight className="h-3 w-3" />
      </div>
    </Link>
  );
}

