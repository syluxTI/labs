import { useEffect, useMemo, useRef } from "react";
import { Link, Navigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import {
  CalendarClock,
  Check,
  ClipboardList,
  FileText,
  Flame,
  Lock,
  MessageSquare,
  PenLine,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useAuthContext } from "@/contexts/AuthContext";
import { CartaoProximoPasso } from "@/components/academia/CartaoProximoPasso";
import { ACADEMIA_KEY } from "@/hooks/academia/academiaDb";
import {
  ETAPA_ROTA,
  useMinhaJornada,
  useMinhaMatricula,
} from "@/hooks/academia/useAcademiaJornada";
import {
  buildAcademiaLockStatus,
  modulosDe,
  useAcademiaCompletedAulas,
  useAcademiaDisciplinas,
  useAcademiaVideoProgress,
  useMapaLiberacao,
} from "@/hooks/academia/useAcademiaTrilha";
import { useAvaliacoes, useMinhasTentativas } from "@/hooks/academia/useAcademiaAvaliacoes";
import { useMinhaDevolutiva } from "@/hooks/academia/useAcademiaReunioes";
import { useNaoLidasDoAluno } from "@/hooks/academia/useAcademiaMensagens";
import {
  useDiasDaSemana,
  useSequenciaDoAluno,
  type Sequencia,
} from "@/hooks/academia/useAcademiaSequencia";
import { INICIAIS_DOS_DIAS, semanaDe } from "@/lib/academia/sequencia";
import { separarAvaliacoes } from "@/lib/academia/separar-avaliacoes";
import { plural } from "@/lib/academia/plural";
import {
  pendencias as calcularPendencias,
  proximoPasso,
  resumirDisciplinas,
  type Pendencia,
  type ResumoDaDisciplina,
} from "@/lib/academia/inicio-do-aluno";
import { cn } from "@/lib/utils";

/**
 * A tela de Início — a primeira coisa que o aluno vê.
 *
 * Antes, `/academia` caía direto na Trilha. Para quem ainda não tinha terminado
 * as boas-vindas isso significava aterrissar numa tela de CADEADO que mandava
 * clicar de volta; para quem já estava na trilha, numa parede de disciplinas
 * sem dizer de onde continuar. O comentário do `GuiaDeProgresso` registra o
 * preço disso na produção: sete matrículas ativas e zero aulas concluídas.
 *
 * O desenho vem da tela inicial da EBAC — saudação, um cartão dominante com um
 * botão só, e a grade de cursos embaixo — adaptado para uma jornada em etapas
 * em vez de um catálogo de cursos avulsos.
 *
 * AS DECISÕES QUE NÃO SÃO ÓBVIAS:
 *
 * 1. O GATE MORA AQUI, e não no `AcademiaLayout`. Um redirect no layout
 *    prenderia o aluno na tela de boas-vindas: a sidebar deixa "Fale com a
 *    equipe" destravado de propósito, porque quem travou logo no começo é
 *    justamente quem precisa do suporte. Um gate global apagaria isso.
 *
 * 2. `useEnsureMatricula` PRECISA ser chamado aqui. A RPC que cria a matrícula
 *    vivia num único lugar — a Trilha — e funcionava porque todo aluno passava
 *    por lá primeiro. Passando a ser esta a tela de entrada, sem esta chamada o
 *    aluno novo ficaria SEM matrícula: sem matrícula não há etapa, sem etapa o
 *    gate não decide nada e a tela inteira fica vazia.
 */

const SUAVE = [0.16, 1, 0.3, 1] as [number, number, number, number];

export default function AcademiaInicio() {
  const { profile, isStaff } = useAuthContext();
  const semMovimento = useReducedMotion();
  const qc = useQueryClient();

  const { data: matricula, isLoading: matriculaLoading } = useMinhaMatricula();
  const { data: jornada } = useMinhaJornada();
  const trilhaAberta = !!jornada?.abas?.includes("trilha");

  // A criação da matrícula e o refetch subiram para o `AcademiaLayout`: com
  // as abas travadas, esta tela passou a ser uma das FECHADAS no primeiro
  // dia, e ela era quem criava a matrícula. O aluno novo cairia num cadeado
  // e ficaria sem matrícula — logo, sem etapa e sem saída.

  const { data: disciplinas } = useAcademiaDisciplinas();
  const { data: mapa } = useMapaLiberacao();
  const { data: completedIds } = useAcademiaCompletedAulas();
  const { data: progressoPorAula } = useAcademiaVideoProgress();
  const { data: avaliacoes } = useAvaliacoes();
  const { data: tentativas } = useMinhasTentativas();
  const { data: devolutiva } = useMinhaDevolutiva();
  const { data: naoLidas } = useNaoLidasDoAluno();
  // Quem registra o acesso é o layout; aqui só se lê o resultado.
  const { data: sequencia } = useSequenciaDoAluno();

  const modulos = useMemo(() => modulosDe(disciplinas), [disciplinas]);
  const lock = useMemo(
    () => buildAcademiaLockStatus(modulos, completedIds, mapa),
    [modulos, completedIds, mapa],
  );

  // Memoizado porque `?? new Set()` devolveria um Set NOVO a cada render
  // enquanto a query não responde, e isso reexecutaria os memos abaixo sem
  // nenhum dado ter mudado.
  const concluidas = useMemo(() => completedIds ?? new Set<string>(), [completedIds]);
  const total = lock.flatAulas.length;
  const feitas = lock.flatAulas.filter((a) => concluidas.has(a.id)).length;

  const passo = proximoPasso({
    // A etapa EFETIVA, e não a guardada: a guardada para em `devolutiva` e o
    // cartão mandaria esperar uma devolutiva que já aconteceu.
    etapa: jornada?.etapa_efetiva ?? matricula?.etapa ?? "boas_vindas",
    disciplinas,
    proximaAula: lock.proximaAula,
    concluidas,
    totalAulas: total,
    percentAssistido: lock.proximaAula
      ? progressoPorAula?.get(lock.proximaAula.id) ?? 0
      : 0,
    devolutivaMarcada: !!devolutiva,
    devolutivaJaAconteceu: !!jornada?.devolutiva_ok,
  });

  const resumos = useMemo(
    () =>
      resumirDisciplinas(disciplinas, concluidas, {
        disciplinaLiberada: lock.disciplinaLiberada,
        aulaLiberada: lock.isUnlocked,
      }),
    [disciplinas, concluidas, lock],
  );

  const separadas = separarAvaliacoes(avaliacoes);
  const lista = calcularPendencias({
    passo,
    // A etapa EFETIVA, e não a guardada: a guardada para em `devolutiva` e o
    // cartão mandaria esperar uma devolutiva que já aconteceu.
    etapa: jornada?.etapa_efetiva ?? matricula?.etapa ?? "boas_vindas",
    disciplinas,
    concluidas,
    devolutivaMarcada: !!devolutiva,
    // Zero quando o suporte ainda está travado: a pendência de mensagens tem
    // link para /academia/suporte, e apontar o aluno para um cadeado é pior do
    // que não avisar. (O staff pode iniciar conversa com aluno em qualquer
    // etapa, então o caso acontece de verdade.)
    naoLidas: jornada && !jornada.abas?.includes("suporte") ? 0 : (naoLidas ?? 0),
    moduloLiberado: lock.moduloLiberado,
    moduloVencido: lock.moduloVencido,
    provaDoModulo: separadas.provaDoModulo,
    atividadesDoModulo: separadas.atividadesDoModulo,
    aprovadoEm: (id) => (tentativas ?? []).some((t) => t.avaliacao_id === id && t.passed === true),
    entregue: (id) =>
      (tentativas ?? []).some(
        (t) => t.avaliacao_id === id && (t.status === "submetida" || t.status === "corrigida"),
      ),
  });

  // Staff não tem matrícula (`useMinhaMatricula` é desligado para eles), então
  // esta tela não teria o que mostrar. Vão para onde `SelectProduct` já os
  // manda.
  if (isStaff) return <Navigate to="/academia/admin/conteudo" replace />;

  // O redirect só pode ser decidido DEPOIS de a matrícula carregar. Decidir com
  // ela ainda `undefined` faz o Início piscar antes do salto. Quem cria a
  // matrícula agora é o layout, então aqui basta esperar a leitura.
  if (matriculaLoading) {
    return <Esqueleto />;
  }

  if (!matricula) return <SemMatricula />;

  if (matricula.etapa === "boas_vindas") {
    return <Navigate to={ETAPA_ROTA.boas_vindas} replace />;
  }

  const entrada = (indice: number) => ({
    initial: semMovimento ? (false as const) : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: semMovimento
      ? { duration: 0 }
      : { duration: 0.35, delay: 0.1 + indice * 0.1, ease: SUAVE },
  });

  const primeiroNome = (profile?.full_name || "").split(" ")[0];

  return (
    <div className="mx-auto max-w-6xl space-y-10 p-4 md:p-6">
      <motion.header {...entrada(0)} className="border-b border-border pb-4">
        <h1 className="text-3xl font-semibold tracking-tight">
          Olá{primeiroNome ? `, ${primeiroNome}` : ""}!
        </h1>
      </motion.header>

      <motion.section {...entrada(1)} className="space-y-3">
        <h2 className="text-lg font-semibold">Continue de onde parou</h2>
        <CartaoProximoPasso passo={passo} concluidas={feitas} total={total} />
        {/* Logo abaixo do cartão dominante e na mesma largura: a sequência é
            leitura do mesmo assunto — "como vai a minha constância" — e não
            merece disputar a linha da saudação.
            Sem sequência não há cartão: estando nesta tela o aluno acabou de
            ser registrado, então o número é sempre 1 ou mais. Um "0 dias" só
            apareceria se a chamada tivesse falhado, e anunciar zero seria pior
            do que não mostrar nada. */}
        {sequencia && <CartaoSequencia sequencia={sequencia} />}
      </motion.section>

      {/* Só depois de a trilha abrir. Cada cartão daqui linka para
          `/academia/trilha/:aula`, e mostrar a grade inteira a quem ainda está
          esperando o relatório seria oferecer o conteúdo e recusar no clique.
          Quem ainda não chegou lá é guiado pelo cartão de próximo passo, logo
          acima, que diz exatamente o que falta. */}
      {trilhaAberta && resumos.length > 0 && (
        <motion.section {...entrada(2)} className="space-y-3">
          <h2 className="text-lg font-semibold">Minhas disciplinas</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {resumos.map((d) => (
              <CartaoDisciplina key={d.id} disciplina={d} semMovimento={!!semMovimento} />
            ))}
          </div>
        </motion.section>
      )}

      {/* Sem pendência a faixa NÃO aparece. Uma lista vazia com "tudo em dia"
          é ruído: ocupa a mesma altura para não dizer nada. */}
      {lista.length > 0 && (
        <motion.section {...entrada(3)} className="space-y-3">
          <h2 className="text-lg font-semibold">Suas pendências</h2>
          <ul className="space-y-2">
            {lista.map((p) => (
              <LinhaDePendencia key={chaveDaPendencia(p)} pendencia={p} />
            ))}
          </ul>
        </motion.section>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

function CartaoSequencia({ sequencia }: { sequencia: Sequencia }) {
  const dias = sequencia.streak_atual;
  const { data: marcados } = useDiasDaSemana(sequencia.dia);
  const semana = semanaDe(sequencia.dia);

  // Perdeu a sequência: o recorde é maior do que o que ele tem agora. Cobre
  // tanto quem quebrou ontem quanto quem quebrou há meses — nos dois casos o
  // que importa dizer é que a marca continua sendo dele.
  const perdeu = sequencia.streak_recorde > dias;

  return (
    <div className="academia-vidro academia-vidro-verde overflow-hidden rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
        <div className="flex items-center gap-3">
          <Flame className="h-8 w-8 shrink-0 text-brl-primary" aria-hidden />
          <div className="leading-tight">
            <p className="text-3xl font-semibold">
              {dias}{" "}
              <span className="text-base font-medium text-foreground/75">
                {dias === 1 ? "dia seguido" : "dias seguidos"}
              </span>
            </p>
            {perdeu && (
              <p className="mt-0.5 text-sm text-foreground/75">
                Sua melhor sequência foi de {sequencia.streak_recorde}{" "}
                {sequencia.streak_recorde === 1 ? "dia" : "dias"}
              </p>
            )}
          </div>
        </div>

        <FitaDaSemana semana={semana} marcados={marcados} hoje={sequencia.dia} />
      </div>
    </div>
  );
}

/**
 * A fita de marcações da semana, no dialeto do Duolingo.
 *
 * Mostra a SEMANA CORRENTE (domingo a sábado) e não os últimos sete dias: é o
 * que o calendário do aluno diz, e é o que torna "faltou terça" uma informação
 * legível em vez de uma posição relativa que muda de sentido a cada dia.
 *
 * Os dias seguidos ganham um trilho por trás, ligando um disco ao outro — é o
 * trilho que faz a fita ler como SEQUÊNCIA, e não como sete caixinhas soltas.
 */
function FitaDaSemana({
  semana,
  marcados,
  hoje,
}: {
  semana: string[];
  marcados: Set<string> | undefined;
  hoje: string;
}) {
  const feito = (dia: string) => marcados?.has(dia) ?? false;

  return (
    <ul className="flex items-end gap-1.5 sm:gap-2" aria-label="Dias em que você entrou esta semana">
      {semana.map((dia, i) => {
        const marcado = feito(dia);
        const eHoje = dia === hoje;
        // Futuro é diferente de falta: o aluno não "perdeu" a sexta-feira numa
        // quarta. Sem esta distinção a fita acusaria quatro faltas todo domingo.
        const futuro = dia > hoje;
        const ligaAntes = i > 0 && marcado && feito(semana[i - 1]);
        const ligaDepois = i < 6 && marcado && feito(semana[i + 1]);

        return (
          <li key={dia} className="relative flex flex-col items-center gap-1">
            <span
              className={cn(
                "text-[11px] font-medium",
                futuro ? "text-foreground/40" : "text-foreground/75",
              )}
            >
              {INICIAIS_DOS_DIAS[i]}
            </span>
            <span className="relative flex h-8 w-8 items-center justify-center">
              {/* O trilho entre dias seguidos. Fica atrás dos discos e só
                  aparece do lado que tem vizinho marcado. */}
              {ligaAntes && (
                <span
                  aria-hidden
                  className="absolute right-1/2 top-1/2 h-1.5 w-[calc(100%+0.5rem)] -translate-y-1/2 bg-brl-primary/25 sm:w-[calc(100%+0.625rem)]"
                />
              )}
              {ligaDepois && (
                <span
                  aria-hidden
                  className="absolute left-1/2 top-1/2 h-1.5 w-[calc(100%+0.5rem)] -translate-y-1/2 bg-brl-primary/25 sm:w-[calc(100%+0.625rem)]"
                />
              )}
              <span
                className={cn(
                  "relative flex h-8 w-8 items-center justify-center rounded-full border",
                  marcado
                    ? "border-brl-primary bg-brl-primary text-white"
                    : futuro
                      ? "border-dashed border-border bg-transparent"
                      : "border-border bg-muted/60",
                  // O contorno do dia de hoje é o que orienta a leitura da fita.
                  eHoje && "ring-2 ring-brl-primary/40 ring-offset-1 ring-offset-transparent",
                )}
                title={new Date(`${dia}T12:00:00Z`).toLocaleDateString("pt-BR")}
              >
                {marcado && <Check className="h-4 w-4" aria-hidden />}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/* -------------------------------------------------------------------------- */

function CartaoDisciplina({
  disciplina,
  semMovimento,
}: {
  disciplina: ResumoDaDisciplina;
  semMovimento: boolean;
}) {
  const bloqueada = disciplina.estado === "bloqueada";
  const rota = disciplina.aulaParaAbrir
    ? `/academia/trilha/${disciplina.aulaParaAbrir}`
    : "/academia/trilha";

  const miolo = (
    <>
      <div className="flex items-start justify-between gap-2">
        <h3 className="min-w-0 text-lg font-semibold">{disciplina.titulo}</h3>
        {bloqueada ? (
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        ) : (
          disciplina.estado === "concluida" && (
            <span className="shrink-0 rounded-full bg-brl-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brl-primary">
              Concluída
            </span>
          )
        )}
      </div>

      {/* `foreground/75` e não `muted-foreground`: sobre o vidro translúcido,
          com a varredura do fundo por trás, o muted reprova em contraste. */}
      <p className="mt-1.5 text-base text-foreground/75">
        {bloqueada
          ? "Conclua a disciplina anterior para liberar"
          : `${disciplina.feitas} de ${plural(disciplina.total, "aula", "aulas")}`}
      </p>

      {!bloqueada && disciplina.total > 0 && (
        <div className="mt-3">
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <motion.div
              className="h-full rounded-full bg-brl-primary"
              initial={semMovimento ? false : { width: 0 }}
              animate={{ width: `${disciplina.percentual}%` }}
              transition={semMovimento ? { duration: 0 } : { duration: 0.7, ease: SUAVE }}
              role="progressbar"
              aria-valuenow={disciplina.percentual}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${disciplina.titulo}: ${disciplina.percentual}% concluído`}
            />
          </div>
        </div>
      )}
    </>
  );

  const classe =
    "academia-vidro academia-vidro-verde block overflow-hidden rounded-xl p-6";

  // Bloqueada não é link — cadeado que abre e o servidor recusa depois é pior
  // do que cadeado. É o mesmo idioma do item travado da sidebar.
  return bloqueada ? (
    <div className={cn(classe, "opacity-80")}>{miolo}</div>
  ) : (
    <Link to={rota} className={cn(classe, "transition-shadow hover:shadow-md")}>
      {miolo}
    </Link>
  );
}

/* -------------------------------------------------------------------------- */

function chaveDaPendencia(p: Pendencia): string {
  return p.tipo === "prova_modulo" || p.tipo === "atividade_modulo"
    ? `${p.tipo}:${p.avaliacaoId}`
    : p.tipo;
}

interface Aparencia {
  icone: typeof FileText;
  texto: string;
  apoio: string;
  rota: string;
}

function aparenciaDaPendencia(p: Pendencia): Aparencia {
  switch (p.tipo) {
    case "diagnostico":
      return {
        icone: ClipboardList,
        texto: "Responda seu diagnóstico",
        apoio: "É ele que monta a sua trilha",
        rota: "/academia/diagnostico",
      };
    case "devolutiva_sem_data":
      return {
        icone: CalendarClock,
        texto: "Marque sua devolutiva",
        apoio: "Escolha um horário com o consultor",
        rota: "/academia/reunioes",
      };
    case "prova_modulo":
      return {
        icone: FileText,
        texto: `Prova de ${p.moduloTitulo}`,
        apoio: "Você concluiu as aulas — falta a prova",
        // A trilha abre prova e atividade por estado local, então o link leva o
        // id na URL e ela abre o player sozinha. Sem isso a pendência só jogaria
        // o aluno na trilha para procurar o módulo na mão.
        rota: `/academia/trilha?prova=${p.avaliacaoId}`,
      };
    case "atividade_modulo":
      return {
        icone: PenLine,
        texto: p.titulo,
        apoio: `Atividade de ${p.moduloTitulo}`,
        rota: `/academia/trilha?atividade=${p.avaliacaoId}`,
      };
    case "mensagens":
      return {
        icone: MessageSquare,
        texto: plural(p.quantidade, "mensagem não lida", "mensagens não lidas"),
        apoio: "A equipe respondeu você",
        rota: "/academia/suporte",
      };
  }
}

function LinhaDePendencia({ pendencia }: { pendencia: Pendencia }) {
  const a = aparenciaDaPendencia(pendencia);
  const Icone = a.icone;
  return (
    <li>
      <Link
        to={a.rota}
        className="academia-vidro flex items-center gap-4 rounded-xl p-5 transition-shadow hover:shadow-md"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brl-primary/10">
          <Icone className="h-5 w-5 text-brl-primary" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-medium">{a.texto}</span>
          <span className="block truncate text-sm text-foreground/75">{a.apoio}</span>
        </span>
      </Link>
    </li>
  );
}

/* -------------------------------------------------------------------------- */

function Esqueleto() {
  return (
    <div className="mx-auto max-w-6xl space-y-10 p-4 md:p-6">
      <Skeleton className="h-9 w-48" />
      <Skeleton className="h-72 w-full rounded-xl" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
        <Skeleton className="h-36 rounded-xl" />
      </div>
    </div>
  );
}

function SemMatricula() {
  return (
    <div className="mx-auto max-w-3xl p-4 md:p-6">
      <div className="academia-vidro academia-vidro-verde rounded-xl p-6 text-center">
        <h1 className="text-xl font-semibold">Sua matrícula ainda não está ativa</h1>
        <p className="mt-2 text-sm text-foreground/75">
          Fale com a equipe para liberarmos seu acesso à Academia.
        </p>
        <Link
          to="/academia/suporte"
          className="mt-4 inline-flex items-center text-sm font-medium text-brl-primary underline-offset-4 hover:underline"
        >
          Falar com a equipe
        </Link>
      </div>
    </div>
  );
}
