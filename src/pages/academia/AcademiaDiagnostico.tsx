import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Hourglass,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { rotuloDoBloco } from "@/lib/academia/rotulo-do-bloco";
import { useVanguardConfetti } from "@/lib/useVanguardConfetti";
import { ACADEMIA_CONFETTI_COLORS } from "@/lib/academia/marca";
import { QuestionCard } from "@/components/diagnostico/QuestionCard";
import { FaixaJornada } from "@/components/academia/FaixaJornada";
import { mapInputType, rawScoreDe, respondida, toPergunta } from "@/lib/academia/diagnostico-input";
import { useDiagnosticoNavegacao } from "@/hooks/useDiagnosticoNavegacao";
import {
  useAtalhoTestePreencherDiagnostico,
  useAtualizarPosicao,
  useConcluirDiagnostico,
  useDiagnosticoBlocos,
  useDiagnosticoRespostas,
  useDiagnosticoSessao,
  useIniciarDiagnostico,
  useSalvarResposta,
} from "@/hooks/academia/useAcademiaDiagnostico";
import { useMinhaMatricula } from "@/hooks/academia/useAcademiaJornada";
import { estadoDoRelatorio, estadoTelaDiagnostico } from "@/lib/academia/estado-tela-diagnostico";
import { OndaXmb } from "@/components/academia/OndaXmb";
import { useMeuRelatorio } from "@/hooks/academia/useAcademiaRelatorio";
import { useMinhaJornada } from "@/hooks/academia/useAcademiaJornada";
import { useMinhaDevolutiva } from "@/hooks/academia/useAcademiaReunioes";
import { baixarRelatorioDiagnosticoPdf } from "@/components/academia/pdf/RelatorioDiagnosticoPdf";

/** Espera antes de gravar texto livre, para não mandar um POST por tecla. */
const DEBOUNCE_TEXTO_MS = 600;

/**
 * Diagnóstico empresarial do aluno.
 *
 * Reusa `QuestionCard` e todos os inputs de `src/components/diagnostico/` — eles
 * são puros (recebem `pergunta`, `value`, `onChange` e não tocam em Supabase),
 * então o único trabalho é adaptar a linha do banco (ver
 * `src/lib/academia/diagnostico-input.ts`).
 */
