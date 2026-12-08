import { supabase } from "@/integrations/supabase/client";

const BUCKET = "monitorias";
const SIGNED_URL_TTL = 60 * 60; // 1 hour

/**
 * Upload a file to monitorias/{monitoriaId}/{timestamp}_{prefix}_{filename}
 */
export async function uploadMonitoriaFile(
  monitoriaId: string,
  file: File,
  prefix: "img" | "mat"
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${monitoriaId}/${Date.now()}_${prefix}_${safeName}`;

  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, { cacheControl: "3600", upsert: false });

  if (error) throw error;
  return path;
}

/**
 * Get a 1-hour signed URL for a monitorias storage path.
 * Returns null if the path is already an HTTP URL or on error.
 */
export async function getMonitoriaFileUrl(path: string): Promise<string | null> {
  if (path.startsWith("http")) return path;

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL);

  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/**
 * Download a monitoria file (material) via the browser.
 */
export async function downloadMonitoriaFile(path: string): Promise<boolean> {
  const fileName = path.split("/").pop() || "material";

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, 300, { download: fileName });

  if (error || !data?.signedUrl) return false;

  const a = document.createElement("a");
  a.href = data.signedUrl;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}
