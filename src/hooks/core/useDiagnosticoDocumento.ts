/**
 * Memória de cálculo do Relatório de Inteligência (Diagnóstico Estrutural).
 *
 * Monta o `DiagnosticoDocumentoVM` no CLIENTE, direto das queries do banco
 * (matriz, subcritérios, coerência, validação, justificativa) — nunca da IA.
 * É o que garante que todo número do PDF seja o mesmo que a tela mostra.
 *
 * Compartilhado entre as duas telas da Fase 2 que geram/baixam o relatório
 * (Score de Maturidade e Diagnóstico Estrutural): regra duplicada é como a
 * tela e o PDF começam a divergir.
 */
import { useMemo } from "react";
import {
  useMatrizDecisao,
  useSubcriterioScores,
} from "./useMatrizDecisao";
import {
  useMatrizCoerencia,
  useMatrizValidacao,
  type CoerenciaRow,
  type ImersaoMatrizContent,
  type ValidacaoRow,
} from "./useImersaoAnalise";
import { useArtifactByType } from "./useArtifacts";
import { parseMatrizJustificativa } from "@/lib/core/matriz-justificativa";
import {
  isDocumentoVazio,
  resolveDiagnosticoDocumento,
  type DiagnosticoDocumentoVM,
} from "@/lib/core/diagnostico-documento";

export function useDiagnosticoDocumento(
  cycleId: string | undefined,
): DiagnosticoDocumentoVM | null {
  const { data: matriz } = useMatrizDecisao(cycleId);
  const { data: subcriterioScores = [] } = useSubcriterioScores(cycleId);
  const { data: coerenciaArt } = useMatrizCoerencia(cycleId);
  const { data: validacaoArt } = useMatrizValidacao(cycleId);
  const { data: justificativaArt } = useArtifactByType(
    cycleId,
    "matriz_justificativa",
  );

  return useMemo(() => {
    const rows = <T,>(content: unknown): T[] => {
      const c = content as ImersaoMatrizContent<T> | null | undefined;
      return Array.isArray(c?.rows) ? c!.rows : [];
    };
    const vm = resolveDiagnosticoDocumento({
      matriz: matriz ?? null,
      scores: subcriterioScores,
      coerencia: rows<CoerenciaRow>(coerenciaArt?.content),
      validacao: rows<ValidacaoRow>(validacaoArt?.content),
      justificativa: parseMatrizJustificativa(justificativaArt?.content),
    });
    // Ciclo sem nada calculado: o PDF sai só narrativo em vez de imprimir
    // uma memória de cálculo vazia.
    return isDocumentoVazio(vm) ? null : vm;
  }, [
    matriz,
    subcriterioScores,
    coerenciaArt?.content,
    validacaoArt?.content,
    justificativaArt?.content,
  ]);
}
