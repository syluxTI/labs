import { useMemo, useState, type ReactNode } from "react";
import {
  CalendarDays,
  GripVertical,
  KanbanSquare,
  ListChecks,
  MessagesSquare,
  MousePointerClick,
  Target,
} from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { SkeletonCards } from "@/components/shared/Skeletons";
import {
  ProveTaskButton,
  RejectionHistoryDialog,
} from "@/components/core/plano/ProvaDaTarefa";
import { useActiveCycle } from "@/hooks/core/useCycles";
import {
  useEvidenceRejections,
  usePlanProgress,
  useUpdatePlanAction,
  type EvidenceRejection,
  type PlanActionProgress,
} from "@/hooks/core/usePlanProgress";
import { useArtifactByType } from "@/hooks/core/useArtifacts";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import {
  PILAR_LABELS,
  PLANO_EXECUCAO_WEEKS,
  type Pilar,
} from "@/lib/core-methodology";
import { semanaDoCiclo } from "@/lib/core/execucao-do-ciclo";
import {
  COLUNAS_DO_CLIENTE,
  PROVA_DA_TAREFA,
  colunaDaTarefa,
  estadoDaProva,
  statusDaTarefa,
  tarefasDoCliente,
  type ColunaDoQuadro,
} from "@/lib/core/tarefas-do-plano";
import { cn } from "@/lib/utils";
import { arrasteDoCard, useAlcaDeArraste } from "@/hooks/useAlcaDeArraste";
import {
  BarraDeProgresso,
  CabecalhoDaPagina,
  Cartao,
  EstadoVazio,
  Etiqueta,
  IconeEmCaixa,
  Iniciais,
  Ponto,
} from "./ds";

type ColunaVisivel = (typeof COLUNAS_DO_CLIENTE)[number];
type IdDaColuna = ColunaVisivel["id"];

interface OkrContent {
  pilar?: Pilar;
  krs?: Array<{ id: string; text: string }>;
}

/**
 * O PLANO DE EXECUÇÃO na visão do cliente — o quadro de tarefas do ciclo.
 *
 * Quatro colunas (A fazer → Em execução → Concluídas, e Recusadas); o
 * Backlog é a fila de preparo do consultor e não aparece. O dono move
 * qualquer cartão, arrastando ou pelo status no próprio cartão (o único
 * jeito no celular). Sincronizar com o plano e revisar provas ficam com o
 * time BRL, no quadro do staff (`KanbanBody`).
 *
 * O LÍDER (que não é o dono) também vê o quadro inteiro da empresa, mas só
 * move os cartões dos pilares que lidera — a RLS "leader update own pilar" é
 * quem garante — e em cada um deles envia a prova de execução. Os demais
 * cartões ficam para acompanhar: sem arrastar e com o status como etiqueta.
 * Líder sem pilar atribuído acompanha o quadro todo assim. Se o dono também
 * lidera um pilar, ele ganha o "Enviar prova" nos cartões desse pilar.
 */
