import { useState } from "react";
import { AlertCircle, FileUp, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ImportarDiagnosticoDialog } from "./ImportarDiagnosticoDialog";
import { PreviaImportacaoEditor } from "./PreviaImportacaoEditor";
import {
  useAplicarImportacao,
  useDescartarImportacao,
  useImportacaoAtual,
  useReprocessarImportacao,
} from "@/hooks/academia/useImportacaoDiagnostico";

/**
 * Máquina de estados da importação por PDF.
 *
 * Fica ACIMA do DiagnosticoPanel e fora dele: aquele arquivo já passa de 600
 * linhas com três diálogos, e depois de aplicada a importação é ele quem cobre
 * reordenar, publicar e editar em profundidade — não há um segundo editor aqui.
 */
export function ImportacaoDiagnosticoPanel() {
  const { data: imp, isLoading } = useImportacaoAtual();
  const aplicar = useAplicarImportacao();
  const descartar = useDescartarImportacao();
  const reprocessar = useReprocessarImportacao();
  const [dialogOpen, setDialogOpen] = useState(false);

  const emVoo = imp?.status === "pendente" || imp?.status === "processando";

  return (
    <section className="rounded-xl border bg-card p-4">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">Importar perguntas de um PDF</h2>
          <p className="text-sm text-muted-foreground">
            Extrai as perguntas de um questionário em PDF e agrupa por seção, sugerindo o
            tipo de resposta de cada uma. A proposta fica aqui para você revisar, corrigir e
            completar — nada entra no diagnóstico sem a sua confirmação.
          </p>
        </div>
        {!emVoo && imp?.status !== "pronto" && (
          <Button size="sm" onClick={() => setDialogOpen(true)} disabled={isLoading}>
            <FileUp className="mr-1.5 h-4 w-4" /> Escolher PDF
          </Button>
        )}
      </header>

      {emVoo && (
        <div className="flex items-center gap-3 rounded-lg border bg-muted/30 px-3 py-3 text-sm">
          <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
          <div className="flex-1">
            <p className="font-medium">Extraindo as perguntas de “{imp.file_name}”…</p>
            <p className="text-xs text-muted-foreground">
              Costuma levar de 1 a 3 minutos. Pode sair desta tela — o resultado fica salvo.
            </p>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => descartar.mutate(imp)}
            disabled={descartar.isPending}
          >
            Cancelar
          </Button>
        </div>
      )}

      {imp?.status === "falhou" && (
        <div className="space-y-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-3">
          <p className="flex items-start gap-2 text-sm text-destructive">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            {imp.error_message ?? "A leitura falhou."}
          </p>
          <div className="flex gap-2">
            {/* Tentar de novo NÃO pede o arquivo outra vez: ele já está no
                Storage e a linha guarda o path. */}
            <Button
              size="sm"
              variant="outline"
              onClick={() => reprocessar.mutate(imp.id)}
              disabled={reprocessar.isPending}
            >
              <RefreshCw className="mr-1.5 h-3.5 w-3.5" /> Tentar de novo
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => descartar.mutate(imp)}
              disabled={descartar.isPending}
            >
              Descartar
            </Button>
          </div>
        </div>
      )}

      {imp?.status === "pronto" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            Perguntas extraídas de “{imp.file_name}”. Confira antes de importar: o texto
            precisa bater com o PDF, e o tipo de resposta é o que mais sai errado.
          </p>
          <PreviaImportacaoEditor
            importacao={imp}
            aplicando={aplicar.isPending}
            onAplicar={() => aplicar.mutate(imp.id)}
            onDescartar={() => descartar.mutate(imp)}
          />
        </div>
      )}

      {!imp && !isLoading && (
        <p className="text-sm text-muted-foreground">
          Nenhum PDF importado ainda. Se o questionário já existe em PDF, importe em vez de
          digitar pergunta por pergunta no painel abaixo.
        </p>
      )}

      {imp?.status === "aplicado" && (
        <p className="text-sm text-muted-foreground">
          Última importação aplicada: {imp.applied_bloco_ids?.length ?? 0} bloco(s) de “
          {imp.file_name}”. Eles estão despublicados na lista abaixo.
        </p>
      )}

      <ImportarDiagnosticoDialog open={dialogOpen} onOpenChange={setDialogOpen} />
    </section>
  );
}
