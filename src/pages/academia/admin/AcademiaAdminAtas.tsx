import { useState } from "react";
import { Navigate } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";
import { CheckCircle2, FileText, PenLine, Sparkles } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";
import { AtaDevolutiva } from "@/components/academia/AtaDevolutiva";
import { EditorDeAta } from "@/components/academia/admin/EditorDeAta";
import { AtaDownloadButton } from "@/components/academia/pdf/AtaDownloadButton";
import { ataVazia, limparAta } from "@/lib/academia/ata";
import {
  useAprovarAta,
  useAtasParaRevisar,
  useGerarAta,
  useSalvarAta,
  type AtaConteudo,
  type AtaParaRevisar,
} from "@/hooks/academia/useAcademiaAta";

/**
 * A fila de trabalho das atas.
 *
 * Duas coisas mudaram em relação à versão anterior desta tela:
 *
 * 1. Ela deixou de ser só "rascunhos a revisar". A reunião que PASSOU e cuja
 *    transcrição nunca chegou era invisível aqui — `ata_status` ficava NULL e a
 *    RPC filtrava por 'draft'. Ninguém do time via, e o poller retentava a cada
 *    5 minutos, para sempre, em silêncio. Agora ela aparece com o caminho da
 *    ata escrita à mão, que é o que o CORE já oferecia.
 * 2. Editar deixou de significar publicar. Havia um caminho de escrita só —
 *    `aprovar_ata` — então corrigir metade do texto e voltar amanhã não existia.
 */

const ROTULO_DO_TIPO: Record<string, string> = {
  devolutiva: "Devolutiva",
  conclusao: "Conclusão",
  cs: "Conversa",
};

/** O `transcript_status` cru não quer dizer nada para quem lê a tela. */
const ROTULO_DA_TRANSCRICAO: Record<string, string> = {
  ready: "Transcrição recebida",
  processing: "Transcrição processando",
  not_available: "Sem transcrição",
  failed: "Falha ao buscar a transcrição",
};

export default function AcademiaAdminAtas() {
  const { isStaff } = useAuthContext();
  const { data: atas, isLoading } = useAtasParaRevisar(!!isStaff);

  if (!isStaff) return <Navigate to="/academia/trilha" replace />;

  const rascunhos = (atas ?? []).filter((a) => a.situacao === "rascunho");
  const semTranscricao = (atas ?? []).filter((a) => a.situacao === "sem_transcricao");

  return (
    <div className="p-4 md:p-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold">Atas</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Rascunhos escritos a partir da transcrição, e as reuniões que passaram sem
          transcrição nenhuma. O aluno só vê depois que você liberar.
        </p>
      </header>

      {isLoading ? (
        <Skeleton className="h-64 w-full" />
      ) : !atas?.length ? (
        <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-brl-primary" />
          <h2 className="font-semibold">Nada esperando</h2>
          <p className="max-w-sm text-sm text-muted-foreground">
            Assim que uma reunião acontecer e a transcrição chegar, o rascunho aparece aqui.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {rascunhos.length > 0 ? (
            <section className="space-y-4">
              <h2 className="text-sm font-medium text-muted-foreground">
                Rascunhos para revisar ({rascunhos.length})
              </h2>
              {rascunhos.map((a) => (
                <CartaoAta key={a.id} item={a} />
              ))}
            </section>
          ) : null}

          {semTranscricao.length > 0 ? (
            <section className="space-y-4">
              <h2 className="text-sm font-medium text-muted-foreground">
                Sem transcrição ({semTranscricao.length})
              </h2>
              {/* Estas eram invisíveis: a reunião acontecia, a transcrição não
                  vinha, e não havia fila nem caminho para registrar nada. */}
              <p className="text-xs text-muted-foreground">
                A reunião aconteceu e a transcrição não veio. A ata dessas precisa ser escrita
                à mão — sem isso, não fica registro nenhum para o aluno.
              </p>
              {semTranscricao.map((a) => (
                <CartaoAta key={a.id} item={a} />
              ))}
            </section>
          ) : null}
        </div>
      )}
    </div>
  );
}

