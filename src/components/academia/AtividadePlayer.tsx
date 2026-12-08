import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, PencilLine, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { QuestaoInput } from "./QuestaoInput";
import {
  useQuestoesPublicas,
  useStartTentativa,
  useSubmitTentativa,
  useVerificarResposta,
  type Avaliacao,
  type QuestaoPublica,
  type VerificacaoResposta,
} from "@/hooks/academia/useAcademiaAvaliacoes";

/**
 * A atividade da aula — a avaliação que o professor escreve, respondida
 * enquanto o vídeo toca reduzido num canto.
 *
 * É irmã do `AvaliacaoPlayer`, e a diferença é de PROPÓSITO, não de estilo:
 *
 * - `AvaliacaoPlayer` serve PROVA: uma questão por vez, sem retorno, corrige no
 *   envio. É avaliação — dar a resposta antes do fim seria colar.
 * - `AtividadePlayer` (este) serve ATIVIDADE: todas as questões na tela, cada
 *   uma com "Verificar" que responde na hora, com a explicação e o passo a
 *   passo do cálculo. É estudo — quem erra o rateio precisa ver a conta ali,
 *   não dez questões depois.
 *
 * O desenho vem dos arquivos do professor (cabeçalho com selos, barra de
 * pontuação, cartão por questão, caixa tracejada do cálculo, gabarito no fim),
 * na paleta da Academia em vez do azul e dourado deles.
 *
 * O gabarito NUNCA está aqui: cada verificação é uma ida ao servidor
 * (`academia.verificar_resposta`), porque `questoes_publicas` não traz `answer`.
 */
