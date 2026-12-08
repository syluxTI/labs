import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Loader2, RotateCcw, X } from "lucide-react";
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
import { QuestaoInput, respostaPreenchida } from "./QuestaoInput";
import {
  useTreinarResposta,
  type Avaliacao,
  type QuestaoPublica,
  type VerificacaoResposta,
} from "@/hooks/academia/useAcademiaAvaliacoes";

interface PerguntasRevisaoProps {
  avaliacao: Avaliacao;
  /** Todas as Perguntas da aula, já na ordem do vídeo. */
  questoes: QuestaoPublica[];
  onFechar: () => void;
}

/**
 * Refazer as Perguntas do vídeo, quantas vezes o aluno quiser.
 *
 * É a quarta irmã de `AvaliacaoPlayer`, `AtividadePlayer` e `PerguntasPlayer`,
 * e a diferença continua sendo de PROPÓSITO:
 *
 * - `AvaliacaoPlayer` serve PROVA: a nota é o resultado.
 * - `AtividadePlayer` serve ESTUDO: todas na tela, cada uma com "Verificar".
 * - `PerguntasPlayer` serve PORTÃO: uma questão, na minutagem dela, e errar
 *   não passa — é o que segura o vídeo.
 * - Este serve REVISÃO: as mesmas perguntas, fora do vídeo e fora do portão.
 *
 * O que ele NÃO faz é o ponto: não abre tentativa, não grava resposta, não
 * mexe em aprovação. A avaliação do aluno já está registrada e refazer não
 * pode colocá-la em risco — nem para melhor, nem para pior. Por isso a
 * conferência vai por `academia.treinar_resposta` e não por
 * `verificar_resposta`, que exige uma tentativa aberta e gravaria por cima.
 *
 * E é também por isso que aqui se ANDA errando: o portão já foi vencido, então
 * "Próxima pergunta" fica disponível de qualquer jeito. Prender de novo quem
 * só quer revisar seria transformar treino em prova.
 */
export function PerguntasRevisao({ avaliacao, questoes, onFechar }: PerguntasRevisaoProps) {
  const treinar = useTreinarResposta();

  const [indice, setIndice] = useState(0);
  const [valor, setValor] = useState<unknown>(undefined);
  const [feedback, setFeedback] = useState<VerificacaoResposta | null>(null);
  const [verificando, setVerificando] = useState(false);

  const questao = questoes[indice] ?? null;
  const total = questoes.length;
  const ultima = indice >= total - 1;

  // Trocar de pergunta devolve a próxima em branco: resposta, popup e retorno
  // da anterior não podem atravessar.
  useEffect(() => {
    setValor(undefined);
    setFeedback(null);
  }, [questao?.id]);

  const conferir = async () => {
    if (!questao) return;
    setVerificando(true);
    try {
      setFeedback(await treinar.mutateAsync({ questaoId: questao.id, value: valor ?? null }));
    } catch {
      // O hook já mostra o toast. O catch existe para a rejeição não escapar
      // como "Uncaught (in promise)" e deixar o botão girando para sempre.
    } finally {
      setVerificando(false);
    }
  };

  /** Zera a alternativa escolhida e devolve a MESMA pergunta em branco. */
  const responderDeNovo = () => {
    setFeedback(null);
    setValor(undefined);
  };

  const avancar = () => {
    setFeedback(null);
    if (ultima) onFechar();
    else setIndice((i) => i + 1);
  };

  if (!questao) {
    return (
      <div className="space-y-3 py-8 text-center">
        <p className="text-sm text-muted-foreground">Esta aula não tem perguntas para refazer.</p>
        <Button variant="outline" size="sm" onClick={onFechar}>
          Voltar para a aula
        </Button>
      </div>
    );
  }

  const acertou = feedback?.is_correct === true;
  const errou = feedback?.is_correct === false;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>
          Pergunta {indice + 1} de {total}
          {questao.trigger_at_seconds != null &&
            ` · marcada aos ${descreverMinutagem(questao.trigger_at_seconds)}`}
        </span>
        <span>Treino — não muda a sua aprovação</span>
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

      <QuestaoInput
        questao={questao}
        value={valor}
        onChange={setValor}
        disabled={!!feedback}
        letrasNasOpcoes
      />

      <div className="flex items-center justify-between gap-2 border-t border-border pt-4">
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={indice === 0}
          onClick={() => setIndice((i) => Math.max(0, i - 1))}
        >
          <ArrowLeft className="h-4 w-4" />
          Anterior
        </Button>

        <div className="flex items-center gap-2">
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
          {/* Pular sem responder: numa revisão o aluno procura UMA pergunta,
              não recomeça a lista. */}
          <Button variant="ghost" size="sm" className="gap-1.5" onClick={avancar}>
            {ultima ? "Terminar" : "Próxima"}
            {!ultima && <ArrowRight className="h-4 w-4" />}
          </Button>
        </div>
      </div>

      {/* Mesmo popup do portão: a explicação daquela alternativa é a única
          coisa que importa no segundo seguinte à escolha. O que muda é a
          saída — aqui sempre dá para seguir, tendo acertado ou não. */}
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
                ? "Tente de novo — este treino não vale nota."
                : feedback?.is_correct == null
                  ? "Esta pergunta é corrigida por uma pessoa, então aqui ela não tem retorno na hora."
                  : "É isso."}
            </DialogDescription>
          )}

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

          <DialogFooter className="gap-2 sm:justify-end">
            <Button variant="outline" className="gap-1.5" onClick={responderDeNovo}>
              <RotateCcw className="h-4 w-4" />
              Responder de novo
            </Button>
            <Button className="gap-1.5" onClick={avancar}>
              {ultima ? "Terminar revisão" : "Próxima pergunta"}
              {!ultima && <ArrowRight className="h-4 w-4" />}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
