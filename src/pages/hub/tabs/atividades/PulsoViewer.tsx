import { SalusPlanejamentoPdf } from "@/components/salus/planejamento/SalusPlanejamentoPdf";
import { DayOutputPdf } from "@/components/salus/dia-output/DayOutputPdf";
import { SALUS_PLANEJAMENTO_ACTIVITY_KEY } from "@/lib/salus/planejamento-sources";
import { SALUS_DIA_OUTPUT_ACTIVITY_KEY } from "@/lib/salus/dia-output-sources";
import { salusProgram } from "@/data/salus/program";
import { EventProductViewer } from "./EventProductViewer";

export function PulsoViewer({ userId, canReset }: { userId: string; canReset?: boolean }) {
  return (
    <EventProductViewer
      userId={userId}
      canReset={canReset}
      config={{
        schema: "salus",
        filePrefix: "pulso",
        planejamentoKey: SALUS_PLANEJAMENTO_ACTIVITY_KEY,
        diaOutputKey: SALUS_DIA_OUTPUT_ACTIVITY_KEY,
        program: salusProgram,
        PlanejamentoPdf: SalusPlanejamentoPdf,
        DayOutputPdf,
      }}
    />
  );
}
