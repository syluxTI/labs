import { Button } from "@/components/ui/button";
import { Chip } from "@/components/core/ui/dense";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { CheckCircle2, Download, Loader2, PenLine, RefreshCw, Sparkles, Undo2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type ReactElement } from "react";
import { useGenerateReport } from "@/hooks/core/useGenerateReport";
import {
  useArtifactByType,
  useReopenArtifact,
  useSignArtifact,
} from "@/hooks/core/useArtifacts";
import { ReportTextoDialog } from "@/components/core/ReportTextoDialog";
import { downloadPdf } from "@/components/core/pdf/pdf-base";
import type { Pilar } from "@/lib/core-methodology";

interface ReportActionsProps<TReport> {
  /** Short name shown in the card header. */
  title: string;
  /** Description shown in the card. */
  description: string;
  /** Edge-function name that generates the report. */
  functionName: string;
  /** Artifact type used to persist the generated report. */
  artifactType: string;
  /** Cycle where the report lives. */
  cycleId: string;
  /** Optional pilar filter. */
  pilar?: Pilar;
  /** Filename (without extension) for the downloaded PDF. */
  filenameBase: string;
  /** Render function from JSON report → React PDF component. */
  renderPdf: (report: TReport) => ReactElement;
  /**
   * Whether to show the "Gerar/Regerar relatório" button. Default `true`.
   * Pass `false` for download-only views (cliente / CS): só "Baixar PDF".
   */
  canGenerate?: boolean;
  /**
   * A geração já PUBLICA a versão nova (manda `publicar: true`; a função
   * grava o artifact assinado) e o botão vira "Atualizar relatório". É o card
   * do cliente no Controle: o consultor atualiza o PDF que o cliente baixa
   * sem passar pela revisão do console. Só para funções que aceitam
   * `publicar` (hoje, generate-core-relatorio-evolucao).
   */
  publicarAoGerar?: boolean;
  /**
   * Quando presente, mostra "Revisar texto" (habilitado só com relatório
   * pronto). Quem passa é responsável por abrir o editor.
   */
  onEdit?: () => void;
  /**
   * Revisão de texto genérica embutida (`ReportTextoDialog`): todo campo de
   * texto do report editável antes do PDF. Use quando não há editor dedicado
   * (o Diagnóstico tem o seu, via `onEdit`).
   */
  editavel?: boolean;
  /**
   * Relatório-GATE de fase (fases 6 e 7): mostra "Aprovar e fechar a fase"
   * (assina o artifact; o trigger do banco avança a fase no ato) e, quando
   * assinado, trava gerar/revisar e oferece "Reabrir para edição" (reabrir
   * NÃO regride a fase já avançada). Passe `assinavel={canEdit}`.
   * O Diagnóstico NÃO usa isto de propósito: aprovar lá não pode mexer na
   * fase, então ele injeta os próprios botões via `extraActions`.
   */
  assinavel?: boolean;
  /** Botões extras à direita (ex.: aprovar/reabrir). */
  extraActions?: React.ReactNode;
  /** Ícone de ajuda ("?") renderizado ao lado do título — ex.: <CardAjuda/>. */
  titleAjuda?: React.ReactNode;
  /** Badge extra no cabeçalho (ex.: Rascunho/Aprovado). */
  statusBadge?: React.ReactNode;
}

/**
 * Drop-in card that shows the state of an AI-generated CORE report
 * ("not generated", "generating", "ready") and exposes two buttons:
 *   - "Gerar relatório" — invokes the edge function agent
 *   - "Baixar PDF" — downloads the rendered document
 */
