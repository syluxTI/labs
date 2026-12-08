import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import type { CoreDatabase } from "@/integrations/supabase/core-types";
import {
  buildOnboardingDocumentPath,
  deleteCoreFile,
  getCoreDocumentSignedUrl,
  uploadCoreFile,
} from "@/lib/core-document-upload";
import type { OnboardingDocumentSlotId } from "@/data/core/onboarding-documents";
import { isNotAvailableMarker } from "@/lib/core/doc-validation";

/** Generated row + the analysis-lifecycle columns added in
 * `20260523120000_core_documents_analysis.sql`. core-types.ts hasn't
 * been regenerated in this branch so we layer the new fields on top. */
export type OnboardingDocument =
  CoreDatabase["core"]["Tables"]["onboarding_documents"]["Row"] & {
    analysis_status:
      | "pending"
      | "approved"
      | "analyzing"
      | "analyzed"
      | "failed"
      | "rejected"
      | "skipped"
      | "not_available";
    analysis_findings: Record<string, unknown> | null;
    analyzed_at: string | null;
    approved_by: string | null;
    approved_at: string | null;
    rejected_reason: string | null;
    /** Feedback do consultor ao cliente na aprovação/reprovação —
     *  exibido ao cliente (diferente do rejected_reason, que também
     *  guarda razões automáticas de skip da edge function). */
    review_feedback: string | null;
  };

const documentsKey = (engagementId: string) =>
  ["core", "onboarding-documents", engagementId] as const;

/**
 * As regras de slot resolvido vivem em `@/lib/core/doc-validation` — módulo
 * puro, sem Supabase, para os testes exercitarem a regra de verdade em vez de
 * uma cópia no mock. Reexportadas aqui porque a tela inteira já importa deste
 * hook.
 */
export { isEvaluated, tallyDocValidation } from "@/lib/core/doc-validation";
export { isNotAvailableMarker };
export type { DocValidationTally } from "@/lib/core/doc-validation";

/**
 * Separa as linhas de um slot em arquivos reais vs o marker "não possui".
 * O DB garante no máximo 1 marker por slot/engagement (unique parcial).
 */
export function splitSlotDocuments(docs: OnboardingDocument[]): {
  files: OnboardingDocument[];
  marker: OnboardingDocument | null;
} {
  const files: OnboardingDocument[] = [];
  let marker: OnboardingDocument | null = null;
  for (const doc of docs) {
    if (isNotAvailableMarker(doc)) marker = doc;
    else files.push(doc);
  }
  return { files, marker };
}

