import { Award, CheckCircle2, Clock, Lock, RotateCcw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { notaDeCorte } from "@/lib/academia/nota-de-corte";
import type { ProvaDaAula } from "@/lib/academia/provas-da-aula";
import {
  useMinhasTentativas,
  type Avaliacao,
  type Tentativa,
} from "@/hooks/academia/useAcademiaAvaliacoes";

interface CartaoProvaDaAulaProps {
  prova: ProvaDaAula;
  onAbrir: (avaliacao: Avaliacao) => void;
}

/** A tentativa que conta para a tela: a última que o aluno entregou. */
function ultimaEntregue(tentativas: Tentativa[] | undefined, avaliacaoId: string): Tentativa | null {
  const minhas = (tentativas ?? [])
    .filter((t) => t.avaliacao_id === avaliacaoId && t.status !== "anulada" && t.submitted_at)
    .sort((a, b) => a.attempt_number - b.attempt_number);
  return minhas[minhas.length - 1] ?? null;
}

/**
 * A prova que fecha o módulo (ou a disciplina, ou a trilha), no fim da última
 * aula que ela cobre.
 *
 * O cartão existe para responder UMA pergunta: por que "Próxima aula" está
 * trancado se eu terminei o vídeo? A resposta é a prova — e antes dela só
 * existia na visão geral da trilha, uma tela que o aluno tinha acabado de
 * fechar.
 *
 * Reprovado não vira beco: o botão volta como "Refazer a prova", porque é
 * exatamente isso que a nota abaixo do corte pede. Ele só some quando o admin
 * pôs limite de tentativas e ele acabou — aí quem destrava é uma pessoa, e
 * fingir que há um botão seria pior.
 */
export function CartaoProvaDaAula({ prova, onAbrir }: CartaoProvaDaAulaProps) {
  const { data: tentativas } = useMinhasTentativas();
  const { avaliacao } = prova;

  const aprovado = (tentativas ?? []).some(
    (t) => t.avaliacao_id === avaliacao.id && t.passed === true,
  );
  const ultima = ultimaEntregue(tentativas, avaliacao.id);
  const aguardando = !aprovado && ultima?.status === "submetida";
  const reprovado = !aprovado && !aguardando && ultima?.passed === false;

  const usadas = (tentativas ?? []).filter(
    (t) => t.avaliacao_id === avaliacao.id && t.status !== "anulada",
  ).length;
  const restantes =
    avaliacao.max_attempts == null ? null : Math.max(0, avaliacao.max_attempts - usadas);
  const semTentativas = restantes === 0;

  const corte = notaDeCorte(avaliacao);

  // Verde quando há o que comemorar ou o que fazer; cinza quando ainda não é a
  // hora. Vermelho fica só para a reprovação, que é o único estado que pede
  // ação corretiva.
  const tom = aprovado
    ? "border-brl-primary/30 bg-brl-primary/5"
    : reprovado
      ? "border-destructive/30 bg-destructive/5"
      : prova.liberada
        ? "academia-vidro academia-vidro-verde"
        : "border-border bg-muted/30";

  const legenda = aprovado
    ? ultima?.score != null
      ? `Aprovado com ${ultima.score}%.`
      : "Aprovado."
    : aguardando
      ? "Respostas enviadas. Um consultor corrige e o resultado chega por aqui."
      : reprovado
        ? `Você fez ${ultima?.score ?? 0}%${corte != null ? ` e o mínimo é ${corte}%` : ""}. ${
            semTentativas
              ? "As tentativas acabaram — fale com a equipe."
              : "Refaça a prova para liberar o que vem depois."
          }`
        : prova.liberada
          ? `Disponível${corte != null ? ` · mínimo ${corte}% para aprovação` : ""}.`
          : prova.pendencia;

  return (
    <div className={cn("rounded-xl border px-5 py-4", tom)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
              aprovado
                ? "bg-brl-primary text-white"
                : reprovado
                  ? "bg-destructive/10 text-destructive"
                  : prova.liberada
                    ? "bg-brl-primary/10 text-brl-primary"
                    : "bg-muted text-muted-foreground",
            )}
          >
            {aprovado ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : aguardando ? (
              <Clock className="h-4 w-4" />
            ) : reprovado ? (
              <XCircle className="h-4 w-4" />
            ) : prova.liberada ? (
              <Award className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
          </span>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {prova.rotulo}
              {prova.contexto ? ` · ${prova.contexto}` : ""}
            </p>
            <p className="text-base font-semibold">{avaliacao.title}</p>
            <p className="mt-0.5 text-sm text-foreground/75">{legenda}</p>
            {restantes != null && !aprovado && restantes > 0 && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {restantes} tentativa{restantes === 1 ? "" : "s"} restante
                {restantes === 1 ? "" : "s"}.
              </p>
            )}
          </div>
        </div>

        {!aprovado && !aguardando && (
          <Button
            size="sm"
            variant={reprovado ? "default" : "outline"}
            className="gap-1.5"
            disabled={!prova.liberada || semTentativas}
            onClick={() => onAbrir(avaliacao)}
          >
            {reprovado ? (
              <>
                <RotateCcw className="h-4 w-4" />
                Refazer a prova
              </>
            ) : (
              <>
                <Award className="h-4 w-4" />
                Fazer prova
              </>
            )}
          </Button>
        )}
      </div>
    </div>
  );
}
