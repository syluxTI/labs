import { useMemo } from "react";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  CalendarDays,
  Check,
  CheckCircle2,
  Compass,
  Download,
  FileText,
  LineChart as LineChartIcon,
  Loader2,
  Minus,
  NotebookPen,
  Target,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SkeletonCards, SkeletonRows } from "@/components/shared/Skeletons";
import type { Cycle } from "@/hooks/core/useCycles";
import type { PhaseState } from "@/hooks/core/useCoreJourneyProgress";
import { usePlanProgress, summarizeProgress } from "@/hooks/core/usePlanProgress";
import { useKpiMeasurements } from "@/hooks/core/useKpiMeasurements";
import { useArtifacts } from "@/hooks/core/useArtifacts";
import { useDocumentosDoCiclo } from "@/hooks/core/useDocumentosDoCiclo";
import { useAtasAprovadas } from "@/hooks/core/useAtasAprovadas";
import type { AtaContent } from "@/components/core/CoreAtaEditor";
import {
  CICLO_LABELS,
  FASES_ORDEM,
  FASE_LABELS,
  PILAR_DESCRICOES,
  PILAR_LABELS,
  PLANO_EXECUCAO_WEEKS,
  type Fase,
  type Pilar,
} from "@/lib/core-methodology";
import {
  FASE_ICONS,
  FASE_RESUMO,
  TOTAL_FASES,
  faseAlcancada,
  faseNumero,
  journeyFraction,
} from "@/lib/core/journey";
import {
  alertasDoPlano,
  indicadoresDoCiclo,
  semanaDoCiclo,
  terminoDoCiclo,
  type AlertaDoPlano,
  type KpiSnapshot,
} from "@/lib/core/execucao-do-ciclo";
import { statusDaTarefa, tarefasDoCliente } from "@/lib/core/tarefas-do-plano";
import type { MembroDoTime } from "@/lib/core/time-do-ciclo";
import type { Tom } from "@/lib/core/tema-do-cliente";
import { CLIENTE_EXECUCAO_SUFIXO } from "@/lib/core/escopo-do-cliente";
import { cn } from "@/lib/utils";
import {
  BarraDeProgresso,
  CabecalhoDaPagina,
  CabecalhoDoCartao,
  Cartao,
  EstadoVazio,
  Etiqueta,
  IconeEmCaixa,
  Iniciais,
  LinkSeta,
  Metrica,
  Ponto,
  Secao,
} from "./ds";

const plural = (n: number, um: string, varios: string) => (n === 1 ? um : varios);

