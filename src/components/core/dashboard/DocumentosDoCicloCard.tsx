/**
 * "Documentos do ciclo" — o cartão da visão do staff/líder sobre o Mapa.
 *
 * Lista FIXA dos seis relatórios da jornada (`relatorios-do-cliente.ts`):
 * cada linha ou traz "Baixar PDF" ou a etiqueta "Em desenvolvimento". Nada de
 * rascunho, artefato de trabalho ou redirecionamento para a fase — o cartão é
 * o ponto de retirada dos entregáveis, e só.
 *
 * As regras e o download moram em `useDocumentosDoCiclo`, que o Mapa do
 * cliente (`components/core/cliente`) também usa com o desenho dele.
 */
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Download, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/core/ui/dense";
import { CorePanel } from "@/components/core/ui/CorePanel";
import { SkeletonRows } from "@/components/shared/Skeletons";
import { useDocumentosDoCiclo } from "@/hooks/core/useDocumentosDoCiclo";
import type { Pilar } from "@/lib/core-methodology";

export function DocumentosDoCicloCard(props: {
  cycleId: string | undefined;
  companyName: string;
  /** Pilares do ciclo (principal e secundário) — OKR e Plano saem por pilar. */
  pilares: readonly Pilar[];
  priorizacaoPublicada: boolean;
  arquiteturaPublicada: boolean;
}) {
  const { linhas, isLoading, baixando, baixar } = useDocumentosDoCiclo(props);

  return (
    <CorePanel
      icon={FileText}
      title="Documentos do ciclo"
      description="Os relatórios da sua jornada CORE, prontos para download conforme cada fase é entregue."
    >
      {isLoading ? (
        <SkeletonRows
          rows={6}
          rowClassName="h-14"
          label="Carregando documentos do ciclo"
        />
      ) : (
        <ul className="divide-y divide-border">
          {linhas.map((linha) => (
            <li
              key={linha.key}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{linha.titulo}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {linha.faseLabel}
                  {linha.disponivel?.atualizadoEm
                    ? ` · ${format(
                        new Date(linha.disponivel.atualizadoEm),
                        "dd MMM yyyy",
                        { locale: ptBR },
                      )}`
                    : ""}
                </p>
              </div>
              {linha.disponivel ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => baixar(linha)}
                  disabled={baixando === linha.key}
                >
                  {baixando === linha.key ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  Baixar PDF
                </Button>
              ) : (
                <Chip tone="neutral">Em desenvolvimento</Chip>
              )}
            </li>
          ))}
        </ul>
      )}
    </CorePanel>
  );
}
