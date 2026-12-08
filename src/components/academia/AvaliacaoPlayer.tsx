import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { notaDeCorte } from "@/lib/academia/nota-de-corte";
import { QuestaoInput, respostaPreenchida } from "./QuestaoInput";
import {
  useMinhasTentativas,
  useQuestoesPublicas,
  useSaveResposta,
  useStartTentativa,
  useSubmitTentativa,
  type Avaliacao,
  type ResultadoTentativa,
} from "@/hooks/academia/useAcademiaAvaliacoes";

interface AvaliacaoPlayerProps {
  avaliacao: Avaliacao;
  /** Chamado depois que o aluno fecha o resultado. */
  onFechar: () => void;
  /** Chamado quando a tentativa é aprovada — quem monta decide o que liberar. */
  onAprovado?: () => void;
}

/**
 * Wizard de uma questão por vez.
 *
 * As questões vêm de `questoes_publicas` (sem gabarito) e cada resposta é
 * salva no servidor conforme o aluno avança — fechar a aba no meio não perde o
 * que já foi respondido, e `start_tentativa` retoma a mesma tentativa.
 */
export function AvaliacaoPlayer({ avaliacao, onFechar, onAprovado }: AvaliacaoPlayerProps) {
  const [tentativaId, setTentativaId] = useState<string | null>(null);
  const [indice, setIndice] = useState(0);
  const [respostas, setRespostas] = useState<Record<string, unknown>>({});
  const [resultado, setResultado] = useState<ResultadoTentativa | null>(null);
  /**
   * Conta quantas vezes o aluno mandou refazer NESTA sessão.
   *
   * Existe só para a dependência do efeito de abertura mudar: zerar
   * `tentativaId` não reexecuta um efeito que depende de `avaliacao.id`, e sem
   * isto "Refazer a prova" devolvia a primeira questão com a tentativa antiga —
   * que já está `corrigida` e recusa qualquer resposta.
   */
  const [rodada, setRodada] = useState(0);

  const { data: questoes, isLoading } = useQuestoesPublicas(avaliacao.id);
  const { data: tentativas } = useMinhasTentativas();
  const startTentativa = useStartTentativa();
  const saveResposta = useSaveResposta();
  const submitTentativa = useSubmitTentativa();

  // Embaralha uma vez por tentativa quando a avaliação pede.
  const ordenadas = useMemo(() => {
    const lista = questoes ?? [];
    if (!avaliacao.shuffle_questions || !tentativaId) return lista;
    return [...lista].sort((a, b) =>
      (a.id + tentativaId).localeCompare(b.id + tentativaId),
    );
  }, [questoes, avaliacao.shuffle_questions, tentativaId]);

  useEffect(() => {
    if (tentativaId || startTentativa.isPending) return;
    startTentativa.mutate(avaliacao.id, { onSuccess: setTentativaId });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [avaliacao.id, rodada]);

  /**
   * Refazer: uma tentativa NOVA, do zero.
   *
   * Não reaproveita nada da anterior de propósito. A tentativa que ficou vale
   * como histórico (é dela que sai a nota que o aluno viu), e `start_tentativa`
   * abre a seguinte com `attempt_number` maior — é assim que `max_attempts` é
   * contado. Recomeçar na questão 1 também é o certo: a prova é o conjunto, não
   * as questões que ele errou.
   */
  const refazer = () => {
    setResultado(null);
    setTentativaId(null);
    setRespostas({});
    setIndice(0);
    setRodada((n) => n + 1);
  };

  // Quantas ainda cabem, quando o admin pôs limite. `anulada` não conta — é
  // tentativa perdida por tempo esgotado, e o servidor também a ignora.
  const usadas = (tentativas ?? []).filter(
    (t) => t.avaliacao_id === avaliacao.id && t.status !== "anulada",
  ).length;
  const restantes =
    avaliacao.max_attempts == null ? null : Math.max(0, avaliacao.max_attempts - usadas);

  const questao = ordenadas[indice] ?? null;
  const total = ordenadas.length;
  const ultima = indice >= total - 1;
  const valorAtual = questao ? respostas[questao.id] : undefined;
  const podeAvancar =
    !questao || !questao.is_required || respostaPreenchida(questao, valorAtual);

  const registrar = (value: unknown) => {
    if (!questao) return;
    setRespostas((r) => ({ ...r, [questao.id]: value }));
  };

  // Persiste ao sair da questão, não a cada tecla.
  const persistirAtual = () => {
    if (!questao || !tentativaId) return;
    if (respostas[questao.id] === undefined) return;
    saveResposta.mutate({
      tentativaId,
      questaoId: questao.id,
      value: respostas[questao.id],
    });
  };

  const avancar = () => {
    persistirAtual();
    setIndice((i) => Math.min(i + 1, total - 1));
  };

  const voltar = () => {
    persistirAtual();
    setIndice((i) => Math.max(i - 1, 0));
  };

  const enviar = () => {
    if (!tentativaId) return;
    // Garante que a última questão foi gravada antes do envio: a RPC recusa se
    // faltar obrigatória, e o save é assíncrono.
    if (questao && respostas[questao.id] !== undefined) {
      saveResposta.mutate(
        { tentativaId, questaoId: questao.id, value: respostas[questao.id] },
        {
          onSuccess: () =>
            submitTentativa.mutate(tentativaId, {
              onSuccess: (r) => {
                setResultado(r);
                if (r.passed) onAprovado?.();
              },
            }),
        },
      );
      return;
    }
    submitTentativa.mutate(tentativaId, {
      onSuccess: (r) => {
        setResultado(r);
        if (r.passed) onAprovado?.();
      },
    });
  };

  if (isLoading || startTentativa.isPending) {
    return (
      <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        Preparando a avaliação…
      </div>
    );
  }

  if (startTentativa.isError) {
    return (
      <div className="space-y-4 py-8 text-center">
        <AlertCircle className="mx-auto h-8 w-8 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">
          {(startTentativa.error as Error)?.message ?? "Não foi possível iniciar a avaliação."}
        </p>
        <Button variant="outline" size="sm" onClick={onFechar}>
          Voltar
        </Button>
      </div>
    );
  }

  if (resultado) {
    return (
      <ResultadoView
        avaliacao={avaliacao}
        resultado={resultado}
        tentativasRestantes={restantes}
        onRefazer={refazer}
        onFechar={onFechar}
      />
    );
  }

  if (!questao) {
    return (
      <div className="space-y-4 py-8 text-center">
        <p className="text-sm text-muted-foreground">Esta avaliação ainda não tem questões.</p>
        <Button variant="outline" size="sm" onClick={onFechar}>
          Voltar
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Questão {indice + 1} de {total}
          </span>
          <span>{questao.points} ponto(s)</span>
        </div>
        <Progress
          value={((indice + 1) / total) * 100}
          className="h-1.5 [&>div]:bg-brl-primary"
        />
      </div>

      {avaliacao.instructions && indice === 0 && (
        <p className="rounded-lg border border-border bg-muted/40 p-3 text-sm text-muted-foreground">
          {avaliacao.instructions}
        </p>
      )}

      <div className="space-y-2">
        <h3 className="text-base font-medium">{questao.text}</h3>
        {questao.description && (
          <p className="text-sm text-muted-foreground">{questao.description}</p>
        )}
      </div>

      <QuestaoInput questao={questao} value={valorAtual} onChange={registrar} />

      <div className="flex items-center justify-between border-t border-border pt-4">
        <Button
          variant="outline"
          size="sm"
          className="gap-1.5"
          disabled={indice === 0}
          onClick={voltar}
        >
          <ArrowLeft className="h-4 w-4" />
          Anterior
        </Button>

        {ultima ? (
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!podeAvancar || submitTentativa.isPending}
            onClick={enviar}
          >
            {submitTentativa.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            Enviar respostas
          </Button>
        ) : (
          <Button size="sm" className="gap-1.5" disabled={!podeAvancar} onClick={avancar}>
            Próxima
            <ArrowRight className="h-4 w-4" />
          </Button>
        )}
      </div>

      {!podeAvancar && questao.is_required && (
        <p className="text-center text-xs text-amber-600">
          Esta questão é obrigatória.
        </p>
      )}
    </div>
  );
}

/**
 * O resultado da tentativa — e, quando ela não passou, o caminho de volta.
 *
 * "Refazer a prova" aqui não é conveniência: a aprovação nesta prova é o que
 * abre o módulo (ou a disciplina) seguinte, então reprovar sem um botão de
 * refazer é um beco. Ele só não aparece quando o admin limitou as tentativas e
 * elas acabaram — aí quem destrava é uma pessoa.
 */
function ResultadoView({
  avaliacao,
  resultado,
  tentativasRestantes,
  onRefazer,
  onFechar,
}: {
  avaliacao: Avaliacao;
  resultado: ResultadoTentativa;
  /** null = sem limite de tentativas. */
  tentativasRestantes: number | null;
  onRefazer: () => void;
  onFechar: () => void;
}) {
  // 'submetida' = tem dissertativa e ainda não passou pelo professor.
  const aguardandoCorrecao = resultado.status === "submetida";
  const aprovado = resultado.passed === true;
  const corte = notaDeCorte(avaliacao);
  const podeRefazer = !aprovado && !aguardandoCorrecao && tentativasRestantes !== 0;

  return (
    <div className="space-y-5 py-6 text-center">
      {aguardandoCorrecao ? (
        <>
          <Loader2 className="mx-auto h-10 w-10 text-muted-foreground" />
          <div>
            <h3 className="text-base font-semibold">Respostas enviadas</h3>
            <p className="mt-1 text-sm text-muted-foreground">
              Há questões dissertativas nesta avaliação. Um consultor vai corrigir e você recebe o
              resultado por aqui.
            </p>
          </div>
        </>
      ) : (
        <>
          {aprovado ? (
            <CheckCircle2 className="mx-auto h-10 w-10 text-brl-primary" />
          ) : (
            <XCircle className="mx-auto h-10 w-10 text-destructive" />
          )}
          <div>
            <h3 className="text-base font-semibold">
              {aprovado ? "Aprovado!" : "Você não atingiu a nota mínima"}
            </h3>
            {resultado.score != null && (
              <p className="mt-1 text-sm text-muted-foreground">
                Sua nota: {resultado.score}%
                {corte != null && ` · mínimo ${corte}%`}
              </p>
            )}
            {!aprovado && (
              <p className="mt-2 text-sm text-muted-foreground">
                {tentativasRestantes === 0
                  ? "Suas tentativas nesta prova acabaram. Fale com a equipe da Academia."
                  : tentativasRestantes == null
                    ? "Refaça a prova quantas vezes precisar — o que vale é a aprovação."
                    : `Você ainda tem ${tentativasRestantes} tentativa${
                        tentativasRestantes === 1 ? "" : "s"
                      }.`}
              </p>
            )}
            {/* Dito no resultado, e não só no cartão da aula: é aqui que a
                reprovação dói, e é aqui que o aluno precisa entender que o
                bloqueio do próximo módulo não é castigo, é a régua. */}
            {!aprovado && !aguardandoCorrecao && (
              <p className="mt-1 text-xs text-muted-foreground">
                A aprovação nesta prova é o que libera o conteúdo seguinte.
              </p>
            )}
          </div>
        </>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2">
        {podeRefazer && (
          <Button size="sm" className="gap-1.5" onClick={onRefazer}>
            <RotateCcw className="h-4 w-4" />
            Refazer a prova
          </Button>
        )}
        <Button size="sm" variant={podeRefazer ? "outline" : "default"} onClick={onFechar}>
          {aprovado ? "Continuar" : "Fechar"}
        </Button>
      </div>
    </div>
  );
}
