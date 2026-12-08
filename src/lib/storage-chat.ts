import { supabase } from "@/integrations/supabase/client";

const BUCKET = "chat-attachments";
const SIGNED_URL_TTL = 60 * 60; // 1 hour

/**
 * O bucket é parâmetro com default porque a Academia guarda anexo em bucket
 * próprio (`academia-chat`), com RLS por matrícula em vez de por empresa —
 * lá a conversa é do aluno, não da empresa. Vanguard e CORE seguem chamando
 * sem o argumento e caem no `chat-attachments` de sempre.
 */
export type ChatBucket = "chat-attachments" | "academia-chat";

/**
 * Upload a file to {bucket}/{scopeId}/{timestamp}_{filename}
 *
 * `scopeId` é a primeira pasta do caminho, e é o que a policy do bucket
 * confere: company_id no chat de empresa, matricula_id no da Academia.
 */
export async function uploadChatAttachment(
  scopeId: string,
  file: File,
  bucket: ChatBucket = BUCKET
): Promise<{ path: string; name: string; type: string; size: number }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${scopeId}/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type });

  if (error) throw error;

  return {
    path,
    name: file.name,
    type: file.type,
    size: file.size,
  };
}

/**
 * Get a 1-hour signed URL for a chat attachment path.
 */
export async function getChatAttachmentUrl(
  path: string,
  bucket: ChatBucket = BUCKET
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, SIGNED_URL_TTL);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/**
 * Download a chat attachment as a blob.
 */
export async function downloadChatAttachment(
  path: string
): Promise<{ blob: Blob; fileName: string } | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .download(path);

  if (error || !data) return null;
  const fileName = path.split("/").pop() || "arquivo";
  return { blob: data, fileName };
}
