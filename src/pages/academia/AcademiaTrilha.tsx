import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Award,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  GraduationCap,
  PencilLine,
  ListTree,
  Lock,
  PanelRightClose,
  PanelRightOpen,
  Play,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CourseSidebarContent } from "@/components/trilhas/CourseSidebarContent";
import { TrilhaDeAulas } from "@/components/academia/TrilhaDeAulas";
import { FaixaJornada } from "@/components/academia/FaixaJornada";
import { GuiaDeProgresso } from "@/components/academia/GuiaDeProgresso";
import { OndaXmb } from "@/components/academia/OndaXmb";
import { AtividadePlayer } from "@/components/academia/AtividadePlayer";
import { separarAvaliacoes, type ContagemDaAula } from "@/lib/academia/separar-avaliacoes";
import { provasDaAula } from "@/lib/academia/provas-da-aula";
import { notaDeCorte } from "@/lib/academia/nota-de-corte";
import { localizarAula, paineisIniciais } from "@/lib/academia/painel-inicial";
import { MaterialsList } from "@/components/trilhas/MaterialsList";
import { ACADEMIA_MATERIALS_BUCKET } from "@/lib/storage-course-materials";
import { academiaRpc } from "@/hooks/academia/academiaDb";
import { AcademiaAulaPane } from "@/components/academia/AcademiaAulaPane";
import { useTransicaoAcademia } from "@/components/academia/TransicaoAcademia";
import { usePalcoAcademia } from "@/components/academia/PalcoAcademia";
import { emTeatro } from "@/lib/academia/palco";
import { AvaliacaoPlayer } from "@/components/academia/AvaliacaoPlayer";
import {
  useAvaliacoes,
  useMinhasTentativas,
  type Avaliacao,
} from "@/hooks/academia/useAcademiaAvaliacoes";
import {
  etapaAlcancada,
  useMinhaMatricula,
} from "@/hooks/academia/useAcademiaJornada";
import { useAuthContext } from "@/contexts/AuthContext";
import {
  buildAcademiaLockStatus,
  type AcademiaLockStatus,
  useAcademiaCompletedAulas,
  useAcademiaDisciplinas,
  useMapaLiberacao,
  modulosDe,
  useAcademiaVideoProgress,
  useEnsureMatricula,
} from "@/hooks/academia/useAcademiaTrilha";

/**
 * Trilha do aluno.
 *
 * O estado vive na URL (`/academia/trilha/:aulaId`), não em useState como em
 * `/vanguard/trilhas` — lá um F5 no meio da aula joga o aluno de volta para a
 * lista de programas, e não há link direto para uma aula.
 */
