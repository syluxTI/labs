import { supabase } from "@/integrations/supabase/client";

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
const WEBP_QUALITY = 0.85;

const DEFAULT_DIMENSIONS = {
  logo: 800,
  banner: 1920,
  product: 800,
} as const;

export type MatchAssetKind = keyof typeof DEFAULT_DIMENSIONS;

async function compressImage(
  file: File,
  maxDimension: number,
): Promise<{ blob: Blob; ext: "webp" | "jpg" }> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error("A imagem deve ter no máximo 5MB.");
  }

  const bitmap = await createImageBitmap(file);
  const { width, height } = bitmap;

  let targetW = width;
  let targetH = height;
  if (width > maxDimension || height > maxDimension) {
    const ratio = Math.min(maxDimension / width, maxDimension / height);
    targetW = Math.round(width * ratio);
    targetH = Math.round(height * ratio);
  }

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(bitmap, 0, 0, targetW, targetH);
  bitmap.close();

  const webp = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", WEBP_QUALITY),
  );
  if (webp) return { blob: webp, ext: "webp" };

  const jpeg = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", WEBP_QUALITY),
  );
  if (jpeg) return { blob: jpeg, ext: "jpg" };

  throw new Error("Erro ao processar a imagem.");
}

/**
 * Faz upload de um asset do BRL Match (logo, banner ou foto de produto) pro
 * bucket `match-vanguard` e retorna a URL pública. O `kind` controla a dimensão
 * máxima da compressão e o prefixo do path:
 *   - logo    → `{companyId}/logo-{ts}.webp` (800px)
 *   - banner  → `{companyId}/banner-{ts}.webp` (1920px, banner é wide)
 *   - product → `{companyId}/product-{ts}.webp` (800px, exibida em mini-cards)
 */
export async function uploadMatchAsset(
  file: File,
  companyId: string,
  kind: MatchAssetKind,
): Promise<string> {
  const maxDimension = DEFAULT_DIMENSIONS[kind];
  const { blob, ext } = await compressImage(file, maxDimension);
  const path = `${companyId}/${kind}-${Date.now()}.${ext}`;

  // upsert: false (mesmo padrão do MaterialUploadDialog) — usar `true` faz o
  // Postgres avaliar INSERT *e* UPDATE policies no mesmo statement, e nas
  // nossas RLS isso falhava. O nome inclui timestamp, então conflito é
  // praticamente impossível de qualquer forma.
  const { error } = await supabase.storage
    .from("match-vanguard")
    .upload(path, blob, {
      upsert: false,
      contentType: blob.type,
      cacheControl: "3600",
    });
  if (error) throw error;

  const {
    data: { publicUrl },
  } = supabase.storage.from("match-vanguard").getPublicUrl(path);

  return publicUrl;
}
