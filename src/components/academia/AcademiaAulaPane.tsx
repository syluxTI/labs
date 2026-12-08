import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Loader2,
  Minimize2,
  Maximize2,
  PencilLine,
  Play,
} from "lucide-react";
import { toast } from "sonner";
import { useVanguardConfetti } from "@/lib/useVanguardConfetti";
import { ACADEMIA_CONFETTI_COLORS } from "@/lib/academia/marca";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Progress } from "@/components/ui/progress";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  PandaVideoPlayer,
  type VideoProgressEvent,
} from "@/components/trilhas/PandaVideoPlayer";
import { MaterialsList } from "@/components/trilhas/MaterialsList";
import type { TrilhaMaterial } from "@/hooks/useTrilhas";
import { ACADEMIA_MATERIALS_BUCKET } from "@/lib/storage-course-materials";
import { academiaRpc } from "@/hooks/academia/academiaDb";
import { useAuthContext } from "@/contexts/AuthContext";
import { PerguntasPlayer } from "./PerguntasPlayer";
import { PerguntasRevisao } from "./PerguntasRevisao";
import { CartaoProvaDaAula } from "./CartaoProvaDaAula";
import { AtividadePlayer } from "./AtividadePlayer";
import { MiniPlayerDock } from "./MiniPlayerDock";
import { AvisoSuaVez } from "./AvisoSuaVez";
import { AnimatePresence } from "framer-motion";
import { useTransicaoAcademia } from "./TransicaoAcademia";
import { imagemDaAula } from "@/lib/academia/capa-aula";
import {
  useAvaliacoes,
  useMinhasTentativas,
  useQuestoesPublicas,
  useRespostasDaTentativa,
  type Avaliacao,
} from "@/hooks/academia/useAcademiaAvaliacoes";
import {
  perguntasEmOrdemDeVideo,
  questaoAlcancada,
  segundosDaQuestao,
} from "@/lib/academia/gatilho-perguntas";
import type { ProvaDaAula } from "@/lib/academia/provas-da-aula";
import {
  useAcademiaMarkAulaComplete,
  useAcademiaUpdateVideoProgress,
  type AcademiaAula,
  type AcademiaLockStatus,
} from "@/hooks/academia/useAcademiaTrilha";

/** Percentual a partir do qual a aula pode ser concluída (espelha a RPC). */
const COMPLETION_THRESHOLD = 95;

/** RF04: registro de acesso ao material. Silencioso de propósito — falhar
 *  o log não pode atrapalhar o download que já aconteceu. */
function registrarAcessoMaterial(materialId: string) {
  void academiaRpc("registrar_acesso_material", { p_material_id: materialId });
}

interface AcademiaAulaPaneProps {
  aula: AcademiaAula;
  lock: AcademiaLockStatus;
  completedAulaIds: Set<string>;
  /** Percentual já assistido, vindo do servidor. */
  percentWatched: number;
  /**
   * As provas que ESTA aula fecha — módulo, disciplina, trilha.
   *
   * Vêm prontas de quem tem a árvore inteira do curso (`AcademiaTrilha`): o
   * painel da aula só enxerga a aula, e "sou a última do módulo?" é pergunta
   * que exige ver os irmãos. A regra vive em `lib/academia/provas-da-aula`.
   */
  provasDoFim?: ProvaDaAula[];
  materiaisDoModulo?: TrilhaMaterial[];
  /** Abrir uma prova — quem monta decide onde ela aparece. */
  onAbrirProva?: (avaliacao: Avaliacao) => void;
  onNavigateAula: (aulaId: string) => void;
  onVoltar: () => void;
  /** As duas laterais recolhidas COM vídeo aberto — ver `lib/academia/palco`. */
  teatro?: boolean;
  /** As duas laterais recolhidas, com ou sem vídeo. Muda só o rótulo do botão. */
  emFoco?: boolean;
  onAlternarFoco?: () => void;
}

/**
 * Detalhe da aula em painel INLINE, ao lado da árvore de módulos.
 *
 * Derivado do AulaDetailView do Vanguard, que é um `<Dialog>` fullscreen — o que
 * cobriria a sidebar de módulos que a Academia precisa manter visível. O que foi
 * preservado dele: a navegação prev/next com guarda de bloqueio e a conclusão
 * automática quando não há mais nada a fazer na aula.
 */
