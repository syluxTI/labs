import { AtlasPlanejamentoPdf } from "@/components/atlas/planejamento/AtlasPlanejamentoPdf";
import { DayOutputPdf } from "@/components/atlas/dia-output/DayOutputPdf";
import { ATLAS_PLANEJAMENTO_ACTIVITY_KEY } from "@/lib/atlas/planejamento-sources";
import { ATLAS_DIA_OUTPUT_ACTIVITY_KEY } from "@/lib/atlas/dia-output-sources";
import { atlasProgram } from "@/data/atlas/program";
import { EventProductViewer } from "./EventProductViewer";

export function AtlasViewer({ userId, canReset }: { userId: string; canReset?: boolean }) {
  return (
    <EventProductViewer
      userId={userId}
      canReset={canReset}
      config={{
        schema: "atlas",
        filePrefix: "atlas",
        planejamentoKey: ATLAS_PLANEJAMENTO_ACTIVITY_KEY,
        diaOutputKey: ATLAS_DIA_OUTPUT_ACTIVITY_KEY,
        program: atlasProgram,
        PlanejamentoPdf: AtlasPlanejamentoPdf,
        DayOutputPdf,
      }}
    />
  );
}
