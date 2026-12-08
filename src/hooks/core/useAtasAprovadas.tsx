/**
 * As atas de reunião que o cliente pode ver e baixar.
 *
 * Só as `signed` (= aprovadas) entram — rascunho fica escondido até o
 * consultor/CS aprovar. A RLS já deixa o dono ler os artifacts do ciclo
 * dele; aqui não há gate extra. O PDF é montado no clique (o chunk do
 * @react-pdf entra por `import()`).
 */
import { useState } from "react";
import { useArtifacts, type Artifact } from "@/hooks/core/useArtifacts";
import type { AtaContent } from "@/components/core/CoreAtaEditor";

export function useAtasAprovadas(
  cycleId: string | undefined,
  companyName: string,
) {
  const { data: atas, isLoading } = useArtifacts(cycleId, {
    artifact_type: "ata_quinzenal",
  });
  const [baixando, setBaixando] = useState<string | null>(null);

  const aprovadas: Artifact[] = (atas ?? []).filter((a) => a.status === "signed");

  async function baixar(ata: Artifact) {
    const content = ata.content as unknown as AtaContent;
    setBaixando(ata.id);
    try {
      const [{ AtaQuinzenalPdf }, { downloadPdf }] = await Promise.all([
        import("@/components/core/pdf/AtaQuinzenalPdf"),
        import("@/components/core/pdf/pdf-base"),
      ]);
      await downloadPdf(
        <AtaQuinzenalPdf
          empresa={companyName}
          dataReuniao={content.data_reuniao}
          content={content}
        />,
        `ata-${content.data_reuniao}-${companyName.replace(/\s+/g, "-").toLowerCase()}`,
      );
    } finally {
      setBaixando(null);
    }
  }

  return { aprovadas, isLoading, baixando, baixar };
}
