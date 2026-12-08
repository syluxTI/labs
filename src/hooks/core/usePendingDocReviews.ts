import { useQuery } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import {
  SLOT_PILAR,
  type DocPilar,
} from "@/lib/core-consultant-attention";
import {
  summarizeClientDocGap,
  type ClientDocGap,
  type DocClientStage,
} from "@/lib/core/doc-validation";
import {
  ONBOARDING_DOCUMENT_SLOTS,
  type OnboardingDocumentSlotId,
} from "@/data/core/onboarding-documents";

export interface PendingDocsSummary {
  total: number;
  /** Contagem por pilar do slot (inclui 'financeiro') — insumo de
   * computeConsultantAttention. */
  byPilar: Partial<Record<DocPilar, number>>;
}

export const EMPTY_PENDING_DOCS: PendingDocsSummary = { total: 0, byPilar: {} };

/**
 * Docs de onboarding aguardando revisão humana do consultor, agregados por
 * engagement. Só `analysis_status = 'pending'` conta — approved/analyzing/
 * analyzed já passaram, rejected devolve a bola pro cliente, skipped/failed
 * não têm ação de revisão na UI (mesma semântica de DocumentosFriosPage).
 *
 * Função async pura (não-hook) pra ser composta dentro dos queryFn de
 * useCoreCarteira/useCoreEmpresas — uma query só pro pipeline inteiro.
 */
export async function fetchPendingDocsByEngagement(
  engagementIds: string[],
): Promise<Map<string, PendingDocsSummary>> {
  const result = new Map<string, PendingDocsSummary>();
  if (engagementIds.length === 0) return result;

  const { data, error } = await coreClient
    .from("onboarding_documents")
    .select("engagement_id, slot")
    .in("engagement_id", engagementIds)
    .eq("analysis_status", "pending");
  if (error) throw error;

  for (const row of (data ?? []) as Array<{
    engagement_id: string;
    slot: string;
  }>) {
    const pilar = SLOT_PILAR[row.slot as OnboardingDocumentSlotId];
    if (!pilar) continue; // slot desconhecido — ignora com segurança
    let summary = result.get(row.engagement_id);
    if (!summary) {
      summary = { total: 0, byPilar: {} };
      result.set(row.engagement_id, summary);
    }
    summary.total += 1;
    summary.byPilar[pilar] = (summary.byPilar[pilar] ?? 0) + 1;
  }
  return result;
}

/** Um documento esperando a decisão do consultor, com o que a fila precisa
 *  mostrar: onde está, o que é e há quanto tempo espera. */
export interface PendingDocReview {
  id: string;
  engagement_id: string;
  slot: OnboardingDocumentSlotId;
  file_name: string | null;
  uploaded_at: string;
}

export interface DocReviewQueue {
  /** Arquivos esperando a decisão do consultor, do mais antigo pro mais novo. */
  pendentes: PendingDocReview[];
  /** O que ainda depende do cliente — o outro lado da mesma fila. */
  gap: ClientDocGap;
}

const reviewQueueKey = (engagementIds: string[]) =>
  ["core", "doc-review-queue", [...engagementIds].sort()] as const;

/**
 * Os dois lados da validação de documentos da Imersão: o que espera o
 * consultor e o que ainda espera o cliente.
 *
 * A query antiga filtrava `analysis_status='pending'` no servidor, então
 * "cliente não enviou nada" e "consultor já avaliou tudo" chegavam na tela
 * como a mesma lista vazia — e a tela dizia "tudo avaliado" para 59 das 82
 * empresas em produção, a maioria delas sem um único arquivo. Por isso agora
 * vêm todas as linhas: a fila é derivada aqui, e o que falta com o cliente sai
 * da mesma leitura.
 *
 * Fila = arquivo real com decisão não tomada. Aprovado e reprovado são os dois
 * desfechos de uma avaliação (ver `isEvaluated`); linha sem `file_path` é
 * marker "não possui" — não há o que avaliar.
 *
 * O ciclo entra na conta porque é ele que diz se a etapa de envio ainda está
 * de pé (ver `clienteAindaEnviaDocs`) — sem isso, um ciclo antigo que já foi
 * pro Diagnóstico com 3 slots passaria a cobrar 35 documentos para sempre.
 */
export function useDocReviewQueue(engagementIds: string[]) {
  return useQuery({
    queryKey: reviewQueueKey(engagementIds),
    queryFn: async (): Promise<DocReviewQueue> => {
      const [docsRes, cyclesRes] = await Promise.all([
        coreClient
          .from("onboarding_documents")
          .select(
            "id, engagement_id, slot, file_name, file_path, analysis_status, uploaded_at",
          )
          .in("engagement_id", engagementIds)
          .order("uploaded_at", { ascending: true }),
        coreClient
          .from("cycles")
          .select(
            "engagement_id, cycle_number, current_fase, imersao_docs_confirmed_at",
          )
          .in("engagement_id", engagementIds)
          .order("cycle_number", { ascending: false }),
      ]);
      if (docsRes.error) throw docsRes.error;
      if (cyclesRes.error) throw cyclesRes.error;

      const docs = (docsRes.data ?? []) as Array<
        PendingDocReview & { file_path: string | null; analysis_status: string | null }
      >;

      // Ciclo mais recente de cada engagement — a ordenação por cycle_number
      // desc faz a primeira ocorrência ser a que vale.
      const cicloDoEngagement = new Map<string, DocClientStage>();
      for (const cycle of (cyclesRes.data ?? []) as Array<
        DocClientStage & { engagement_id: string }
      >) {
        if (!cicloDoEngagement.has(cycle.engagement_id)) {
          cicloDoEngagement.set(cycle.engagement_id, cycle);
        }
      }

      return {
        pendentes: docs
          .filter((d) => d.file_path && d.analysis_status === "pending")
          .map(({ id, engagement_id, slot, file_name, uploaded_at }) => ({
            id,
            engagement_id,
            slot,
            file_name,
            uploaded_at,
          })),
        gap: summarizeClientDocGap({
          docs,
          engagements: engagementIds.map((id) => ({
            id,
            cycle: cicloDoEngagement.get(id) ?? null,
          })),
          slotsPorEngagement: ONBOARDING_DOCUMENT_SLOTS.length,
        }),
      };
    },
    enabled: engagementIds.length > 0,
  });
}
