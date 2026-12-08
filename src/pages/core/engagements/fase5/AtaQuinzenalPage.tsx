import { useParams } from "react-router-dom";
import { useActiveCycle } from "@/hooks/core/useCycles";
import { useCoreRole } from "@/hooks/core/useCoreRole";
import { Skeleton } from "@/components/ui/skeleton";
import { Sparkles } from "lucide-react";
import { CoreAtaEditor } from "@/components/core/CoreAtaEditor";
import { CorePageHeader } from "@/components/core/ui/CorePageHeader";
import { CoreEmptyState } from "@/components/core/ui/CorePanel";

// Re-export para não quebrar quem importava `AtaContent` daqui (ex.: AtaQuinzenalPdf).
export type { AtaContent } from "@/components/core/CoreAtaEditor";

export default function AtaQuinzenalPage() {
  const { engagementId, ataId } = useParams<{
    engagementId: string;
    ataId: string;
  }>();
  const { isStaff } = useCoreRole();
  const { data: cycle } = useActiveCycle(engagementId);

  // Atas are generated automatically from meeting transcripts — there is no
  // manual "new" anymore. A bare /atas or /atas/nova shows the empty state.
  const isNew = !ataId || ataId === "nova";

  if (!cycle) return <Skeleton className="h-96 w-full" />;

  if (!isStaff) {
    return (
      <CoreEmptyState className="max-w-md">
        As atas das reuniões são revisadas e aprovadas pela equipe BRL.
      </CoreEmptyState>
    );
  }

  // Ferramenta do consultor aberta dentro da empresa: o link de volta é o da
  // barra da empresa, então o header não traz `back`.
  const header = (
    <CorePageHeader
      fase="execucao_guiada"
      title="Ata quinzenal"
      description="Revise o rascunho gerado da transcrição, ajuste o que for preciso e aprove para liberar a ata ao cliente."
    />
  );

  if (isNew) {
    return (
      <div className="space-y-6">
        {header}
        <CoreEmptyState icon={Sparkles} title="Atas são geradas automaticamente">
          Cada ata é rascunhada a partir da transcrição da reunião. Quando a
          transcrição estiver pronta, a ata aparece aqui e na aba{" "}
          <strong className="text-foreground">Atas</strong> da empresa para
          revisão e aprovação.
        </CoreEmptyState>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      <CoreAtaEditor ataId={ataId!} engagementId={engagementId} />
    </div>
  );
}
