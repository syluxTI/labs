/**
 * Shared helpers for edge functions that need to download a file from
 * Supabase Storage and feed it to Anthropic as a content block.
 *
 * Adapted from the original implementation in
 * supabase/functions/generate-brand-audit-report/index.ts (lines 207-222).
 */
import type { SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

/** Chunked base64 encode (handles files past 64KB without blowing the stack). */
export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Best-effort mime-type from a filename. Used as a fallback when the
 * DB row's stored `mime_type` is missing or wrong. */
export function guessMimeType(filename: string): string {
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  const map: Record<string, string> = {
    pdf: "application/pdf",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    xls: "application/vnd.ms-excel",
    csv: "text/csv",
    txt: "text/plain",
  };
  return map[ext] ?? "application/octet-stream";
}

export interface DownloadedFile {
  bytes: Uint8Array;
  /** Effective mime type — caller's hint takes precedence over guessMimeType. */
  mimeType: string;
}

/** Download a file from a Supabase Storage bucket and return the raw
 * bytes + resolved mime type. Throws on error. */
export async function downloadStorageFile(
  client: SupabaseClient,
  opts: {
    bucket: string;
    path: string;
    /** Mime type from the DB row, if any. Falls back to filename extension. */
    mimeTypeHint?: string | null;
    /** Filename for the extension fallback. */
    filename: string;
  },
): Promise<DownloadedFile> {
  const { data, error } = await client.storage.from(opts.bucket).download(opts.path);
  if (error || !data) {
    throw new Error(
      `Storage download failed (bucket=${opts.bucket}, path=${opts.path}): ${error?.message ?? "no data"}`,
    );
  }
  const ab = await data.arrayBuffer();
  const bytes = new Uint8Array(ab);
  const mimeType =
    opts.mimeTypeHint && opts.mimeTypeHint.trim().length > 0
      ? opts.mimeTypeHint
      : guessMimeType(opts.filename);
  return { bytes, mimeType };
}

/** Build the appropriate Anthropic content block for a downloaded file
 * by mime type. Returns null when the mime isn't directly representable
 * (callers handle Excel via SheetJS, etc.). */
export function buildContentBlock(
  file: DownloadedFile,
): { type: "document" | "image"; source: { type: "base64"; media_type: string; data: string } } | null {
  const mt = file.mimeType.toLowerCase();
  if (mt === "application/pdf") {
    return {
      type: "document",
      source: { type: "base64", media_type: "application/pdf", data: uint8ToBase64(file.bytes) },
    };
  }
  if (mt.startsWith("image/")) {
    return {
      type: "image",
      source: { type: "base64", media_type: mt, data: uint8ToBase64(file.bytes) },
    };
  }
  return null;
}