export function PlanoDoCliente({ engagementId }: { engagementId: string | undefined }) {
  const { isOwner, isLeader, pilaresResponsaveis } = useCoreRole();
  const soLider = isLeader && !isOwner;
  const { data: cycle, isLoading: cycleLoading } = useActiveCycle(engagementId);
  const { data: rows, isLoading: rowsLoading } = usePlanProgress(cycle?.id);
  const { data: rejeicoes } = useEvidenceRejections(cycle?.id);
  const { data: okrPrincipal } = useArtifactByType(cycle?.id, "okr", {
    pilar: cycle?.pilar_principal as Pilar | undefined,
  });
  const { data: okrSecundario } = useArtifactByType(cycle?.id, "okr", {
    pilar: cycle?.pilar_secundario as Pilar | undefined,
  });
  const mover = useUpdatePlanAction();

  const [filtroPilar, setFiltroPilar] = useState<Pilar | "todos">("todos");
  const [arrastando, setArrastando] = useState<PlanActionProgress | null>(null);

  const pilaresDoCiclo = [cycle?.pilar_principal, cycle?.pilar_secundario].filter(
    (p): p is Pilar => !!p,
  ) as Pilar[];

  const krs = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const okr of [okrPrincipal, okrSecundario]) {
      if (!okr) continue;
      const c = (okr.content ?? {}) as OkrContent;
      const pilar = (okr.pilar as Pilar) ?? c.pilar;
      if (!pilar) continue;
      (c.krs ?? []).forEach((kr, i) =>
        mapa.set(`${pilar}:${kr.id}`, kr.text || `KR${i + 1}`),
      );
    }
    return mapa;
  }, [okrPrincipal, okrSecundario]);

  const visiveis = useMemo(() => tarefasDoCliente(rows ?? []), [rows]);
  const filtradas = useMemo(
    () =>
      filtroPilar === "todos" ? visiveis : visiveis.filter((r) => r.pilar === filtroPilar),
    [visiveis, filtroPilar],
  );
  const porColuna = useMemo(() => {
    const mapa = new Map<IdDaColuna, PlanActionProgress[]>(
      COLUNAS_DO_CLIENTE.map((c) => [c.id, []]),
    );
    for (const r of filtradas) {
      mapa.get(colunaDaTarefa(r.status) as IdDaColuna)?.push(r);
    }
    for (const lista of mapa.values()) {
      lista.sort((a, b) => a.week_number - b.week_number || a.title.localeCompare(b.title));
    }
    return mapa;
  }, [filtradas]);

  if (cycleLoading || rowsLoading) {
    return (
      <div className="space-y-8">
        <CabecalhoDaPagina titulo="Plano de execução" />
        <SkeletonCards
          count={4}
          columns={4}
          cardClassName="h-72 rounded-2xl"
          label="Carregando o plano de execução"
        />
      </div>
    );
  }

  if (!cycle) {
    return (
      <div className="space-y-8">
        <CabecalhoDaPagina titulo="Plano de execução" />
        <EstadoVazio icone={KanbanSquare} titulo="Nenhum ciclo ativo">
          Assim que o time BRL abrir o ciclo, o plano aparece aqui.
        </EstadoVazio>
      </div>
    );
  }

  const semanaAtual = semanaDoCiclo(cycle.started_at ? new Date(cycle.started_at) : null);
  const concluidas = porColuna.get("done")?.length ?? 0;
  const total = filtradas.length;
  const pct = total > 0 ? Math.round((concluidas / total) * 100) : 0;
  const lidera = (pilar: string | null) =>
    !!pilar && pilaresResponsaveis.includes(pilar as Pilar);
  const podeProvar = (pilar: string | null) => isLeader && lidera(pilar);
  const podeMover = (pilar: string | null) => !soLider || lidera(pilar);

  return (
    <div className="space-y-8">
      <CabecalhoDaPagina
        titulo="Plano de execução"
        descricao={
          !soLider
            ? "As tarefas do ciclo, semana a semana. Arraste um cartão entre as colunas ou mude o status direto nele."
            : pilaresResponsaveis.length > 0
              ? `As tarefas do ciclo, semana a semana. Você move os cartões ${pilaresResponsaveis.length > 1 ? "dos pilares" : "do pilar"} que lidera (${pilaresResponsaveis.map((p) => PILAR_LABELS[p]).join(", ")}), arrastando entre as colunas ou pelo status no cartão; os demais ficam para acompanhar.`
              : "As tarefas do ciclo, semana a semana, para você acompanhar. Quem move os cartões é o dono e o líder de cada pilar."
        }
      />

      {visiveis.length === 0 ? (
        <EstadoVazio icone={KanbanSquare} titulo="Ainda não há tarefas liberadas">
          As tarefas aparecem aqui assim que o time BRL liberar as primeiras
          semanas do plano.
        </EstadoVazio>
      ) : (
        <>
          <Cartao className="flex flex-col gap-5 p-5 md:flex-row md:items-center md:gap-8 md:p-6">
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-sm font-medium">
                  {concluidas} de {total} concluídas
                </p>
                <span className="text-sm font-semibold tabular-nums">{pct}%</span>
              </div>
              <BarraDeProgresso
                valor={pct}
                tom="sucesso"
                rotulo="Tarefas concluídas"
                className="mt-2.5"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2 md:justify-end">
              {semanaAtual ? (
                <Etiqueta tom="marca" icone={CalendarDays}>
                  Semana {semanaAtual} de {PLANO_EXECUCAO_WEEKS}
                </Etiqueta>
              ) : null}
              {pilaresDoCiclo.length > 1 ? (
                <FiltroDePilar
                  pilares={pilaresDoCiclo}
                  valor={filtroPilar}
                  onChange={setFiltroPilar}
                />
              ) : null}
            </div>
          </Cartao>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
            {COLUNAS_DO_CLIENTE.map((coluna) => (
              <Coluna
                key={coluna.id}
                coluna={coluna}
                itens={porColuna.get(coluna.id) ?? []}
                arrastando={arrastando}
                onSoltar={(id) => {
                  if (!arrastando) return;
                  if (colunaDaTarefa(arrastando.status) !== id) {
                    mover.mutate({ id: arrastando.id, status: id });
                  }
                  setArrastando(null);
                }}
              >
                {(porColuna.get(coluna.id) ?? []).map((row) => (
                  <CartaoDeTarefa
                    key={row.id}
                    engagementId={engagementId}
                    row={row}
                    kr={row.action_key ? krs.get(`${row.pilar}:${row.action_key}`) ?? null : null}
                    mostrarPilar={pilaresDoCiclo.length > 1}
                    destaqueDaSemana={semanaAtual === row.week_number}
                    rejeicoes={rejeicoes?.get(row.id) ?? []}
                    podeProvar={podeProvar(row.pilar)}
                    podeMover={podeMover(row.pilar)}
                    onMover={(status) => mover.mutate({ id: row.id, status })}
                    onArrastar={() => setArrastando(row)}
                    onSoltarCartao={() => setArrastando(null)}
                  />
                ))}
              </Coluna>
            ))}
          </div>
        </>
      )}

      <ComoFunciona />
    </div>
  );
}

