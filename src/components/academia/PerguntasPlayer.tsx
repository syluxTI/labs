import { useEffect, useState } from "react";
import { AlertCircle, ArrowRight, Check, Loader2, PlayCircle, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { descreverMinutagem } from "@/lib/academia/minutagem";
import { StepperDaParada, type PassoDaParada } from "./StepperDaParada";
import { segundosDaQuestao } from "@/lib/academia/gatilho-perguntas";
import { QuestaoInput, respostaPreenchida } from "./QuestaoInput";
import {
  useStartTentativa,
  useSubmitTentativa,
  useTreinarResposta,
  useVerificarResposta,
  type Avaliacao,
  type QuestaoPublica,
  type VerificacaoResposta,
} from "@/hooks/academia/useAcademiaAvaliacoes";

interface PerguntasPlayerProps {
  avaliacao: Avaliacao;
  /**
   * A ÚNICA questão desta interrupção — a que o vídeo acabou de alcançar.
   *
   * Quem escolhe é a `AcademiaAulaPane`, por `proximaPerguntaAlcancada`: cada
   * questão tem a sua minutagem, então cada uma é uma parada independente do
   * vídeo. Não há navegação entre questões aqui de propósito — quem leva o
   * aluno à pergunta seguinte é o próprio vídeo, quando chegar no minuto dela.
   */
  questao: QuestaoPublica;
  /** Posição desta questão no conjunto, só para o aluno se situar. */
  ordem?: { atual: number; total: number };
  parada?: PassoDaParada[];
  onProximaDaParada?: () => void;
  /**
   * Não sobra nenhuma outra pendente: acertar esta fecha a tentativa e registra
   * a aprovação, que é o que libera concluir a aula.
   */
  ultimaPendente: boolean;
  /** Acertou (ou registrou, quando não há gabarito) — não perguntar de novo. */
  onResolvida: (questaoId: string) => void;
  /** Voltar ao vídeo. */
  onFechar: () => void;
  /** A tentativa foi aprovada — quem monta decide o que liberar. */
  onAprovado?: () => void;
  /**
   * As Perguntas não podem ser respondidas agora (sem matrícula ativa,
   * tentativa recusada pelo servidor). Quem monta usa isto para não deixar o
   * aluno preso num diálogo que ele não consegue resolver.
   */
  onIndisponivel?: () => void;
  /**
   * TREINO: o aluno voltou o vídeo e cruzou de novo o ponto de uma pergunta
   * que já respondeu.
   *
   * Muda três coisas, e as três pelo mesmo motivo — a nota que vale já está
   * registrada e refazer não pode mexer nela, nem para melhor nem para pior:
   *
   *   1. a conferência vai por `academia.treinar_resposta`, que não grava
   *      resposta, não abre tentativa e não toca em `passed`;
   *   2. nenhuma tentativa é aberta — `start_tentativa` recusaria quem já foi
   *      aprovado, e é assim que tem de ser;
   *   3. errar NÃO prende. O portão desta pergunta já foi vencido; segurar o
   *      vídeo de novo seria transformar revisão em prova.
   */
  treino?: boolean;
}

/**
 * Uma pergunta que interrompe a videoaula no minuto marcado.
 *
 * É a terceira irmã de `AvaliacaoPlayer` e `AtividadePlayer`, e a diferença é
 * de PROPÓSITO, não de estilo:
 *
 * - `AvaliacaoPlayer` serve PROVA: responde tudo, corrige no envio, a nota é o
 *   resultado. Errar faz parte.
 * - `AtividadePlayer` serve ESTUDO: todas as questões na tela, cada uma com
 *   "Verificar", e o aluno segue tendo acertado ou não.
 * - Este serve PORTÃO: uma questão, conferida na hora, e errar não passa.
 *   Tentativas ILIMITADAS — o objetivo não é medir, é não deixar o aluno voltar
 *   ao vídeo carregando um mal-entendido que o resto da aula assume resolvido.
 *
 * O retorno vem em popup com a explicação DAQUELA alternativa, porque é a única
 * coisa que importa naquele segundo. Errou: "Responder de novo", que zera a
 * escolha. Acertou: "Continuar a assistir a aula".
 *
 * A tentativa fica `em_andamento` enquanto o aluno erra — `verificar_resposta`
 * regrava a mesma linha de `respostas` a cada vez, então nenhuma tentativa é
 * queimada e `max_attempts` nunca entra em jogo. O envio só acontece na última
 * pendente, com tudo certo.
 *
 * Com `treino`, é o MESMO componente servindo ao oposto: a pergunta que o aluno
 * reencontrou ao voltar o vídeo. Continua sendo uma questão de cada vez, na
 * minutagem dela, com a mesma explicação no popup — o que sai é o portão. Ver
 * a prop.
 *
 * O gabarito NUNCA está aqui: cada conferência é uma ida a
 * `academia.verificar_resposta` (ou `treinar_resposta`), que devolve só a
 * explicação da opção marcada (`questoes_publicas` não traz `answer` nem o mapa
 * inteiro de explicações).
 */
export function PerguntasPlayer({
  avaliacao,
  questao,
  ordem,
  parada = [],
  onProximaDaParada,
  ultimaPendente,
  onResolvida,
  onFechar,
  onAprovado,
  onIndisponivel,
  treino = false,
}: PerguntasPlayerProps) {
  const startTentativa = useStartTentativa();
  const verificar = useVerificarResposta();
  const treinar = useTreinarResposta();
  const submit = useSubmitTentativa();

  const [tentativaId, setTentativaId] = useState<string | null>(null);
  const [valor, setValor] = useState<unknown>(undefined);
  const [feedback, setFeedback] = useState<VerificacaoResposta | null>(null);
  /** Quantas vezes o aluno já errou ESTA questão. Não limita nada. */
  const [erros, setErros] = useState(0);
  const [verificando, setVerificando] = useState(false);
  const [erroFatal, setErroFatal] = useState<string | null>(null);

  // `start_tentativa` RETOMA a tentativa aberta em vez de criar outra, então
  // remontar o player a cada parada do vídeo é de graça em termos de dados: as
  // respostas das perguntas anteriores continuam lá.
  //
  // Em treino não há tentativa nenhuma para abrir: `treinar_resposta` corrige
  // por fora do ciclo. Pedir uma aqui seria pedir justamente o que o servidor
  // recusa de quem já passou — e a recusa cairia em `onIndisponivel`, fechando
  // a revisão que o aluno acabou de pedir.
  useEffect(() => {
    if (treino || tentativaId || startTentativa.isPending) return;
    startTentativa.mutate(avaliacao.id, {
      onSuccess: setTentativaId,
      onError: (err: Error) => {
        setErroFatal(err.message || "Não foi possível abrir a pergunta.");
        onIndisponivel?.();
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avaliacao.id]);

  // Trocar de questão (o vídeo chegou na parada seguinte) limpa a anterior.
  useEffect(() => {
    setValor(undefined);
    setFeedback(null);
    setErros(0);
  }, [questao.id]);

  const conferir = async () => {
    if (!treino && !tentativaId) return;
    setVerificando(true);
    try {
      const r = treino
        ? await treinar.mutateAsync({ questaoId: questao.id, value: valor ?? null })
        : await verificar.mutateAsync({
            tentativaId: tentativaId!,
            questaoId: questao.id,
            value: valor ?? null,
          });
      setFeedback(r);

      if (r.is_correct === false) {
        setErros((n) => n + 1);
        return;
      }

      // Treino não resolve nada e não fecha nada: a questão já estava
      // resolvida antes de o aluno voltar o vídeo, e a tentativa que a
      // registrou já foi enviada.
      if (treino) return;

      // Acertou — ou é questão sem gabarito, que ninguém pode conferir na hora
      // e por isso não tranca (dissertativa, comprovação: quem julga é uma
      // pessoa). Nos dois casos a questão sai do caminho.
      onResolvida(questao.id);

      // Só a ÚLTIMA pendente fecha a tentativa. Fechar antes deixaria as
      // perguntas seguintes sem tentativa aberta para gravar a resposta; não
      // fechar nunca deixaria a aula sem aprovação, e `mark_aula_complete`
      // recusaria a conclusão para sempre.
      if (ultimaPendente) {
        const resultado = await submit.mutateAsync(tentativaId);
        if (resultado.passed === true) onAprovado?.();
      }
    } catch {
      // Os hooks já mostram o toast. O `catch` existe para a rejeição não
      // escapar como "Uncaught (in promise)" — o que apareceria só no console e
      // deixaria o aluno olhando um botão girando. Ele fica na mesma pergunta.
    } finally {
      setVerificando(false);
    }
  };

  /** Zera a alternativa escolhida e devolve a pergunta em branco. */
  const responderDeNovo = () => {
    setFeedback(null);
    setValor(undefined);
  };

  if (erroFatal) {
    return (
      <div className="space-y-3 py-8 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">{erroFatal}</p>
        <Button variant="outline" size="sm" onClick={onFechar}>
          Voltar para a aula
        </Button>
      </div>
    );
  }

  if (!treino && (startTentativa.isPending || !tentativaId)) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Preparando a pergunta…
      </div>
    );
  }

  const acertou = feedback?.is_correct === true;
  const errou = feedback?.is_correct === false;

  const passosDaParada = parada.map((p) =>
    p.id === questao.id ? { ...p, feito: p.feito || acertou } : p,
  );
  const segundosDaParada = segundosDaQuestao(questao, avaliacao);

  return (
    <div className="space-y-5">
      {passosDaParada.length > 1 && (
        <StepperDaParada
          passos={passosDaParada}
          atualId={questao.id}
          minutagem={segundosDaParada != null ? descreverMinutagem(segundosDaParada) : null}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          {ordem ? `Pergunta ${ordem.atual} de ${ordem.total}` : "Pergunta da aula"}
          {questao.trigger_at_seconds != null &&
            ` · marcada aos ${descreverMinutagem(questao.trigger_at_seconds)}`}
        </span>
        <span>{treino ? "Treino · não muda a sua aprovação" : "Tentativas ilimitadas"}</span>
      </div>

      {avaliacao.instructions && (
        <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
          {avaliacao.instructions}
        </p>
      )}

      <div className="space-y-2">
        <h3 className="text-base font-medium leading-relaxed">{questao.text}</h3>
        {questao.description && (
          <p className="text-sm text-muted-foreground">{questao.description}</p>
        )}
      </div>

      {/* Com letra em cada alternativa: a explicação que vem no popup fala
          delas pela letra, e sem elas o aluno tem que contar de cima. */}
      <QuestaoInput
        questao={questao}
        value={valor}
        onChange={setValor}
        disabled={!!feedback}
        letrasNasOpcoes
      />

      <div className="flex items-center justify-end border-t border-border pt-4">
        <Button
          size="sm"
          className="gap-1.5"
          disabled={!respostaPreenchida(questao, valor) || verificando || !!feedback}
          onClick={conferir}
        >
          {verificando ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Check className="h-4 w-4" />
          )}
          Verificar resposta
        </Button>
      </div>

      {/* O retorno vem em popup, e não embaixo da pergunta, porque ele é a
          única coisa que importa naquele segundo: o aluno acabou de escolher e
          precisa ler por que aquela alternativa está certa ou errada antes de
          qualquer outra ação. Não fecha por Esc, clique fora nem X — a saída é
          escolher entre responder de novo e continuar. */}
      <Dialog open={!!feedback}>
        <DialogContent
          hideClose
          className="max-w-md"
          onEscapeKeyDown={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <DialogHeader>
            <DialogTitle
              className={cn(
                "flex items-center gap-2",
                acertou && "text-brl-primary",
                errou && "text-destructive",
              )}
            >
              {acertou && (
                <>
                  <Check className="h-5 w-5" /> Resposta certa
                </>
              )}
              {errou && (
                <>
                  <X className="h-5 w-5" /> Não foi dessa vez
                </>
              )}
              {feedback?.is_correct == null && <>Resposta registrada</>}
            </DialogTitle>
          </DialogHeader>

          {/* A explicação é a DESCRIÇÃO do diálogo, não um parágrafo solto: é
              ela que o leitor de tela precisa anunciar junto com o título. */}
          {feedback?.explanation ? (
            <div className="space-y-1">
              <h1 className="text-sm font-semibold text-foreground">Explicação:</h1>
              <DialogDescription className="whitespace-pre-line leading-relaxed text-foreground/80">
                {feedback.explanation}
              </DialogDescription>
            </div>
          ) : (
            <DialogDescription className="leading-relaxed">
              {errou
                ? "Tente de novo, você tem quantas tentativas precisar. A aula continua quando você acertar."
                : feedback?.is_correct == null
                  ? "Um consultor vai revisar esta resposta e o retorno chega por aqui."
                  : "É isso. Pode seguir com a aula."}
            </DialogDescription>
          )}

          {/* O passo a passo do cálculo, quando o admin escreveu um. É o que
              transforma o "errei" em aprendizado nas questões de conta. */}
          {!!feedback?.calc_steps?.length && (
            <div className="space-y-1.5 rounded-lg border border-dashed border-brl-primary/50 px-4 py-3">
              {feedback.calc_steps.map((passo, i) => (
                <p key={i} className="text-sm">
                  <span className="font-medium">{passo.descricao}: </span>
                  {/* O `<b>` vem do material do professor e marca o resultado
                      da conta. É conteúdo do admin, não entrada de aluno. */}
                  <span
                    className="tabular-nums"
                    dangerouslySetInnerHTML={{ __html: passo.valor }}
                  />
                </p>
              ))}
            </div>
          )}

          {errou && erros >= 2 && (
            <p className="text-xs text-muted-foreground">
              Sem pressa. Releia a pergunta e pense no que a aula mostrou até aqui.
            </p>
          )}

          <DialogFooter className="sm:justify-end">
            {errou ? (
              <Button className="gap-1.5" onClick={responderDeNovo}>
                <RotateCcw className="h-4 w-4" />
                Responder de novo
              </Button>
            ) : onProximaDaParada ? (
              <Button
                className="gap-1.5"
                onClick={() => {
                  setFeedback(null);
                  onProximaDaParada();
                }}
              >
                Próxima pergunta
                <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button
                className="gap-1.5"
                disabled={submit.isPending}
                onClick={() => {
                  setFeedback(null);
                  onFechar();
                }}
              >
                {submit.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <PlayCircle className="h-4 w-4" />
                )}
                Continuar a assistir a aula
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