function saudacao(agora = new Date()): string {
  const h = agora.getHours();
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

/**
 * O MAPA DO CORE na visão do cliente — a primeira tela do dono.
 *
 * Uma página, de cima para baixo, na ordem das perguntas que ele faz:
 *   1. Onde estou?            a fase atual por extenso + a trilha das seis
 *   2. Como está o plano?     semana, % executado, término (da Execução em diante)
 *   3. O que é desta semana?  as tarefas da semana e o que pede atenção
 *   4. Onde está o foco?      os pilares do ciclo e a execução de cada um
 *   5. Os números mexeram?    os indicadores
 *   6. O que já recebi?       relatórios e atas para baixar
 *   7. Com quem conto?        os líderes do time
 *
 * É uma tela de LEITURA: a única saída é o Plano de execução, a outra porta
 * do cliente (`escopo-do-cliente.ts`) — as fases e ferramentas por trás do
 * resto são conduzidas pelo time BRL.
 *
 * O LÍDER lê o mesmo Mapa (`pilaresDoLider`): a semana e os alertas ficam
 * nos pilares dele, como no quadro dele; o andamento do plano segue sendo o
 * do ciclo inteiro.
 */
export function MapaDoCliente({
  engagementId,
  primeiroNome,
  empresa,
  cycle,
  phaseStates,
  currentFase,
  time,
  pilaresDoLider,
}: {
  engagementId: string;
  primeiroNome: string | null;
  empresa: string;
  cycle: Cycle | null | undefined;
  phaseStates: Record<Fase, PhaseState>;
  currentFase: Fase | null;
  time: MembroDoTime[];
  /** Quem lê é um líder (não o dono): os pilares que ele lidera. */
  pilaresDoLider?: readonly Pilar[];
}) {
  const pilarPrincipal = (cycle?.pilar_principal as Pilar | null) ?? null;
  const pilarSecundario = (cycle?.pilar_secundario as Pilar | null) ?? null;
  const execucaoIniciada = faseAlcancada(currentFase, "execucao_guiada");
  const cicloLabel = cycle?.ciclo_maturidade
    ? CICLO_LABELS[cycle.ciclo_maturidade as keyof typeof CICLO_LABELS]
    : null;
  const planoHref = `/core/engagements/${engagementId}${CLIENTE_EXECUCAO_SUFIXO}`;

  return (
    <div className="space-y-12">
      <CabecalhoDaPagina
        titulo={primeiroNome ? `${saudacao()}, ${primeiroNome}` : empresa}
        descricao={
          <>
            Acompanhe aqui a jornada da{" "}
            <span className="font-medium text-foreground">{empresa}</span> no
            CORE.
          </>
        }
        acoes={
          cycle ? (
            <>
              {pilaresDoLider && pilaresDoLider.length > 0 ? (
                <Etiqueta tom="info">
                  Você lidera · {pilaresDoLider.map((p) => PILAR_LABELS[p]).join(", ")}
                </Etiqueta>
              ) : null}
              {cycle.cycle_number ? (
                <Etiqueta>Ciclo {cycle.cycle_number}</Etiqueta>
              ) : null}
              {cicloLabel ? <Etiqueta tom="marca">{cicloLabel}</Etiqueta> : null}
            </>
          ) : null
        }
      />

      <CartaoDaJornada phaseStates={phaseStates} currentFase={currentFase} />

      {execucaoIniciada && cycle ? (
        <AndamentoDoPlano
          cycle={cycle}
          planoHref={planoHref}
          pilarPrincipal={pilarPrincipal}
          pilarSecundario={pilarSecundario}
          pilaresDoLider={pilaresDoLider}
        />
      ) : cycle ? (
        <FocoDoCiclo
          pilarPrincipal={pilarPrincipal}
          pilarSecundario={pilarSecundario}
        />
      ) : null}

      {cycle ? (
        <Secao
          titulo="Documentos"
          descricao="Relatórios da jornada e atas das reuniões, prontos para baixar."
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <RelatoriosDoCiclo cycle={cycle} empresa={empresa} />
            <AtasDasReunioes cycleId={cycle.id} empresa={empresa} />
          </div>
        </Secao>
      ) : null}

      <TimeDoCiclo membros={time} />
    </div>
  );
}

// ───────────────────────────── 1 · Jornada ─────────────────────────────

function CartaoDaJornada({
  phaseStates,
  currentFase,
}: {
  phaseStates: Record<Fase, PhaseState>;
  currentFase: Fase | null;
}) {
  if (!currentFase) {
    return (
      <EstadoVazio icone={Compass} titulo="Sua jornada ainda não começou">
        Assim que o time BRL abrir o ciclo, você acompanha cada fase por aqui.
      </EstadoVazio>
    );
  }

  const Icone = FASE_ICONS[currentFase];
  const pct = Math.round(journeyFraction(phaseStates) * 100);
  const proxima = FASES_ORDEM[FASES_ORDEM.indexOf(currentFase) + 1] ?? null;

  return (
    <Cartao as="section" aria-label="Sua jornada" className="overflow-hidden">
      <div className="flex flex-col gap-6 p-6 md:flex-row md:items-start md:justify-between md:p-8">
        <div className="flex min-w-0 gap-4">
          <IconeEmCaixa icone={Icone} tamanho="lg" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-core-brand-ink">
              Fase {faseNumero(currentFase)} de {TOTAL_FASES} · Etapa atual
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight md:text-2xl">
              {FASE_LABELS[currentFase]}
            </h2>
            <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-muted-foreground">
              {FASE_RESUMO[currentFase]}
            </p>
          </div>
        </div>
        <div className="w-full shrink-0 md:w-56">
          <div className="flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Jornada</span>
            <span className="text-sm font-semibold tabular-nums">{pct}%</span>
          </div>
          <BarraDeProgresso
            valor={pct}
            rotulo="Progresso da jornada CORE"
            className="mt-2"
          />
          {proxima ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Depois: {FASE_LABELS[proxima]}
            </p>
          ) : null}
        </div>
      </div>
      <div className="border-t border-border bg-core-subtle px-6 py-6 md:px-8">
        <TrilhaDaJornada phaseStates={phaseStates} />
      </div>
    </Cartao>
  );
}

