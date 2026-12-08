/**
 * Relatório de Inteligência embutido na página — o PDF aprovado aberto na
 * tela, com download.
 *
 * Mesma porta do `DiagnosticoReportCard` no modo cliente: só aparece depois
 * que o consultor aprovar. Antes disso o card de cima já explica que o
 * relatório está em preparação, então este simplesmente não renderiza.
 *
 * O PDF é gerado no navegador (React-PDF), igual ao "Baixar PDF": não existe
 * arquivo guardado. Renderizamos UMA vez por versão do relatório e usamos o
 * mesmo Blob no <iframe>, no "Abrir em nova aba" e no download — clicar em
 * baixar não gera o deck de novo.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Download, ExternalLink, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DiagnosticoEstruturalPdf } from "@/components/core/pdf/DiagnosticoEstruturalPdf";
import { renderPdfBlob, savePdfBlob } from "@/components/core/pdf/pdf-base";
import { useArtifactByType } from "@/hooks/core/useArtifacts";
import type { DiagnosticoEstruturalReport } from "@/types/core/ai-reports";
import {
  diagnosticoPdfFilename,
  type DiagnosticoDocumentoVM,
} from "@/lib/core/diagnostico-documento";

/**
 * Espera as queries da memória de cálculo assentarem antes de renderizar:
 * `useDiagnosticoDocumento` junta cinco queries que chegam em momentos
 * diferentes, e cada chegada mudaria o PDF. Sem a espera o deck seria gerado
 * várias vezes seguidas na abertura da página.
 */
const RENDER_DEBOUNCE_MS = 400;

interface PdfRenderizado {
  versao: string;
  blob: Blob;
  url: string;
}

export function DiagnosticoPdfEmbedCard({
  cycleId,
  empresa,
  documento,
}: {
  cycleId: string;
  empresa: string;
  documento: DiagnosticoDocumentoVM | null;
}) {
  // Mesma query do DiagnosticoReportCard — react-query devolve do cache.
  const { data: artifact } = useArtifactByType(
    cycleId,
    "diagnostico_estrutural_report",
  );
  const report =
    (artifact?.content as { report?: DiagnosticoEstruturalReport } | undefined)
      ?.report ?? null;
  const aprovado = artifact?.status === "approved";

  // O que muda o PDF: a versão do relatório e a memória de cálculo. Chave em
  // string para o efeito não disparar a cada objeto novo com o mesmo conteúdo.
  const documentoSig = useMemo(() => JSON.stringify(documento), [documento]);
  const versao =
    aprovado && report && artifact
      ? `${artifact.id}:${artifact.updated_at}:${empresa}:${documentoSig}`
      : null;

  const [pdf, setPdf] = useState<PdfRenderizado | null>(null);
  const [erro, setErro] = useState(false);

  // Valores atuais para o render adiado — o efeito depende só de `versao`.
  const atual = useRef({ report, empresa, documento });
  atual.current = { report, empresa, documento };

  // Libera o Blob da versão anterior quando outra entra, e o último no unmount.
  const urlAtual = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
    },
    [],
  );

  useEffect(() => {
    if (!versao) return;
    let cancelado = false;
    setErro(false);
    const timer = setTimeout(async () => {
      const { report, empresa, documento } = atual.current;
      if (!report) return;
      try {
        const blob = await renderPdfBlob(
          <DiagnosticoEstruturalPdf
            report={report}
            empresa={empresa}
            documento={documento}
          />,
        );
        if (cancelado) return;
        const url = URL.createObjectURL(blob);
        const anterior = urlAtual.current;
        urlAtual.current = url;
        setPdf({ versao, blob, url });
        if (anterior) URL.revokeObjectURL(anterior);
      } catch {
        if (!cancelado) setErro(true);
      }
    }, RENDER_DEBOUNCE_MS);
    return () => {
      cancelado = true;
      clearTimeout(timer);
    };
  }, [versao]);

  if (!versao) return null;

  // PDF de uma versão anterior não é mostrado: seria o documento velho com
  // cara de atual enquanto o novo renderiza.
  const pronto = pdf && pdf.versao === versao ? pdf : null;
  const filename = diagnosticoPdfFilename(empresa);

  // Mesmo visual do `CorePanel`, mas com o cabeçalho quebrando linha: os dois
  // botões não cabem ao lado do título no celular.
  return (
    <section className="flex flex-col rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-start justify-between gap-3 p-5 pb-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <FileText className="h-4 w-4 shrink-0 text-primary" />
            Leitura do relatório
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            O Relatório de Inteligência aberto aqui mesmo — ou baixe o PDF.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" asChild>
            <a
              href={pronto?.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!pronto}
              className={pronto ? undefined : "pointer-events-none opacity-50"}
            >
              <ExternalLink className="h-4 w-4 mr-2" />
              Abrir em nova aba
            </a>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={!pronto}
            onClick={() => pronto && savePdfBlob(pronto.blob, filename)}
          >
            <Download className="h-4 w-4 mr-2" />
            Baixar PDF
          </Button>
        </div>
      </div>
      <div className="px-5 pb-5">
        {erro ? (
          <div className="flex items-center gap-2 rounded-lg border border-dashed border-border p-6 text-sm text-muted-foreground">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            Não foi possível montar a pré-visualização. Tente recarregar a página.
          </div>
        ) : !pronto ? (
          <div className="flex h-[70vh] min-h-[420px] flex-col items-center justify-center gap-2 rounded-lg border border-border bg-muted/30 text-sm text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin" />
            Preparando o documento…
          </div>
        ) : (
          <>
            {/* Navegadores móveis não exibem PDF dentro de <iframe> (o Chrome
                do Android mostra nada, o Safari só a 1ª página) — lá ficam os
                botões de abrir/baixar. */}
            <iframe
              src={`${pronto.url}#view=FitH`}
              title="Relatório de Inteligência (PDF)"
              className="hidden md:block w-full h-[80vh] min-h-[480px] rounded-lg border border-border bg-muted"
            />
            <p className="md:hidden text-sm text-muted-foreground">
              Para ler no celular, use “Abrir em nova aba” ou baixe o PDF.
            </p>
          </>
        )}
      </div>
    </section>
  );
}
