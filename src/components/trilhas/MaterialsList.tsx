import { useState } from "react";
import { Download, FileText, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  downloadCourseMaterial,
  VANGUARD_MATERIALS_BUCKET,
} from "@/lib/storage-course-materials";
import type { TrilhaMaterial } from "@/hooks/useTrilhas";

interface MaterialsListProps {
  materiais: TrilhaMaterial[];
  /** Section heading; defaults to "Materiais para download". */
  title?: string;
  className?: string;
  /** Bucket de origem. Default = Trilhas do Vanguard; a Academia usa o seu. */
  bucket?: string;
  /** Chamado depois de um download bem-sucedido. A Academia registra o acesso
   *  na linha do tempo do aluno (RF04 do briefing); o Vanguard não passa nada
   *  e nada muda para ele. */
  onBaixado?: (materialId: string) => void;
}

function formatSize(bytes: number | null): string | null {
  if (!bytes || bytes <= 0) return null;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function MaterialsList({
  materiais,
  title = "Materiais para download",
  className,
  bucket = VANGUARD_MATERIALS_BUCKET,
  onBaixado,
}: MaterialsListProps) {
  const { toast } = useToast();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  if (!materiais || materiais.length === 0) return null;

  const handleDownload = async (material: TrilhaMaterial) => {
    setDownloadingId(material.id);
    try {
      const ok = await downloadCourseMaterial(material.file_path, material.file_name, bucket);
      // Só registra o que realmente foi baixado: marcar na intenção contaria
      // acesso que não aconteceu.
      if (ok) onBaixado?.(material.id);
      if (!ok) {
        toast({
          title: "Não foi possível baixar",
          description: "Tente novamente em instantes.",
          variant: "destructive",
        });
      }
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className={`space-y-3 ${className ?? ""}`}>
      <h3 className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <FileText className="h-4 w-4 text-brl-primary" />
        {title}
      </h3>

      <div className="grid gap-3 sm:grid-cols-2">
        {materiais.map((material) => {
          const size = formatSize(material.file_size);
          const isDownloading = downloadingId === material.id;
          return (
            <button
              type="button"
              key={material.id}
              onClick={() => handleDownload(material)}
              disabled={isDownloading}
              aria-label={`Baixar ${material.title}`}
              className="group flex items-center gap-3 rounded-xl border bg-card p-3 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-brl-primary/30 hover:shadow-md disabled:pointer-events-none disabled:opacity-60"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-brl-primary/10 text-brl-primary">
                <FileText className="h-5 w-5" />
              </span>

              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium leading-tight text-foreground">
                  {material.title}
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  PDF{size ? ` · ${size}` : ""}
                </span>
              </span>

              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-muted-foreground transition-colors group-hover:border-brl-primary group-hover:bg-brl-primary group-hover:text-white"
                aria-hidden="true"
              >
                {isDownloading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
