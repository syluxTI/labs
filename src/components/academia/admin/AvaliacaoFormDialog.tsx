import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { CORTE_MINIMO_PROVA } from "@/lib/academia/nota-de-corte";
import {
  useSaveAvaliacao,
  type Avaliacao,
  type AvaliacaoKind,
  type AvaliacaoScope,
} from "@/hooks/academia/useAcademiaAvaliacoes";

interface AvaliacaoFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Escopo já decidido por onde o admin clicou. */
  scope: AvaliacaoScope;
  /** `exercicio` = Perguntas no vídeo; `atividade` = a avaliação do professor. */
  kind: AvaliacaoKind;
  moduloId?: string | null;
  disciplinaId?: string | null;
  aulaId?: string | null;
  avaliacao?: Avaliacao | null;
}

function tituloDoFormulario(scope: AvaliacaoScope, kind: AvaliacaoKind): string {
  if (scope === "modulo") return "Prova do módulo";
  if (scope === "disciplina") return "Prova da disciplina";
  if (scope === "trilha") return "Prova final da trilha";
  return kind === "atividade" ? "Atividade da aula" : "Perguntas da aula";
}

export function AvaliacaoFormDialog({
  open,
  onOpenChange,
  scope,
  kind,
  moduloId,
  disciplinaId,
  aulaId,
  avaliacao,
}: AvaliacaoFormDialogProps) {
  // As Perguntas no vídeo não têm régua de avaliação: o aluno responde até
  // acertar, com explicação a cada tentativa. Nota de corte, limite de
  // tentativas, cronômetro, política de feedback e embaralhamento eram cinco
  // decisões que não se aplicam a esse fluxo — e que, mal preenchidas,
  // trancavam a aula (2 tentativas + 70% de corte = aluno parado). Os cinco
  // campos continuam existindo para as PROVAS, onde significam algo.
  const perguntasNoVideo = scope === "aula" && kind === "exercicio";
  // Prova é o que fecha módulo, disciplina e trilha — e é a aprovação nela que
  // abre o conteúdo seguinte. Por isso ela não admite nota de corte em branco
  // nem abaixo de 60: o CHECK `ck_academia_prova_corte_minimo` recusaria no
  // banco de qualquer forma, e errar aqui é melhor que errar lá.
  const ehProva = scope !== "aula";

  const [title, setTitle] = useState("");
  const [instructions, setInstructions] = useState("");
  const [passingScore, setPassingScore] = useState("70");
  const [maxAttempts, setMaxAttempts] = useState("");
  const [timeLimitMin, setTimeLimitMin] = useState("");
  const [shuffle, setShuffle] = useState(false);
  const [showFeedback, setShowFeedback] = useState<Avaliacao["show_feedback"]>("after_submit");
  const [isPublished, setIsPublished] = useState(false);
  // Só para as Perguntas no vídeo.
  const [blocksVideo, setBlocksVideo] = useState(true);

  const saveAvaliacao = useSaveAvaliacao();

  useEffect(() => {
    if (!open) return;
    if (avaliacao) {
      setTitle(avaliacao.title);
      setInstructions(avaliacao.instructions ?? "");
      setPassingScore(avaliacao.passing_score == null ? "" : String(avaliacao.passing_score));
      setMaxAttempts(avaliacao.max_attempts == null ? "" : String(avaliacao.max_attempts));
      setTimeLimitMin(
        avaliacao.time_limit_seconds == null ? "" : String(Math.round(avaliacao.time_limit_seconds / 60)),
      );
      setShuffle(avaliacao.shuffle_questions);
      setShowFeedback(avaliacao.show_feedback);
      setIsPublished(avaliacao.is_published);
      setBlocksVideo(avaliacao.blocks_video);
    } else {
      setTitle(tituloDoFormulario(scope, kind));
      setInstructions("");
      setPassingScore(scope === "aula" ? "" : String(CORTE_MINIMO_PROVA));
      setMaxAttempts("");
      setTimeLimitMin("");
      setShuffle(false);
      setShowFeedback("after_submit");
      setIsPublished(false);
      setBlocksVideo(true);
    }
  }, [open, avaliacao, scope, kind]);

  const handleSave = () => {
    if (!title.trim()) {
      toast.error("Informe o título da avaliação.");
      return;
    }

    const nota = passingScore.trim() === "" ? null : Number(passingScore);
    if (!perguntasNoVideo && nota !== null && (!Number.isFinite(nota) || nota < 0 || nota > 100)) {
      toast.error("A nota de corte precisa estar entre 0 e 100.");
      return;
    }
    if (ehProva && (nota === null || nota < CORTE_MINIMO_PROVA)) {
      toast.error(
        `A nota de corte de uma prova é de ${CORTE_MINIMO_PROVA}% para cima — é ela que libera o conteúdo seguinte.`,
      );
      return;
    }
    const tentativas = maxAttempts.trim() === "" ? null : Number(maxAttempts);
    if (
      !perguntasNoVideo &&
      tentativas !== null &&
      (!Number.isInteger(tentativas) || tentativas < 1)
    ) {
      toast.error("O limite de tentativas precisa ser um inteiro de 1 para cima.");
      return;
    }
    const minutos = timeLimitMin.trim() === "" ? null : Number(timeLimitMin);
    if (!perguntasNoVideo && minutos !== null && (!Number.isFinite(minutos) || minutos <= 0)) {
      toast.error("O tempo limite precisa ser maior que zero.");
      return;
    }

    saveAvaliacao.mutate(
      {
        id: avaliacao?.id,
        scope,
        kind: scope === "aula" ? kind : "prova",
        modulo_id: scope === "modulo" ? (moduloId ?? null) : null,
        disciplina_id: scope === "disciplina" ? (disciplinaId ?? null) : null,
        aula_id: scope === "aula" ? (aulaId ?? null) : null,
        title: title.trim(),
        description: null,
        instructions: instructions.trim() || null,
        // O gatilho NÃO é mais daqui: cada questão tem a sua minutagem
        // (`questoes.trigger_at_seconds`), porque uma aula pergunta coisas
        // diferentes em minutos diferentes. Os dois campos vão nulos, o que o
        // CHECK `ck_academia_avaliacao_trigger` passou a aceitar em
        // 20260918160000 — e as Perguntas antigas tiveram o gatilho copiado
        // para as questões pela própria migração.
        trigger_at_seconds: null,
        trigger_at_percent: null,
        blocks_video: perguntasNoVideo ? blocksVideo : true,
        // Não é opção do admin: é o que as Perguntas do vídeo SÃO — o aluno
        // responde até acertar, com tentativas ilimitadas. O CHECK
        // `ck_academia_avaliacao_require_correct` só admite a coluna ligada em
        // scope='aula' + kind='exercicio', que é exatamente `perguntasNoVideo`.
        require_correct: perguntasNoVideo,
        // Acertar tudo é o corte das Perguntas, e ele fica com o SERVIDOR: o
        // aluno responde até acertar, então 100 é onde ele chega de qualquer
        // forma — e quem enviar errado por outro caminho não passa.
        passing_score: perguntasNoVideo ? 100 : nota,
        max_attempts: perguntasNoVideo ? null : tentativas,
        time_limit_seconds: perguntasNoVideo || minutos === null ? null : Math.round(minutos * 60),
        shuffle_questions: perguntasNoVideo ? false : shuffle,
        show_feedback: perguntasNoVideo ? "after_submit" : showFeedback,
        is_published: isPublished,
        sort_order: avaliacao?.sort_order ?? 0,
      },
      { onSuccess: () => onOpenChange(false) },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {avaliacao ? "Editar" : "Nova"} {tituloDoFormulario(scope, kind).toLowerCase()}
          </DialogTitle>
          <DialogDescription>
            {perguntasNoVideo
              ? "Cada questão aqui dentro aparece na minutagem que você marcar nela, e o aluno responde até acertar."
              : scope === "aula"
                ? "O aluno abre pelo botão e responde com o vídeo reduzido num canto."
                : "Prova aplicada ao fim do conteúdo. Só entra na trilha depois de publicada."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="av-title">Título</Label>
            <Input id="av-title" value={title} onChange={(e) => setTitle(e.target.value)} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="av-instr">Instruções para o aluno</Label>
            <Textarea
              id="av-instr"
              rows={2}
              className="resize-none"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
            />
          </div>

          {perguntasNoVideo && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <p className="text-xs text-muted-foreground">
                A minutagem é de cada questão, não deste conjunto: ao cadastrar as questões,
                você marca em que minuto do vídeo cada uma aparece.
              </p>
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="av-blocks" className="text-sm">
                    Interromper para responder
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Ligado, as Perguntas abrem por cima do vídeo e não podem ser fechadas sem
                    responder. Desligado, o aluno pode adiar. Em ambos os casos, quem trava a
                    conclusão da aula é a aprovação.
                  </p>
                </div>
                <Switch id="av-blocks" checked={blocksVideo} onCheckedChange={setBlocksVideo} />
              </div>
            </div>
          )}

          {!perguntasNoVideo && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="av-score">Nota de corte (%)</Label>
                  <Input
                    id="av-score"
                    type="number"
                    min={ehProva ? CORTE_MINIMO_PROVA : 0}
                    max="100"
                    placeholder={ehProva ? `${CORTE_MINIMO_PROVA} ou mais` : "Vazio = participação"}
                    value={passingScore}
                    onChange={(e) => setPassingScore(e.target.value)}
                  />
                  {ehProva && (
                    <p className="text-xs text-muted-foreground">
                      Mínimo {CORTE_MINIMO_PROVA}%: é a aprovação nesta prova que libera o
                      conteúdo seguinte.
                    </p>
                  )}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="av-attempts">Tentativas</Label>
                  <Input
                    id="av-attempts"
                    type="number"
                    min="1"
                    placeholder="Vazio = ilimitadas"
                    value={maxAttempts}
                    onChange={(e) => setMaxAttempts(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="av-time">Tempo limite (min)</Label>
                  <Input
                    id="av-time"
                    type="number"
                    min="1"
                    placeholder="Vazio = sem limite"
                    value={timeLimitMin}
                    onChange={(e) => setTimeLimitMin(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Mostrar feedback</Label>
                  <Select
                    value={showFeedback}
                    onValueChange={(v) => setShowFeedback(v as Avaliacao["show_feedback"])}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="after_submit">Após enviar</SelectItem>
                      <SelectItem value="after_pass">Só após aprovar</SelectItem>
                      <SelectItem value="never">Nunca</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
                <Label htmlFor="av-shuffle" className="text-sm">
                  Embaralhar questões
                </Label>
                <Switch id="av-shuffle" checked={shuffle} onCheckedChange={setShuffle} />
              </div>
            </>
          )}

          <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2.5">
            <div>
              <Label htmlFor="av-published" className="text-sm">
                Publicada
              </Label>
              <p className="text-xs text-muted-foreground">
                {scope === "aula"
                  ? "Publicar torna a resposta obrigatória para concluir a aula."
                  : "Só publique depois de cadastrar as questões."}
              </p>
            </div>
            <Switch id="av-published" checked={isPublished} onCheckedChange={setIsPublished} />
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saveAvaliacao.isPending}
          >
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saveAvaliacao.isPending}>
            {saveAvaliacao.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