export default function AcademiaDiagnostico() {
  const navigate = useNavigate();
  const { data: matricula } = useMinhaMatricula();
  const { data: blocos, isLoading } = useDiagnosticoBlocos();
  const { data: sessao } = useDiagnosticoSessao();
  const iniciar = useIniciarDiagnostico();
  const { data: respostasSalvas } = useDiagnosticoRespostas(sessao?.id ?? null);
  const salvarResposta = useSalvarResposta();
  const atualizarPosicao = useAtualizarPosicao();
  const concluir = useConcluirDiagnostico();
  const pular = useAtalhoTestePreencherDiagnostico();

  const [blocoIdx, setBlocoIdx] = useState(0);
  const [perguntaIdx, setPerguntaIdx] = useState(0);
  const [respostas, setRespostas] = useState<Record<string, unknown>>({});

  // Confete só no instante da conclusão.
  //
  // Reparar que o gatilho é um state efêmero, e NÃO `sessao.status`: a tela de
  // resultado é o estado permanente desta rota, então prender o confete ao
  // status faria ele estourar toda vez que o aluno reabrisse o diagnóstico —
  // de comemoração viraria tique.
  const [celebrar, setCelebrar] = useState(false);
  useVanguardConfetti(celebrar, {
    colors: ACADEMIA_CONFETTI_COLORS,
    duration: 3000,
    initialParticleCount: 120,
    autoDismissMs: 3200,
    onAutoDismiss: () => setCelebrar(false),
  });
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendenteRef = useRef<{ perguntaId: string; value: unknown; inputType: string } | null>(null);

  const publicados = useMemo(
    () => (blocos ?? []).filter((b) => b.is_published && b.perguntas.length > 0),
    [blocos],
  );

  // Abre a sessão no primeiro acesso. A RPC retoma a existente, então chamar
  // mais de uma vez não cria duplicata.
  useEffect(() => {
    if (sessao || iniciar.isPending || !matricula) return;
    if (matricula.etapa === "boas_vindas") return;
    iniciar.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao, matricula]);

  useEffect(() => {
    if (respostasSalvas) setRespostas(respostasSalvas);
  }, [respostasSalvas]);

  const concluido = sessao?.status === "concluido";
  // Lido dentro do getter acima, que roda no instante do evento.
  const concluidoRef = useRef(concluido);
  concluidoRef.current = concluido;

  // Mesmo auto-avanço e atalhos de teclado do Insight 360 do Vanguard. O estado
  // é publicado por ref porque os handlers abaixo só existem depois dos early
  // returns desta página; o hook lê no instante da tecla.
  const navRef = useRef<{
    tipoAtual: string | null;
    opcoesAtuais: unknown[];
    podeAvancar: boolean;
    avancar: () => void;
    voltar: () => void;
    responder: (v: unknown) => void;
  }>({
    tipoAtual: null,
    opcoesAtuais: [],
    podeAvancar: false,
    avancar: () => {},
    voltar: () => {},
    responder: () => {},
  });

  const { responderComAvanco } = useDiagnosticoNavegacao(() => ({
    tipoAtual: navRef.current.tipoAtual,
    opcoesAtuais: navRef.current.opcoesAtuais,
    // libera o acesso direto á trilha
        podeAvancar: () => navRef.current.podeAvancar,
    avancar: () => navRef.current.avancar(),
    voltar: () => navRef.current.voltar(),
    responder: (v) => navRef.current.responder(v),
    desabilitado: concluidoRef.current || navRef.current.tipoAtual === null,
  }));

  const flush = () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
    const p = pendenteRef.current;
    if (!p) return;
    pendenteRef.current = null;
    salvarResposta.mutate({
      perguntaId: p.perguntaId,
      value: p.value,
      rawScore: rawScoreDe(p.inputType, p.value),
    });
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // A regra de o que mostrar vive em `estadoTelaDiagnostico`, com teste: a
  // versão anterior espalhava guards soltos aqui e um deles deixava passar quem
  // não tem matrícula — o questionário aparecia e cada resposta ia para o vazio.
  const estadoTela = estadoTelaDiagnostico({
    carregando: isLoading,
    matricula,
    blocosPublicados: publicados.length,
    sessao,
    iniciando: iniciar.isPending,
  });

  if (estadoTela === "sem_matricula") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <ClipboardList className="h-10 w-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Esta tela é do aluno</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Você está vendo o diagnóstico sem uma matrícula na Academia, então não há
          onde gravar respostas. Para conferir o questionário de verdade, entre com
          uma conta de aluno.
        </p>
      </div>
    );
  }

  if (estadoTela === "abrindo_sessao") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Abrindo seu diagnóstico…</p>
      </div>
    );
  }

  if (estadoTela === "aguardando_boas_vindas") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <ClipboardList className="h-10 w-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Comece pelas boas-vindas</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Assista aos vídeos de apresentação antes de preencher o diagnóstico.
        </p>
        <Button size="sm" onClick={() => navigate("/academia/boas-vindas")}>
          Ir para as boas-vindas
        </Button>
      </div>
    );
  }

  if (estadoTela === "sem_conteudo") {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <ClipboardList className="h-10 w-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Diagnóstico em preparação</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          O questionário ainda não foi publicado. Você será avisado quando estiver pronto.
        </p>
      </div>
    );
  }

  if (estadoTela === "concluido" && sessao) {
    return <ResultadoDiagnostico sessao={sessao} />;
  }

  const bloco = publicados[Math.min(blocoIdx, publicados.length - 1)];
  const pergunta = bloco.perguntas[Math.min(perguntaIdx, bloco.perguntas.length - 1)];

  const totalPerguntas = publicados.reduce((acc, b) => acc + b.perguntas.length, 0);
  const respondidas = publicados
    .flatMap((b) => b.perguntas)
    .filter((q) => respondida(respostas[q.id])).length;
  const percentual = totalPerguntas > 0 ? Math.round((respondidas / totalPerguntas) * 100) : 0;

  const registrar = (value: unknown) => {
    setRespostas((r) => ({ ...r, [pergunta.id]: value }));

    // Texto livre grava com debounce; o resto grava na hora, porque é um clique
    // único e o aluno pode avançar imediatamente.
    const ehTexto = ["texto", "text"].includes(pergunta.input_type);
    if (ehTexto) {
      pendenteRef.current = { perguntaId: pergunta.id, value, inputType: pergunta.input_type };
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(flush, DEBOUNCE_TEXTO_MS);
      return;
    }
    salvarResposta.mutate({
      perguntaId: pergunta.id,
      value,
      rawScore: rawScoreDe(pergunta.input_type, value),
    });
  };

  const ehUltimaGlobal =
    blocoIdx === publicados.length - 1 && perguntaIdx === bloco.perguntas.length - 1;
  const podeAvancar = !pergunta.is_required || respondida(respostas[pergunta.id]);

  const irPara = (b: number, q: number) => {
    flush();
    setBlocoIdx(b);
    setPerguntaIdx(q);
    atualizarPosicao.mutate({ blocoId: publicados[b].id, questionIndex: q });
  };

  const avancar = () => {
    if (perguntaIdx < bloco.perguntas.length - 1) return irPara(blocoIdx, perguntaIdx + 1);
    if (blocoIdx < publicados.length - 1) return irPara(blocoIdx + 1, 0);
  };

  const voltar = () => {
    if (perguntaIdx > 0) return irPara(blocoIdx, perguntaIdx - 1);
    if (blocoIdx > 0) return irPara(blocoIdx - 1, publicados[blocoIdx - 1].perguntas.length - 1);
  };

  const cfgPergunta = (pergunta.config ?? {}) as Record<string, unknown>;
  navRef.current = {
    tipoAtual: mapInputType(pergunta.input_type),
    opcoesAtuais: (cfgPergunta.opcoes ?? cfgPergunta.options ?? []) as unknown[],
    podeAvancar,
    avancar,
    voltar,
    responder: registrar,
  };

  const enviar = () => {
    flush();
    const faltando = publicados
      .flatMap((b) => b.perguntas)
      .filter((q) => q.is_required && !respondida(respostas[q.id]));
    if (faltando.length > 0) {
      toast.error(`Ainda faltam ${faltando.length} pergunta(s) obrigatória(s).`);
      return;
    }
    // Pequeno atraso: o último save pode estar em voo, e a RPC recusa se a
    // resposta ainda não chegou.
    setTimeout(() => concluir.mutate(undefined, { onSuccess: () => setCelebrar(true) }), 250);
  };

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      <FaixaJornada
        titulo="Diagnóstico da sua empresa"
        percentual={percentual}
        resumo={`${respondidas} de ${totalPerguntas}`}
      />
      <p className="-mt-2 text-sm text-muted-foreground">
        Suas respostas definem o plano de estudo que o consultor vai montar com você.
      </p>

      {matricula?.atalho_teste && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-dashed border-amber-400 bg-amber-50 px-4 py-3 dark:bg-amber-950/30">
          <p className="text-sm text-amber-800 dark:text-amber-200">
            Conta de teste: preenche as 50 perguntas com Financeiro como a área mais fraca e conclui o diagnóstico.
          </p>
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5"
            disabled={pular.isPending}
            onClick={() => pular.mutate(undefined, { onSuccess: () => setCelebrar(true) })}
          >
            {pular.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
            Pular perguntas
          </Button>
        </div>
      )}

      <nav className="flex flex-wrap gap-2">
        {publicados.map((b, i) => {
          const respondidasNoBloco = b.perguntas.filter((q) => respondida(respostas[q.id])).length;
          const completo = respondidasNoBloco === b.perguntas.length;
          return (
            <button
              key={b.id}
              type="button"
              onClick={() => irPara(i, 0)}
              className={cn(
                "flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs transition-colors",
                // Sólido = bloco em que você está; tinta = respondido; neutro =
                // pendente. Mesma regra das aulas na trilha.
                i === blocoIdx
                  ? "border-brl-primary bg-brl-primary text-white font-medium"
                  : completo
                    ? "border-brl-primary/30 bg-brl-primary/10 text-brl-primary hover:bg-brl-primary/20"
                    : "border-border hover:bg-muted/50",
              )}
            >
              {completo && <CheckCircle2 className="h-3.5 w-3.5" />}
              {/* O card mostra o nome da ESPECIALIDADE que atende o bloco, e
                  não o título cru: o título do banco é a entrada de
                  `area_do_titulo` e não pode ser renomeado sem quebrar a
                  escolha do consultor. Ver `rotulo-do-bloco.ts`. */}
              {rotuloDoBloco(b.title)}
              <span className={i === blocoIdx ? "text-white/70" : "text-muted-foreground"}>
                {respondidasNoBloco}/{b.perguntas.length}
              </span>
            </button>
          );
        })}
      </nav>

      {/* `AnimatePresence` + `key` na pergunta.
          O `QuestionCard` já traz uma entrada spring pronta, mas ela só rodava
          na PRIMEIRA pergunta: sem key, o React reaproveitava o mesmo
          componente e apenas trocava as props, então da segunda em diante a
          troca era um corte seco. Com a key, cada pergunta entra de verdade —
          e o `mode="wait"` garante que a anterior saia antes, sem as duas se
          sobreporem. Mesmo padrão do `DiagnosticoRapido` do Vanguard. */}
      <AnimatePresence mode="wait">
        <QuestionCard
          key={pergunta.id}
          pergunta={toPergunta(pergunta)}
          numero={perguntaIdx + 1}
          total={bloco.perguntas.length}
          value={respostas[pergunta.id]}
          onChange={responderComAvanco}
        />
      </AnimatePresence>

      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={blocoIdx === 0 && perguntaIdx === 0}
          onClick={voltar}
        >
          <ArrowLeft className="h-4 w-4" />
          Anterior
        </Button>

        {ehUltimaGlobal ? (
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!podeAvancar || concluir.isPending}
            onClick={enviar}
          >
            {concluir.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            Concluir diagnóstico
          </Button>
        ) : (
          <Button size="sm" className="gap-1.5" disabled={!podeAvancar} onClick={avancar}>
            Próxima
            <ArrowRight className="h-4 w-4" />
          </Button>
        )}
      </div>

      {!podeAvancar && (
        <p className="text-center text-xs text-amber-600">Esta pergunta é obrigatória.</p>
      )}
    </div>
  );
}

