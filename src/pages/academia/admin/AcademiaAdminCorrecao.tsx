import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { differenceInDays, formatDistanceToNowStrict } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CheckCircle2, ClipboardCheck, Download, FileText, UserRound } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import {
  useCorrigirResposta,
  useFilaCorrecao,
  useRespostasDaTentativa,
  type ItemFila,
  type RespostaParaCorrigir,
} from "@/hooks/academia/useAcademiaCorrecao";

/**
 * Correção manual: dissertativas e comprovações de aplicação prática.
 *
 * A fila é ordenada por mais antiga primeiro e colore por idade, no desenho do
 * `DocumentosPendentesCard` do CORE — lá isso resolveu o mesmo problema: sem
 * ver a espera, ninguém sente urgência de corrigir.
 */
export default function AcademiaAdminCorrecao() {
  const { isStaff } = useAuthContext();
  const { data: fila, isLoading } = useFilaCorrecao(!!isStaff);
  const [selecionada, setSelecionada] = useState<string | null>(null);

  useEffect(() => {
    if (!fila?.length) {
      setSelecionada(null);
      return;
    }
    if (!selecionada || !fila.some((f) => f.tentativa_id === selecionada)) {
      setSelecionada(fila[0].tentativa_id);
    }
  }, [fila, selecionada]);

  if (!isStaff) return <Navigate to="/academia/trilha" replace />;

  const atual = (fila ?? []).find((f) => f.tentativa_id === selecionada) ?? null;

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold">Correção</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Respostas dissertativas e comprovações de aplicação prática esperando avaliação.
        </p>
      </header>

      {isLoading ? (
        <div className="grid gap-6 lg:grid-cols-[24rem_1fr]">
          <Skeleton className="h-96 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : !fila?.length ? (
        // Estado positivo, e não uma lista vazia: quem abre a tela precisa
        // saber que não há dívida, não ficar em dúvida se carregou.
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-brl-primary" />
          <h2 className="font-semibold">Nada para corrigir</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Toda prova enviada já foi avaliada. Quando um aluno enviar uma comprovação, ela
            aparece aqui.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[24rem_1fr]">
          <section className="min-w-0">
            <ul className="space-y-2">
              {fila.map((item) => (
                <li key={item.tentativa_id}>
                  <LinhaFila
                    item={item}
                    selecionada={item.tentativa_id === selecionada}
                    onSelecionar={() => setSelecionada(item.tentativa_id)}
                  />
                </li>
              ))}
            </ul>
          </section>

          <section className="min-w-0">
            {atual ? (
              <PainelCorrecao item={atual} />
            ) : (
              <p className="rounded-lg border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Escolha uma prova.
              </p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

function LinhaFila({
  item,
  selecionada,
  onSelecionar,
}: {
  item: ItemFila;
  selecionada: boolean;
  onSelecionar: () => void;
}) {
  const dias = differenceInDays(new Date(), new Date(item.submetida_em));
  // Mesma escala do CORE: uma semana esperando é âmbar, um mês é problema.
  const urgencia =
    dias >= 30 ? "border-destructive/40" : dias >= 7 ? "border-amber-500/40" : "border-border";

  return (
    <button
      type="button"
      onClick={onSelecionar}
      className={cn(
        "w-full rounded-lg border bg-card p-3 text-left transition-colors",
        selecionada ? "border-brl-primary bg-brl-primary/5" : `${urgencia} hover:bg-muted/40`,
      )}
    >
      <div className="flex items-start gap-2">
        <UserRound className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{item.aluno_nome ?? "—"}</p>
          <p className="truncate text-xs text-muted-foreground">
            {item.modulo_titulo ? `${item.modulo_titulo} · ` : ""}
            {item.avaliacao_titulo}
          </p>
        </div>
        <Badge variant="outline" className="shrink-0 text-[10px]">
          {item.respostas_pendentes}
        </Badge>
      </div>
      <p
        className={cn(
          "mt-1.5 text-[11px]",
          dias >= 7 ? "text-amber-600" : "text-muted-foreground",
        )}
      >
        esperando {formatDistanceToNowStrict(new Date(item.submetida_em), { locale: ptBR })}
      </p>
    </button>
  );
}

function PainelCorrecao({ item }: { item: ItemFila }) {
  const { data: respostas, isLoading } = useRespostasDaTentativa(item.tentativa_id);

  if (isLoading) return <Skeleton className="h-96 w-full" />;

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-border bg-card p-4">
        <h2 className="font-semibold">{item.aluno_nome}</h2>
        <p className="text-sm text-muted-foreground">
          {item.empresa ?? "sem empresa"} · {item.avaliacao_titulo}
        </p>
      </div>

      {(respostas ?? []).map((r) => (
        <CartaoResposta key={r.resposta_id} resposta={r} />
      ))}
    </div>
  );
}

function CartaoResposta({ resposta }: { resposta: RespostaParaCorrigir }) {
  const corrigir = useCorrigirResposta();
  const jaCorrigida = resposta.is_correct !== null;
  const [nota, setNota] = useState<string>(
    resposta.points_awarded != null ? String(resposta.points_awarded) : "",
  );
  const [feedback, setFeedback] = useState(resposta.feedback ?? "");

  const notaNum = Number(nota);
  const notaValida = nota !== "" && !Number.isNaN(notaNum) && notaNum >= 0 && notaNum <= resposta.points;

  return (
    <div
      className={cn(
        "rounded-xl border bg-card p-4",
        jaCorrigida ? "border-border opacity-70" : "border-amber-500/40",
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-3">
        <p className="text-sm font-medium">{resposta.enunciado}</p>
        <Badge variant="secondary" className="shrink-0 text-[10px]">
          {resposta.points} {resposta.points === 1 ? "ponto" : "pontos"}
        </Badge>
      </div>

      <div className="mb-4 rounded-lg border border-border bg-muted/30 p-3">
        <RespostaDoAluno resposta={resposta} />
      </div>

      {jaCorrigida ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <CheckCircle2 className="h-4 w-4 text-brl-primary" />
          Corrigida: {resposta.points_awarded} de {resposta.points}
          {resposta.feedback ? ` — “${resposta.feedback}”` : ""}
        </p>
      ) : (
        <div className="space-y-3">
          <div className="flex items-end gap-3">
            <div className="w-28">
              <label className="text-xs text-muted-foreground">Nota</label>
              <Input
                type="number"
                min={0}
                max={resposta.points}
                step="0.5"
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder={`0 a ${resposta.points}`}
              />
            </div>
            <Button
              size="sm"
              disabled={!notaValida || corrigir.isPending}
              onClick={() =>
                corrigir.mutate({
                  respostaId: resposta.resposta_id,
                  points: notaNum,
                  feedback: feedback.trim() || undefined,
                })
              }
            >
              <ClipboardCheck className="mr-1.5 h-4 w-4" />
              Registrar
            </Button>
          </div>
          <Textarea
            rows={2}
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            placeholder="Feedback para o aluno (opcional, mas é o que ensina)"
            className="resize-none text-sm"
          />
        </div>
      )}
    </div>
  );
}

/** Mostra a resposta conforme o tipo — arquivo vira link assinado. */
function RespostaDoAluno({ resposta }: { resposta: RespostaParaCorrigir }) {
  if (resposta.input_type === "upload") {
    const arquivos =
      (resposta.value as { arquivos?: { path: string; name: string }[] } | null)?.arquivos ?? [];
    if (arquivos.length === 0) {
      return <p className="text-sm text-muted-foreground">Nenhum arquivo enviado.</p>;
    }
    return (
      <ul className="space-y-1.5">
        {arquivos.map((a) => (
          <li key={a.path}>
            <BotaoArquivo path={a.path} nome={a.name} />
          </li>
        ))}
      </ul>
    );
  }

  if (typeof resposta.value === "string") {
    return <p className="whitespace-pre-wrap text-sm">{resposta.value}</p>;
  }

  if (resposta.value && typeof resposta.value === "object") {
    return (
      <div className="space-y-2">
        {Object.entries(resposta.value as Record<string, string>).map(([k, v]) => (
          <div key={k}>
            <p className="text-xs font-medium text-muted-foreground">{k}</p>
            <p className="whitespace-pre-wrap text-sm">{String(v)}</p>
          </div>
        ))}
      </div>
    );
  }

  return <p className="text-sm text-muted-foreground">Sem resposta.</p>;
}

/**
 * O link é assinado na hora do clique, não no render: uma URL assinada dura
 * uma hora, e a tela de correção fica aberta bem mais do que isso.
 */
function BotaoArquivo({ path, nome }: { path: string; nome: string }) {
  const [abrindo, setAbrindo] = useState(false);

  async function abrir() {
    setAbrindo(true);
    const { data } = await supabase.storage
      .from("academia-comprovacoes")
      .createSignedUrl(path, 60 * 10);
    setAbrindo(false);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }

  return (
    <button
      type="button"
      onClick={abrir}
      disabled={abrindo}
      className="flex w-full items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-sm transition-colors hover:bg-muted/50"
    >
      <FileText className="h-4 w-4 shrink-0 text-brl-primary" />
      <span className="min-w-0 flex-1 truncate">{nome}</span>
      <Download className="h-3.5 w-3.5 shrink-0 opacity-60" />
    </button>
  );
}
