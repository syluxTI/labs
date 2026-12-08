import { supabase } from "@/integrations/supabase/client";

// Anexos das DMs do BRL Match (hoje: áudios gravados no composer).
// Bucket privado `match-dm`, path {threadId}/{timestamp}_{filename}.
// Leitura sempre via signed URL — a RLS do bucket garante que só os
// participantes da thread (ou staff) conseguem assinar/ler.

const BUCKET = "match-dm";
const SIGNED_URL_TTL = 60 * 60; // 1 hora

export interface MatchDmAttachment {
  path: string;
  name: string;
  type: string;
  size: number;
}

export async function uploadMatchDmAttachment(
  threadId: string,
  file: File,
): Promise<MatchDmAttachment> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${threadId}/${Date.now()}_${safeName}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: file.type });
  if (error) throw error;

  return { path, name: file.name, type: file.type, size: file.size };
}

export async function getMatchDmAttachmentUrl(
  path: string,
): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