/** Preferência de tela: o índice do curso fica aberto ou fechado. */
export default function AcademiaTrilha() {
  const { aulaId } = useParams<{ aulaId: string }>();
  const navigate = useNavigate();
  const { atravessar } = useTransicaoAcademia();
  const [sheetOpen, setSheetOpen] = useState(false);
  const semMovimento = useReducedMotion();

  // O índice saiu do `useState` local para o palco (`PalcoAcademia`), que é
  // quem também sabe da navegação do produto. Não é centralização por gosto: o
  // botão de foco, que fica no vídeo, precisa recolher AS DUAS laterais, e o
  // teatro só existe quando as duas estão recolhidas. Com um estado em cada
  // arquivo, nenhum dos dois lados conseguiria responder isso.
  //
  // A persistência continua em `localStorage`, na mesma chave de antes — é
  // preferência de tela, não dado do aluno, e assim vale antes de qualquer
  // requisição responder.
  const palco = usePalcoAcademia();
  const { indiceAberto, definirIndice } = palco;
  const setIndiceAberto = (valor: boolean | ((p: boolean) => boolean)) =>
    definirIndice(typeof valor === "function" ? valor(indiceAberto) : valor);

  // Cria a matrícula no primeiro acesso — é a âncora de todo o progresso.
  useEnsureMatricula();
  const { isStaff } = useAuthContext();
  const { data: matricula, isLoading: matriculaLoading } = useMinhaMatricula();

  const { data: disciplinas, isLoading } = useAcademiaDisciplinas();
  const { data: mapa } = useMapaLiberacao();
  const modulos = useMemo(() => modulosDe(disciplinas), [disciplinas]);
  const { data: completedIds } = useAcademiaCompletedAulas();
  const { data: progressoPorAula } = useAcademiaVideoProgress();
  const { data: avaliacoes } = useAvaliacoes();
  const { data: tentativas } = useMinhasTentativas();
  const [provaAberta, setProvaAberta] = useState<Avaliacao | null>(null);
  const [atividadeAberta, setAtividadeAberta] = useState<Avaliacao | null>(null);
  const lock = useMemo(
    () => buildAcademiaLockStatus(modulos, completedIds, mapa),
    [modulos, completedIds, mapa],
  );

  const [searchParams, setSearchParams] = useSearchParams();

  // Abrir prova/atividade por URL (`?prova=<id>` / `?atividade=<id>`).
  //
  // Prova e atividade abrem por estado local, o que basta para quem já está na
  // trilha e clica no módulo. Não bastava para as PENDÊNCIAS da tela de Início:
  // sem um endereço, "Prova de Fluxo de caixa" só conseguiria despejar o aluno
  // na trilha e mandar procurar o módulo na mão.
  //
  // DUAS GUARDAS, e as duas importam:
  //
  // 1. O MÓDULO TEM QUE ESTAR LIBERADO. `AvaliacaoPlayer` inicia a tentativa AO
  //    MONTAR — abrir o player já é começar a prova. Sem esta checagem, uma URL
  //    digitada à mão ou guardada nos favoritos abriria a prova de um módulo
  //    ainda trancado. O servidor recusaria depois, mas o certo é não abrir.
  // 2. O PARÂMETRO É CONSUMIDO UMA VEZ e apagado da URL. Deixá-lo ali faria o
  //    player reabrir a cada refresh, e o aluno que fechasse a prova a veria
  //    voltar — começando outra tentativa.
  useEffect(() => {
    const idProva = searchParams.get("prova");
    const idAtividade = searchParams.get("atividade");
    if (!idProva && !idAtividade) return;
    // Espera as avaliações e o mapa de liberação chegarem: sem eles não há como
    // saber o que abrir nem se pode, e o parâmetro seria descartado à toa.
    if (!avaliacoes || !mapa) return;

    const alvo = avaliacoes.find((a) => a.id === (idProva ?? idAtividade));
    const liberada =
      !!alvo && alvo.is_published && (!alvo.modulo_id || lock.moduloLiberado(alvo.modulo_id));

    if (alvo && liberada) {
      if (idProva) setProvaAberta(alvo);
      else setAtividadeAberta(alvo);
    }

    const limpo = new URLSearchParams(searchParams);
    limpo.delete("prova");
    limpo.delete("atividade");
    setSearchParams(limpo, { replace: true });
  }, [searchParams, setSearchParams, avaliacoes, mapa, lock]);

  // A RPC marca as linhas assim quando quem olha é da equipe: sem matrícula,
  // tudo aparece liberado. Sem dizer isso na tela, quem monta o conteúdo
  // acharia que está vendo a experiência do aluno.
  const visaoDaEquipe = (mapa ?? []).some((l) => l.motivo === "Visualização da equipe");

  const completed = completedIds ?? new Set<string>();
  const aulaAtual = aulaId ? lock.flatAulas.find((a) => a.id === aulaId) ?? null : null;
  const moduloAtual = aulaAtual ? modulos.find((m) => m.id === aulaAtual.module_id) ?? null : null;
  const materiaisDoModulo =
    moduloAtual && moduloAtual.aulas[0]?.id === aulaAtual?.id ? moduloAtual.materiais : [];

  const totalAulas = lock.flatAulas.length;
  const concluidas = lock.flatAulas.filter((a) => completed.has(a.id)).length;
  const percentual = totalAulas > 0 ? Math.round((concluidas / totalAulas) * 100) : 0;

  const aprovadoEm = (avaliacaoId: string) =>
    (tentativas ?? []).some((t) => t.avaliacao_id === avaliacaoId && t.passed === true);

  // `separarAvaliacoes` existe por causa de um bug: o filtro anterior era
  // "não é de aula ⇒ é prova", e com a chegada das Atividades isso passou a
  // exibir atividade de módulo como prova — travada até o fim das aulas e
  // corrigindo só no envio. Ver o teste em lib/academia/__tests__.
  const separadas = separarAvaliacoes(avaliacoes);
  const provaDaTrilha = separadas.provaDaTrilha;

  // As provas que a AULA ABERTA fecha. Calculadas aqui porque é esta tela que
  // tem a árvore inteira — o painel da aula não enxerga os irmãos dela, e
  // "sou a última do módulo?" não se responde de dentro de uma aula só.
  const provasDoFim = aulaAtual
    ? provasDaAula({
        aulaId: aulaAtual.id,
        disciplinas,
        separadas,
        concluidas: completed,
        moduloVencido: lock.moduloVencido,
      })
    : [];
  // A prova final da trilha só abre depois de todas as aulas concluídas — é o
  // fecho da jornada, não um atalho.
  const trilhaCompleta = totalAulas > 0 && concluidas === totalAulas;

  const abrirAula = (id: string) => {
    if (!lock.isUnlocked(id)) {
      toast.error("Aula bloqueada", {
        description: "Conclua as aulas anteriores para liberar esta.",
      });
      return;
    }
    setSheetOpen(false);
    // A recusa acima fica FORA da travessia: cobrir a tela por 1,2s para no
    // fim dizer "aula bloqueada" seria uma cerimônia que termina em não.
    atravessar(() => navigate(`/academia/trilha/${id}`));
  };

  if (isLoading || matriculaLoading) {
    return (
      <div className="space-y-4 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // O gate desta tela saiu daqui e virou `<ExigeAba aba="trilha">`, na rota.
  //
  // Não foi arrumação: ele decidia por `etapaAlcancada(etapa, "trilha")`,
  // enquanto a sidebar passou a decidir pela lista de abas do servidor. Os dois
  // discordariam para o aluno cujo relatório foi aprovado mas cuja etapa
  // guardada parou em `devolutiva` — cadeado aberto na barra, tela recusando.
  // Um portão só, e ele mora na rota.
  //
  // A copy antiga também estava errada para o estado novo: dizia "assista aos
  // vídeos de boas-vindas" a quem já tinha feito tudo e só esperava o relatório.

  if (!modulos || modulos.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <GraduationCap className="h-10 w-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">A trilha ainda está sendo montada</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Assim que os módulos forem publicados, eles aparecem aqui. Você receberá um aviso.
        </p>
      </div>
    );
  }

  const sidebar = (
    <CourseSidebarContent
      programName="Academia Empresarial do Gestor"
      modulos={modulos}
      selectedAulaId={aulaAtual?.id ?? null}
      onSelectAula={(aula) => abrirAula(aula.id)}
      completedAulaIds={completed}
      isUnlocked={lock.isUnlocked}
    />
  );

  return (
    <div className="flex h-full min-h-0">
      {/* O conteúdo vem antes da coluna de módulos no DOM, que é o que a põe à
          direita — e também a ordem certa de leitura e de tabulação: quem chega
          na página encontra a aula primeiro, não o índice. */}
      <div className="min-w-0 flex-1 overflow-y-auto p-4 md:p-6">
        {/* Sem teto de largura: a trilha ocupa o espaço entre a sidebar do
            produto e o índice do curso. O cap que existia aqui mudou para
            dentro do AcademiaAulaPane — quem precisa de linha curta é a tela da
            aula (texto corrido e player de vídeo), não a lista de módulos. */}
        <div className="w-full">
          {/* Botão à direita: é de onde a gaveta entra.

              Dois controles, um por largura de tela, e não um só com
              comportamento condicional: abaixo de xl o índice é um Sheet por
              cima da página; de xl para cima ele é uma coluna encaixada que
              empurra o conteúdo. São interações diferentes, com rótulo e ícone
              diferentes — juntá-las num botão só esconderia isso. */}
          <div className="mb-4 flex justify-end gap-2">
            <Button
              variant="outline"
              size="sm"
              className="hidden gap-2 xl:inline-flex"
              onClick={() => setIndiceAberto((v) => !v)}
              aria-expanded={indiceAberto}
            >
              {indiceAberto ? (
                <PanelRightClose className="h-4 w-4" />
              ) : (
                <PanelRightOpen className="h-4 w-4" />
              )}
              {indiceAberto ? "Esconder o conteúdo" : "Conteúdo do curso"}
            </Button>
            <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="sm" className="gap-2 xl:hidden">
                  <ListTree className="h-4 w-4" />
                  Conteúdo do curso
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-80 p-0">
                {/* Título e descrição existem para o leitor de tela: sem a
                    descrição o Radix avisa no console, e quem navega por áudio
                    abre a gaveta sem saber o que tem nela. */}
                <SheetTitle className="sr-only">Conteúdo do curso</SheetTitle>
                <SheetDescription className="sr-only">
                  Disciplinas, módulos e aulas da trilha, para ir direto a uma delas.
                </SheetDescription>
                {sidebar}
              </SheetContent>
            </Sheet>
          </div>

          {aulaAtual ? (
            <AcademiaAulaPane
              aula={aulaAtual}
              lock={lock}
              completedAulaIds={completed}
              percentWatched={progressoPorAula?.get(aulaAtual.id) ?? 0}
              provasDoFim={provasDoFim}
              materiaisDoModulo={materiaisDoModulo}
              onAbrirProva={setProvaAberta}
              onNavigateAula={abrirAula}
              onVoltar={() => atravessar(() => navigate("/academia/trilha"))}
              // O teatro é decidido AQUI e não lá dentro porque só esta tela
              // sabe que existe um vídeo aberto — `emTeatro` exige as duas
              // coisas, e o painel da aula não enxerga as laterais.
              teatro={emTeatro(palco, true)}
              emFoco={palco.foco}
              onAlternarFoco={palco.alternarFoco}
            />
          ) : (
            <TrilhaOverview
              visaoDaEquipe={visaoDaEquipe}
              disciplinas={disciplinas}
              completed={completed}
              isUnlocked={lock.isUnlocked}
              proximaAulaId={lock.proximaAula?.id ?? null}
              percentual={percentual}
              concluidas={concluidas}
              totalAulas={totalAulas}
              onAbrirAula={abrirAula}
              provaDoModulo={separadas.provaDoModulo}
              atividadesDoModulo={separadas.atividadesDoModulo}
              aprovadoEm={aprovadoEm}
              onAbrirProva={setProvaAberta}
              onAbrirAtividade={setAtividadeAberta}
              provaDaDisciplina={separadas.provaDaDisciplina}
              contarPorAula={separadas.contarPorAula}
              provaDaTrilha={provaDaTrilha}
              lock={lock}
              trilhaCompleta={trilhaCompleta}
            />
          )}
        </div>
      </div>

      {/* Abaixo de xl esta coluna vira o Sheet acima: com a sidebar do produto
          já ocupando 16rem, duas colunas fixas espremem o conteúdo.

          `overflow-y-auto` para o índice rolar DENTRO da própria coluna: um
          índice que some quando se desce a página não serve para nada. Depende
          do shell ter altura fixa — ver o comentário em AcademiaLayout. */}
      {/* Translúcido para a varredura do fundo atravessar: opaco, ele cortaria
          o ambiente numa faixa de 20rem na direita da tela.

          Anima a LARGURA, com o conteúdo preso em `w-80` por dentro: animar a
          largura do próprio conteúdo espremeria o índice quadro a quadro, com
          o texto reflowando durante o movimento inteiro. Assim a coluna abre
          como cortina e o que está dentro fica parado. */}
      <AnimatePresence initial={false}>
        {indiceAberto && (
          <motion.aside
            key="indice-do-curso"
            initial={semMovimento ? false : { width: 0, opacity: 0 }}
            animate={{ width: "20rem", opacity: 1 }}
            exit={{
              width: 0,
              opacity: 0,
              transition: { duration: semMovimento ? 0 : 0.22, ease: "easeIn" },
            }}
            transition={{ duration: semMovimento ? 0 : 0.28, ease: [0.16, 1, 0.3, 1] }}
            className="academia-vidro relative hidden shrink-0 overflow-hidden border-y-0 border-r-0 xl:block"
          >
            {/* Sobre a faixa verde do cabeçalho do índice, por isso branco. */}
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIndiceAberto(false)}
              aria-label="Esconder o conteúdo do curso"
              className="absolute right-2 top-2 z-10 h-8 w-8 text-white hover:bg-white/15 hover:text-white"
            >
              <PanelRightClose className="h-4 w-4" />
            </Button>
            <div className="flex h-full w-80 flex-col overflow-y-auto">{sidebar}</div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* A atividade do módulo abre em tela cheia, e não em diálogo: são dez
          questões com fórmula, campo e retorno passo a passo — dentro de um
          modal de 2rem de respiro isso vira rolagem dentro de rolagem. */}
      {atividadeAberta && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-background">
          <div className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-card px-4 py-3">
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5"
              onClick={() => setAtividadeAberta(null)}
            >
              <ArrowLeft className="h-4 w-4" />
              Voltar para a trilha
            </Button>
          </div>
          <AtividadePlayer
            avaliacao={atividadeAberta}
            onFechar={() => setAtividadeAberta(null)}
          />
        </div>
      )}

      <Dialog open={!!provaAberta} onOpenChange={(o) => !o && setProvaAberta(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{provaAberta?.title}</DialogTitle>
            <DialogDescription>
              {/* A nota de corte vem PRIMEIRO: é a informação que muda como o
                  aluno responde. O limite de tentativas ele descobre no fim;
                  a régua ele precisa saber antes da primeira questão. */}
              {provaAberta && notaDeCorte(provaAberta) != null &&
                `Aprovação a partir de ${notaDeCorte(provaAberta)}%. `}
              {provaAberta?.max_attempts != null
                ? `Você tem ${provaAberta.max_attempts} tentativa(s).`
                : "Tentativas ilimitadas — dá para refazer."}
              {provaAberta?.time_limit_seconds != null &&
                ` Tempo: ${Math.round(provaAberta.time_limit_seconds / 60)} min.`}
            </DialogDescription>
          </DialogHeader>
          {provaAberta && (
            <AvaliacaoPlayer avaliacao={provaAberta} onFechar={() => setProvaAberta(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** RF04: registro de acesso ao material. Silencioso de propósito — falhar
 *  o log não pode atrapalhar o download que já aconteceu. */
function registrarAcessoMaterial(materialId: string) {
  void academiaRpc("registrar_acesso_material", { p_material_id: materialId });
}

interface TrilhaOverviewProps {
  disciplinas: ReturnType<typeof useAcademiaDisciplinas>["data"];
  completed: Set<string>;
  isUnlocked: (aulaId: string) => boolean;
  proximaAulaId: string | null;
  percentual: number;
  concluidas: number;
  totalAulas: number;
  onAbrirAula: (id: string) => void;
  provaDoModulo: (moduloId: string) => Avaliacao | null;
  atividadesDoModulo: (moduloId: string) => Avaliacao[];
  aprovadoEm: (avaliacaoId: string) => boolean;
  onAbrirProva: (a: Avaliacao) => void;
  onAbrirAtividade: (a: Avaliacao) => void;
  provaDaDisciplina: (disciplinaId: string) => Avaliacao | null;
  /** Contagem de Perguntas e Atividades por aula, para os cartões da trilha. */
  contarPorAula: (aulaId: string) => ContagemDaAula;
  provaDaTrilha: Avaliacao | null;
  trilhaCompleta: boolean;
  /** Estado de cadeado vindo do servidor. */
  lock: AcademiaLockStatus;
  /** Quem olha é da equipe: tudo aberto, e a tela precisa dizer isso. */
  visaoDaEquipe: boolean;
}

/**
 * A prova da disciplina só abre quando todos os módulos dela estão vencidos.
 *
 * O servidor não precisa desse cálculo — ele já sabe se a disciplina está
 * vencida —, mas aqui a pergunta é outra: "pode CLICAR em fazer a prova?".
 * Se eu usasse `disciplinaVencida`, o botão só apareceria depois de a prova
 * estar aprovada, que é justamente o que ela destrava.
 */
function disciplinaFeitaSemProva(
  disciplina: { modulos: { id: string }[] },
  lock: AcademiaLockStatus,
): boolean {
  return (
    disciplina.modulos.length > 0 &&
    disciplina.modulos.every((m) => lock.moduloVencido(m.id))
  );
}

function TrilhaOverview({
  disciplinas,
  completed,
  isUnlocked,
  proximaAulaId,
  percentual,
  concluidas,
  totalAulas,
  onAbrirAula,
  provaDoModulo,
  atividadesDoModulo,
  aprovadoEm,
  onAbrirProva,
  onAbrirAtividade,
  provaDaDisciplina,
  contarPorAula,
  provaDaTrilha,
  trilhaCompleta,
  lock,
  visaoDaEquipe,
}: TrilhaOverviewProps) {
  // Quem pediu menos movimento no sistema recebe a tela pronta, sem entrada
  // escalonada. Um aluno abre a trilha muitas vezes: animação que encanta na
  // primeira visita irrita na vigésima.
  const semMovimento = useReducedMotion();
  const animar = !semMovimento;

  // Painéis abertos. Começa com a disciplina e o módulo da aula atual abertos e
  // o resto fechado: numa trilha de seis meses, tudo expandido é uma parede de
  // texto, e tudo fechado esconde justamente onde o aluno parou.
  const [disciplinasAbertas, setDisciplinasAbertas] = useState<Set<string>>(new Set());
  const [modulosAbertos, setModulosAbertos] = useState<Set<string>>(new Set());
  const abriuInicial = useRef(false);
  const rolou = useRef(false);

  const moduloDaProxima = useMemo(
    () => localizarAula(disciplinas, proximaAulaId),
    [disciplinas, proximaAulaId],
  );

  useEffect(() => {
    if (abriuInicial.current || !disciplinas?.length) return;
    abriuInicial.current = true;

    const paineis = paineisIniciais(disciplinas, proximaAulaId, lock.disciplinaLiberada);
    setDisciplinasAbertas(paineis.disciplinas);
    setModulosAbertos(paineis.modulos);
  }, [disciplinas, proximaAulaId, lock]);

  // Desce até a aula atual. Espera a abertura do painel terminar — rolar antes
  // mira uma altura que ainda vai mudar, e a tela para no lugar errado.
  useEffect(() => {
    if (rolou.current || !proximaAulaId || !moduloDaProxima) return;
    if (!modulosAbertos.has(moduloDaProxima.modulo)) return;
    rolou.current = true;

    const t = setTimeout(() => {
      document.getElementById(`aula-${proximaAulaId}`)?.scrollIntoView({
        behavior: semMovimento ? "auto" : "smooth",
        block: "center",
      });
    }, 350);
    return () => clearTimeout(t);
  }, [proximaAulaId, moduloDaProxima, modulosAbertos, semMovimento]);

  const alternar = (set: Set<string>, id: string) => {
    const novo = new Set(set);
    if (novo.has(id)) novo.delete(id);
    else novo.add(id);
    return novo;
  };

  return (
    <div className="space-y-8">
      <FaixaJornada
        titulo="Academia Empresarial do Gestor"
        percentual={percentual}
        resumo={`${concluidas} de ${totalAulas} aulas`}
        acao={
          proximaAulaId ? (
            // Claro sobre a faixa: um botão verde aqui desapareceria no fundo.
            <Button
              size="sm"
              variant="secondary"
              className="gap-2 bg-white text-brl-band hover:bg-white/90"
              onClick={() => onAbrirAula(proximaAulaId)}
            >
              <Play className="h-4 w-4" />
              Continuar de onde parou
            </Button>
          ) : undefined
        }
        detalhe={
          <GuiaDeProgresso
            disciplinas={disciplinas}
            concluidas={completed}
            aulaAtualId={proximaAulaId}
            aulaLiberada={isUnlocked}
            moduloVencido={lock.moduloVencido}
            disciplinaLiberada={lock.disciplinaLiberada}
            motivo={lock.motivo}
            onAbrirAula={onAbrirAula}
            provaDaDisciplina={provaDaDisciplina}
            aprovadoEm={aprovadoEm}
            onAbrirProva={onAbrirProva}
          />
        }
      />

      {visaoDaEquipe && (
        <p className="mx-auto max-w-3xl rounded-lg border border-dashed border-border bg-muted/40 px-4 py-2.5 text-center text-sm text-muted-foreground">
          Você está vendo como equipe: tudo aparece liberado. O aluno encontra
          disciplinas, módulos e aulas trancados conforme avança.
        </p>
      )}

      <div className="space-y-10">
        {(disciplinas ?? []).map((disciplina, di) => {
          const disciplinaAberta = lock.disciplinaLiberada(disciplina.id);
          const disciplinaFeita = lock.disciplinaVencida(disciplina.id);
          const provaDisc = provaDaDisciplina(disciplina.id);

          const expandida = disciplinasAbertas.has(disciplina.id);

          const painelAberto = expandida && disciplinaAberta;

          return (
            <section
              key={disciplina.id}
              // A disciplina não pode usar a mesma gramática visual do módulo.
              // Quando os dois eram cartão claro com pílula verde e título
              // centralizado, o único sinal de que um continha o outro era a
              // palavra miúda em cima do título — e ninguém lê isso antes de
              // se confundir. Aqui a disciplina é uma FAIXA CHEIA, escura, com
              // numeral grande e texto alinhado à esquerda; o módulo continua
              // cartão branco, menor, com numeral em círculo. Dois níveis, duas
              // formas: dá para distinguir de relance, sem ler.
              className={`relative overflow-hidden rounded-2xl border shadow-sm transition-shadow ${
                disciplinaAberta
                  ? "border-brl-primary/25 bg-gradient-to-b from-white via-[#f2f7f2] to-[#e4efe5] hover:shadow-md dark:from-card dark:via-card dark:to-brl-primary/10"
                  : "border-border bg-muted/40"
              }`}
            >
              {/* Cabeçalho da disciplina: divisão maior da página e gatilho do
                  painel. Fechada por regra, ela anuncia o que vem e diz o que
                  falta — sem listar o conteúdo, que ainda não é do aluno. */}
              <button
                type="button"
                disabled={!disciplinaAberta}
                aria-expanded={painelAberto}
                onClick={() =>
                  disciplinaAberta && setDisciplinasAbertas((s) => alternar(s, disciplina.id))
                }
                // `pb-14` e não `py-5`: a onda precisa de um lugar ONDE O
                // TEXTO NÃO ESTÁ. Medindo com a faixa de 96px, o título ocupava
                // 8 a 40 dos 64px da onda, e as fitas somadas pelo `lighter`
                // derrubavam o contraste do título de 7,09:1 para 1,66:1 — ele
                // sumia onde elas cruzavam. Nenhuma máscara resolve isso: os
                // dois disputavam o mesmo espaço. A faixa cresce por baixo e a
                // onda mora ali.
                className={`relative flex w-full items-start gap-4 overflow-hidden px-4 pb-16 pt-5 text-left transition-colors md:px-6 ${
                  disciplinaAberta
                    // Verde-mata, e não o verde da marca: o texto branco corre por
                    // cima do degradê inteiro, e no ponto mais claro do verde
                    // original o subtítulo caía para 2,9:1. Terminando em
                    // #2a5a31 o pior ponto da faixa fica em 4,9:1.
                    ? "bg-gradient-to-r from-[#162e1a] via-[#224029] to-[#2a5a31] hover:from-[#1d3b22] hover:via-[#2a5033] hover:to-[#2f6337]"
                    : "cursor-not-allowed bg-muted"
                }`}
              >
                {/* A ONDA DO XMB — dentro da FAIXA, não do cartão inteiro.
                    Medido: com o cartão expandido ele tem 844px e a faixa só
                    96px (11%). A camada no nível da section punha a onda a
                    ~400px do topo, no meio do painel, atrás dos cartões de
                    módulo — que são `bg-card` opaco. Ela pintava (65% dos
                    pixels) e ninguém via.
                    A faixa também é o campo certo pelo desenho: fitas brancas
                    sobre fundo escuro é o que as referências do PS3 mostram. */}
                {disciplinaAberta && (
                  <span aria-hidden className="pointer-events-none absolute inset-0">
                    {/* O degradê sobe da base e morre em um terço da faixa. */}
                    <span className="absolute inset-x-0 bottom-0 block h-1/3 bg-gradient-to-t from-white/[0.14] to-transparent" />
                    {/* A onda atravessa a faixa INTEIRA: ela entra em cima à
                        esquerda e sai embaixo à direita, e uma diagonal só se
                        lê se tiver altura para descer.
                        Isso a põe atrás do título — que só é aceitável porque
                        as fitas agora são quase transparentes (5,5% a 8,5%) e
                        finas. Medido: o contraste do título fica acima de
                        4,5:1 no pior cruzamento. Com os valores antigos, de
                        18% a 34%, os cruzamentos somavam 68% de branco e o
                        contraste caía para 1,66:1. */}
                    <span className="absolute inset-0 block">
                      <OndaXmb animar={painelAberto} />
                    </span>
                  </span>
                )}

                {/* O numeral no lugar da pílula: número grande é a marca de
                    capítulo, e não se confunde com a etiqueta pequena do
                    módulo. Concluída, ele vira o certo. */}
                <span
                  className={`relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-lg font-bold tabular-nums md:h-14 md:w-14 md:text-xl ${
                    disciplinaAberta
                      ? "bg-white/15 text-white ring-1 ring-inset ring-white/25"
                      : "bg-foreground/10 text-muted-foreground"
                  }`}
                >
                  {disciplinaFeita ? (
                    <Check className="h-6 w-6" />
                  ) : !disciplinaAberta ? (
                    <Lock className="h-5 w-5" />
                  ) : (
                    String(di + 1).padStart(2, "0")
                  )}
                </span>

                {/* `relative` nos três filhos: a camada da onda é `absolute`, e
                    elemento posicionado pinta por cima de irmão não posicionado
                    seja qual for a ordem no DOM. Sem isto o texto some atrás
                    das fitas. */}
                <span className="relative min-w-0 flex-1">
                  <span
                    // `white/90` e não `/75`: com 11px este é o texto PEQUENO
                    // da faixa, e a exigência dele é 4,5:1, não os 3:1 do
                    // título grande. Medido com a onda passando por trás, em
                    // `/75` ele caía para 3,77:1. O elo fraco já era ele — a
                    // onda só empurrou para baixo do limite.
                    className={`block text-[11px] font-semibold uppercase tracking-[0.18em] ${
                      disciplinaAberta ? "text-white/90" : "text-muted-foreground"
                    }`}
                  >
                    Disciplina
                  </span>
                  <h2
                    className={`text-xl font-semibold leading-tight md:text-2xl ${
                      disciplinaAberta ? "text-white" : "text-muted-foreground"
                    }`}
                  >
                    {disciplina.title}
                  </h2>
                  {disciplina.subtitle && (
                    <p
                      className={`mt-0.5 text-sm ${
                        disciplinaAberta ? "text-white/80" : "text-muted-foreground"
                      }`}
                    >
                      {disciplina.subtitle}
                    </p>
                  )}
                  {!disciplinaAberta && (
                    <p className="mt-1 text-sm text-foreground/75">
                      {lock.motivo(disciplina.id) ?? "Conclua a disciplina anterior para abrir."}
                    </p>
                  )}
                </span>

                {disciplinaAberta && (
                  <span className="relative flex shrink-0 items-center gap-2 text-xs font-medium text-white/85">
                    <span className="hidden sm:inline">
                      {disciplina.modulos.length} módulo
                      {disciplina.modulos.length === 1 ? "" : "s"}
                    </span>
                    <motion.span
                      animate={{ rotate: painelAberto ? 180 : 0 }}
                      transition={{ duration: semMovimento ? 0 : 0.25, ease: "easeOut" }}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-white/15"
                    >
                      <ChevronDown className="h-4 w-4" />
                    </motion.span>
                  </span>
                )}
              </button>

              {/* Abertura com motion, e não com a animação do Radix: `height:
                  auto` do framer mede o conteúdo real a cada quadro, então o
                  painel acompanha o que tem dentro em vez de escorregar por uma
                  altura fixa. `opacity` entra um pouco depois da altura para o
                  conteúdo não aparecer amassado no meio do caminho. */}
              <AnimatePresence initial={false}>
                {painelAberto && (
                  <motion.div
                    key="conteudo"
                    initial={semMovimento ? false : { height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={semMovimento ? undefined : { height: 0, opacity: 0 }}
                    transition={{
                      height: { duration: 0.35, ease: [0.16, 1, 0.3, 1] },
                      opacity: { duration: 0.25, delay: painelAberto ? 0.1 : 0 },
                    }}
                    // `relative` para o painel pintar por cima da camada da
                    // onda, que é irmã e vem antes no DOM.
                    className="relative overflow-hidden"
                  >
                    {/* `pt-5` e não só `pb`: sem folga no topo, o primeiro
                        módulo encostava na faixa da disciplina e os dois viravam
                        um bloco só — justamente a separação que a faixa existe
                        para criar. */}
                    <div className="space-y-6 px-4 pb-6 pt-5 md:px-6">
                      {disciplina.modulos.map((modulo, i) => {
                        const feitasNoModulo = modulo.aulas.filter((a) => completed.has(a.id)).length;
                        const moduloCompleto = lock.moduloVencido(modulo.id);
                        const moduloAberto = lock.moduloLiberado(modulo.id);
                        const moduloExpandido = modulosAbertos.has(modulo.id) && moduloAberto;

                        return (
                        <motion.section
                          key={modulo.id}
                          initial={animar ? { opacity: 0, y: 12 } : false}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.25, delay: animar ? i * 0.05 : 0 }}
                          // Cartão do módulo: branco sólido dentro do degradê da disciplina.
                          // Sem fundo próprio ele se dissolvia no cartão de cima e os dois
                          // níveis viravam um só bloco.
                          className={`overflow-hidden rounded-xl border shadow-sm ${
                            moduloAberto ? "border-border bg-card" : "border-border bg-muted/50"
                          }`}
                        >
                          <button
                            type="button"
                            disabled={!moduloAberto}
                            aria-expanded={moduloExpandido}
                            onClick={() => moduloAberto && setModulosAbertos((s) => alternar(s, modulo.id))}
                            className={`flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors ${
                              moduloAberto ? "hover:bg-brl-primary/[0.05]" : "cursor-not-allowed"
                            }`}
                          >
                            {/* Círculo pequeno contra o numeral grande da faixa: a mesma
                                informação (que número é este) em duas escalas, para o
                                olho ler a hierarquia antes de ler a palavra. */}
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums ${
                                moduloCompleto
                                  ? "bg-brl-primary text-white"
                                  : moduloAberto
                                    ? "bg-brl-primary/10 text-brl-primary ring-1 ring-inset ring-brl-primary/30"
                                    : "bg-muted text-muted-foreground"
                              }`}
                            >
                              {moduloCompleto ? (
                                <Check className="h-4 w-4" />
                              ) : !moduloAberto ? (
                                <Lock className="h-3.5 w-3.5" />
                              ) : (
                                i + 1
                              )}
                            </span>

                            <span className="min-w-0 flex-1">
                              <span className="block text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                                Módulo {i + 1}
                              </span>
                              <h3
                                className={`text-base font-semibold leading-tight md:text-lg ${
                                  moduloAberto ? "text-foreground" : "text-muted-foreground"
                                }`}
                              >
                                {modulo.title}
                              </h3>
                              {modulo.subtitle && (
                                <p className="mt-0.5 text-sm text-muted-foreground">{modulo.subtitle}</p>
                              )}
                            </span>

                            {modulo.aulas.length > 0 && (
                              <span className="flex shrink-0 items-center gap-2 text-xs font-medium text-muted-foreground">
                                <span className="hidden sm:inline">
                                  {feitasNoModulo} de {modulo.aulas.length} aulas
                                </span>
                                {moduloAberto && (
                                  <motion.span
                                    animate={{ rotate: moduloExpandido ? 180 : 0 }}
                                    transition={{ duration: semMovimento ? 0 : 0.25, ease: "easeOut" }}
                                    className="inline-flex"
                                  >
                                    <ChevronDown className="h-4 w-4" />
                                  </motion.span>
                                )}
                              </span>
                            )}
                          </button>

                          {!moduloAberto ? (
                            // Módulo fechado mostra só o porquê. Listar aulas que não abrem
                            // convida ao clique que vai ser recusado.
                            // `max-w-5xl` acompanhando a lista de aulas: os dois
                            // ocupam a MESMA coluna, e um em 768 com o outro em
                            // 1024 deixaria a borda desalinhada de um bloco para
                            // o outro.
                            <div className="academia-vidro mx-auto flex max-w-5xl items-center gap-3 rounded-xl p-5">
                              <Lock className="h-5 w-5 shrink-0 text-muted-foreground" />
                              <p className="text-sm text-foreground/75">
                                {lock.motivo(modulo.id) ??
                                  "Termine o módulo anterior e seja aprovado na prova dele."}
                              </p>
                            </div>
                          ) : (
                          <AnimatePresence initial={false}>
                            {moduloExpandido && (
                              <motion.div
                                key="conteudo"
                                initial={semMovimento ? false : { height: 0, opacity: 0 }}
                                animate={{ height: "auto", opacity: 1 }}
                                exit={semMovimento ? undefined : { height: 0, opacity: 0 }}
                                transition={{
                                  height: { duration: 0.32, ease: [0.16, 1, 0.3, 1] },
                                  opacity: { duration: 0.22, delay: 0.08 },
                                }}
                                className="overflow-hidden"
                              >
                          <div className="border-t border-border p-5">
                            {/* Barra fina no lugar de só o "1/2": o número diz, a barra mostra. */}
                            {modulo.aulas.length > 0 && (
                              <div className="mb-4 h-1 overflow-hidden rounded-full bg-muted">
                                <motion.div
                                  className="h-full rounded-full bg-brl-primary"
                                  initial={animar ? { width: 0 } : false}
                                  animate={{ width: `${(feitasNoModulo / modulo.aulas.length) * 100}%` }}
                                  transition={{ duration: 0.5, delay: animar ? i * 0.05 + 0.15 : 0 }}
                                />
                              </div>
                            )}

                            {/* A trilha: uma aula embaixo da outra, ligadas. Substitui o
                                cartão-herói + a grade de duas colunas — ver o comentário em
                                TrilhaDeAulas para o porquê das duas saírem juntas. */}
                            <TrilhaDeAulas
                              aulas={modulo.aulas}
                              completedAulaIds={completed}
                              isUnlocked={isUnlocked}
                              proximaAulaId={proximaAulaId}
                              comecou={concluidas > 0}
                              onAbrirAula={onAbrirAula}
                              contarPorAula={contarPorAula}
                              animar={animar}
                            />

                            {/* Atividades do módulo: as que ainda não foram amarradas a uma
                                aula. Ficam aqui, e não misturadas às aulas, porque não
                                pertencem a um vídeo — quando o admin escolher a aula de cada
                                uma, elas somem desta lista e passam a abrir dentro da aula,
                                com o vídeo reduzido.

                                Sem gate por aulas concluídas: atividade é estudo, não fecho
                                de módulo. Quem espera as aulas terminarem é a prova, logo
                                abaixo. */}
                            {atividadesDoModulo(modulo.id).length > 0 && (
                              <div className="mt-5 border-t border-border pt-4">
                                <p className="mb-2 text-sm font-medium">Atividades do módulo</p>
                                <ul className="space-y-2">
                                  {atividadesDoModulo(modulo.id).map((atividade) => {
                                    const feita = aprovadoEm(atividade.id);
                                    return (
                                      <li key={atividade.id}>
                                        <button
                                          type="button"
                                          onClick={() => onAbrirAtividade(atividade)}
                                          className="flex w-full items-center gap-3 rounded-lg border border-border bg-card p-3 text-left transition-all hover:bg-muted/50 hover:shadow-sm"
                                        >
                                          <span
                                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                              feita ? "bg-brl-primary text-white" : "bg-brl-primary/10 text-brl-primary"
                                            }`}
                                          >
                                            {feita ? <Check className="h-4 w-4" /> : <PencilLine className="h-4 w-4" />}
                                          </span>
                                          <span className="min-w-0 flex-1">
                                            <span className="block truncate text-sm font-medium">
                                              {atividade.title}
                                            </span>
                                            <span className="block text-xs text-muted-foreground">
                                              {feita ? "Respondida" : "Responda no seu ritmo — corrige a cada questão"}
                                            </span>
                                          </span>
                                        </button>
                                      </li>
                                    );
                                  })}
                        </ul>
                      </div>
                    )}

                    {modulo.materiais.length > 0 && (
                      <div className="mt-5 border-t border-border pt-4">
                        <MaterialsList
                          materiais={modulo.materiais}
                          bucket={ACADEMIA_MATERIALS_BUCKET}
                          onBaixado={registrarAcessoMaterial}
                          title="Materiais e livro didático"
                        />
                      </div>
                    )}

                    {(() => {
                      const prova = provaDoModulo(modulo.id);
                      if (!prova) return null;
                      // Prova do módulo abre quando todas as aulas dele estiverem
                      // concluídas — o servidor não gateia isso, é regra de percurso.
                      const moduloConcluido =
                        modulo.aulas.length > 0 && modulo.aulas.every((a) => completed.has(a.id));
                      const feita = aprovadoEm(prova.id);
                      return (
                        <div
                          className={`mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3 transition-colors ${
                            feita || moduloConcluido
                              ? "border-brl-primary/30 bg-brl-primary/5"
                              : "border-border bg-muted/30"
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            {/* Troféu num disco: a prova é meta do módulo, não mais uma
                                linha da lista. */}
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                                feita || moduloConcluido
                                  ? "bg-brl-primary text-white"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              <Award className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-sm font-medium">{prova.title}</p>
                              <p className="text-xs text-muted-foreground">
                                {feita
                                  ? "Aprovado."
                                  : moduloConcluido
                                    ? "Disponível."
                                    : "Conclua todas as aulas do módulo para liberar."}
                              </p>
                            </div>
                          </div>
                          {feita ? (
                            <CheckCircle2 className="h-4 w-4 text-brl-primary" />
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={!moduloConcluido}
                              onClick={() => onAbrirProva(prova)}
                            >
                              Fazer prova
                            </Button>
                          )}
                        </div>
                      );
                    })()}

                    {modulo.aulas.length === 0 && modulo.materiais.length === 0 && (
                      <p className="flex items-center justify-center gap-2 py-2 text-sm text-muted-foreground">
                        <BookOpen className="h-4 w-4" />
                        Conteúdo em preparação.
                      </p>
                    )}
                  </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  )}
                </motion.section>
                );
                      })}

                      {/* A prova da disciplina fecha a seção: é o portão para a
                          disciplina seguinte, então vem depois de todos os módulos e
                          não dentro de nenhum. */}
                      {provaDisc && (
                        <div
                          // Mesma coluna da lista de aulas — ver o comentário
                          // em TrilhaDeAulas sobre o teto de largura.
                          className={`mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 rounded-xl border p-4 ${
                            aprovadoEm(provaDisc.id)
                              ? "border-brl-primary/30 bg-brl-primary/5"
                              : "border-border bg-muted/30"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                                aprovadoEm(provaDisc.id)
                                  ? "bg-brl-primary text-white"
                                  : "bg-muted text-muted-foreground"
                              }`}
                            >
                              <Award className="h-4 w-4" />
                            </span>
                            <div>
                              <p className="text-sm font-medium">{provaDisc.title}</p>
                              <p className="text-xs text-muted-foreground">
                                {aprovadoEm(provaDisc.id)
                                  ? "Aprovado — a próxima disciplina está liberada."
                                  : "Prova da disciplina. É ela que libera a disciplina seguinte."}
                              </p>
                            </div>
                          </div>
                          {!aprovadoEm(provaDisc.id) && (
                            <Button
                              size="sm"
                              disabled={!disciplinaFeitaSemProva(disciplina, lock)}
                              onClick={() => onAbrirProva(provaDisc)}
                            >
                              Fazer prova
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </section>
          );
        })}

        {provaDaTrilha && (
          <motion.section
            initial={animar ? { opacity: 0, y: 12 } : false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: animar ? (disciplinas?.length ?? 0) * 0.05 : 0 }}
            className={`rounded-xl border p-5 shadow-sm ${
              trilhaCompleta || aprovadoEm(provaDaTrilha.id)
                ? "border-brl-primary bg-brl-primary/10"
                : "border-brl-primary/30 bg-brl-primary/5"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brl-primary text-white">
                  <Award className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-base font-semibold">{provaDaTrilha.title}</h2>
                  <p className="text-xs text-muted-foreground">
                    {aprovadoEm(provaDaTrilha.id)
                      ? "Você concluiu a Academia Empresarial do Gestor."
                      : trilhaCompleta
                        ? "Todas as aulas concluídas. A prova final está liberada."
                        : `Conclua as ${totalAulas} aulas para liberar a prova final.`}
                  </p>
                </div>
              </div>
              {aprovadoEm(provaDaTrilha.id) ? (
                <CheckCircle2 className="h-5 w-5 text-brl-primary" />
              ) : (
                <Button
                  size="sm"
                  disabled={!trilhaCompleta}
                  onClick={() => onAbrirProva(provaDaTrilha)}
                >
                  Fazer prova final
                </Button>
              )}
            </div>
          </motion.section>
        )}
      </div>
    </div>
  );
}
