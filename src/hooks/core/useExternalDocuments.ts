import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import { coreClient } from "@/integrations/supabase/core-client";
import { supabase } from "@/integrations/supabase/client";
import { useAuthContext } from "@/contexts/AuthContext";
import { deleteCoreFile, getCoreDocumentSignedUrl, uploadCoreFile } from "@/lib/core-document-upload";

/**
 * Documentos externos da empresa no CORE: atas de reuniões feitas fora da
 * plataforma (telefone, presencial, outra ferramenta). Só a equipe BRL lê e
 * escreve (RLS de core.external_documents). O arquivo fica no bucket
 * `core-documents`, em `<uid>/externos/<company_id>/`.
 */

export interface ExternalDocument {
  id: string;
  company_id: string;
  engagement_id: string | null;
  cycle_id: string | null;
  title: string;
  meeting_date: string;
  notes: string | null;
  file_path: string;
  file_name: string;
  mime_type: string | null;
  size_bytes: number | null;
  uploaded_by: string | null;
  created_at: string;
  /** Nome de quem enviou (shared.profiles), quando disponível. */
  uploaded_by_name: string | null;
}

export const EXTERNAL_DOC_MAX_BYTES = 25 * 1024 * 1024;
export const EXTERNAL_DOC_ACCEPT = ".pdf,.doc,.docx,.png,.jpg,.jpeg,.webp";

const KEY = "core-external-documents";

/** Nome seguro para o caminho do arquivo no bucket (sem acento nem espaço). */
export function nomeSeguroDoArquivo(nome: string): string {
  const semAcento = nome.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const limpo = semAcento
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/-\./g, ".")
    .replace(/^-|-$/g, "");
  return limpo.slice(-120) || "documento";
}

export function useExternalDocuments(companyId: string | undefined) {
  return useQuery({
    queryKey: [KEY, companyId],
    enabled: !!companyId,
    queryFn: async (): Promise<ExternalDocument[]> => {
      const { data, error } = await (coreClient as any)
        .from("external_documents")
        .select("*")
        .eq("company_id", companyId)
        .order("meeting_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (error) throw error;
      const rows = (data ?? []) as Omit<ExternalDocument, "uploaded_by_name">[];

      const ids = [...new Set(rows.map((r) => r.uploaded_by).filter((v): v is string => !!v))];
      const nomes = new Map<string, string>();
      if (ids.length > 0) {
        const { data: perfis } = await supabase.from("profiles").select("id, full_name, email").in("id", ids);
        for (const p of perfis ?? []) nomes.set(p.id, p.full_name || p.email || "");
      }
      return rows.map((r) => ({ ...r, uploaded_by_name: r.uploaded_by ? nomes.get(r.uploaded_by) || null : null }));
    },
  });
}

export function useAddExternalDocument() {
  const qc = useQueryClient();
  const { user } = useAuthContext();
  return useMutation({
    mutationFn: async (input: {
      companyId: string;
      engagementId: string | null;
      cycleId: string | null;
      title: string;
      meetingDate: string;
      notes: string;
      file: File;
    }) => {
      if (!user?.id) throw new Error("Sessão expirada. Entre de novo.");
      const path = `${user.id}/externos/${input.companyId}/${Date.now()}-${nomeSeguroDoArquivo(input.file.name)}`;
      await uploadCoreFile(input.file, path, { signedUrlSeconds: 60 });

      const { error } = await (coreClient as any).from("external_documents").insert({
        company_id: input.companyId,
        engagement_id: input.engagementId,
        cycle_id: input.cycleId,
        title: input.title.trim(),
        meeting_date: input.meetingDate,
        notes: input.notes.trim() || null,
        file_path: path,
        file_name: input.file.name,
        mime_type: input.file.type || null,
        size_bytes: input.file.size,
      });
      if (error) {
        // Sem a linha, o arquivo ficaria órfão no bucket.
        await deleteCoreFile(path).catch(() => undefined);
        throw error;
      }
    },
    onSuccess: (_d, input) => {
      qc.invalidateQueries({ queryKey: [KEY, input.companyId] });
      toast({ title: "Documento adicionado" });
    },
    onError: (err: Error) => {
      toast({ title: "Não foi possível adicionar o documento", description: err.message, variant: "destructive" });
    },
  });
}

export function useDeleteExternalDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (doc: Pick<ExternalDocument, "id" | "company_id" | "file_path">) => {
      const { error } = await (coreClient as any).from("external_documents").delete().eq("id", doc.id);
      if (error) throw error;
      // A linha é a fonte da verdade: se o arquivo não sair, ele só fica sem
      // referência no bucket — o documento já não aparece para ninguém.
      await deleteCoreFile(doc.file_path).catch((e) =>
        console.warn("documento externo: arquivo não removido do bucket", doc.file_path, e),
      );
    },
    onSuccess: (_d, doc) => {
      qc.invalidateQueries({ queryKey: [KEY, doc.company_id] });
      toast({ title: "Documento excluído" });
    },
    onError: (err: Error) => {
      toast({ title: "Não foi possível excluir o documento", description: err.message, variant: "destructive" });
    },
  });
}

/** Abre o arquivo numa aba nova com um link temporário (1 min). */
export async function abrirDocumentoExterno(path: string): Promise<void> {
  const url = await getCoreDocumentSignedUrl(path, 60);
  if (!url) {
    toast({ title: "Não foi possível abrir o documento", description: "Tente de novo.", variant: "destructive" });
    return;
  }
  window.open(url, "_blank", "noopener,noreferrer");
}
