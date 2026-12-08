import { supabase } from "@/integrations/supabase/client";

const BUCKET = "turing-audio";
const SIGNED_URL_TTL = 60 * 60;

export type TuringAudioSource = "client" | "human" | "ai";

export async function uploadTuringAudio(
  eventId: string,
  participantId: string,
  file: File | Blob,
  source: TuringAudioSource,
  fileNameHint?: string,
): Promise<{ path: string; type: string; size: number }> {
  const type = (file as File).type || "audio/webm";
  const ext = type.includes("mp4")
    ? "mp4"
    : type.includes("mpeg") || type.includes("mp3")
    ? "mp3"
    : type.includes("ogg")
    ? "ogg"
    : type.includes("wav")
    ? "wav"
    : "webm";

  const safe = fileNameHint
    ? fileNameHint.replace(/[^a-zA-Z0-9._-]/g, "_")
    : `${source}.${ext}`;
  const path = `${eventId}/${participantId}/${Date.now()}_${safe}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { contentType: type });

  if (error) throw error;

  const size = (file as File).size ?? (file as Blob).size ?? 0;
  return { path, type, size };
}

export async function getTuringAudioUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
