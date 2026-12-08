import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AtaContent } from "@/components/core/CoreAtaEditor";

interface AtaDownloadButtonProps {
  content: AtaContent;
  companyName: string;
  size?: "sm" | "default";
  variant?: "default" | "outline" | "ghost" | "secondary";
  className?: string;
  label?: string;
}

/**
 * Inline "Baixar PDF" button for an approved ATA — renders the PDF and triggers
 * a download in place (no navigation). The heavy @react-pdf chunk is lazy-loaded
 * only on click, so embedding this in lists/cards doesn't bloat their bundle.
 */
export function AtaDownloadButton({
  content,
  companyName,
  size = "sm",
  variant = "outline",
  className,
  label = "Baixar PDF",
}: AtaDownloadButtonProps) {
  const [loading, setLoading] = useState(false);

  async function handleDownload() {
    setLoading(true);
    try {
      const [{ AtaQuinzenalPdf }, { downloadPdf }] = await Promise.all([
        import("@/components/core/pdf/AtaQuinzenalPdf"),
        import("@/components/core/pdf/pdf-base"),
      ]);
      await downloadPdf(
        <AtaQuinzenalPdf
          empresa={companyName}
          dataReuniao={content.data_reuniao}
          content={content}
        />,
        `ata-${content.data_reuniao}-${companyName.replace(/\s+/g, "-").toLowerCase()}`,
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button
      size={size}
      variant={variant}
      className={className}
      onClick={handleDownload}
      disabled={loading}
    >
      {loading ? (
        <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
      ) : (
        <Download className="h-3.5 w-3.5 mr-1.5" />
      )}
      {label}
    </Button>
  );
}