export function AtividadePlayer({
  avaliacao,
  onFechar,
}: {
  avaliacao: Avaliacao;
  onFechar: () => void;
}) {
  const { data: questoes, isLoading } = useQuestoesPublicas(avaliacao.id);
  const startTentativa = useStartTentativa();
  const verificar = useVerificarResposta();
  const submit = useSubmitTentativa();

  const [tentativaId, setTentativaId] = useState<string | null>(null);
  const [valores, setValores] = useState<Record<string, unknown>>({});
  const [conferidas, setConferidas] = useState<Record<string, VerificacaoResposta>>({});
  const [verificando, setVerificando] = useState<string | null>(null);
  const [mostrarGabarito, setMostrarGabarito] = useState(false);

  const total = questoes?.length ?? 0;
  const pontosPossiveis = useMemo(
    () => (questoes ?? []).reduce((soma, q) => soma + Number(q.points ?? 1), 0),
    [questoes],
  );
  const pontosFeitos = useMemo(
    () => Object.values(conferidas).reduce((soma, v) => soma + Number(v.points_awarded ?? 0), 0),
    [conferidas],
  );
  const respondidas = Object.keys(conferidas).length;
  const terminou = total > 0 && respondidas === total;

  async function garantirTentativa(): Promise<string> {
    if (tentativaId) return tentativaId;
    const id = await startTentativa.mutateAsync(avaliacao.id);
    setTentativaId(id);
    return id;
  }

  async function conferir(questao: QuestaoPublica) {
    // `garantirTentativa` FORA do try deixava a rejeição escapar como
    // "Uncaught (in promise)": quem abre a atividade sem matrícula ativa — a
    // conta de staff, que enxerga a tela do aluno para dar suporte — recebia o
    // erro no console e nada na tela. Agora ele é tratado como qualquer outro.
    let id: string;
    try {
      id = await garantirTentativa();
    } catch (erro) {
      toast.error(
        (erro as { message?: string })?.message === "Sem matrícula ativa na Academia"
          ? "Quem responde a atividade é o aluno. Você está vendo a tela como equipe."
          : "Não foi possível começar a atividade.",
      );
      return;
    }

    setVerificando(questao.id);
    try {
      const r = await verificar.mutateAsync({
        tentativaId: id,
        questaoId: questao.id,
        value: valores[questao.id] ?? null,
      });
      setConferidas((c) => ({ ...c, [questao.id]: r }));
      // Fecha a tentativa assim que a última questão é conferida: sem isso a
      // atividade ficaria "em andamento" para sempre e a aprovação — que é o
      // que libera a conclusão da aula — nunca seria registrada.
      const faltavaSoEsta = Object.keys(conferidas).length + 1 === total;
      if (faltavaSoEsta) await submit.mutateAsync(id);
    } finally {
      setVerificando(null);
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        <Skeleton className="h-28 w-full rounded-xl" />
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-40 w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (total === 0) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-3 p-6 text-center">
        <PencilLine className="h-10 w-10 text-muted-foreground" />
        <h2 className="text-lg font-semibold">Atividade em preparação</h2>
        <p className="max-w-md text-sm text-foreground/75">
          As questões desta atividade ainda não foram publicadas.
        </p>
        <Button variant="outline" onClick={onFechar}>
          Voltar para a aula
        </Button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 pb-24 md:p-6 md:pb-24">
      {/* Cabeçalho com os selos, como nos arquivos do professor: o aluno sabe
          de cara o tamanho da tarefa em vez de descobrir rolando. */}
      <header className="rounded-xl bg-brl-band px-6 py-6 text-brl-band-foreground">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/70">
          Atividade
        </p>
        <h1 className="mt-1 text-2xl font-semibold">{avaliacao.title}</h1>
        {avaliacao.description && (
          <p className="mt-2 text-sm text-white/80">{avaliacao.description}</p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            `${total} ${total === 1 ? "questão" : "questões"}`,
            `${pontosPossiveis / total} ponto${pontosPossiveis / total === 1 ? "" : "s"} cada`,
            `Nota máxima: ${pontosPossiveis}`,
          ].map((selo) => (
            <span
              key={selo}
              className="rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white"
            >
              {selo}
            </span>
          ))}
        </div>
      </header>

      {/* Placar grudado no topo: a pontuação some ao rolar se ficar no
          cabeçalho, e é justamente o que o aluno quer acompanhar. */}
      <div className="sticky top-0 z-10 flex items-center gap-3 rounded-xl border border-border bg-card/95 px-4 py-3 backdrop-blur">
        <span className="text-xs font-medium text-muted-foreground">Progresso</span>
        <Progress
          value={total ? (respondidas / total) * 100 : 0}
          className="h-2 flex-1 [&>div]:bg-brl-primary"
        />
        <span className="whitespace-nowrap text-sm font-semibold tabular-nums">
          {pontosFeitos.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} / {pontosPossiveis} pts
        </span>
      </div>

      <ol className="space-y-4">
        {(questoes ?? []).map((questao, i) => {
          const conferida = conferidas[questao.id];
          const semResposta = valores[questao.id] === undefined || valores[questao.id] === null;

          return (
            <li
              key={questao.id}
              className={cn(
                "rounded-xl border bg-card p-5 transition-colors",
                conferida?.is_correct === true && "border-brl-primary/50 bg-brl-primary/[0.04]",
                conferida?.is_correct === false && "border-destructive/40 bg-destructive/[0.03]",
                !conferida && "border-border",
              )}
            >
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span className="font-semibold uppercase tracking-wider">Questão {i + 1}</span>
                <span>
                  {questao.points} ponto{Number(questao.points) === 1 ? "" : "s"}
                </span>
              </div>

              <h2 className="text-base font-medium leading-relaxed">{questao.text}</h2>

              {/* A fórmula. Caixa tracejada é o formato do arquivo original —
                  ela separa o que é enunciado do que é ferramenta. */}
              {questao.description && (
                <p className="mt-3 rounded-lg border border-dashed border-brl-primary/40 bg-brl-primary/[0.04] px-4 py-2.5 text-sm text-foreground/80">
                  {questao.description}
                </p>
              )}

              <div className="mt-4">
                <QuestaoInput
                  questao={questao}
                  value={valores[questao.id]}
                  onChange={(v) => setValores((s) => ({ ...s, [questao.id]: v }))}
                  disabled={!!conferida}
                />
              </div>

              {!conferida && (
                <div className="mt-4 flex justify-end">
                  <Button
                    size="sm"
                    className="gap-1.5"
                    disabled={semResposta || verificando === questao.id}
                    onClick={() => conferir(questao)}
                  >
                    {verificando === questao.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="h-4 w-4" />
                    )}
                    Verificar
                  </Button>
                </div>
              )}

              <AnimatePresence initial={false}>
                {conferida && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    className="overflow-hidden"
                  >
                    <div className="mt-4 border-t border-border pt-4">
                      <p
                        className={cn(
                          "flex items-center gap-2 text-sm font-semibold",
                          conferida.is_correct ? "text-brl-primary" : "text-destructive",
                        )}
                      >
                        {conferida.is_correct ? (
                          <>
                            <Check className="h-4 w-4" /> Correto
                          </>
                        ) : (
                          <>
                            <X className="h-4 w-4" /> Não foi dessa vez
                          </>
                        )}
                      </p>

                      {conferida.explanation && (
                        <p className="mt-2 text-sm leading-relaxed text-foreground/80">
                          {conferida.explanation}
                        </p>
                      )}

                      {conferida.calc_steps.length > 0 && (
                        <div className="mt-3 space-y-1.5 rounded-lg border border-dashed border-brl-primary/50 bg-card px-4 py-3">
                          {conferida.calc_steps.map((passo, j) => (
                            <p key={j} className="text-sm">
                              <span className="font-medium">{passo.descricao}: </span>
                              {/* O `<b>` do passo a passo vem do material do
                                  professor e marca o resultado da conta. É
                                  conteúdo do admin, não entrada de aluno. */}
                              <span
                                className="tabular-nums"
                                dangerouslySetInnerHTML={{ __html: passo.valor }}
                              />
                            </p>
                          ))}
                        </div>
                      )}

                      {/* Não existe "resposta esperada" aqui, e não é
                          esquecimento: `questoes_publicas` não traz `answer`,
                          então o valor certo simplesmente não chega ao
                          navegador. Quem revela o caminho é o passo a passo
                          que o professor escreveu — e ele é conteúdo, não
                          gabarito extraído do banco. */}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </li>
          );
        })}
      </ol>

      {terminou && (
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-xl border border-brl-primary/30 bg-brl-primary/[0.06] p-6 text-center"
        >
          <h2 className="text-lg font-semibold">Resultado</h2>
          <p className="mt-2 text-4xl font-semibold tabular-nums text-brl-primary">
            {pontosFeitos.toLocaleString("pt-BR", { maximumFractionDigits: 2 })} / {pontosPossiveis}
          </p>
          <p className="mt-1 text-sm text-foreground/75">
            {respondidas} de {total} questões respondidas
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Button variant="outline" onClick={() => setMostrarGabarito((v) => !v)}>
              {mostrarGabarito ? "Esconder o gabarito" : "Ver gabarito com minhas respostas"}
            </Button>
            <Button onClick={onFechar}>Voltar para a aula</Button>
          </div>

          {mostrarGabarito && (
            <div className="mt-5 overflow-x-auto rounded-lg border border-border bg-card text-left">
              <table className="w-full text-sm">
                <thead className="bg-muted/60 text-xs uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 text-left">#</th>
                    <th className="px-3 py-2 text-left">Questão</th>
                    <th className="px-3 py-2 text-left">Resultado</th>
                  </tr>
                </thead>
                <tbody>
                  {(questoes ?? []).map((q, i) => (
                    <tr key={q.id} className="border-t border-border align-top">
                      <td className="px-3 py-2 text-muted-foreground">{i + 1}</td>
                      <td className="px-3 py-2">{q.text}</td>
                      <td className="px-3 py-2">
                        {conferidas[q.id]?.is_correct ? (
                          <span className="font-medium text-brl-primary">Acertou</span>
                        ) : (
                          <span className="font-medium text-destructive">Errou</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </motion.section>
      )}
    </div>
  );
}
