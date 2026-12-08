/**
 * Revisão do Relatório de Inteligência pelo consultor.
 *
 * Mesmo contrato da devolutiva do Vanguard: a IA escreve o primeiro
 * rascunho, o consultor revisa e reescreve, e o PDF baixa exatamente o que
 * está salvo — não existe "texto da IA" e "texto editado" em paralelo, é um
 * objeto só.
 *
 * O que este diálogo protege:
 *   • recusa salvar sobre um relatório `approved` — aprovado é somente
 *     leitura, porque o cliente já baixou aquela versão. O caminho é "Reabrir
 *     para edição" no card, que devolve a rascunho antes. O card já esconde o
 *     botão nesse estado; a recusa aqui é a tranca atrás da porta, porque o
 *     salvamento PRESERVA o status (ver abaixo) e escreveria calado;
 *   • salva o WRAPPER inteiro (`version`/`generated_at`/`model` preservados)
 *     e devolve `title`/`status` do próprio artifact — salvar sem isso
 *     rebaixaria o relatório pra `draft` e trocaria o título silenciosamente;
 *   • valida contra as MESMAS regras da edge function antes de deixar salvar
 *     (o deck tem layout fixo: texto acima do teto corta na página);
 *   • avisa antes de fechar com alteração não salva;
 *   • baixar aqui usa o estado EM MEMÓRIA, pra conferir a edição antes de
 *     persistir.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/core/ui/dense";
import { AlertTriangle, Download, Loader2, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useUpsertArtifact } from "@/hooks/core/useArtifacts";
import { downloadPdf } from "@/components/core/pdf/pdf-base";
import { DiagnosticoEstruturalPdf } from "@/components/core/pdf/DiagnosticoEstruturalPdf";
import { DiagnosticoReportEditor } from "./DiagnosticoReportEditor";
import {
  objetivosDoCorte,
  validarRelatorio,
} from "@/lib/core/diagnostico-report-edicao";
import type { DiagnosticoEstruturalReport } from "@/types/core/ai-reports";
import type { DiagnosticoDocumentoVM } from "@/lib/core/diagnostico-documento";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  /** Linha do artifact `diagnostico_estrutural_report`. */
  artifact: {
    id: string;
    cycle_id: string;
    title: string | null;
    status: string | null;
    content: unknown;
  };
  empresa: string;
  filenameBase: string;
  /** Memória de cálculo (banco) — read-only, só pro preview do PDF. */
  documento: DiagnosticoDocumentoVM | null;
}

