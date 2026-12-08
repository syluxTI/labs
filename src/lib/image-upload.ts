import { supabase } from "@/integrations/supabase/client";

const MAX_FILE_SIZE = 20 * 1024 * 1024; // 20MB
const MAX_DIMENSION = 800;
const WEBP_QUALITY = 0.85;

/**
 * Compress and resize an image file for web use.
 * Returns a WebP blob (or JPEG fallback) with max 800px on the largest side.
 *
 * O parâmetro `maxDimension` é opcional e tem o default antigo, então nenhum
 * chamador precisou mudar — `Configuracoes.tsx` e `PerfilSettings.tsx`, que são
 * de outro produto, continuam com os mesmos 800px. A capa da aula pede mais:
 * ela aparece na miniatura da trilha e no cartão-herói, e 800px já chega
 * esticada num monitor retina.
 */
export async function compressAvatarImage(
  file: File,
  maxDimension: number = MAX_DIMENSION,
): Promise<Blob> {
  if (file.size > MAX_FILE_SIZE) {
    throw new Error("A imagem deve ter no máximo 20MB.");
  }

  // `createImageBitmap` é o que valida que o arquivo é imagem de verdade antes
  // de qualquer ida ao servidor. HEIC de iPhone chega aqui e falha — a mensagem
  // precisa dizer o que fazer, e não vazar o erro do decodificador.
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("Formato de imagem não suportado. Use JPG, PNG ou WebP.");
  }
  const { width, height } = bitmap;

  // Scale down proportionally (never upscale)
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

  // Try WebP first, fall back to JPEG
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", WEBP_QUALITY)
  );

  if (blob) return blob;

  const jpegBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", WEBP_QUALITY)
  );

  if (jpegBlob) return jpegBlob;

  throw new Error("Erro ao processar a imagem.");
}

/**
 * Compress an avatar image and upload it to Supabase storage.
 * Returns the public URL of the uploaded file.
 */
export async function uploadAvatarImage(
  userId: string,
  file: File
): Promise<string> {
  const compressed = await compressAvatarImage(file);
  const ext = compressed.type === "image/webp" ? "webp" : "jpg";
  const filePath = `profiles/${userId}-${Date.now()}.${ext}`;

  const { error } = await supabase.storage
    .from("images")
    .upload(filePath, compressed, {
      upsert: true,
      contentType: compressed.type,
    });

  if (error) throw error;

  const {
    data: { publicUrl },
  } = supabase.storage.from("images").getPublicUrl(filePath);

  return publicUrl;
}