const NIVEL_LABELS: Record<string, string> = {
  inicial: "Inicial",
  repetivel: "Repetível",
  definido: "Definido",
  gerenciado: "Gerenciado",
  otimizado: "Otimizado",
};

function ResultadoDiagnostico({
  sessao,
}: {
  // `overall_score` e `maturity_level` continuam no tipo porque a sessão é
  // passada inteira, mas a tela NÃO OS MOSTRA mais — ver o cartão abaixo.
  sessao: { id: string; overall_score: number | null; maturity_level: string | null };
}) {
  const navigate = useNavigate();
  const semMovimento = useReducedMotion();
  // Só volta preenchido depois que alguém do time liberar — quem filtra é a
  // RPC, no servidor.
  //
  // `isLoading` importa: sem ele, a tela pisca o cartão "estamos preparando"
  // por um instante antes de a resposta chegar, e quem já tem o relatório vê
  // uma promessa de espera que não é dele.
  const { data: relatorio, isLoading: relatorioCarregando } = useMeuRelatorio();
  // A tela precisa saber da reunião para não se contradizer: o relatório abre
  // na liberação pela equipe (antes ou depois da devolutiva), e o cartão da
  // reunião tem os próprios três tempos — antes de marcar, marcada, realizada.
  const { data: devolutiva } = useMinhaDevolutiva();
  const { data: jornada } = useMinhaJornada();

  // "A devolutiva já aconteceu?" vem do SERVIDOR. Antes era calculado aqui com
  // `Date.now()`, e a mesma pergunta é respondida no banco com o fuso de
  // Brasília — um aluno com o relógio do computador errado via uma coisa na
  // tela e o servidor respondia outra.
  const devolutivaPassou = jornada?.devolutiva_ok ?? false;

  // A trilha está REALMENTE aberta? É o carimbo do servidor, e não "concluiu o
  // diagnóstico". Esta tela dizia "já pode começar a trilha" logo depois do
  // diagnóstico, o que passou a ser mentira: a trilha abre com o relatório
  // aprovado, depois da devolutiva.
  const trilhaAberta = !!jornada?.abas?.includes("trilha");
  const estadoRelatorio = estadoDoRelatorio({
    carregando: relatorioCarregando,
    relatorio: relatorio?.relatorio,
  });

  // O RANKING POR ÁREA SAIU DAQUI, e junto saiu uma divergência silenciosa:
  // esta tela ordenava por `weighted_score` (0-100, com o peso do bloco) e o
  // gerador do relatório ordena por `raw_score` (1-5, cru). Com qualquer peso
  // diferente de 1.0 os dois discordavam, e a "prioridade" que o aluno via não
  // era a que o professor lia no relatório. Onde a área mais fraca ainda é
  // necessária — a preparação para a reunião e a escolha do professor
  // especialista — o cálculo é um só e está no servidor
  // (`academia.area_da_dor`), sobre `raw_score`.

  // A ordem em que as coisas entram é a ordem em que o olho deve lê-las: a
  // confirmação primeiro, o relatório a caminho depois, e o convite para
  // agendar por último — porque é a próxima ação, e é o que deve ficar.
  // Formato sempre igual — devolver `{}` num dos ramos faria o spread virar uma
  // união de tipos e o TypeScript recusar.
  const SUAVE = [0.16, 1, 0.3, 1] as [number, number, number, number];
  const entrada = (indice: number) => ({
    initial: semMovimento ? (false as const) : { opacity: 0, y: 14 },
    animate: { opacity: 1, y: 0 },
    transition: semMovimento
      ? { duration: 0 }
      : { duration: 0.35, delay: 0.15 + indice * 0.12, ease: SUAVE },
  });

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 md:p-6">
      {/* A nota é o resultado do esforço todo — merece o bloco da marca, e não
          mais um cartão branco igual aos outros. */}
      <motion.div
        {...entrada(0)}
        // `relative overflow-hidden` porque a onda mora aqui dentro: sem o
        // recorte, as fitas vazam pelas quinas arredondadas do cartão.
        className="relative overflow-hidden rounded-xl bg-brl-band px-5 pb-16 pt-6 text-center text-brl-band-foreground"
      >
        {/* A ONDA DO XMB, a mesma da faixa de disciplina na Trilha.
            O cartão é do mesmo tipo — bloco escuro da marca com texto branco —
            e a onda é feita para exatamente esse fundo: fitas brancas quase
            transparentes sobre verde escuro é o que as referências do PS3
            mostram.
            `pb-16` e não `py-6`: a onda precisa de um lugar ONDE O TEXTO NÃO
            ESTÁ. É a mesma lição que a faixa da Trilha custou — lá o título
            dividia espaço com as fitas e o contraste dele caiu de 7,09:1 para
            1,66:1, porque a composição `lighter` SOMA as fitas onde elas se
            cruzam. Nenhuma máscara resolve isso; o que resolve é o cartão
            crescer por baixo e a onda morar ali.
            A interação vem de graça: o `OndaXmb` ouve o ponteiro na janela e
            reage quando ele está sobre a faixa, então passar o mouse pelo
            cartão distorce as fitas. */}
        <span aria-hidden className="pointer-events-none absolute inset-0">
          {/* O degradê sobe da base e morre em um terço do cartão. */}
          <span className="absolute inset-x-0 bottom-0 block h-1/3 bg-gradient-to-t from-white/[0.14] to-transparent" />
          {/* A onda atravessa o cartão INTEIRO: ela entra em cima à esquerda e
              sai embaixo à direita, e uma diagonal só se lê se tiver altura
              para descer. */}
          <span className="absolute inset-0 block">
            <OndaXmb />
          </span>
        </span>

        {/* O conteúdo sobe para cima da onda. Sem isto ele entra na mesma
            camada e a ordem passa a depender do DOM. */}
        <span className="relative block">
        <CheckCircle2 className="mx-auto h-10 w-10" />
        <h1 className="mt-2 text-2xl font-semibold">Diagnóstico concluído</h1>
        {/* NENHUMA NOTA AQUI, e isso é o ponto da tela.
            Antes este cartão trazia a maturidade geral em % e o nível, e logo
            abaixo vinha a lista de áreas da pior para a melhor. O aluno lia o
            próprio resultado sozinho e chegava na devolutiva com as conclusões
            já formadas — que é o contrário do que a reunião serve. Quem
            interpreta o resultado é o professor, na conversa. */}
        <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/90">
          {estadoRelatorio === "pronto"
            ? "Seu relatório já foi liberado e está aqui embaixo."
            : "Suas respostas já estão com a equipe. Um consultor da BRL está montando o seu relatório — e é ele quem vai conduzir a sua devolutiva."}
        </p>
        </span>
      </motion.div>


      {/* O relatório do diagnóstico.
          Aparece ANTES do convite da devolutiva porque é o que dá conteúdo à
          conversa: o aluno lê o documento e chega na reunião sabendo do que se
          trata.

          MUDANÇA DE POSTURA: antes, enquanto o relatório estivesse em rascunho,
          esta área ficava VAZIA — a ideia era não cobrar uma espera que o aluno
          não pode resolver. Na prática o silêncio dizia outra coisa: que não
          havia documento nenhum vindo. Quem acabou de responder um diagnóstico
          inteiro precisa saber que aquilo virou alguma coisa, quem está
          cuidando e o que vai chegar. */}
      {estadoRelatorio === "preparando" && (
        <motion.section
          {...entrada(1)}
          className="academia-vidro academia-vidro-verde overflow-hidden rounded-xl"
        >
          <div className="flex items-start gap-3 p-4">
            {/* Ampulheta, e não spinner: isto não é carregamento de tela, é uma
                espera de dias com uma pessoa do outro lado. */}
            <Hourglass className="mt-0.5 h-5 w-5 shrink-0 text-brl-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold">Seu relatório está sendo preparado</p>
              <p className="mt-1 text-sm leading-relaxed text-foreground/75">
                A partir das suas respostas montamos um documento com o retrato da sua
                empresa e as prioridades dos próximos meses. Um consultor da BRL analisa,
                ajusta e aprova antes de liberar — é ele quem vai conduzir a sua
                devolutiva.
              </p>
              {/* A RPC `meu_relatorio_diagnostico` devolve o relatório assim que
                  a equipe clica em "Liberar para o aluno" — sem esperar o
                  horário da devolutiva (20260915120000). A promessa aqui
                  acompanha o servidor. */}
              <p className="mt-2.5 text-sm font-medium">
                Ele fica disponível para download aqui assim que o consultor liberar.
              </p>
            </div>
          </div>
        </motion.section>
      )}

      {estadoRelatorio === "pronto" && relatorio && (
        <motion.section
          {...entrada(1)}
          className="academia-vidro academia-vidro-verde overflow-hidden rounded-xl"
        >
          <div className="flex items-start gap-3 p-4">
            <FileText className="mt-0.5 h-5 w-5 shrink-0 text-brl-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="text-base font-semibold">Seu relatório do diagnóstico</p>
              <p className="mt-1 text-sm leading-relaxed text-foreground/75">
                {/* Sem citar a devolutiva no tempo verbal: o relatório abre na
                    liberação, que pode vir antes ou depois da reunião. */}
                Escrito a partir das suas respostas e revisado por um consultor da BRL.
                Guarde: é o retrato de onde a sua empresa estava ao começar.
              </p>
              <Button
                className="mt-3 gap-1.5"
                onClick={() => baixarRelatorioDiagnosticoPdf(relatorio.relatorio)}
              >
                <Download className="h-4 w-4" />
                Baixar o PDF
              </Button>
            </div>
          </div>
        </motion.section>
      )}

      {/* O que vem depois. Sem isto o aluno sai da tela sabendo a nota e sem
          saber que existe uma reunião — que é a entrega principal do programa.
          Fica colado no botão da trilha porque a última linha existe para
          desarmar a leitura de "então devo esperar": a trilha está liberada
          desde já. */}
      <motion.section
        {...entrada(2)}
        className="academia-vidro academia-vidro-verde overflow-hidden rounded-xl"
      >
        <div className="flex items-start gap-3 p-4">
          <CalendarClock className="mt-0.5 h-5 w-5 shrink-0 text-brl-primary" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="text-base font-semibold">Sua devolutiva</p>
            {/* `foreground/75` e um degrau maior de corpo: em `muted-foreground`
                a 12px, este parágrafo ficava quase invisível — ele é o texto
                mais miúdo da tela E o único que fica sobre superfície
                translúcida com a varredura passando por trás. */}
            {/* Três tempos, porque a mesma tela é vista em três momentos:
                antes de marcar, depois de marcar e depois da conversa. */}
            <p className="mt-1 text-sm leading-relaxed text-foreground/75">
              {devolutivaPassou
                ? "Ela já aconteceu. O relatório acima é o registro do ponto de partida da sua empresa."
                : devolutiva
                  ? "Já está marcada. Na tela de Reuniões você vê o horário, entra pelo link e confere o que levar para a conversa."
                  : "Uma reunião de 1 hora com um consultor especialista, que vai abrir o seu resultado com você e montar o plano de estudo dos próximos 6 meses. Ela acontece a partir de 3 dias depois do diagnóstico, que é o tempo de o consultor analisar suas respostas antes da conversa."}
            </p>
            {!devolutivaPassou && (
              <Button
                size="sm"
                variant="outline"
                className="mt-2.5 gap-1.5 border-brl-primary/40"
                onClick={() => navigate("/academia/reunioes")}
              >
                <CalendarClock className="h-3.5 w-3.5" />
                {devolutiva ? "Ver minha reunião" : "Escolher horário"}
              </Button>
            )}
            {/* A frase acompanha o portão de verdade. Antes ela dizia "já pode
                começar a trilha" assim que o diagnóstico terminava — e a trilha
                só abre com o relatório aprovado, depois da conversa. */}
            <p className="mt-2.5 text-sm font-medium">
              {trilhaAberta
                ? "Sua trilha está aberta."
                : devolutivaPassou
                  ? "Assim que o consultor liberar o seu relatório, a trilha abre."
                  : "Depois da conversa, e com o relatório em mãos, a sua trilha abre."}
            </p>
          </div>
        </div>
      </motion.section>

      {/* O botão só aparece quando a trilha está DE FATO aberta.
          Ele era incondicional — escrito quando concluir o diagnóstico abria a
          trilha na hora. Com o portão novo, ele levaria o aluno direto para uma
          tela de cadeado, que é o pior tipo de convite: o produto oferece e
          depois recusa. */}
      {trilhaAberta && (
        <div className="flex justify-center">
          <Button size="sm" className="gap-1.5" onClick={() => navigate("/academia/trilha")}>
            Ir para a trilha
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      )}
    </div>
  );
}