export function DiagnosticoReviewDialog({
  open,
  onOpenChange,
  artifact,
  empresa,
  filenameBase,
  documento,
}: Props) {
  const { toast } = useToast();
  const upsert = useUpsertArtifact();

  const wrapper = (artifact.content ?? {}) as {
    version?: number;
    generated_at?: string;
    model?: string;
    report?: DiagnosticoEstruturalReport;
  };

  const [report, setReport] = useState<DiagnosticoEstruturalReport | null>(null);
  const salvoRef = useRef<string>("");
  const [confirmarFechar, setConfirmarFechar] = useState(false);
  const [baixando, setBaixando] = useState(false);

  // Rehidrata ao abrir (e quando a IA regera por baixo).
  useEffect(() => {
    if (!open) return;
    const r = wrapper.report ?? null;
    setReport(r ? structuredClone(r) : null);
    salvoRef.current = r ? JSON.stringify(r) : "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, artifact.id, wrapper.generated_at]);

  const sujo = !!report && JSON.stringify(report) !== salvoRef.current;

  const objetivosEsperados = useMemo(
    () => objetivosDoCorte(documento?.decisao?.corte),
    [documento?.decisao?.corte],
  );

  const problemas = useMemo(
    () => (report ? validarRelatorio(report, objetivosEsperados) : []),
    [report, objetivosEsperados],
  );

  async function salvar() {
    if (!report) return;
    if (artifact.status === "approved") {
      toast({
        title: "Relatório aprovado — somente leitura",
        description:
          "O cliente já tem esta versão. Use \"Reabrir para edição\" antes de alterar o texto.",
        variant: "destructive",
      });
      return;
    }
    if (problemas.length > 0) {
      toast({
        title: "Ajuste os campos sinalizados",
        description: `${problemas.length} problema(s) impedem o salvamento — o documento quebraria na diagramação.`,
        variant: "destructive",
      });
      return;
    }
    await upsert.mutateAsync({
      id: artifact.id,
      cycle_id: artifact.cycle_id,
      artifact_type: "diagnostico_estrutural_report",
      // Preserva o envelope: version/generated_at/model continuam os da
      // geração que originou o texto.
      content: { ...wrapper, report } as unknown as Record<string, unknown>,
      // Sem isto o upsert rebaixa pra "draft" e troca o título.
      status: (artifact.status ?? "approved") as never,
      title: artifact.title ?? undefined,
    });
    salvoRef.current = JSON.stringify(report);
    toast({
      title: "Relatório salvo",
      description: "O PDF passa a sair com o texto revisado.",
    });
  }

  async function baixar() {
    if (!report) return;
    setBaixando(true);
    try {
      // Estado em memória: o consultor confere a edição antes de salvar.
      await downloadPdf(
        <DiagnosticoEstruturalPdf
          report={report}
          empresa={empresa}
          documento={documento}
        />,
        filenameBase,
      );
    } finally {
      setBaixando(false);
    }
  }

  function tentarFechar(v: boolean) {
    if (!v && sujo) {
      setConfirmarFechar(true);
      return;
    }
    onOpenChange(v);
  }

  return (
    <>
      <Dialog open={open} onOpenChange={tentarFechar}>
        <DialogContent className="max-w-[95vw] w-full h-[95vh] flex flex-col p-0 gap-0">
          <DialogHeader className="px-6 py-4 border-b shrink-0">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <DialogTitle className="text-lg">
                  Revisar Relatório de Inteligência
                </DialogTitle>
                <DialogDescription className="mt-1">
                  {empresa} · o texto abaixo é o que sai no PDF. Índice CORE,
                  notas e o foco do ciclo vêm da matriz e não se editam aqui.
                </DialogDescription>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                {sujo ? <Chip tone="amber">Alterações não salvas</Chip> : null}
                {problemas.length > 0 ? (
                  <Chip tone="red" className="tabular-nums">
                    <AlertTriangle className="h-3 w-3" />
                    {problemas.length}
                  </Chip>
                ) : null}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={baixar}
                  disabled={!report || baixando}
                >
                  {baixando ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Download className="h-4 w-4 mr-1.5" />
                  )}
                  Baixar PDF
                </Button>
                <Button
                  size="sm"
                  onClick={salvar}
                  disabled={!sujo || upsert.isPending || problemas.length > 0}
                >
                  {upsert.isPending ? (
                    <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                  ) : (
                    <Save className="h-4 w-4 mr-1.5" />
                  )}
                  Salvar
                </Button>
              </div>
            </div>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
            {report ? (
              <div className="max-w-4xl mx-auto space-y-4">
                {problemas.length > 0 ? (
                  <div className="space-y-1.5 rounded-lg border border-destructive/30 bg-destructive/10 p-3">
                    <p className="text-sm font-medium flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4 text-destructive" />
                      {problemas.length} ponto(s) a ajustar antes de salvar
                    </p>
                    <ul className="text-xs text-muted-foreground space-y-0.5">
                      {problemas.slice(0, 8).map((p, i) => (
                        <li key={i}>
                          <span className="font-medium">{p.secao}</span> — {p.mensagem}
                        </li>
                      ))}
                      {problemas.length > 8 ? (
                        <li>… e mais {problemas.length - 8}.</li>
                      ) : null}
                    </ul>
                  </div>
                ) : null}
                <DiagnosticoReportEditor
                  report={report}
                  onChange={setReport}
                  krsEsperados={objetivosEsperados}
                />
              </div>
            ) : (
              <p className="text-sm text-muted-foreground text-center py-12">
                Nenhum relatório gerado ainda.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmarFechar} onOpenChange={setConfirmarFechar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Sair sem salvar?</AlertDialogTitle>
            <AlertDialogDescription>
              As alterações feitas no texto serão perdidas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuar editando</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmarFechar(false);
                onOpenChange(false);
              }}
            >
              Descartar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
