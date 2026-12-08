/**
 * Relatório de Inteligência — dois modos, um artifact.
 *
 * O fluxo é o da devolutiva do Vanguard: a IA escreve o rascunho, o
 * CONSULTOR revisa, edita e APROVA; só então o CLIENTE vê o documento.
 *
 *   • modo "consultor" (tela de ferramenta, dentro do console de Empresas):
 *     gerar, revisar texto, aprovar/reabrir e baixar.
 *   • modo "cliente" (a tela do cliente sobre a fase): baixar, e SÓ depois de
 *     aprovado. Nada de gerar nem editar ali, nem para staff: quem abre a tela
 *     do cliente está vendo o que o cliente vê.
 *
 * Estado no `status` do artifact: `draft` (gerado, em revisão) → `approved`
 * (liberado). Não usamos `signed` de propósito: o trigger
 * `trg_advance_from_artifact` dispara avanço de fase em qualquer artifact
 * assinado, e aprovar um relatório não pode mexer na fase do ciclo.
 *
 * APROVADO É SOMENTE LEITURA. Aprovado é documento na mão do cliente; qualquer
 * escrita por cima o substituiria por um texto que ninguém revisou, e quem já
 * baixou ficaria com uma versão que deixou de existir — sem aviso e sem
 * histórico. Enquanto o status for `approved` somem TANTO o botão de gerar
 * quanto o de revisar texto; ficam de pé só baixar e "Reabrir para edição",
 * que devolve a rascunho (e tira o documento do cliente) ANTES de qualquer
 * escrita. O `DiagnosticoReviewDialog` recusa salvar sobre aprovado por conta
 * própria — esconder o botão é a porta, a recusa é a tranca.
 */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { Chip } from "@/components/core/ui/dense";
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Lock,
  Undo2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { ReportActions } from "@/components/core/ReportActions";
import { DiagnosticoEstruturalPdf } from "@/components/core/pdf/DiagnosticoEstruturalPdf";
import { DiagnosticoReviewDialog } from "./DiagnosticoReviewDialog";
import { useArtifactByType, useUpsertArtifact } from "@/hooks/core/useArtifacts";
import { downloadPdf } from "@/components/core/pdf/pdf-base";
import type { DiagnosticoEstruturalReport } from "@/types/core/ai-reports";
import {
  diagnosticoPdfFilename,
  type DiagnosticoDocumentoVM,
} from "@/lib/core/diagnostico-documento";

const DESCRICAO =
  "É a versão apresentável do Diagnóstico Estrutural — o deck de 15 slides que o cliente recebe. Gerar também preenche o documento de trabalho do consultor (o editor do Diagnóstico Estrutural) para você revisar e validar. Requer a matriz calculada.";

export function DiagnosticoReportCard({
  cycleId,
  empresa,
  documento,
  modo,
}: {
  cycleId: string;
  empresa: string;
  documento: DiagnosticoDocumentoVM | null;
  modo: "consultor" | "cliente";
}) {
  const { toast } = useToast();
  const [editando, setEditando] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const upsert = useUpsertArtifact();

  // Mesma query do ReportActions — react-query devolve do cache.
  const { data: artifact } = useArtifactByType(
    cycleId,
    "diagnostico_estrutural_report",
  );
  const wrapper = artifact?.content as
    | { report?: DiagnosticoEstruturalReport }
    | undefined;
  const report = wrapper?.report ?? null;
  const aprovado = artifact?.status === "approved";
  const filenameBase = diagnosticoPdfFilename(empresa);

  async function mudarStatus(status: "approved" | "draft") {
    if (!artifact) return;
    await upsert.mutateAsync({
      id: artifact.id,
      cycle_id: artifact.cycle_id,
      artifact_type: "diagnostico_estrutural_report",
      content: artifact.content as Record<string, unknown>,
      status: status as never,
      title: artifact.title ?? undefined,
    });
    toast({
      title: status === "approved" ? "Relatório aprovado" : "Relatório reaberto",
      description:
        status === "approved"
          ? "O cliente já consegue baixar o documento."
          : "Voltou a rascunho — o cliente não vê até nova aprovação.",
    });
  }

  async function baixar() {
    if (!report) return;
    setBaixando(true);
    try {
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

  // ── Tela do cliente: só baixa, e só o que foi aprovado ──────────────
  if (modo === "cliente") {
    if (!aprovado || !report) {
      return (
        <section className="flex items-start gap-4 rounded-xl border border-dashed border-border p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Lock className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="font-semibold">
              Relatório de Inteligência em preparação
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              O consultor está finalizando a análise do diagnóstico. Assim que
              ele validar o documento, ele fica disponível aqui para download.
            </p>
          </div>
        </section>
      );
    }
    return (
      <CorePanel
        icon={FileText}
        title="Relatório de Inteligência"
        description="A leitura estrutural do seu negócio, validada pelo consultor."
        action={
          <Chip tone="green">
            <CheckCircle2 className="h-3 w-3" />
            Validado
          </Chip>
        }
      >
        <Button variant="outline" onClick={baixar} disabled={baixando}>
          {baixando ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Download className="h-4 w-4 mr-2" />
          )}
          Baixar PDF
        </Button>
      </CorePanel>
    );
  }

  // ── Tela do consultor: gerar, revisar, aprovar ──────────────────────
  return (
    <>
      <ReportActions<DiagnosticoEstruturalReport>
        title="Relatório de Inteligência (deck do cliente)"
        description={
          aprovado
            ? `${DESCRICAO} Aprovado e disponível ao cliente — para gerar de novo, reabra para edição primeiro.`
            : `${DESCRICAO} O cliente só vê o documento depois que você aprovar.`
        }
        functionName="generate-core-diagnostico"
        artifactType="diagnostico_estrutural_report"
        cycleId={cycleId}
        filenameBase={filenameBase}
        // Aprovado = entregue. Gerar ou reescrever por cima trocaria o
        // documento que o cliente já baixou; o caminho é reabrir antes.
        canGenerate={!aprovado}
        onEdit={artifact && !aprovado ? () => setEditando(true) : undefined}
        statusBadge={
          artifact ? (
            aprovado ? (
              <Chip tone="green">
                <CheckCircle2 className="h-3 w-3" />
                Aprovado
              </Chip>
            ) : (
              <Chip tone="neutral">Rascunho</Chip>
            )
          ) : null
        }
        extraActions={
          artifact && report ? (
            aprovado ? (
              <Button
                variant="ghost"
                onClick={() => mudarStatus("draft")}
                disabled={upsert.isPending}
              >
                <Undo2 className="h-4 w-4 mr-2" />
                Reabrir para edição
              </Button>
            ) : (
              <Button
                onClick={() => mudarStatus("approved")}
                disabled={upsert.isPending}
              >
                {upsert.isPending ? (
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                )}
                Aprovar e liberar ao cliente
              </Button>
            )
          ) : null
        }
        renderPdf={(r) => (
          <DiagnosticoEstruturalPdf
            report={r}
            empresa={empresa}
            documento={documento}
          />
        )}
      />
      {artifact ? (
        <DiagnosticoReviewDialog
          open={editando}
          onOpenChange={setEditando}
          artifact={{
            id: artifact.id,
            cycle_id: artifact.cycle_id,
            title: artifact.title ?? null,
            status: artifact.status ?? null,
            content: artifact.content,
          }}
          empresa={empresa}
          filenameBase={filenameBase}
          documento={documento}
        />
      ) : null}
    </>
  );
}
