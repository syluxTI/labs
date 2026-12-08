import { Buffer } from "buffer";
if (!globalThis.Buffer) globalThis.Buffer = Buffer;

import { pdf } from "@react-pdf/renderer";
import type { ReactElement } from "react";
import { supabase } from "@/integrations/supabase/client";

const BUCKET = "core-documents";

export interface UploadDocumentResult {
  /** Bucket-relative path (e.g. `<user_id>/termo-alinhamento.pdf`). */
  path: string;
  /** Signed URL valid for `signedUrlSeconds`. Use this to download immediately. */
  signedUrl: string | null;
}

/**
 * Render a React-PDF element to a Blob and upload it to the `documents`
 * bucket under the given path. Returns the bucket-relative path plus a
 * short-lived signed URL.
 *
 * The first folder of `path` MUST be `auth.uid()` so the RLS policy
 * accepts the write — by convention, callers pass `<owner_user_id>/...`.
 *
 * Idempotent: re-uploading the same path replaces the previous file
 * (`upsert: true`).
 */
export async function uploadCorePdf(
  element: ReactElement,
  path: string,
  options?: { signedUrlSeconds?: number },
): Promise<UploadDocumentResult> {
  const blob = await pdf(element).toBlob();
  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, blob, {
      contentType: "application/pdf",
      upsert: true,
    });
  if (upErr) throw upErr;

  const seconds = options?.signedUrlSeconds ?? 60 * 60 * 24; // 24h default
  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, seconds);

  return {
    path,
    signedUrl: signed?.signedUrl ?? null,
  };
}

/**
 * Get a fresh signed URL for an already-uploaded document. Useful for
 * the "Baixar PDF" button on a signed artifact when the original signed
 * URL has expired.
 */
export async function getCoreDocumentSignedUrl(
  path: string,
  signedUrlSeconds = 60 * 60,
): Promise<string | null> {
  const { data } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, signedUrlSeconds);
  return data?.signedUrl ?? null;
}

/**
 * Build the canonical bucket path for a CORE artifact PDF.
 *   - first folder = owner user id (RLS gate)
 *   - second folder = engagement id (so all docs of one engagement
 *     cluster together when listed)
 *   - filename = `<artifact_type>-<cycle_id>.pdf`
 */
export function buildCorePdfPath(args: {
  ownerUserId: string;
  engagementId: string;
  cycleId: string;
  artifactType: string;
}): string {
  return `${args.ownerUserId}/${args.engagementId}/${args.artifactType}-${args.cycleId}.pdf`;
}

/**
 * Upload an arbitrary file (PDF, image, spreadsheet, etc.) to the
 * `core-documents` bucket. The first folder of `path` MUST be
 * `auth.uid()` so the bucket's RLS policy accepts the write.
 *
 * Unlike `uploadCorePdf` this does NOT upsert — onboarding documents are
 * tracked one row per file, so two uploads of the same name should
 * produce two distinct files.
 */
export async function uploadCoreFile(
  file: File,
  path: string,
  options?: { signedUrlSeconds?: number; upsert?: boolean },
): Promise<UploadDocumentResult> {
  const { error: upErr } = await supabase.storage
    .from(BUCKET)
    .upload(path, file, {
      contentType: file.type || "application/octet-stream",
      upsert: options?.upsert ?? false,
    });
  if (upErr) throw upErr;

  const seconds = options?.signedUrlSeconds ?? 60 * 60 * 24;
  const { data: signed } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(path, seconds);

  return {
    path,
    signedUrl: signed?.signedUrl ?? null,
  };
}

/**
 * Delete a file from the `core-documents` bucket. Used when the cliente
 * removes an onboarding upload they made by mistake.
 */
export async function deleteCoreFile(path: string): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) throw error;
}

/**
 * Build the bucket path for an Onboarding "Documento Frio".
 *   - first folder = uploader user id (RLS gate)
 *   - second folder = engagement id
 *   - third folder = `documentos` (clusters onboarding uploads)
 *   - filename = `<slot>-<unix-ms>-<safe-original-name>`
 *
 * The timestamp prefix keeps multiple uploads to the same slot distinct
 * (e.g. one PDF per month of faturamento) without relying on UUIDs.
 */
export function buildOnboardingDocumentPath(args: {
  uploaderUserId: string;
  engagementId: string;
  slot: string;
  originalFileName: string;
}): string {
  const safeName = args.originalFileName
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80) || "arquivo";
  return `${args.uploaderUserId}/${args.engagementId}/documentos/${args.slot}-${Date.now()}-${safeName}`;
}