export function ReportActions<TReport>({
  title,
  titleAjuda,
  description,
  functionName,
  artifactType,
  cycleId,
  pilar,
  filenameBase,
  renderPdf,
  canGenerate = true,
  publicarAoGerar = false,
  onEdit,
  editavel,
  assinavel,
  extraActions,
  statusBadge,
}: ReportActionsProps<TReport>) {
  const sign = useSignArtifact();
  const reopen = useReopenArtifact();
  const generate = useGenerateReport<TReport>(functionName);
  const qc = useQueryClient();
  const { data: artifact, isLoading } = useArtifactByType(
    cycleId,
    // cast here — any artifact_type string works
    artifactType as never,
    pilar ? { pilar } : undefined,
  );

  /**
   * Funções assíncronas respondem { accepted } e geram em background (o
   * gateway corta respostas síncronas longas). Aqui: guarda o generated_at
   * de antes do clique e refaz a query a cada 5s até ele mudar (ou 8 min).
   */
  const [baselineGeradoEm, setBaselineGeradoEm] = useState<string | null>(null);
  useEffect(() => {
    if (baselineGeradoEm === null) return;
    const timer = setInterval(() => {
      qc.invalidateQueries({ queryKey: ["core", "artifacts", cycleId] });
    }, 5000);
    const deadline = setTimeout(() => setBaselineGeradoEm(null), 8 * 60_000);
    return () => {
      clearInterval(timer);
      clearTimeout(deadline);
    };
  }, [baselineGeradoEm, cycleId, qc]);

  const wrapper =
    artifact?.content && typeof artifact.content === "object"
      ? (artifact.content as {
          version?: number;
          generated_at?: string;
          model?: string;
          report?: TReport;
        })
      : null;
  const ready = !!wrapper?.report;
  const assinado = assinavel ? artifact?.status === "signed" : false;
  const [editorAberto, setEditorAberto] = useState(false);

  // A geração em background terminou quando o generated_at avança.
  const gerando =
    baselineGeradoEm !== null &&
    (wrapper?.generated_at ?? "") === baselineGeradoEm;
  useEffect(() => {
    if (baselineGeradoEm !== null && !gerando) setBaselineGeradoEm(null);
  }, [baselineGeradoEm, gerando]);

  async function handleDownload() {
    if (!wrapper?.report) return;
    await downloadPdf(renderPdf(wrapper.report), filenameBase);
  }

  const statusChips =
    statusBadge || assinado || gerando || ready ? (
      <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
        {statusBadge}
        {assinado ? (
          <Chip tone="green">
            <CheckCircle2 className="h-3 w-3" />
            Assinado
          </Chip>
        ) : null}
        {gerando ? (
          <Chip tone="blue">
            <Loader2 className="h-3 w-3 animate-spin" />
            Gerando…
          </Chip>
        ) : ready && !assinado ? (
          <Chip tone="yellow">Pronto</Chip>
        ) : null}
      </div>
    ) : undefined;

  return (
    <CorePanel
      icon={Sparkles}
      title={
        <>
          {title}
          {titleAjuda}
        </>
      }
      description={description}
      action={statusChips}
      bodyClassName="flex flex-wrap items-center gap-2"
    >
      {canGenerate && !assinado ? (
        <Button
          onClick={() => {
            setBaselineGeradoEm(wrapper?.generated_at ?? "");
            generate.mutate(
              { cycle_id: cycleId, pilar, ...(publicarAoGerar ? { publicar: true } : {}) },
              { onError: () => setBaselineGeradoEm(null) },
            );
          }}
          disabled={generate.isPending || gerando || isLoading}
          title={
            publicarAoGerar
              ? "Gera a versão com os dados de hoje e já a libera ao cliente, no lugar da atual."
              : undefined
          }
        >
          {generate.isPending || gerando ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : publicarAoGerar ? (
            <RefreshCw className="h-4 w-4 mr-2" />
          ) : (
            <Sparkles className="h-4 w-4 mr-2" />
          )}
          {publicarAoGerar
            ? "Atualizar relatório"
            : ready
              ? "Regerar relatório"
              : "Gerar relatório"}
        </Button>
      ) : null}
      <Button
        variant="outline"
        onClick={handleDownload}
        disabled={!ready}
      >
        <Download className="h-4 w-4 mr-2" />
        Baixar PDF
      </Button>
      {(onEdit || editavel) && !assinado ? (
        <Button
          variant="outline"
          onClick={onEdit ?? (() => setEditorAberto(true))}
          disabled={!ready || gerando}
        >
          <PenLine className="h-4 w-4 mr-2" />
          Revisar texto
        </Button>
      ) : null}
      {assinavel && artifact ? (
        assinado ? (
          <Button
            variant="ghost"
            onClick={() => reopen.mutate((artifact as { id: string }).id)}
            disabled={reopen.isPending}
            title="Reabrir volta o documento a rascunho para regerar ou editar. A fase já avançada não regride."
          >
            {reopen.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <Undo2 className="h-4 w-4 mr-2" />
            )}
            Reabrir para edição
          </Button>
        ) : (
          <Button
            onClick={() => sign.mutate((artifact as { id: string }).id)}
            disabled={!ready || gerando || sign.isPending}
            title="Aprovar assina o relatório. É o gate: a fase do ciclo avança no ato."
          >
            {sign.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin mr-2" />
            ) : (
              <CheckCircle2 className="h-4 w-4 mr-2" />
            )}
            Aprovar e fechar a fase
          </Button>
        )
      ) : null}
      {extraActions}
      {editavel && artifact && wrapper ? (
        <ReportTextoDialog
          open={editorAberto}
          onOpenChange={setEditorAberto}
          titulo={title}
          artifactId={(artifact as { id: string }).id}
          cycleId={cycleId}
          wrapper={wrapper as Record<string, unknown> & { report?: unknown }}
        />
      ) : null}
      {wrapper?.generated_at ? (
        <span className="text-xs tabular-nums text-muted-foreground">
          Gerado em{" "}
          {new Date(wrapper.generated_at).toLocaleString("pt-BR")}
        </span>
      ) : null}
    </CorePanel>
  );
}