/**
 * As seis fases em linha: concluídas com ✓, a atual em destaque ("Você está
 * aqui"), as futuras apagadas. Leitura pura — nenhum passo é link, porque as
 * outras fases são conduzidas pelo time BRL.
 */
function TrilhaDaJornada({
  phaseStates,
}: {
  phaseStates: Record<Fase, PhaseState>;
}) {
  const concluidas = FASES_ORDEM.filter((f) => phaseStates[f] === "completed").length;
  return (
    <nav aria-label="Jornada do ciclo CORE">
      {/* Celular: seis passos não cabem lado a lado — vira barra segmentada. */}
      <div className="space-y-2 sm:hidden">
        <div className="flex gap-1" aria-hidden>
          {FASES_ORDEM.map((fase) => (
            <span
              key={fase}
              className={cn(
                "h-1.5 flex-1 rounded-full",
                phaseStates[fase] === "completed" && "bg-core-brand",
                phaseStates[fase] === "active" && "bg-core-brand/45",
                phaseStates[fase] === "locked" && "bg-border",
              )}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {concluidas} de {TOTAL_FASES} fases concluídas
        </p>
      </div>

      <ol className="hidden grid-cols-6 sm:grid">
        {FASES_ORDEM.map((fase, idx) => {
          const estado = phaseStates[fase];
          return (
            <li
              key={fase}
              aria-current={estado === "active" ? "step" : undefined}
              className="relative flex flex-col items-center px-1 text-center"
            >
              {idx > 0 ? (
                <span
                  aria-hidden
                  className={cn(
                    "absolute right-1/2 top-4 h-0.5 w-full -translate-y-1/2",
                    estado === "locked" ? "bg-border" : "bg-core-brand",
                  )}
                />
              ) : null}
              <span
                className={cn(
                  "relative z-10 flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
                  estado === "completed" && "bg-core-brand text-primary-foreground",
                  estado === "active" &&
                    "bg-card text-core-brand-ink ring-2 ring-core-brand shadow-[0_0_0_6px_hsl(var(--core-brand)/0.16)]",
                  estado === "locked" && "bg-card text-muted-foreground ring-1 ring-border",
                )}
              >
                {estado === "completed" ? (
                  <Check className="h-4 w-4" strokeWidth={3} aria-label="Concluída" />
                ) : (
                  idx + 1
                )}
              </span>
              <span
                className={cn(
                  "mt-2.5 text-[13px] leading-tight",
                  estado === "active" && "font-semibold text-foreground",
                  estado === "completed" && "text-foreground/80",
                  estado === "locked" && "text-muted-foreground",
                )}
              >
                {FASE_LABELS[fase]}
              </span>
              {estado === "active" ? (
                <span className="mt-1 text-[11px] font-medium text-core-brand-ink">
                  Você está aqui
                </span>
              ) : null}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

// ─────────────────────── 2–5 · Execução do plano ───────────────────────

function AndamentoDoPlano({
  cycle,
  planoHref,
  pilarPrincipal,
  pilarSecundario,
  pilaresDoLider,
}: {
  cycle: Cycle;
  planoHref: string;
  pilarPrincipal: Pilar | null;
  pilarSecundario: Pilar | null;
  pilaresDoLider?: readonly Pilar[];
}) {
  const { data: linhas, isLoading } = usePlanProgress(cycle.id);
  const { data: medicoes, isLoading: medicoesLoading } = useKpiMeasurements(cycle.id);
  const { data: okrs } = useArtifacts(cycle.id, { artifact_type: "okr" });

  const inicio = cycle.started_at ? new Date(cycle.started_at) : null;
  const semana = semanaDoCiclo(inicio);
  const termino = terminoDoCiclo(inicio);

  const todas = useMemo(() => linhas ?? [], [linhas]);
  const resumo = useMemo(() => summarizeProgress(todas), [todas]);
  const pct = Math.round(resumo.execution_rate * 100);
  // O Backlog é do consultor: o que o quadro do cliente não mostra também não
  // entra na lista da semana nem nos atrasos. Para o líder, o quadro só tem
  // os pilares dele — a lista e os atrasos também.
  const visiveis = useMemo(() => {
    const doCliente = tarefasDoCliente(todas);
    return pilaresDoLider
      ? doCliente.filter((r) => pilaresDoLider.includes(r.pilar as Pilar))
      : doCliente;
  }, [todas, pilaresDoLider]);
  const daSemana = useMemo(
    () =>
      semana
        ? visiveis
            .filter((r) => r.week_number === semana)
            .sort((a, b) => a.title.localeCompare(b.title))
        : [],
    [visiveis, semana],
  );
  const alertas = useMemo(
    () =>
      alertasDoPlano({ linhas: visiveis, semanaAtual: semana, medicoes: medicoes ?? [] }),
    [visiveis, semana, medicoes],
  );
  const indicadores = useMemo(
    () => indicadoresDoCiclo(medicoes ?? [], okrs ?? []),
    [medicoes, okrs],
  );
  const resumoPorPilar = (pilar: Pilar | null) =>
    pilar ? summarizeProgress(todas.filter((r) => r.pilar === pilar)) : undefined;

  return (
    <>
      <Secao
        titulo="Andamento do plano"
        descricao="As 16 semanas do plano, atualizadas a cada tarefa concluída."
        acao={<LinkSeta to={planoHref}>Abrir plano de execução</LinkSeta>}
      >
        <Cartao className="p-6 md:p-7">
          {isLoading ? (
            <SkeletonCards
              count={4}
              className="grid-cols-2 lg:grid-cols-4"
              cardClassName="h-16"
              label="Carregando o andamento do plano"
            />
          ) : (
            <div className="grid grid-cols-2 gap-x-6 gap-y-7 lg:grid-cols-4">
              <Metrica
                rotulo="Semana do plano"
                valor={semana ?? "—"}
                complemento={`/ ${PLANO_EXECUCAO_WEEKS}`}
              />
              <Metrica rotulo="Plano executado" valor={pct} complemento="%" />
              <Metrica
                rotulo="Tarefas concluídas"
                valor={resumo.done}
                complemento={`de ${resumo.total}`}
              />
              <Metrica
                rotulo="Término previsto"
                valor={termino ? format(termino, "dd MMM", { locale: ptBR }) : "—"}
                dica={
                  inicio
                    ? `Início em ${format(inicio, "dd 'de' MMM", { locale: ptBR })}`
                    : undefined
                }
              />
            </div>
          )}
          <ReguaDasSemanas semana={semana} />
        </Cartao>
      </Secao>

      <div className="grid gap-4 lg:grid-cols-5">
        <Cartao as="section" aria-label="Tarefas desta semana" className="p-6 lg:col-span-3">
          <CabecalhoDoCartao
            icone={CalendarDays}
            titulo="Tarefas desta semana"
            descricao={
              semana
                ? `Semana ${semana} · ${daSemana.length} ${plural(daSemana.length, "tarefa", "tarefas")}`
                : "O plano ainda não tem data de início."
            }
            acao={<LinkSeta to={planoHref}>Ver todas</LinkSeta>}
          />
          <div className="mt-4">
            {isLoading ? (
              <SkeletonRows rows={3} rowClassName="h-12" label="Carregando tarefas da semana" />
            ) : daSemana.length === 0 ? (
              <EstadoVazio compacto>Nenhuma tarefa prevista para esta semana.</EstadoVazio>
            ) : (
              <ul className="divide-y divide-border">
                {daSemana.slice(0, 6).map((t) => {
                  const status = statusDaTarefa(t.status);
                  return (
                    <li key={t.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <Ponto tom={status.tom} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{t.title}</p>
                        <p className="mt-0.5 truncate text-xs text-muted-foreground">
                          {PILAR_LABELS[t.pilar as Pilar] ?? t.pilar}
                          {t.owner_name ? ` · ${t.owner_name}` : ""}
                        </p>
                      </div>
                      <Etiqueta tom={status.tom}>{status.rotulo}</Etiqueta>
                    </li>
                  );
                })}
                {daSemana.length > 6 ? (
                  <li className="pt-3 text-xs text-muted-foreground">
                    +{daSemana.length - 6} {plural(daSemana.length - 6, "tarefa", "tarefas")} nesta semana.
                  </li>
                ) : null}
              </ul>
            )}
          </div>
        </Cartao>

        <PontosDeAtencao
          alertas={alertas}
          carregando={isLoading || medicoesLoading}
          planoHref={planoHref}
        />
      </div>

      <FocoDoCiclo
        pilarPrincipal={pilarPrincipal}
        pilarSecundario={pilarSecundario}
        resumoPrincipal={resumoPorPilar(pilarPrincipal)}
        resumoSecundario={resumoPorPilar(pilarSecundario)}
      />

      <Secao
        titulo="Indicadores"
        descricao="Os números acompanhados no ciclo. A variação compara com a primeira medição."
      >
        {medicoesLoading ? (
          <SkeletonCards count={4} columns={4} cardClassName="h-40" label="Carregando indicadores" />
        ) : indicadores.length === 0 ? (
          <EstadoVazio icone={LineChartIcon} compacto titulo="Nenhuma medição ainda">
            Os indicadores aparecem aqui assim que o time BRL registrar as
            primeiras medições.
          </EstadoVazio>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {indicadores.map((kpi) => (
              <CartaoDeIndicador key={kpi.name} kpi={kpi} />
            ))}
          </div>
        )}
      </Secao>
    </>
  );
}

/** As 16 semanas em segmentos: passadas cheias, a atual marcada. */
function ReguaDasSemanas({ semana }: { semana: number | null }) {
  return (
    <div className="mt-7">
      <div
        className="flex gap-1"
        role="img"
        aria-label={`Semana ${semana ?? 0} de ${PLANO_EXECUCAO_WEEKS}`}
      >
        {Array.from({ length: PLANO_EXECUCAO_WEEKS }).map((_, i) => {
          const n = i + 1;
          return (
            <span
              key={n}
              className={cn(
                "h-2 flex-1 rounded-full",
                semana && n < semana && "bg-core-brand",
                semana === n && "bg-core-brand/45 ring-2 ring-core-brand ring-offset-1 ring-offset-card",
                (!semana || n > semana) && "bg-secondary",
              )}
            />
          );
        })}
      </div>
      <div className="mt-2 flex justify-between text-xs text-muted-foreground">
        <span>Semana 1</span>
        <span>Semana {PLANO_EXECUCAO_WEEKS}</span>
      </div>
    </div>
  );
}

const TEXTO_DO_ALERTA: Record<
  AlertaDoPlano["tipo"],
  (n: number) => { titulo: string; apoio: string; noPlano: boolean }
> = {
  bloqueadas: (n) => ({
    titulo: `${n} ${plural(n, "tarefa bloqueada", "tarefas bloqueadas")}`,
    apoio: "Fale com o time BRL para destravar.",
    noPlano: true,
  }),
  atrasadas: (n) => ({
    titulo: `${n} ${plural(n, "tarefa atrasada", "tarefas atrasadas")}`,
    apoio: "De semanas que já passaram e ainda não terminaram.",
    noPlano: true,
  }),
  kpis_criticos: (n) => ({
    titulo: `${n} ${plural(n, "indicador em estado crítico", "indicadores em estado crítico")}`,
    apoio: "O time BRL acompanha e traz na próxima reunião.",
    noPlano: false,
  }),
};

function PontosDeAtencao({
  alertas,
  carregando,
  planoHref,
}: {
  alertas: AlertaDoPlano[];
  carregando: boolean;
  planoHref: string;
}) {
  const emDia = !carregando && alertas.length === 0;
  return (
    <Cartao as="section" aria-label="Precisa da sua atenção" className="p-6 lg:col-span-2">
      <CabecalhoDoCartao
        icone={emDia ? CheckCircle2 : AlertTriangle}
        tom={emDia ? "sucesso" : "alerta"}
        titulo="Precisa da sua atenção"
        descricao="Atrasos e desvios que pedem uma decisão."
      />
      <div className="mt-4">
        {carregando ? (
          <SkeletonRows rows={2} rowClassName="h-14" label="Carregando pontos de atenção" />
        ) : emDia ? (
          <div className="flex items-center gap-3 rounded-xl bg-core-success-soft px-4 py-3.5 text-sm text-core-success">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
            Tudo em dia — nada para resolver agora.
          </div>
        ) : (
          <ul className="space-y-2">
            {alertas.map((a) => {
              const texto = TEXTO_DO_ALERTA[a.tipo](a.quantidade);
              const tom: Tom = a.severidade === "critica" ? "perigo" : "alerta";
              return (
                <li
                  key={a.tipo}
                  className={cn(
                    "rounded-xl px-4 py-3",
                    tom === "perigo" ? "bg-core-danger-soft" : "bg-core-warning-soft",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <Ponto tom={tom} className="mt-1.5" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">{texto.titulo}</p>
                      <p className="mt-0.5 text-xs text-muted-foreground">{texto.apoio}</p>
                      {texto.noPlano ? (
                        <LinkSeta to={planoHref} className="mt-2 text-xs">
                          Ver no plano
                        </LinkSeta>
                      ) : null}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Cartao>
  );
}

function FocoDoCiclo({
  pilarPrincipal,
  pilarSecundario,
  resumoPrincipal,
  resumoSecundario,
}: {
  pilarPrincipal: Pilar | null;
  pilarSecundario: Pilar | null;
  resumoPrincipal?: ReturnType<typeof summarizeProgress>;
  resumoSecundario?: ReturnType<typeof summarizeProgress>;
}) {
  if (!pilarPrincipal && !pilarSecundario) return null;
  return (
    <Secao
      titulo="Foco do ciclo"
      descricao="Por método, no máximo dois pilares por ciclo — é onde a energia do time se concentra."
    >
      <div className="grid gap-4 md:grid-cols-2">
        <CartaoDePilar principal pilar={pilarPrincipal} resumo={resumoPrincipal} />
        <CartaoDePilar pilar={pilarSecundario} resumo={resumoSecundario} />
      </div>
    </Secao>
  );
}

function CartaoDePilar({
  principal = false,
  pilar,
  resumo,
}: {
  principal?: boolean;
  pilar: Pilar | null;
  resumo?: ReturnType<typeof summarizeProgress>;
}) {
  if (!pilar) {
    return (
      <EstadoVazio className="py-10">
        {principal
          ? "O pilar principal ainda não foi definido."
          : "Sem pilar secundário neste ciclo."}
      </EstadoVazio>
    );
  }
  const pct = resumo ? Math.round(resumo.execution_rate * 100) : 0;
  return (
    <Cartao as="article" className="relative overflow-hidden p-6">
      {principal ? (
        <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-core-brand" />
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <Etiqueta tom={principal ? "marca" : "neutro"}>
          {principal ? "Pilar principal" : "Pilar secundário"}
        </Etiqueta>
        <IconeEmCaixa icone={Target} tom={principal ? "marca" : "neutro"} tamanho="sm" />
      </div>
      <h3 className="mt-4 text-xl font-semibold tracking-tight">{PILAR_LABELS[pilar]}</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
        {PILAR_DESCRICOES[pilar]}
      </p>
      {resumo ? (
        <div className="mt-5">
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span className="text-muted-foreground">Execução</span>
            <span className="font-medium tabular-nums">
              {resumo.done} de {resumo.total}
              <span className="text-muted-foreground"> · {pct}%</span>
            </span>
          </div>
          <BarraDeProgresso
            valor={pct}
            tom={principal ? "marca" : "neutro"}
            rotulo={`Execução do pilar ${PILAR_LABELS[pilar]}`}
          />
        </div>
      ) : null}
    </Cartao>
  );
}

const TOM_DO_KPI: Record<KpiSnapshot["status"], { tom: Tom; rotulo: string }> = {
  on_track: { tom: "sucesso", rotulo: "No caminho" },
  attention: { tom: "alerta", rotulo: "Atenção" },
  critical: { tom: "perigo", rotulo: "Crítico" },
};

function CartaoDeIndicador({ kpi }: { kpi: KpiSnapshot }) {
  const situacao = TOM_DO_KPI[kpi.status] ?? TOM_DO_KPI.on_track;
  const Seta =
    kpi.direction === "up" ? TrendingUp : kpi.direction === "down" ? TrendingDown : Minus;
  const variacao =
    kpi.delta !== 0
      ? `${kpi.delta > 0 ? "+" : ""}${kpi.delta.toFixed(kpi.delta % 1 ? 2 : 0)}`
      : "sem variação";

  return (
    <Cartao as="article" className="flex flex-col p-5">
      <div className="flex items-start justify-between gap-2">
        <p className="break-words text-sm font-medium leading-snug">{kpi.name}</p>
        <Etiqueta tom={situacao.tom} ponto>
          {situacao.rotulo}
        </Etiqueta>
      </div>
      <p className="mt-1 truncate text-xs text-muted-foreground">
        {kpi.pilar ? PILAR_LABELS[kpi.pilar] : "—"}
        {kpi.target !== null ? ` · meta ${kpi.target}${kpi.unit ? ` ${kpi.unit}` : ""}` : ""}
      </p>
      {/* `mt-auto`: nomes de alturas diferentes na mesma linha — o valor e o
          gráfico ficam alinhados no pé de todos os cartões. */}
      <div className="mt-auto flex items-baseline gap-1.5 pt-4">
        <span className="text-[28px] font-semibold leading-none tabular-nums">
          {kpi.current ?? "—"}
        </span>
        {kpi.unit ? <span className="text-xs text-muted-foreground">{kpi.unit}</span> : null}
        <span className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
          <Seta className="h-3.5 w-3.5" aria-hidden />
          {variacao}
        </span>
      </div>
      {kpi.series.length >= 2 ? (
        <div className="-mx-1 mt-3 h-12">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={kpi.series} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
              <XAxis dataKey="x" hide />
              <YAxis hide domain={["dataMin", "dataMax"]} />
              {kpi.target !== null ? (
                <ReferenceLine
                  y={kpi.target}
                  stroke="hsl(var(--muted-foreground))"
                  strokeDasharray="3 3"
                  strokeOpacity={0.5}
                />
              ) : null}
              <Line
                type="monotone"
                dataKey="y"
                stroke="hsl(var(--core-brand))"
                strokeWidth={2.5}
                dot={false}
              />
              <RechartsTooltip
                contentStyle={{
                  background: "hsl(var(--popover))",
                  color: "hsl(var(--popover-foreground))",
                  border: "1px solid hsl(var(--border))",
                  borderRadius: 10,
                  fontSize: 12,
                  padding: "6px 10px",
                }}
                labelFormatter={(v) => format(new Date(v as string), "dd MMM", { locale: ptBR })}
                formatter={(v: number) => [`${v}${kpi.unit ? ` ${kpi.unit}` : ""}`, "Valor"]}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="mt-3 rounded-lg bg-core-subtle py-3 text-center text-xs text-muted-foreground">
          O gráfico aparece a partir da 2ª medição.
        </p>
      )}
    </Cartao>
  );
}

// ───────────────────────────── 6 · Documentos ─────────────────────────────

function RelatoriosDoCiclo({ cycle, empresa }: { cycle: Cycle; empresa: string }) {
  const { linhas, isLoading, baixando, baixar } = useDocumentosDoCiclo({
    cycleId: cycle.id,
    companyName: empresa,
    pilares: [cycle.pilar_principal, cycle.pilar_secundario].filter(
      (p): p is Pilar => !!p,
    ) as Pilar[],
    priorizacaoPublicada: !!cycle.priorizacao_published_at,
    arquiteturaPublicada: !!cycle.arquitetura_published_at,
  });
  const prontos = linhas.filter((l) => l.disponivel).length;

  return (
    <Cartao as="section" aria-label="Relatórios do ciclo" className="p-6">
      <CabecalhoDoCartao
        icone={FileText}
        titulo="Relatórios do ciclo"
        descricao={
          isLoading
            ? "Liberados conforme cada fase é entregue."
            : `${prontos} de ${linhas.length} ${plural(linhas.length, "pronto", "prontos")} para baixar`
        }
      />
      <div className="mt-4">
        {isLoading ? (
          <SkeletonRows rows={6} rowClassName="h-12" label="Carregando relatórios do ciclo" />
        ) : (
          <ul className="divide-y divide-border">
            {linhas.map((linha) => (
              <li key={linha.key} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-snug">{linha.titulo}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {linha.faseLabel}
                    {linha.disponivel?.atualizadoEm
                      ? ` · ${format(new Date(linha.disponivel.atualizadoEm), "dd MMM yyyy", { locale: ptBR })}`
                      : ""}
                  </p>
                </div>
                {linha.disponivel ? (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 shrink-0 rounded-full px-3"
                    onClick={() => baixar(linha)}
                    disabled={baixando === linha.key}
                  >
                    {baixando === linha.key ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <Download />
                    )}
                    Baixar
                  </Button>
                ) : (
                  <Etiqueta>Em desenvolvimento</Etiqueta>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Cartao>
  );
}

function AtasDasReunioes({ cycleId, empresa }: { cycleId: string; empresa: string }) {
  const { aprovadas, isLoading, baixando, baixar } = useAtasAprovadas(cycleId, empresa);
  return (
    <Cartao as="section" aria-label="Atas das reuniões" className="p-6">
      <CabecalhoDoCartao
        icone={NotebookPen}
        titulo="Atas das reuniões"
        descricao="O resumo aprovado de cada reunião com o time BRL."
      />
      <div className="mt-4">
        {isLoading ? (
          <SkeletonRows rows={3} rowClassName="h-12" label="Carregando atas" />
        ) : aprovadas.length === 0 ? (
          <EstadoVazio compacto>
            As atas aparecem aqui assim que o time BRL aprová-las.
          </EstadoVazio>
        ) : (
          <ul className="divide-y divide-border">
            {aprovadas.map((ata) => {
              const content = ata.content as unknown as AtaContent;
              const data = content?.data_reuniao
                ? format(parseISO(content.data_reuniao), "dd 'de' MMMM 'de' yyyy", { locale: ptBR })
                : null;
              return (
                <li key={ata.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{ata.title}</p>
                    {data ? <p className="mt-0.5 text-xs text-muted-foreground">{data}</p> : null}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 shrink-0 rounded-full px-3"
                    onClick={() => baixar(ata)}
                    disabled={baixando === ata.id}
                  >
                    {baixando === ata.id ? <Loader2 className="animate-spin" /> : <Download />}
                    Baixar
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Cartao>
  );
}

// ───────────────────────────── 7 · Time ─────────────────────────────

function TimeDoCiclo({ membros }: { membros: MembroDoTime[] }) {
  return (
    <Secao
      titulo="Seu time"
      descricao={
        membros.length === 0
          ? "Quem vai tocar os pilares com você."
          : `${membros.length} ${plural(membros.length, "líder", "líderes")} no ciclo`
      }
    >
      {membros.length === 0 ? (
        <EstadoVazio icone={Users} compacto>
          Nenhum líder cadastrado ainda.
        </EstadoVazio>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {membros.map((m) => (
            <Cartao as="li" key={m.id} className="flex items-center gap-3 p-4">
              <Iniciais nome={m.name} />
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">{m.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {m.pilares.length > 0
                    ? m.pilares.map((p) => PILAR_LABELS[p]).join(" · ")
                    : (m.detail ?? "Líder")}
                </p>
              </div>
            </Cartao>
          ))}
        </ul>
      )}
    </Secao>
  );
}
