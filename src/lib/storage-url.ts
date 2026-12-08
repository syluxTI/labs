import { supabase } from "@/integrations/supabase/client";

const BUCKET = "diagnostic-materials";
const SIGNED_URL_TTL = 60 * 60; // 1 hour

function extractPath(storedValue: string): string {
  if (!storedValue.startsWith("http")) {
    return storedValue;
  }
  try {
    const url = new URL(storedValue);
    const prefix = `/storage/v1/object/sign/${BUCKET}/`;
    const idx = url.pathname.indexOf(prefix);
    if (idx !== -1) {
      return decodeURIComponent(url.pathname.slice(idx + prefix.length));
    }
  } catch {
    // not a valid URL, treat as path
  }
  return storedValue;
}

export async function getFreshSignedUrl(storedValue: string): Promise<string | null> {
  const path = extractPath(storedValue);
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

/**
 * Download a file from storage.
 * Uses a signed URL with server-side Content-Disposition header so the
 * browser's native download mechanism handles filename and file writing.
 * No blob URLs needed — avoids UUID filename issues on some Linux browsers.
 */
export async function downloadStorageFile(storedValue: string): Promise<boolean> {
  const path = extractPath(storedValue);
  const fileName = path.split("/").pop() || "documento";

  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, SIGNED_URL_TTL, { download: fileName });
  if (error || !data?.signedUrl) return false;

  const a = document.createElement("a");
  a.href = data.signedUrl;
  a.download = fileName;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}
