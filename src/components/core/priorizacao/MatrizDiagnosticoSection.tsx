/**
 * Casca de dados do card "Diagnóstico CORE" dentro da Priorização.
 *
 * `PriorizacaoView` é pura — sem hooks, sem queries, sem router — e precisa
 * continuar assim (os testes dela renderizam com `render()` cru, sem nenhum
 * provider). O card do diagnóstico, porém, lê três fontes do ciclo. Este
 * componente isola essas queries: a view só o monta quando recebe um
 * `cycleId`, então o caminho sem ciclo não toca em React Query.
 *
 * As três queries reusam exatamente as mesmas chaves que `PriorizacaoPage`
 * já usa, então o React Query devolve do cache — não há fetch extra.
 */

import { MatrizDiagnosticoPanel } from "@/components/core/diagnostico/MatrizDiagnosticoPanel";
import {
  useMatrizDecisao,
  useSubcriterioScores,
} from "@/hooks/core/useMatrizDecisao";
import { useArtifactByType } from "@/hooks/core/useArtifacts";
import { parseMatrizJustificativa } from "@/lib/core/matriz-justificativa";

export function MatrizDiagnosticoSection({
  cycleId,
  cycleNumber = null,
}: {
  cycleId: string;
  /** Só rotula o "próximo ciclo" no rodapé do card; ausente, o painel degrada. */
  cycleNumber?: number | null;
}) {
  const { data: matriz, isLoading: matrizLoading } = useMatrizDecisao(cycleId);
  const { data: scores = [], isLoading: scoresLoading } =
    useSubcriterioScores(cycleId);
  const { data: justificativaArtifact } = useArtifactByType(
    cycleId,
    "matriz_justificativa",
  );

  return (
    <MatrizDiagnosticoPanel
      matriz={matriz ?? null}
      scores={scores}
      isLoading={matrizLoading || scoresLoading}
      justificativa={parseMatrizJustificativa(justificativaArtifact?.content)}
      cycleNumber={cycleNumber}
    />
  );
}
