/**
 * Contexto textual dos documentos do ciclo para as análises de IA.
 *
 * Quando o consultor valida um documento ele escreve um feedback
 * (`onboarding_documents.review_feedback`) e o cliente pode ter anotado
 * observações no upload (`notes`). Até aqui nenhuma função de IA lia esses
 * textos — os documentos chegavam às análises só como notas 1-5 sem racional
 * (o fluxo vivo de scoring é humano, via core-score-document).
 *
 * Este helper carrega os documentos do ciclo QUE TÊM texto e devolve cada um
 * com a autoria rotulada, pronto pra entrar no payload de:
 *   • generate-core-diagnostico (sources.documentos_validados)
 *   • core-derive-signals (etapa 1 e evidência por pilar da etapa 3)
 *   • core-analyze-imersao (matrizes de coerência/validação)
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  ONBOARDING_SLOT_LOOKUP,
  type CorePilar,
} from "./core-onboarding-slots.ts";

export interface DocumentoContexto {
  slot: string;
  label: string;
  pilar: CorePilar | null;
  file_name: string | null;
  status: string | null;
  /** Escrito pelo CONSULTOR ao aprovar/reprovar o documento. */
  feedback_consultor: string | null;
  /** Escrito pelo CLIENTE no upload ("Observações") ou no "não possuo". */
  notas_cliente: string | null;
}

const MAX_TEXTO = 300;

const corta = (v: unknown): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, MAX_TEXTO) : null;

/**
 * Documentos do ciclo com algum texto (feedback do consultor ou nota do
 * cliente). Documento sem texto não entra: não acrescenta nada ao modelo.
 * Nunca lança — erro de query degrada pra lista vazia (as análises seguem
 * com as demais fontes).
 */
export async function loadDocumentContext(
  admin: SupabaseClient,
  cycleId: string,
): Promise<DocumentoContexto[]> {
  try {
    const { data, error } = await admin
      .schema("core")
      .from("onboarding_documents")
      .select("slot, file_name, analysis_status, notes, review_feedback")
      .eq("cycle_id", cycleId);
    if (error || !data) return [];

    return (data as Array<Record<string, unknown>>)
      .map((d) => {
        const meta = ONBOARDING_SLOT_LOOKUP[d.slot as string];
        return {
          slot: (d.slot as string) ?? "",
          label: meta?.label ?? (d.slot as string) ?? "documento",
          pilar: meta?.pilar ?? null,
          file_name: (d.file_name as string | null) ?? null,
          status: (d.analysis_status as string | null) ?? null,
          feedback_consultor: corta(d.review_feedback),
          notas_cliente: corta(d.notes),
        };
      })
      .filter((d) => d.feedback_consultor !== null || d.notas_cliente !== null);
  } catch (_e) {
    return [];
  }
}
