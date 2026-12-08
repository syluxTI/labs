import { useState } from "react";
import { CheckCircle2, EyeOff, FileQuestion, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { SortableList } from "./SortableList";
import { AvaliacaoFormDialog } from "./AvaliacaoFormDialog";
import { QuestaoFormDialog } from "./QuestaoFormDialog";
import { INPUT_TYPE_LABELS, type InputType } from "@/lib/academia/questao-config";
import { formatarMinutagem } from "@/lib/academia/minutagem";
import { perguntasEmOrdemDeVideo } from "@/lib/academia/gatilho-perguntas";
import {
  useDeleteAvaliacao,
  useDeleteQuestao,
  useQuestoesAdmin,
  useReorderQuestoes,
  type Avaliacao,
  type AvaliacaoKind,
  type AvaliacaoScope,
  type QuestaoAdmin,
} from "@/hooks/academia/useAcademiaAvaliacoes";

interface AvaliacaoPanelProps {
  scope: AvaliacaoScope;
  /**
   * Qual avaliação este painel administra. Numa AULA existem duas, e elas não
   * se misturam: `exercicio` são as Perguntas que abrem sozinhas no meio do
   * vídeo; `atividade` é a avaliação do professor, que o aluno abre e responde
   * com o vídeo reduzido.
   */
  kind: AvaliacaoKind;
  moduloId?: string | null;
  disciplinaId?: string | null;
  aulaId?: string | null;
  /** Avaliações já filtradas para este escopo pelo chamador. */
  avaliacoes: Avaliacao[];
  titulo: string;
  descricao: string;
}

/**
 * Lista as avaliações de um escopo e edita as questões da selecionada.
 * Usado quatro vezes: Perguntas da aula, Atividade da aula, prova de módulo e
 * prova final da trilha — o motor no banco é o mesmo.
 */
export function AvaliacaoPanel({
  scope,
  kind,
  moduloId,
  disciplinaId,
  aulaId,
  avaliacoes,
  titulo,
  descricao,
}: AvaliacaoPanelProps) {
  const [avaliacaoSelecionada, setAvaliacaoSelecionada] = useState<string | null>(
    avaliacoes[0]?.id ?? null,
  );
  const [formOpen, setFormOpen] = useState(false);
  const [emEdicao, setEmEdicao] = useState<Avaliacao | null>(null);
  const [questaoOpen, setQuestaoOpen] = useState(false);
  const [questaoEmEdicao, setQuestaoEmEdicao] = useState<QuestaoAdmin | null>(null);
  const [avParaExcluir, setAvParaExcluir] = useState<Avaliacao | null>(null);
  const [questaoParaExcluir, setQuestaoParaExcluir] = useState<QuestaoAdmin | null>(null);

  const selecionada =
    avaliacoes.find((a) => a.id === avaliacaoSelecionada) ?? avaliacoes[0] ?? null;
  const { data: questoes } = useQuestoesAdmin(selecionada?.id ?? null);
  const reorderQuestoes = useReorderQuestoes();
  const deleteAvaliacao = useDeleteAvaliacao();
  const deleteQuestao = useDeleteQuestao();

  const totalPontos = (questoes ?? []).reduce((acc, q) => acc + Number(q.points), 0);

  // As Perguntas do vídeo não têm régua de nota: o aluno responde até acertar,
  // com tentativas ilimitadas. Mostrar "corte 100% · tentativas ilimitadas"
  // aqui seria repetir a regra do fluxo como se fosse escolha do admin.
  const perguntasNoVideo = scope === "aula" && kind === "exercicio";

  // Na ordem em que o VÍDEO encontra as perguntas, que é a informação útil
  // aqui — a lista arrastável abaixo segue a ordem de cadastro, e as duas
  // podem divergir de propósito.
  const paradasDoVideo = selecionada
    ? perguntasEmOrdemDeVideo(questoes ?? [], selecionada)
        .filter((q) => q.trigger_at_seconds != null)
        .map((q) => formatarMinutagem(q.trigger_at_seconds))
    : [];
  const semMinutagem = (questoes ?? []).filter((q) => q.trigger_at_seconds == null).length;

  return (
    <section className="rounded-xl border border-border bg-card p-4">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold">{titulo}</h3>
          <p className="text-xs text-muted-foreground">{descricao}</p>
        </div>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 gap-1.5"
          onClick={() => {
            setEmEdicao(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-3.5 w-3.5" />
          Nova
        </Button>
      </div>

      {avaliacoes.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
          Nenhuma avaliação criada aqui.
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {avaliacoes.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setAvaliacaoSelecionada(a.id)}
                className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors ${
                  a.id === selecionada?.id
                    ? "border-brl-primary bg-brl-primary/10 font-medium"
                    : "border-border hover:bg-muted/50"
                }`}
              >
                {a.is_published ? (
                  <CheckCircle2 className="h-3 w-3 text-green-600" />
                ) : (
                  <EyeOff className="h-3 w-3 text-muted-foreground" />
                )}
                {a.title}
              </button>
            ))}
          </div>

          {selecionada && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  {perguntasNoVideo ? (
                    <>
                      {(questoes ?? []).length} pergunta(s)
                      {paradasDoVideo.length > 0 && ` · o vídeo para em ${paradasDoVideo.join(", ")}`}
                      {" · responde até acertar"}
                    </>
                  ) : (
                    <>
                      {(questoes ?? []).length} questão(ões) · {totalPontos} ponto(s)
                      {selecionada.passing_score != null
                        ? ` · corte ${selecionada.passing_score}%`
                        : " · vale participação"}
                      {selecionada.max_attempts != null
                        ? ` · ${selecionada.max_attempts} tentativa(s)`
                        : " · tentativas ilimitadas"}
                    </>
                  )}
                </p>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 gap-1.5"
                    onClick={() => {
                      setEmEdicao(selecionada);
                      setFormOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Configurar
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-destructive"
                    onClick={() => setAvParaExcluir(selecionada)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              {perguntasNoVideo && semMinutagem > 0 && (
                <p className="rounded border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-400">
                  {semMinutagem} questão(ões) sem minutagem: elas só aparecem no fim do vídeo.
                  Abra cada uma e marque em que minuto deve entrar.
                </p>
              )}

              {selecionada.is_published && (questoes ?? []).length === 0 && (
                <p className="rounded border border-amber-500/30 bg-amber-500/5 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-400">
                  Publicada sem questões: o aluno recebe erro ao tentar começar. Cadastre as
                  questões ou despublique.
                </p>
              )}

              {(questoes ?? []).length === 0 ? (
                <p className="text-center text-xs text-muted-foreground">Nenhuma questão ainda.</p>
              ) : (
                <SortableList
                  items={questoes ?? []}
                  onReorder={(ids) =>
                    reorderQuestoes.mutate({ avaliacaoId: selecionada.id, ids })
                  }
                  className="space-y-1.5"
                  renderItem={(q, handle) => (
                    <div className="flex items-center gap-2 rounded border border-border bg-background p-2">
                      {handle}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-medium">{q.text}</span>
                        <span className="block text-[11px] text-muted-foreground">
                          {perguntasNoVideo && (
                            <span
                              className={
                                q.trigger_at_seconds == null
                                  ? "font-medium text-amber-600"
                                  : "font-medium text-brl-primary"
                              }
                            >
                              {q.trigger_at_seconds == null
                                ? "sem minutagem"
                                : formatarMinutagem(q.trigger_at_seconds)}
                              {" · "}
                            </span>
                          )}
                          {INPUT_TYPE_LABELS[q.input_type as InputType] ?? q.input_type}
                          {perguntasNoVideo ? "" : ` · ${q.points} pt`}
                          {(q.config as Record<string, unknown>)?.answer === undefined
                            ? " · correção manual"
                            : " · automática"}
                        </span>
                      </span>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        aria-label={`Editar questão ${q.text}`}
                        onClick={() => {
                          setQuestaoEmEdicao(q);
                          setQuestaoOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-destructive"
                        aria-label={`Excluir questão ${q.text}`}
                        onClick={() => setQuestaoParaExcluir(q)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                />
              )}

              <Button
                size="sm"
                variant="outline"
                className="w-full gap-1.5"
                onClick={() => {
                  setQuestaoEmEdicao(null);
                  setQuestaoOpen(true);
                }}
              >
                <FileQuestion className="h-3.5 w-3.5" />
                Adicionar questão
              </Button>
            </div>
          )}
        </div>
      )}

      <AvaliacaoFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        scope={scope}
        kind={kind}
        moduloId={moduloId}
        disciplinaId={disciplinaId}
        aulaId={aulaId}
        avaliacao={emEdicao}
      />

      {selecionada && (
        <QuestaoFormDialog
          open={questaoOpen}
          onOpenChange={setQuestaoOpen}
          avaliacaoId={selecionada.id}
          questao={questaoEmEdicao}
          perguntasNoVideo={perguntasNoVideo}
        />
      )}

      <AlertDialog
        open={!!avParaExcluir}
        onOpenChange={(o) => !o && setAvParaExcluir(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir «{avParaExcluir?.title}»?</AlertDialogTitle>
            <AlertDialogDescription>
              As questões vão junto. Se algum aluno já respondeu — inclusive com correção
              ainda pendente —, as tentativas e respostas dele também são apagadas. Não dá
              para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (avParaExcluir) deleteAvaliacao.mutate(avParaExcluir.id);
                setAvParaExcluir(null);
                setAvaliacaoSelecionada(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog
        open={!!questaoParaExcluir}
        onOpenChange={(o) => !o && setQuestaoParaExcluir(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir esta questão?</AlertDialogTitle>
            <AlertDialogDescription>
              «{questaoParaExcluir?.text}». Se algum aluno já respondeu, a resposta dele também
              é apagada. Não dá para desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                if (questaoParaExcluir && selecionada) {
                  deleteQuestao.mutate({
                    id: questaoParaExcluir.id,
                    avaliacaoId: selecionada.id,
                  });
                }
                setQuestaoParaExcluir(null);
              }}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