/** All onboarding documents on an engagement, newest first. */
export function useOnboardingDocuments(engagementId: string | undefined) {
  return useQuery({
    queryKey: engagementId
      ? documentsKey(engagementId)
      : ["core", "onboarding-documents", "none"],
    queryFn: async (): Promise<OnboardingDocument[]> => {
      if (!engagementId) return [];
      const { data, error } = await coreClient
        .from("onboarding_documents")
        .select("*")
        .eq("engagement_id", engagementId)
        .order("uploaded_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as OnboardingDocument[];
    },
    enabled: !!engagementId,
  });
}

interface UploadPayload {
  engagement_id: string;
  cycle_id?: string | null;
  slot: OnboardingDocumentSlotId;
  file: File;
  notes?: string | null;
}

/**
 * Upload a single file to the core-documents bucket and record metadata
 * in `core.onboarding_documents`. If the bucket upload succeeds but the
 * row insert fails, we best-effort clean up the orphan file.
 */
export function useUploadOnboardingDocument() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: UploadPayload): Promise<OnboardingDocument> => {
      if (!user) throw new Error("Não autenticado.");
      const path = buildOnboardingDocumentPath({
        uploaderUserId: user.id,
        engagementId: payload.engagement_id,
        slot: payload.slot,
        originalFileName: payload.file.name,
      });

      await uploadCoreFile(payload.file, path);

      const { data, error } = await coreClient
        .from("onboarding_documents")
        .insert({
          engagement_id: payload.engagement_id,
          cycle_id: payload.cycle_id ?? null,
          slot: payload.slot,
          file_path: path,
          file_name: payload.file.name,
          mime_type: payload.file.type || null,
          size_bytes: payload.file.size,
          notes: payload.notes ?? null,
          uploaded_by: user.id,
        })
        .select()
        .single();

      if (error) {
        // Try to clean up the orphan bucket file. Best-effort only.
        try {
          await deleteCoreFile(path);
        } catch {
          // swallow — the row insert failure is the real error to surface.
        }
        throw error;
      }
      return data as OnboardingDocument;
    },
    onSuccess: (_data, variables) => {
      qc.invalidateQueries({ queryKey: documentsKey(variables.engagement_id) });
      toast({ title: "Documento enviado" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao enviar documento",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

interface MarkNotAvailablePayload {
  engagement_id: string;
  cycle_id?: string | null;
  slot: OnboardingDocumentSlotId;
  /** Motivo — opcional pro cliente, obrigatório na dispensa do consultor.
   *  Máx. 100 caracteres, visível só ao staff (o painel do cliente não o
   *  exibe de volta). */
  notes?: string | null;
  /** Dispensa do consultor num slot em que ele reprovou tudo, em vez da
   *  declaração do cliente. Só muda o texto do toast — a linha é a mesma. */
  byStaff?: boolean;
}

/**
 * BRL-314: declara que o slot não tem documento a entregar. Insere a linha
 * marker (analysis_status='not_available', sem arquivo). Um upload posterior
 * no slot remove o marker via trigger no DB.
 *
 * Dois autores: o cliente ("não possuo") e o consultor ("não se aplica"),
 * este só quando todas as versões do slot foram reprovadas — ver
 * `tallyDocValidation`.
 */
export function useMarkSlotNotAvailable() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();

  return useMutation({
    mutationFn: async (payload: MarkNotAvailablePayload) => {
      if (!user) throw new Error("Não autenticado.");
      const { error } = await coreClient.from("onboarding_documents").insert({
        engagement_id: payload.engagement_id,
        cycle_id: payload.cycle_id ?? null,
        slot: payload.slot,
        file_path: null,
        file_name: null,
        analysis_status: "not_available",
        notes: payload.notes?.trim().slice(0, 100) || null,
        uploaded_by: user.id,
      } as never);
      // 23505 = unique_violation: o slot já está marcado (clique duplo ou
      // outra aba). O estado desejado já existe — tratamos como sucesso.
      if (error && error.code !== "23505") throw error;
      return payload;
    },
    onSuccess: (payload) => {
      qc.invalidateQueries({ queryKey: documentsKey(payload.engagement_id) });
      toast({
        title: payload.byStaff
          ? "Categoria dispensada"
          : "Marcado como “não possui”",
        description: payload.byStaff
          ? "Os arquivos reprovados seguem no histórico, mas a categoria não trava mais a validação."
          : "O consultor será informado de que a empresa não possui este documento.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao marcar documento",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** BRL-314: desfaz a marcação "não possui" (cliente ou staff). */
export function useUnmarkSlotNotAvailable() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (marker: OnboardingDocument) => {
      const { error } = await coreClient
        .from("onboarding_documents")
        .delete()
        .eq("id", marker.id);
      if (error) throw error;
      return marker;
    },
    onSuccess: (marker) => {
      qc.invalidateQueries({ queryKey: documentsKey(marker.engagement_id) });
      toast({ title: "Marcação removida" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao remover marcação",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Delete a document row and its bucket file. */
export function useDeleteOnboardingDocument() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (doc: OnboardingDocument) => {
      // Delete the row first — RLS will reject if the user isn't allowed,
      // so we don't accidentally erase the bucket file.
      const { error } = await coreClient
        .from("onboarding_documents")
        .delete()
        .eq("id", doc.id);
      if (error) throw error;
      try {
        // Markers "não possui" não têm arquivo no bucket.
        if (doc.file_path) await deleteCoreFile(doc.file_path);
      } catch {
        // The row is gone; an orphan file is a much smaller issue than
        // leaving a broken metadata row.
      }
      return doc;
    },
    onSuccess: (doc) => {
      qc.invalidateQueries({ queryKey: documentsKey(doc.engagement_id) });
      toast({ title: "Documento removido" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao remover documento",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Download the file via a blob so the user only ever sees the original
 * `file_name` — never the long Supabase Storage signed URL. We fetch the
 * signed URL behind the scenes, turn the response into a blob, then drive
 * an `<a download>` click. Falls back to `window.open` if the fetch fails
 * (e.g., CORS during local dev) so the user still gets the file.
 */
export async function openOnboardingDocument(
  doc: OnboardingDocument,
  onError?: (msg: string) => void,
): Promise<void> {
  if (!doc.file_path || !doc.file_name) return; // marker "não possui" — nada a abrir
  try {
    const url = await getCoreDocumentSignedUrl(doc.file_path, 60);
    if (!url) {
      onError?.(
        "Não foi possível abrir o arquivo. O arquivo pode ter sido removido do armazenamento.",
      );
      return;
    }
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = blobUrl;
      a.download = doc.file_name;
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      a.remove();
      // Defer revoke so the browser has time to start the download.
      setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    } catch {
      // Network/CORS fallback: open the signed URL directly. Ugly URL, but
      // at least the file is reachable.
      window.open(url, "_blank", "noopener,noreferrer");
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    onError?.(`Erro ao baixar: ${msg}`);
  }
}

// ─────────────────────────── Doc-analysis lifecycle ───────────────────────────

/** Staff click: o consultor analisou o documento e aprova. Flips status
 * to 'approved' (estado final — "concluído"), stamps approver/timestamp
 * and the optional feedback ao cliente. A análise é humana — nenhuma IA
 * é acionada. */
export function useApproveDocument() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();
  return useMutation({
    mutationFn: async ({
      doc,
      feedback,
    }: {
      doc: OnboardingDocument;
      /** Feedback opcional do consultor — exibido ao cliente. */
      feedback?: string;
    }) => {
      const { error: updErr } = await coreClient
        .from("onboarding_documents")
        .update({
          analysis_status: "approved",
          approved_by: user?.id ?? null,
          approved_at: new Date().toISOString(),
          rejected_reason: null,
          review_feedback: feedback?.trim() || null,
        } as never)
        .eq("id", doc.id);
      if (updErr) throw updErr;
      return doc;
    },
    onSuccess: (doc) => {
      qc.invalidateQueries({ queryKey: documentsKey(doc.engagement_id) });
      toast({
        title: "Documento aprovado",
        description: "O cliente já vê o documento como concluído.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao aprovar documento",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Uma nota 1-5 que o consultor atribui a um subcritério que o documento
 *  comprova (§A1). O documento pontua só os subcritérios que ele evidencia. */
export interface DocumentSubScore {
  subcriterio: string;
  nota: number;
  rationale?: string;
}

/** Staff: ao APROVAR um documento o consultor também dá a nota (§B4 "o dado
 * manda"). Invoca a edge function `core-score-document`, que persiste as notas
 * com respondent_kind='document' (scored_by_model=NULL) e dispara o recálculo
 * da matriz. A escrita é server-side porque `authenticated` só tem SELECT em
 * core.subcriterio_scores. Não emite toast de sucesso — quem confirma é o toast
 * do useApproveDocument; aqui só reportamos erro. */
export function useScoreDocument() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({
      doc,
      scores,
    }: {
      doc: OnboardingDocument;
      scores: DocumentSubScore[];
    }) => {
      const { data, error } = await supabase.functions.invoke("core-score-document", {
        body: { document_id: doc.id, scores },
      });
      if (error) throw error;
      return { doc, data };
    },
    onSuccess: ({ doc }) => {
      qc.invalidateQueries({ queryKey: documentsKey(doc.engagement_id) });
      // Prefix-invalida a matriz + scores de todos os ciclos (chaves em
      // useMatrizDecisao.ts: ["core","matriz-decisao",cycleId] /
      // ["core","subcriterio-scores",cycleId]).
      qc.invalidateQueries({ queryKey: ["core", "matriz-decisao"] });
      qc.invalidateQueries({ queryKey: ["core", "subcriterio-scores"] });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao salvar as notas do documento",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Staff: desfaz a avaliação de um documento — aprovação OU reprovação — e
 * devolve ele para 'pending'. Passa pela edge function `core-reopen-document`
 * em vez de um UPDATE direto por dois motivos:
 *
 *  1. Aprovar grava notas em `core.subcriterio_scores` (respondent_kind=
 *     'document'), e por §B4 elas VENCEM a narrativa do dono e dos líderes.
 *     Desfazer a aprovação sem apagá-las deixaria notas órfãs mandando no
 *     cálculo por um documento que não está mais aprovado. `authenticated` só
 *     tem SELECT nessa tabela — o delete precisa de service_role.
 *  2. Se o ciclo já tinha o sign-off `imersao_docs_validated_at`, reabrir um
 *     documento significa que a validação não está mais concluída, e o
 *     timestamp é limpo junto (senão o checklist mentiria).
 *
 * Invalida matriz + scores porque a remoção das notas muda o cálculo.
 */
export function useReopenDocument() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ doc }: { doc: OnboardingDocument }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-reopen-document",
        { body: { document_id: doc.id } },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.message ?? data.error);
      return { doc, data } as {
        doc: OnboardingDocument;
        data: { scores_removed?: number; previous_status?: string } | null;
      };
    },
    onSuccess: ({ doc, data }) => {
      qc.invalidateQueries({ queryKey: documentsKey(doc.engagement_id) });
      qc.invalidateQueries({ queryKey: ["core", "matriz-decisao"] });
      qc.invalidateQueries({ queryKey: ["core", "subcriterio-scores"] });
      // As notas do documento sumiram — quem lista "quem tem nota" precisa saber.
      qc.invalidateQueries({ queryKey: ["core", "scored-document-ids"] });
      // O sign-off vive no ciclo — prefixo cobre cycles/…/active e by-engagement.
      qc.invalidateQueries({ queryKey: ["core", "cycles"] });
      const removed = data?.scores_removed ?? 0;
      toast({
        title: "Avaliação reaberta",
        description:
          removed > 0
            ? `O documento voltou para a fila. ${removed} nota${removed > 1 ? "s" : ""} removida${removed > 1 ? "s" : ""} do cálculo.`
            : "O documento voltou para a fila de análise.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao reabrir a avaliação",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Staff: move um documento para outra categoria (slot) — o cliente enviou no
 * lugar errado. Via `core-move-document` porque o move arrasta três efeitos que
 * o client não pode fazer sozinho:
 *
 *  - o slot decide o pilar, então as NOTAS do documento (que por §B4 vencem a
 *    narrativa) precisam ser apagadas: `authenticated` só tem SELECT em
 *    subcriterio_scores;
 *  - o marker "não possuo" do slot de destino tem que sair, senão o slot
 *    declara que o cliente não tem o documento e contém um arquivo;
 *  - o sign-off `imersao_docs_validated_at` deixa de valer.
 *
 * O arquivo no storage fica onde está — `file_path` é ponteiro opaco e o staff
 * só tem SELECT no bucket `core-documents`.
 */
export function useMoveDocument() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({
      doc,
      targetSlot,
    }: {
      doc: OnboardingDocument;
      targetSlot: string;
    }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-move-document",
        { body: { document_id: doc.id, target_slot: targetSlot } },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.message ?? data.error);
      return { doc, data } as {
        doc: OnboardingDocument;
        data: {
          to_slot_label?: string;
          scores_removed?: number;
          source_slot_left_empty?: boolean;
        } | null;
      };
    },
    onSuccess: ({ doc, data }) => {
      qc.invalidateQueries({ queryKey: documentsKey(doc.engagement_id) });
      qc.invalidateQueries({ queryKey: ["core", "matriz-decisao"] });
      qc.invalidateQueries({ queryKey: ["core", "subcriterio-scores"] });
      qc.invalidateQueries({ queryKey: ["core", "scored-document-ids"] });
      qc.invalidateQueries({ queryKey: ["core", "cycles"] });
      const parts: string[] = [];
      if (data?.to_slot_label) parts.push(`Agora em "${data.to_slot_label}".`);
      if ((data?.scores_removed ?? 0) > 0) {
        parts.push(
          `${data!.scores_removed} nota${data!.scores_removed! > 1 ? "s" : ""} removida${data!.scores_removed! > 1 ? "s" : ""} — repontue na nova categoria.`,
        );
      }
      if (data?.source_slot_left_empty) {
        parts.push("A categoria de origem ficou sem arquivo.");
      }
      toast({
        title: "Documento movido",
        description: parts.join(" ") || undefined,
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao mover o documento",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Staff: "Concluir validação dos documentos" — estampa
 * `cycles.imersao_docs_validated_at`, o último critério de
 * `core.fase_complete('imersao')`. Antes a fase virava sozinha ao aprovar o
 * último arquivo; agora o consultor revisa o conjunto e fecha explicitamente.
 *
 * A edge function revalida server-side (todo slot com arquivo aprovado E toda
 * aprovação com ao menos uma nota) e devolve 409 com `message` explicando o
 * que falta — repassado no toast.
 */
export function useConcludeDocValidation() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async ({ engagementId }: { engagementId: string }) => {
      const { data, error } = await supabase.functions.invoke(
        "core-conclude-doc-validation",
        { body: { engagement_id: engagementId } },
      );
      if (error) throw error;
      if (data?.error) throw new Error(data.message ?? data.error);
      return { engagementId, data };
    },
    onSuccess: ({ engagementId, data }) => {
      qc.invalidateQueries({ queryKey: documentsKey(engagementId) });
      // Prefixo cobre cycles/<eng>, cycles/<eng>/active e cycles/by-engagement.
      qc.invalidateQueries({ queryKey: ["core", "cycles"] });
      toast({
        title: data?.already_validated
          ? "Validação já estava concluída"
          : "Validação dos documentos concluída",
        description: data?.already_validated
          ? undefined
          : "A Imersão avança para o Diagnóstico assim que os demais requisitos estiverem cumpridos.",
      });
    },
    onError: (err: Error) => {
      toast({
        title: "Não foi possível concluir a validação",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/** Staff click: reject a document (off-topic / wrong upload). Flips
 * status to 'rejected' with the feedback ao cliente — que precisa
 * reenviar o documento para nova avaliação. No AI call. */
export function useRejectDocument() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuthContext();
  return useMutation({
    mutationFn: async (input: { doc: OnboardingDocument; feedback: string }) => {
      const feedback = input.feedback.trim() || "Sem justificativa";
      const { error } = await coreClient
        .from("onboarding_documents")
        .update({
          analysis_status: "rejected",
          rejected_reason: feedback,
          review_feedback: feedback,
          approved_by: user?.id ?? null,
          approved_at: new Date().toISOString(),
        } as never)
        .eq("id", input.doc.id);
      if (error) throw error;
      return input.doc;
    },
    onSuccess: (doc) => {
      qc.invalidateQueries({ queryKey: documentsKey(doc.engagement_id) });
      toast({ title: "Documento rejeitado" });
    },
    onError: (err: Error) => {
      toast({
        title: "Erro ao rejeitar documento",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

/**
 * Ids dos documentos que já receberam nota do consultor.
 *
 * Serve pra travar a exclusão: documento pontuado não pode ser apagado, senão
 * as notas ficam órfãs em `core.subcriterio_scores` — a coluna `respondent_id`
 * é polimórfica e NÃO tem FK (ver
 * 20260724130000_core_subcriterio_scores_drop_respondent_fk), então o banco não
 * cascateia nada. Nota órfã continua entrando no cálculo e ainda vence a
 * narrativa do dono e dos líderes por §B4.
 *
 * Só o DONO enxerga essas linhas: a RLS de `subcriterio_scores` tem política de
 * leitura para owner e staff, nenhuma para líder. Por isso a exclusão na tela é
 * oferecida só ao dono — para o líder a checagem voltaria vazia e o gate
 * passaria batido.
 */
export function useScoredDocumentIds(documentIds: string[]) {
  const ids = [...documentIds].sort();
  return useQuery({
    queryKey: ["core", "scored-document-ids", ids],
    queryFn: async (): Promise<Set<string>> => {
      if (ids.length === 0) return new Set();
      const { data, error } = await coreClient
        .from("subcriterio_scores")
        .select("respondent_id")
        .eq("respondent_kind", "document")
        .in("respondent_id", ids);
      if (error) throw error;
      return new Set(
        (data ?? [])
          .map((r) => (r as { respondent_id: string | null }).respondent_id)
          .filter((id): id is string => !!id),
      );
    },
    enabled: ids.length > 0,
  });
}
