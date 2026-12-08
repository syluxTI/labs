import { supabase } from "@/integrations/supabase/client";

// Downloads for the Trilhas course materials (ebooks/PDFs). The bucket is
// private, so reads go through a short-lived signed URL. Mirrors the pattern in
// storage-url.ts (diagnostic-materials), pointed at vanguard-course-materials.

/** Bucket das Trilhas do Vanguard — default histórico destas funções. */
export const VANGUARD_MATERIALS_BUCKET = "vanguard-course-materials";
/** Bucket dos materiais da Academia do Gestor (inclui o livro didático). */
export const ACADEMIA_MATERIALS_BUCKET = "academia-materiais";

const SIGNED_URL_TTL = 60 * 60; // 1 hour

/** Recover the bucket path from a stored value that might be a full signed URL. */
export function extractPath(
  storedValue: string,
  bucket: string = VANGUARD_MATERIALS_BUCKET,
): string {
  if (!storedValue.startsWith("http")) {
    return storedValue;
  }
  try {
    const url = new URL(storedValue);
    const prefix = `/storage/v1/object/sign/${bucket}/`;
    const idx = url.pathname.indexOf(prefix);
    if (idx !== -1) {
      return decodeURIComponent(url.pathname.slice(idx + prefix.length));
    }
  } catch {
    // not a valid URL, treat as path
  }
  return storedValue;
}

/**
 * Download a course material from storage.
 * Uses a signed URL with a server-side Content-Disposition header so the
 * browser downloads with the friendly filename instead of the storage key.
 */
export async function downloadCourseMaterial(
  storedValue: string,
  fileName?: string,
  bucket: string = VANGUARD_MATERIALS_BUCKET,
): Promise<boolean> {
  const path = extractPath(storedValue, bucket);
  const downloadName = fileName || path.split("/").pop() || "material.pdf";

  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, SIGNED_URL_TTL, { download: downloadName });
  if (error || !data?.signedUrl) return false;

  const a = document.createElement("a");
  a.href = data.signedUrl;
  a.download = downloadName;
  a.style.display = "none";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  return true;
}