function CartaoAta({ item }: { item: AtaParaRevisar }) {
  const aprovar = useAprovarAta();
  const salvar = useSalvarAta();
  const gerar = useGerarAta();

  const [editando, setEditando] = useState(false);
  const [rascunho, setRascunho] = useState<AtaConteudo>(item.ata ?? {});

  const semAta = !item.ata;
  const semTranscricao = item.situacao === "sem_transcricao";
  const ocupado = aprovar.isPending || salvar.isPending || gerar.isPending;

  const limpa = limparAta(rascunho);
  const naoDaParaPublicar = ataVazia(rascunho);

  const abrirEditor = () => {
    setRascunho(item.ata ?? {});
    setEditando(true);
  };

  return (
    <section
      className={cn(
        "rounded-xl border bg-card p-5",
        semTranscricao ? "border-border" : "border-amber-500/40",
      )}
    >
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 font-semibold">
            <FileText className="h-4 w-4 text-brl-primary" />
            {ROTULO_DO_TIPO[item.kind] ?? "Reunião"} de{" "}
            {format(parseISO(item.session_date), "d 'de' MMMM", { locale: ptBR })}
          </h3>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {item.aluno_nome ?? "—"} ·{" "}
            {ROTULO_DA_TRANSCRICAO[item.transcript_status ?? ""] ?? "Transcrição não buscada"}
          </p>
        </div>
        <Badge variant="outline" className="shrink-0 text-[10px]">
          {semTranscricao ? "sem transcrição" : "rascunho"}
        </Badge>
      </div>

      {editando ? (
        <div className="space-y-4">
          <EditorDeAta ata={rascunho} onChange={setRascunho} />
          <div className="flex flex-wrap gap-2 border-t border-border pt-4">
            <Button
              size="sm"
              variant="outline"
              disabled={ocupado}
              onClick={() =>
                salvar.mutate(
                  { meetingId: item.id, ata: limpa },
                  { onSuccess: () => setEditando(false) },
                )
              }
            >
              Salvar rascunho
            </Button>
            <Button
              size="sm"
              disabled={ocupado || naoDaParaPublicar}
              title={naoDaParaPublicar ? "A ata está vazia" : undefined}
              onClick={() =>
                aprovar.mutate(
                  { meetingId: item.id, ata: limpa },
                  { onSuccess: () => setEditando(false) },
                )
              }
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              Salvar e liberar
            </Button>
            <Button size="sm" variant="ghost" disabled={ocupado} onClick={() => setEditando(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : semAta ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {semTranscricao
              ? "Não veio transcrição desta reunião, então não há o que a IA rascunhe."
              : "A transcrição chegou, mas a ata ainda não foi escrita."}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={abrirEditor}>
              <PenLine className="mr-1.5 h-4 w-4" />
              Escrever à mão
            </Button>
            {/* Só oferece a IA quando há transcrição: sem ela a edge function
                devolve 409, e o botão seria uma promessa que não se cumpre. */}
            {!semTranscricao ? (
              <Button
                size="sm"
                variant="outline"
                disabled={ocupado}
                onClick={() => gerar.mutate(item.id)}
              >
                <Sparkles className="mr-1.5 h-4 w-4" />
                Rascunhar agora
              </Button>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          {/* A mesma renderização da tela do aluno. Duas versões do mesmo texto
              divergem, e aí se aprova uma coisa e entrega outra. */}
          <div className="rounded-lg border border-border bg-muted/20 p-4">
            <AtaDevolutiva ata={item.ata!} data={item.session_date} />
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              size="sm"
              disabled={ocupado}
              onClick={() => aprovar.mutate({ meetingId: item.id })}
            >
              <CheckCircle2 className="mr-1.5 h-4 w-4" />
              Liberar para o aluno
            </Button>
            <Button size="sm" variant="outline" disabled={ocupado} onClick={abrirEditor}>
              Corrigir
            </Button>
            <AtaDownloadButton
              ata={item.ata!}
              data={item.session_date}
              kind={item.kind}
              titulo={item.titulo}
              aluno={item.aluno_nome}
              variant="ghost"
            />
            {!semTranscricao ? (
              <Button
                size="sm"
                variant="ghost"
                disabled={ocupado}
                onClick={() => gerar.mutate(item.id)}
              >
                Rascunhar de novo
              </Button>
            ) : null}
          </div>
        </>
      )}
    </section>
  );
}