function FiltroDePilar({
  pilares,
  valor,
  onChange,
}: {
  pilares: Pilar[];
  valor: Pilar | "todos";
  onChange: (v: Pilar | "todos") => void;
}) {
  const opcoes: Array<{ id: Pilar | "todos"; rotulo: string }> = [
    { id: "todos", rotulo: "Todos" },
    ...pilares.map((p) => ({ id: p, rotulo: PILAR_LABELS[p] })),
  ];
  return (
    <div
      role="group"
      aria-label="Filtrar por pilar"
      className="inline-flex rounded-full bg-muted p-1"
    >
      {opcoes.map((o) => (
        <button
          key={o.id}
          type="button"
          aria-pressed={valor === o.id}
          onClick={() => onChange(o.id)}
          className={cn(
            "rounded-full px-3 py-1 text-xs font-medium transition-colors",
            "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            valor === o.id
              ? "bg-card text-foreground shadow-core-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

function Coluna({
  coluna,
  itens,
  arrastando,
  onSoltar,
  children,
}: {
  coluna: ColunaVisivel;
  itens: PlanActionProgress[];
  arrastando: PlanActionProgress | null;
  onSoltar: (id: IdDaColuna) => void;
  children: ReactNode;
}) {
  const [sobre, setSobre] = useState(false);
  const alvo = !!arrastando && colunaDaTarefa(arrastando.status) !== coluna.id;
  return (
    <section
      aria-label={coluna.rotulo}
      data-coluna={coluna.id}
      className={cn(
        "flex min-h-[200px] flex-col rounded-2xl bg-core-subtle p-2 ring-1 ring-inset ring-border/60 transition",
        alvo && "ring-core-brand/40",
        sobre && alvo && "bg-core-brand-soft ring-2 ring-core-brand",
      )}
      onDragOver={(e) => {
        if (!arrastando) return;
        e.preventDefault();
        setSobre(true);
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSobre(false);
        onSoltar(coluna.id);
      }}
    >
      <header className="flex items-center justify-between gap-2 px-2.5 pb-2.5 pt-2">
        <div className="flex items-center gap-2">
          <Ponto tom={coluna.tom} />
          <h2 className="text-sm font-semibold">{coluna.rotulo}</h2>
        </div>
        <span className="rounded-full bg-card px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground shadow-core-sm">
          {itens.length}
        </span>
      </header>
      <ul className="flex flex-1 flex-col gap-2 overflow-y-auto xl:max-h-[calc(100vh-330px)]">
        {itens.length === 0 ? (
          <li className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border px-3 py-8 text-center text-xs text-muted-foreground">
            {arrastando ? "Solte aqui" : "Nenhuma tarefa"}
          </li>
        ) : (
          children
        )}
      </ul>
    </section>
  );
}

function CartaoDeTarefa({
  engagementId,
  row,
  kr,
  mostrarPilar,
  destaqueDaSemana,
  rejeicoes,
  podeProvar,
  podeMover,
  onMover,
  onArrastar,
  onSoltarCartao,
}: {
  engagementId: string | undefined;
  row: PlanActionProgress;
  kr: string | null;
  mostrarPilar: boolean;
  destaqueDaSemana: boolean;
  rejeicoes: EvidenceRejection[];
  podeProvar: boolean;
  /** Falso nos cartões de pilar que o líder não lidera: só para acompanhar. */
  podeMover: boolean;
  onMover: (status: ColunaDoQuadro) => void;
  onArrastar: () => void;
  onSoltarCartao: () => void;
}) {
  const prova = estadoDaProva(row);
  const coluna = colunaDaTarefa(row.status) as IdDaColuna;
  const pilar = PILAR_LABELS[row.pilar as Pilar] ?? row.pilar;
  // Arrasta pela alça; o resto do cartão deixa selecionar e copiar o texto.
  const alca = useAlcaDeArraste(podeMover);

  return (
    <li
      draggable={alca.draggable}
      onDragStart={
        podeMover
          ? (e) => {
              if (!arrasteDoCard(e)) return;
              e.dataTransfer.setData("text/plan-action-id", row.id);
              e.dataTransfer.effectAllowed = "move";
              onArrastar();
            }
          : undefined
      }
      onDragEnd={
        podeMover
          ? () => {
              alca.desarmar();
              onSoltarCartao();
            }
          : undefined
      }
      className={cn(
        "group rounded-xl border border-border bg-card p-3.5 shadow-core-sm transition-shadow",
        podeMover && "hover:shadow-core-md",
      )}
    >
      <div className="flex items-start gap-2">
        <p className="min-w-0 flex-1 text-sm font-medium leading-snug">{row.title}</p>
        {podeMover ? (
          <span
            {...alca.alcaProps}
            title="Arraste para mover"
            aria-hidden
            className="-mr-1 shrink-0 cursor-grab rounded p-0.5 text-muted-foreground/40 transition-colors hover:bg-muted hover:text-foreground group-hover:text-muted-foreground active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </span>
        ) : null}
      </div>

      <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
        <Target className="mt-0.5 h-3 w-3 shrink-0" aria-hidden />
        <span className="line-clamp-2">{kr ?? pilar}</span>
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Etiqueta tom={destaqueDaSemana ? "marca" : "neutro"}>
          {destaqueDaSemana ? "Esta semana" : `Semana ${row.week_number}`}
        </Etiqueta>
        {mostrarPilar && kr ? <Etiqueta>{pilar}</Etiqueta> : null}
        {prova ? (
          <Etiqueta tom={PROVA_DA_TAREFA[prova].tom}>{PROVA_DA_TAREFA[prova].rotulo}</Etiqueta>
        ) : null}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-3">
        {row.owner_name ? (
          <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
            <Iniciais nome={row.owner_name} tamanho="xs" />
            <span className="truncate">{row.owner_name}</span>
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">Sem responsável</span>
        )}
        {!podeMover ? (
          <Etiqueta tom={statusDaTarefa(coluna).tom} ponto>
            {statusDaTarefa(coluna).rotulo}
          </Etiqueta>
        ) : (
          <Select value={coluna} onValueChange={(v) => onMover(v as ColunaDoQuadro)}>
            <SelectTrigger
              aria-label="Status da tarefa"
              className="h-7 w-auto shrink-0 gap-1.5 rounded-full border-border bg-background px-2.5 text-xs font-medium focus:ring-offset-0"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {COLUNAS_DO_CLIENTE.map((c) => (
                <SelectItem key={c.id} value={c.id} className="text-xs">
                  <span className="inline-flex items-center gap-2">
                    <Ponto tom={c.tom} />
                    {c.rotulo}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      </div>

      {podeProvar || rejeicoes.length > 0 ? (
        <div className="mt-2 space-y-1">
          {podeProvar ? (
            <ProveTaskButton engagementId={engagementId} row={row} rejections={rejeicoes} />
          ) : null}
          {rejeicoes.length > 0 ? (
            <RejectionHistoryDialog row={row} rejections={rejeicoes} />
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

const REGRAS: Array<{ icone: typeof Target; titulo: string; texto: string }> = [
  {
    icone: Target,
    titulo: "Cada tarefa tem um porquê",
    texto: "Toda tarefa está ligada a um resultado-chave do ciclo, medido por um indicador.",
  },
  {
    icone: MousePointerClick,
    titulo: "Você atualiza o andamento",
    texto: "Mova o cartão quando a tarefa começar e quando terminar — o Mapa do CORE se atualiza sozinho.",
  },
  {
    icone: MessagesSquare,
    titulo: "O time BRL acompanha",
    texto: "A cada quinze dias revisamos o plano juntos, e as decisões ficam registradas nas atas.",
  },
];

function ComoFunciona() {
  return (
    <Cartao as="section" aria-label="Como o plano funciona" className="p-6">
      <div className="flex items-center gap-3">
        <IconeEmCaixa icone={ListChecks} tamanho="sm" />
        <h2 className="text-[15px] font-semibold">Como o plano funciona</h2>
      </div>
      <ul className="mt-5 grid gap-5 md:grid-cols-3">
        {REGRAS.map(({ icone: Icone, titulo, texto }) => (
          <li key={titulo} className="flex gap-3">
            <Icone className="mt-0.5 h-4 w-4 shrink-0 text-core-brand-ink" aria-hidden />
            <div>
              <p className="text-sm font-medium">{titulo}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">{texto}</p>
            </div>
          </li>
        ))}
      </ul>
    </Cartao>
  );
}
