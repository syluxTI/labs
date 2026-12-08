import { useEffect, useRef, useState } from "react";
import ReactCrop, {
  centerCrop,
  convertToPixelCrop,
  makeAspectCrop,
  type Crop,
  type PixelCrop,
} from "react-image-crop";
import "react-image-crop/dist/ReactCrop.css";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Crop as CropIcon, Loader2 } from "lucide-react";

export interface ImageCropDialogProps {
  /** File escolhido pelo usuário. Quando muda, o dialog re-inicializa o crop. */
  file: File | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Razão largura/altura do crop (3 = 3:1, 1 = 1:1). Mantém-se fixa. */
  aspect: number;
  /** Título do dialog (ex.: "Ajustar banner"). */
  title: string;
  /** Texto explicativo abaixo do título. */
  description: string;
  /** Chamado com o blob recortado (webp). Caller faz o upload depois. */
  onConfirm: (blob: Blob) => Promise<void> | void;
  /** Loading externo (do upload). Bloqueia o botão de confirmar. */
  isProcessing?: boolean;
}

/**
 * Dialog de crop reusável pros uploads do BRL Match. Mostra a imagem original
 * e deixa o cliente arrastar/redimensionar uma frame com aspecto fixo. Ao
 * confirmar, gera um blob webp com a região recortada — esse blob é o que sobe
 * pro Storage.
 *
 * Crop client-side: o cliente vê EXATAMENTE o que vai aparecer. Imagens
 * originais não vão pro Storage — só a versão recortada.
 */
export function ImageCropDialog({
  file,
  open,
  onOpenChange,
  aspect,
  title,
  description,
  onConfirm,
  isProcessing,
}: ImageCropDialogProps) {
  const [imageSrc, setImageSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop | undefined>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop | null>(null);
  const [exporting, setExporting] = useState(false);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Cria object URL do file selecionado. Limpa quando file muda ou desmonta —
  // sem isso, vaza memória cada vez que o user troca a imagem.
  useEffect(() => {
    if (!file) {
      setImageSrc(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImageSrc(url);
    setCrop(undefined);
    setCompletedCrop(null);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // Quando a imagem termina de carregar, inicializa o crop centralizado
  // ocupando ~80% da maior dimensão possível mantendo o aspect.
  // completedCrop também é inicializado aqui: onComplete do ReactCrop só
  // dispara quando o usuário arrasta — sem isso, o botão "Usar essa área"
  // ficava desabilitado até mexer na seleção.
  const onImageLoad = (e: React.SyntheticEvent<HTMLImageElement>) => {
    const { width, height } = e.currentTarget;
    const initial = centerCrop(
      makeAspectCrop({ unit: "%", width: 80 }, aspect, width, height),
      width,
      height,
    );
    setCrop(initial);
    setCompletedCrop(convertToPixelCrop(initial, width, height));
  };

  const buildCroppedBlob = async (): Promise<Blob | null> => {
    const image = imgRef.current;
    if (!image || !completedCrop) return null;

    // completedCrop está em px da img exibida; multiplica pela razão natural/exibida
    // pra obter os pixels reais da imagem original.
    const scaleX = image.naturalWidth / image.width;
    const scaleY = image.naturalHeight / image.height;

    const targetW = Math.round(completedCrop.width * scaleX);
    const targetH = Math.round(completedCrop.height * scaleY);

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.drawImage(
      image,
      completedCrop.x * scaleX,
      completedCrop.y * scaleY,
      targetW,
      targetH,
      0,
      0,
      targetW,
      targetH,
    );

    return await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", 0.9),
    );
  };

  const handleConfirm = async () => {
    setExporting(true);
    try {
      const blob = await buildCroppedBlob();
      if (!blob) return;
      await onConfirm(blob);
    } finally {
      setExporting(false);
    }
  };

  const busy = exporting || !!isProcessing;
  const canConfirm = !!completedCrop && !busy;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CropIcon className="w-4 h-4 text-brl-primary" />
            {title}
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        {imageSrc && (
          <div className="flex items-center justify-center bg-muted/40 rounded-md p-2 max-h-[60vh] overflow-auto">
            <ReactCrop
              crop={crop}
              onChange={(c) => setCrop(c)}
              onComplete={(c) => setCompletedCrop(c)}
              aspect={aspect}
              keepSelection
              className="max-w-full"
            >
              <img
                ref={imgRef}
                src={imageSrc}
                alt="Imagem para recortar"
                onLoad={onImageLoad}
                className="max-w-full max-h-[55vh] object-contain"
              />
            </ReactCrop>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={busy}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="gap-2 bg-brl-primary hover:bg-brl-primary-hover text-white"
          >
            {busy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CropIcon className="w-4 h-4" />
            )}
            Usar essa área
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