export function AcademiaAulaPane({
  aula,
  lock,
  completedAulaIds,
  percentWatched,
  provasDoFim = [],
  materiaisDoModulo = [],
  onAbrirProva,
  onNavigateAula,
  onVoltar,
  teatro = false,
  emFoco = false,
  onAlternarFoco,
}: AcademiaAulaPaneProps) {
  const updateProgress = useAcademiaUpdateVideoProgress();

  // Confete ao concluir. `useVanguardConfetti` já existe e aceita a paleta —
  // as cores vêm de `lib/academia/marca.ts` porque canvas-confetti desenha em
  // canvas e não enxerga token CSS.
  const [celebrar, setCelebrar] = useState(false);
  useVanguardConfetti(celebrar, {
    colors: ACADEMIA_CONFETTI_COLORS,
    duration: 2200,
    initialParticleCount: 70,
    autoDismissMs: 2400,
    onAutoDismiss: () => setCelebrar(false),
  });
  const markComplete = useAcademiaMarkAulaComplete();
  const { data: avaliacoes } = useAvaliacoes();
  const { data: tentativas } = useMinhasTentativas();
  // A pergunta ABERTA agora, por id. Antes era um booleano para o conjunto
  // inteiro: com a minutagem por questão, cada uma é uma parada independente do
  // vídeo, e é preciso saber QUAL parada é esta.
  const [perguntaAbertaId, setPerguntaAbertaId] = useState<string | null>(null);
  const [avisoConcluidoPara, setAvisoConcluidoPara] = useState<string | null>(null);
  const avisoVisivel = perguntaAbertaId !== null && avisoConcluidoPara !== perguntaAbertaId;
  const concluirAviso = useCallback(() => setAvisoConcluidoPara(perguntaAbertaId), [perguntaAbertaId]);
  /**
   * A pergunta aberta é REVISÃO, e não o portão.
   *
   * É o caso do aluno que volta o vídeo e cruza de novo o ponto de uma pergunta
   * que já respondeu. Muda o que o diálogo é: em revisão ele fecha por Esc e
   * por clique fora, errar não prende, e a conferência não encosta na nota.
   */
  const [perguntaEmTreino, setPerguntaEmTreino] = useState(false);
  /** Acertadas nesta sessão — some da fila sem esperar o refetch. */
  const [resolvidasAgora, setResolvidasAgora] = useState<ReadonlySet<string>>(new Set());
  /**
   * Fechadas para responder depois, POR QUESTÃO.
   *
   * Era um `adiado` só, do conjunto: fechar a pergunta dos 2:00 comprava
   * silêncio até o fim da aula, e a dos 5:00 nunca aparecia. Adiar uma não pode
   * calar as outras — quem cobra todas, no fim, é `mark_aula_complete`.
   */
  const [adiadas, setAdiadas] = useState<ReadonlySet<string>>(new Set());
  const [atividadeAberta, setAtividadeAberta] = useState(false);
  /** Refazer as Perguntas fora do vídeo — treino, sem valer nota. */
  const [revisaoAberta, setRevisaoAberta] = useState(false);
  // Fechar o vídeo DESMONTA o player. Escondê-lo com o iframe vivo deixaria o
  // áudio da aula tocando atrás da atividade sem nada na tela explicando de
  // onde vem — pior que o custo de recarregar. O progresso está salvo no
  // servidor, então voltar retoma perto de onde parou.
  const [videoFechado, setVideoFechado] = useState(false);
  const { atravessar } = useTransicaoAcademia();

  // Abrir a atividade reorganiza a tela inteira de uma vez: o vídeo encolhe
  // para o canto e o resto da aula sai. O rabisco do lápis cobre essa
  // reorganização, que sem ele acontece num quadro só e desorienta.
  const abrirAtividade = () => atravessar(() => setAtividadeAberta(true), "lapis");
  const fecharAtividade = () =>
    atravessar(() => {
      setAtividadeAberta(false);
      // Sair da atividade traz o vídeo de volta: no modo normal ele é a tela,
      // e ficar sem player nenhum seria uma aula em branco.
      setVideoFechado(false);
    }, "lapis");

  const { isStaff } = useAuthContext();
  const isCompleted = completedAulaIds.has(aula.id);
  const isLocked = !isStaff && !lock.isUnlocked(aula.id);

  // Uma aula tem DUAS avaliações possíveis, e elas não se confundem:
  //
  // - `perguntas` (kind 'exercicio'): o bloco curto que abre sozinho no meio do
  //   vídeo, no ponto que o admin marcou;
  // - `atividade` (kind 'atividade'): a avaliação do professor, que o aluno
  //   abre pelo botão e responde com o vídeo reduzido num canto.
  //
  // O schema permite mais de uma de cada; aplica-se a primeira por sort_order e
  // o gate do servidor cobre todas.
  const daAula = useMemo(
    () =>
      (avaliacoes ?? [])
        .filter((a) => a.scope === "aula" && a.aula_id === aula.id && a.is_published)
        .sort((a, b) => a.sort_order - b.sort_order),
    [avaliacoes, aula.id],
  );
  const exercicio = useMemo(() => daAula.find((a) => a.kind === "exercicio") ?? null, [daAula]);
  const atividade = useMemo(() => daAula.find((a) => a.kind === "atividade") ?? null, [daAula]);

  const exercicioAprovado = useMemo(
    () =>
      !!exercicio &&
      (tentativas ?? []).some((t) => t.avaliacao_id === exercicio.id && t.passed === true),
    [tentativas, exercicio],
  );

  // As questões das Perguntas, cada uma com a sua minutagem. Vêm de
  // `questoes_publicas`, sem gabarito — o `trigger_at_seconds` vai junto de
  // propósito, porque é o navegador que abre o diálogo na hora.
  const { data: perguntas } = useQuestoesPublicas(exercicio?.id ?? null);

  /**
   * O que o aluno JÁ acertou, lido da tentativa que ficou aberta.
   *
   * É o que faz recarregar a página no meio da aula não ser uma punição: sem
   * isto, voltar aos 6min reabriria as perguntas dos 2:00 e 5:00 que ele já
   * tinha respondido, uma atrás da outra.
   */
  const tentativaAberta = useMemo(
    () =>
      (tentativas ?? []).find(
        (t) => t.avaliacao_id === exercicio?.id && t.status === "em_andamento",
      ) ?? null,
    [tentativas, exercicio],
  );
  const { data: respostasDaTentativa } = useRespostasDaTentativa(tentativaAberta?.id ?? null);

  const resolvidas = useMemo(() => {
    const ids = new Set(resolvidasAgora);
    for (const r of respostasDaTentativa ?? []) {
      // `is_correct` nulo é questão sem gabarito: foi registrada e não volta a
      // travar, porque quem a julga é uma pessoa.
      if (r.is_correct !== false) ids.add(r.questao_id);
    }
    return ids as ReadonlySet<string>;
  }, [resolvidasAgora, respostasDaTentativa]);

  const perguntasOrdenadas = useMemo(
    () => (exercicio ? perguntasEmOrdemDeVideo(perguntas ?? [], exercicio) : []),
    [perguntas, exercicio],
  );
  const perguntaAberta = useMemo(
    () => perguntasOrdenadas.find((q) => q.id === perguntaAbertaId) ?? null,
    [perguntasOrdenadas, perguntaAbertaId],
  );
  const [passosFeitosNaParada, setPassosFeitosNaParada] = useState<ReadonlySet<string>>(new Set());
  const paradaDaPerguntaAberta = useMemo(() => {
    if (!perguntaAberta || !exercicio) return [];
    const segundos = segundosDaQuestao(perguntaAberta, exercicio);
    if (segundos == null) return [];
    return perguntasOrdenadas
      .filter((q) => segundosDaQuestao(q, exercicio) === segundos)
      .map((q) => ({ id: q.id, feito: resolvidas.has(q.id) || passosFeitosNaParada.has(q.id) }));
  }, [perguntaAberta, exercicio, perguntasOrdenadas, resolvidas, passosFeitosNaParada]);
  /** Acertar esta é acertar a última que faltava — é ela que fecha a tentativa. */
  const ehUltimaPendente =
    !!perguntaAberta &&
    perguntasOrdenadas.filter((q) => !resolvidas.has(q.id)).length <= 1;

  /**
   * A primeira pendente, na ordem do vídeo, INDEPENDENTE de minutagem.
   *
   * É o que o botão "Responder agora" abre. Serve de porta de volta para quem
   * adiou uma pergunta: o gatilho automático não a reabre (`adiadas`), e sem
   * este botão ela só voltaria recarregando a página.
   */
  const primeiraPendente = useMemo(
    () => perguntasOrdenadas.find((q) => !resolvidas.has(q.id)) ?? null,
    [perguntasOrdenadas, resolvidas],
  );

  // Trocar de aula limpa o "responder depois".
  useEffect(() => {
    setAdiadas(new Set());
    setResolvidasAgora(new Set());
    setPerguntaAbertaId(null);
    setPerguntaEmTreino(false);
    setAtividadeAberta(false);
    setRevisaoAberta(false);
    setVideoFechado(false);
  }, [aula.id]);

  const index = lock.flatAulas.findIndex((a) => a.id === aula.id);
  const anterior = index > 0 ? lock.flatAulas[index - 1] : null;
  const proxima = index >= 0 ? lock.flatAulas[index + 1] ?? null : null;

  // Evita disparar a conclusão várias vezes enquanto o postMessage do player
  // continua chegando depois de cruzar o limiar.
  const autoCompletedRef = useRef(false);
  useEffect(() => {
    autoCompletedRef.current = false;
  }, [aula.id]);

  const handleProgress = useCallback(
    (e: VideoProgressEvent) => {
      updateProgress.mutate({
        aulaId: e.aulaId,
        percent: e.percent,
        positionSeconds: e.positionSeconds,
      });

      if (e.reached100 && !autoCompletedRef.current && !isCompleted) {
        autoCompletedRef.current = true;
        markComplete.mutate(aula.id, {
          // Celebra igual ao botão manual.
          //
          // Faltava aqui, e o efeito era perverso: quem assistia a aula até o
          // fim — o caminho que o produto quer — não via nada, enquanto quem
          // clicava em "Concluir" ganhava confete. O caminho feliz era o mudo.
          onSuccess: () => setCelebrar(true),
          // ESTA conclusão é automática — o aluno não pediu nada, só assistiu
          // até o fim. Erro aqui NÃO vira popup: o servidor recusando (aula
          // ainda bloqueada, progresso não gravado a tempo) pulava na tela no
          // meio da experiência, sobre uma ação que ninguém disparou. O
          // `ref` volta a false para a próxima passagem tentar de novo, e o
          // botão "Concluir aula" continua reportando o erro para quem
          // CLICOU — ali a mensagem é resposta a um pedido.
          onError: () => {
            autoCompletedRef.current = false;
          },
        });
      }
    },
    [aula.id, isCompleted, markComplete, updateProgress],
  );

  /**
   * Onde o vídeo estava na leitura anterior de `onTempo`.
   *
   * É o que permite perguntar "o vídeo passou por aqui AGORA?" em vez de "já
   * passou daqui?" — a diferença entre reabrir a pergunta uma vez, quando o
   * aluno volta e cruza o ponto, e reabri-la a cada quadro para sempre.
   *
   * `null` enquanto não houve leitura nenhuma: a primeira não pode contar como
   * cruzamento, senão abrir a aula já posicionada depois de uma pergunta
   * respondida (o servidor devolve a posição salva) dispararia a revisão dela
   * sem o aluno ter pedido nada.
   */
  const ultimaPosicaoRef = useRef<{ positionSeconds: number; percent: number } | null>(null);

  /**
   * Ids das perguntas cujo ponto a REPRODUÇÃO desta sessão já atravessou.
   *
   * É o que substituiu o antigo portão por posição (`>=`). Ref, e não estado:
   * só `handleTempo` lê e escreve, e ninguém renderiza a partir daqui — como
   * estado, cada cruzamento re-renderizaria a aula inteira e o valor chegaria
   * velho na mesma leitura que o gravou.
   */
  const mostradasRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    ultimaPosicaoRef.current = null;
    mostradasRef.current = new Set();
  }, [aula.id]);

  /**
   * O gatilho das Perguntas, a cada quadro do player (~1/s).
   *
   * Mora aqui, e não em `handleProgress`, porque aquele é estrangulado em 5s —
   * cada chamada dele grava progresso no banco. Cinco segundos é tempo de o
   * aluno já ter ouvido a resposta que a pergunta ia cobrar, e é tempo de
   * atravessar o ponto inteiro num seek sem que ninguém veja. O `onTempo` do
   * player existe exatamente para isto e não estava ligado a nada.
   */
  const handleTempo = useCallback(
    (ponto: { percent: number; positionSeconds: number }) => {
      const anterior = ultimaPosicaoRef.current;
      ultimaPosicaoRef.current = ponto;
      if (!exercicio) return;

      if (anterior && ponto.positionSeconds < anterior.positionSeconds) {
        const voltaram: string[] = [];
        for (const q of perguntasOrdenadas) {
          const segundos = segundosDaQuestao(q, exercicio);
          if (segundos != null && ponto.positionSeconds < segundos && mostradasRef.current.has(q.id)) {
            mostradasRef.current.delete(q.id);
            voltaram.push(q.id);
          }
        }
        if (voltaram.length > 0) {
          setAdiadas((atual) => {
            if (!voltaram.some((id) => atual.has(id))) return atual;
            const proximo = new Set(atual);
            for (const id of voltaram) proximo.delete(id);
            return proximo;
          });
        }
      }

      if (atividadeAberta || perguntaAbertaId) return;

      const proxima = perguntasOrdenadas.find(
        (q) =>
          questaoAlcancada(q, exercicio, ponto) &&
          !mostradasRef.current.has(q.id) &&
          !adiadas.has(q.id),
      );
      if (!proxima) return;

      mostradasRef.current.add(proxima.id);
      setPerguntaEmTreino(isStaff || exercicioAprovado || resolvidas.has(proxima.id));
      setPerguntaAbertaId(proxima.id);
    },
    [
      exercicio,
      isStaff,
      exercicioAprovado,
      atividadeAberta,
      perguntaAbertaId,
      perguntasOrdenadas,
      resolvidas,
      adiadas,
    ],
  );

  /** Fecha ESTA pergunta e não a reabre sozinha — as outras seguem valendo. */
  const adiarPergunta = (questaoId: string) => {
    setAdiadas((atual) => new Set(atual).add(questaoId));
    setPassosFeitosNaParada(new Set());
    setPerguntaAbertaId(null);
  };

  const proximaDaParada = useMemo(() => {
    if (!perguntaAbertaId) return null;
    const indice = paradaDaPerguntaAberta.findIndex((p) => p.id === perguntaAbertaId);
    if (indice < 0) return null;
    return paradaDaPerguntaAberta[indice + 1] ?? null;
  }, [paradaDaPerguntaAberta, perguntaAbertaId]);

  const irParaProximaDaParada = useCallback(() => {
    if (!proximaDaParada) return;
    mostradasRef.current.add(proximaDaParada.id);
    setPassosFeitosNaParada((atual) => (perguntaAbertaId ? new Set(atual).add(perguntaAbertaId) : atual));
    setAvisoConcluidoPara(proximaDaParada.id);
    setPerguntaAbertaId(proximaDaParada.id);
  }, [proximaDaParada, perguntaAbertaId]);

  const fecharPergunta = useCallback(() => {
    setPassosFeitosNaParada(new Set());
    setPerguntaAbertaId(null);
  }, []);

  const guardedNavigate = (destino: AcademiaAula | null) => {
    if (!destino) return;
    if (!isStaff && !lock.isUnlocked(destino.id)) {
      toast.error("Aula bloqueada", {
        description: "Conclua a aula atual para liberar a próxima.",
      });
      return;
    }
    onNavigateAula(destino.id);
  };

  const podeConcluir = isStaff || percentWatched >= COMPLETION_THRESHOLD;

  return (
    // O teto de largura vive aqui, e não na página: a trilha ocupa a tela
    // inteira, mas a AULA não deve — sem cap, o player de vídeo viraria um
    // retângulo gigante num monitor grande e a descrição, uma linha atravessando
    // a tela.
    <div
      className={cn(
        "mx-auto w-full space-y-6",
        // No teatro o teto deixa de ser de LARGURA e passa a ser de ALTURA.
        //
        // `max-w-5xl` são 1024px fixos: com as duas laterais recolhidas num
        // 1920 sobram 1872px de coluna, e o vídeo continuaria do mesmo tamanho
        // — recolher as barras não teria servido para nada. Mas soltar a
        // largura também não serve: o vídeo é 16:9, então largura demais vira
        // altura demais e o player passa a não caber na tela, obrigando a rolar
        // para ver o rodapé do próprio vídeo. É o oposto de concentrar.
        //
        // A conta amarra a largura à altura disponível: `(100vh - 13rem)` é o
        // que sobra depois do cabeçalho da aula e do respiro da coluna, e
        // `* 16 / 9` converte isso na largura que um 16:9 pode ter sem
        // estourar. Medido num 1920x1080: o vídeo vai de 1024x576 para
        // 1550x872, e continua cabendo na tela sem rolagem.
        //
        // O `max(64rem, ...)` é um PISO, e não enfeite. Sem ele, numa janela
        // mais baixa que ~784px a conta dá menos que os 1024px do modo normal
        // — ou seja, entrar no teatro DIMINUIRIA o vídeo. Um modo que se chama
        // teatro não pode encolher a tela de ninguém; abaixo desse limiar ele
        // simplesmente não muda nada, que é o pior aceitável.
        teatro ? "max-w-[max(64rem,calc((100vh-13rem)*16/9))]" : "max-w-5xl",
      )}
    >
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onVoltar} className="gap-1.5">
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Button>
        {isCompleted && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brl-primary/10 px-2.5 py-1 text-xs font-medium text-brl-primary">
            <Check className="h-3.5 w-3.5" />
            Concluída
          </span>
        )}
      </div>

      {!atividadeAberta && (
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-semibold">{aula.title}</h1>
            {aula.duration && (
              <p className="mt-1 text-sm text-muted-foreground">{aula.duration} de vídeo</p>
            )}
          </div>

          {/* Colado no player, e não junto do "Voltar": é um controle DO VÍDEO,
              e o lugar onde se procura por ele é a beirada do próprio vídeo.
              No YouTube ele mora na barra do player — aqui não dá, o player é
              um <iframe> de terceiro e não aceita botão nosso dentro.

              `xl:inline-flex` porque abaixo de xl as duas laterais já são
              gaveta: não ocupam espaço, e recolher o que já está recolhido não
              faria nada na tela. */}
          {onAlternarFoco && (
            <Button
              variant={emFoco ? "secondary" : "outline"}
              size="sm"
              onClick={onAlternarFoco}
              aria-pressed={emFoco}
              className="hidden shrink-0 gap-2 xl:inline-flex"
            >
              {emFoco ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
              {emFoco ? "Sair do foco" : "Modo foco"}
            </Button>
          )}
        </div>
      )}

      {/* O player fica SEMPRE aqui, nesta posição da árvore. É o berço que
          muda de tamanho e de lugar na tela — mover o iframe faria o vídeo
          recarregar do zero, e a atividade existe justamente para ser
          respondida com a aula rodando. Ver MiniPlayerDock. */}
      {videoFechado ? (
        // O caminho de volta. Sem ele, fechar o vídeo é irreversível sem sair
        // da atividade — e ninguém fecha esperando isso.
        <button
          type="button"
          onClick={() => setVideoFechado(false)}
          className="fixed bottom-4 right-4 z-50 inline-flex items-center gap-2 rounded-full bg-brl-primary px-4 py-2.5 text-sm font-medium text-white shadow-2xl transition-colors hover:bg-brl-primary-hover"
        >
          <Play className="h-4 w-4 fill-current" />
          Mostrar o vídeo
        </button>
      ) : (
      <MiniPlayerDock
        reduzido={atividadeAberta}
        onExpandir={fecharAtividade}
        titulo={aula.title}
        // Só faz sentido fechar o vídeo quando ele está reduzido e atrapalhando
        // a atividade; no modo normal ele É a tela.
        onFechar={atividadeAberta ? () => setVideoFechado(true) : undefined}
      >
        <PandaVideoPlayer
          url={aula.panda_video_url}
          title={aula.title}
          locked={isLocked}
          aulaId={aula.id}
          onProgress={handleProgress}
          // O gatilho das Perguntas vai por aqui, e não por `onProgress`: este
          // chega a cada quadro (~1/s) e não grava nada. Ver `handleTempo`.
          onTempo={handleTempo}
          // As Perguntas pausam a aula: responder com o vídeo correndo atrás do
          // diálogo é o pior dos dois mundos — não se responde nem se assiste.
          // A ATIVIDADE não pausa: ali o ponto é assistir enquanto responde.
          pausado={!!perguntaAbertaId}
          // A MESMA imagem da lista da trilha. Sem isto, a tela da aula ficava
          // com o quadro escuro que o Panda usa de pôster — capa definida no
          // módulo aparecia na lista e sumia justamente onde o aluno olha mais.
          poster={imagemDaAula(aula)}
        />
      </MiniPlayerDock>
      )}

      {atividade && atividadeAberta && (
        <AtividadePlayer avaliacao={atividade} onFechar={fecharAtividade} />
      )}

      {/* A descrição NÃO acompanha a largura do vídeo. No teatro a coluna passa
          de 1024 para ~1450px, e prosa nessa largura o olho não acompanha — a
          linha fica longa demais para achar o começo da seguinte. O teto de
          leitura é dela, não da coluna. */}
      {!atividadeAberta && aula.description && (
        <p className="max-w-3xl text-muted-foreground">{aula.description}</p>
      )}

      {/* Com a atividade aberta, o resto da aula sai da tela: ela precisa da
          área inteira, e o vídeo já está no canto. O que fica de fora é só
          apresentação — o gate de conclusão continua no servidor. */}
      {!atividadeAberta && (
        <>
        {aula.materiais?.length > 0 && (
          <MaterialsList materiais={aula.materiais} bucket={ACADEMIA_MATERIALS_BUCKET}
                    onBaixado={registrarAcessoMaterial} />
        )}

        {materiaisDoModulo.length > 0 && (
          <MaterialsList
            materiais={materiaisDoModulo}
            bucket={ACADEMIA_MATERIALS_BUCKET}
            onBaixado={registrarAcessoMaterial}
            title="Materiais e livro didático do módulo"
          />
        )}

        {/* REFAZER AS PERGUNTAS DO VÍDEO.
            O gatilho automático não traz de volta pergunta já respondida — e
            não deve: quem revê a aula não pode ser interrompido de novo pela
            questão dos 2:00 que ele acertou na primeira vez. Só que, sem este
            cartão, "responder de novo" simplesmente não existia depois do
            acerto: `start_tentativa` recusa quem já passou, e é assim que tem
            de ser, porque é a aprovação que libera concluir a aula.

            Aqui o aluno refaz quantas vezes quiser, por fora do ciclo da
            tentativa (`academia.treinar_resposta`): nenhuma resposta é
            regravada, nenhuma tentativa é aberta, a aprovação não se mexe. */}
        {/* `exercicioAprovado` faz parte da condição, e não é redundante com
            `resolvidas.size`: assim que a tentativa é enviada ela deixa de
            estar `em_andamento`, `respostasDaTentativa` volta vazio e
            `resolvidas` zera. Sem ele o cartão sumia justamente para quem
            terminou tudo — o caso principal de refazer. */}
        {exercicio &&
          !isLocked &&
          perguntasOrdenadas.length > 0 &&
          (exercicioAprovado || resolvidas.size > 0) && (
          <div className="academia-vidro rounded-xl px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <ClipboardList className="mt-0.5 h-5 w-5 shrink-0 text-brl-primary" />
                <div>
                  <p className="text-base font-semibold">{exercicio.title}</p>
                  <p className="mt-0.5 text-sm text-foreground/75">
                    {exercicioAprovado || resolvidas.size === perguntasOrdenadas.length
                      ? "Você já respondeu as perguntas desta aula."
                      : `Você já respondeu ${resolvidas.size} de ${perguntasOrdenadas.length} perguntas desta aula.`}{" "}
                    Refaça quantas vezes quiser — treino não muda a sua aprovação.
                  </p>
                </div>
              </div>
              <Button variant="outline" className="gap-1.5" onClick={() => setRevisaoAberta(true)}>
                <ClipboardList className="h-4 w-4" />
                Refazer as perguntas
              </Button>
            </div>
          </div>
        )}

        {/* A atividade do professor. Cartão próprio, e não mais um botão no
            cartão das Perguntas, porque são coisas diferentes: as Perguntas
            aparecem sozinhas no meio do vídeo e são curtas; a atividade é a
            avaliação inteira, aberta por escolha do aluno, e abre com o vídeo
            reduzido para ele responder assistindo. */}
        {atividade && !isLocked && (
          <div className="academia-vidro academia-vidro-verde rounded-xl px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <PencilLine className="mt-0.5 h-5 w-5 shrink-0 text-brl-primary" />
                <div>
                  <p className="text-base font-semibold">{atividade.title}</p>
                  <p className="mt-0.5 text-sm text-foreground/75">
                    {atividade.description ??
                      "Responda com a aula rodando — o vídeo fica reduzido num canto."}
                  </p>
                </div>
              </div>
              <Button className="gap-1.5" onClick={abrirAtividade}>
                <PencilLine className="h-4 w-4" />
                Abrir atividade
              </Button>
            </div>
          </div>
        )}

        {!isCompleted && !isLocked && (
          // Tinta da marca quando o botão libera: o cartão inteiro sinaliza que
          // há uma ação disponível, em vez de só o botão sair do cinza.
          // Mesmo vidro dos cartões acima: irmãos na mesma
          // tela com tratamentos diferentes leriam como dois componentes de
          // origens diferentes. O tingido continua marcando "há ação aqui".
          <div
            className={`academia-vidro rounded-xl px-5 py-4 ${
              podeConcluir ? "academia-vidro-verde" : ""
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold">
                  {podeConcluir
                    ? "Você já pode concluir esta aula."
                    : "Assista à aula até o fim para liberar a próxima."}
                </p>
                {/* Barra além do número: o texto sozinho não dizia o quanto falta
                    para o limiar de conclusão, e era o único sinal de que
                    assistir estava sendo registrado. */}
                <div className="mt-1.5 flex max-w-xs items-center gap-2">
                  <Progress value={percentWatched} className="h-1.5 flex-1" />
                  <span className="whitespace-nowrap text-sm text-foreground/75">
                    {Math.round(percentWatched)}%
                  </span>
                </div>
              </div>
              <Button
                className="gap-2"
                disabled={!podeConcluir || markComplete.isPending}
                onClick={() =>
                  markComplete.mutate(aula.id, {
                    onSuccess: () => setCelebrar(true),
                    onError: (err: Error) =>
                      toast.error(err.message || "Não foi possível concluir a aula"),
                  })
                }
              >
                {markComplete.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Check className="h-4 w-4" />
                )}
                Concluir aula
              </Button>
            </div>
          </div>
        )}

        {/* AS PROVAS QUE ESTA AULA FECHA.
            Só na ÚLTIMA aula do módulo (ver `lib/academia/provas-da-aula`), e
            logo acima do "Próxima aula" de propósito: é exatamente ali que o
            aluno descobria o bloqueio sem entender a causa. A prova vinha
            depois, numa tela que ele já tinha fechado. */}
        {provasDoFim.length > 0 && onAbrirProva && !isLocked && (
          <div className="space-y-3">
            {provasDoFim.map((prova) => (
              <CartaoProvaDaAula
                key={prova.avaliacao.id}
                prova={prova}
                onAbrir={onAbrirProva}
              />
            ))}
          </div>
        )}

        <div className="flex items-center justify-between border-t border-border pt-4">
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5"
            disabled={!anterior}
            onClick={() => guardedNavigate(anterior)}
          >
            <ArrowLeft className="h-4 w-4" />
            Aula anterior
          </Button>
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!proxima || (!isStaff && !lock.isUnlocked(proxima.id))}
            onClick={() => guardedNavigate(proxima)}
          >
            Próxima aula
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
        </>
      )}

      {/* O modal da pergunta NÃO fecha — nem por X, nem por Esc, nem por clique
          fora. A ÚNICA saída é acertar: `PerguntasPlayer` chama `onFechar` no
          botão "Continuar a assistir a aula", que só existe depois da resposta
          certa (ou da questão sem gabarito, que ninguém pode conferir na hora).

          Era o contrário até aqui — fechar adiava a pergunta (`adiadas`) e a
          aula seguia rolando com o mal-entendido a bordo. O gate do servidor
          (`mark_aula_complete`) continua lá, mas ele cobra tarde demais: cobra
          no fim da aula, quando o trecho que a pergunta protegia já passou. A
          pergunta existe para ser respondida NAQUELE minuto, e é por isso que
          ela para o vídeo (`pausado`) e segura a tela.

          A única porta de emergência é `onIndisponivel`: se o servidor recusa a
          tentativa (sem matrícula ativa, por exemplo), não há resposta certa
          possível e prender o aluno seria prendê-lo num diálogo que ele não tem
          como resolver. Aí — e só aí — a pergunta é adiada.

          O popup de retorno do `PerguntasPlayer` segue a mesma regra: a escolha
          ali é entre responder de novo e continuar; não existe "dispensar". */}
      {/* A revisão é um diálogo COMUM: fecha por Esc, por clique fora e pelo
          X. É o oposto da pergunta do vídeo, que não fecha por nada — lá o
          diálogo É o portão; aqui o portão já foi vencido e prender o aluno
          num treino seria só maltratar quem veio estudar de novo. */}
      {exercicio && revisaoAberta && (
        <Dialog open onOpenChange={(aberto) => !aberto && setRevisaoAberta(false)}>
          <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{exercicio.title}</DialogTitle>
              <DialogDescription>
                Refazendo as perguntas da aula. Nada aqui altera a sua aprovação — é treino.
              </DialogDescription>
            </DialogHeader>
            <PerguntasRevisao
              avaliacao={exercicio}
              questoes={perguntasOrdenadas}
              onFechar={() => setRevisaoAberta(false)}
            />
          </DialogContent>
        </Dialog>
      )}

      {/* Em REVISÃO o mesmo diálogo vira o contrário do portão: fecha por Esc,
          por clique fora e pelo X. O aluno voltou o vídeo por vontade dele e
          pode desistir no meio pela mesma vontade — prendê-lo aqui seria punir
          justamente quem resolveu estudar de novo. Só o portão tranca, e ele
          tranca porque a aula seguinte depende da resposta. */}
      {exercicio && perguntaAberta && (
        <Dialog
          open={!!perguntaAbertaId}
          onOpenChange={(aberto) => {
            if (!aberto && perguntaEmTreino) setPerguntaAbertaId(null);
          }}
        >
          <DialogContent
            hideClose
            className="max-h-[90vh] max-w-2xl overflow-y-auto"
            onEscapeKeyDown={(e) => e.preventDefault()}
            onInteractOutside={(e) => e.preventDefault()}
            onPointerDownOutside={(e) => e.preventDefault()}
          >
            <AnimatePresence>
              {avisoVisivel && <AvisoSuaVez key={perguntaAbertaId} onFim={concluirAviso} />}
            </AnimatePresence>
            <DialogHeader>
              <DialogTitle>{exercicio.title}</DialogTitle>
              <DialogDescription>
                {isStaff
                  ? "Visualização da equipe: é assim que a pergunta aparece para o aluno nesta minutagem. Nada é gravado."
                  : perguntaEmTreino
                    ? "Você voltou o vídeo até esta pergunta. Refaça quantas vezes quiser — é treino, e nada aqui altera a sua aprovação."
                    : "Responda para continuar a aula — quantas tentativas precisar. O vídeo fica parado até a resposta certa."}
              </DialogDescription>
            </DialogHeader>
            <PerguntasPlayer
              // `key` pela questão E pelo modo: cada parada do vídeo é uma
              // pergunta nova, e remontar garante que nada da anterior
              // (resposta escolhida, popup, contagem de erros) atravesse para
              // esta. O modo entra na chave porque a MESMA questão pode voltar
              // como treino depois de ter sido o portão.
              key={`${perguntaAberta.id}:${perguntaEmTreino ? "treino" : "portao"}`}
              avaliacao={exercicio}
              questao={perguntaAberta}
              treino={perguntaEmTreino}
              ordem={{
                atual: perguntasOrdenadas.findIndex((q) => q.id === perguntaAberta.id) + 1,
                total: perguntasOrdenadas.length,
              }}
              ultimaPendente={ehUltimaPendente}
              parada={paradaDaPerguntaAberta}
              onProximaDaParada={proximaDaParada ? irParaProximaDaParada : undefined}
              onResolvida={(id) =>
                setResolvidasAgora((atual) => new Set(atual).add(id))
              }
              onFechar={fecharPergunta}
              onAprovado={() => setAdiadas(new Set())}
              // Servidor recusou a tentativa (sem matrícula ativa, por exemplo).
              // Adia esta pergunta para o diálogo não reabrir num laço.
              onIndisponivel={() => adiarPergunta(perguntaAberta.id)}
            />
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}
