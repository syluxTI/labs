import { useState } from "react";
import { pdf } from "@react-pdf/renderer";
import { FileDown, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { CronogramMeeting } from "@/lib/cronogram";
import { MeetingAtaPdf } from "./MeetingAtaPdf";
import { getAtaFilename, getMeetingLabel, type MeetingAta } from "@/lib/meeting-ata";

interface DownloadAtaButtonProps {
  meeting: CronogramMeeting;
  companyName: string;
  /** Optional style overrides (passed through to Button) */
  className?: string;
  style?: React.CSSProperties;
  size?: "sm" | "default";
  variant?: "ghost" | "outline" | "default";
}

export function DownloadAtaButton({
  meeting,
  companyName,
  className,
  style,
  size = "sm",
  variant = "ghost",
}: DownloadAtaButtonProps) {
  const [loading, setLoading] = useState(false);

  const session = meeting.session;
  const ata = session?.ata as MeetingAta | null | undefined;
  // Client-facing gate: only show the download once the consultant has approved
  // the ATA. Drafts (and reopened ATAs) stay hidden from the client.
  if (!session || !ata || !session.session_date || session.ata_status !== "approved") {
    return null;
  }

  const label = getMeetingLabel(session.session_type, session.kr_number);
  const filename = getAtaFilename(companyName, label, session.session_date);

  const handleDownload = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const blob = await pdf(
        <MeetingAtaPdf
          companyName={companyName}
          meetingDate={session.session_date}
          meetingLabel={label}
          ata={ata}
        />
      ).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("[ATA] download failed", err);
      toast.error("Não foi possível gerar o PDF da ATA.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Button
      size={size}
      variant={variant}
      className={className}
      style={style}
      onClick={handleDownload}
      disabled={loading}
    >
      {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileDown className="h-3.5 w-3.5" />}
      {loading ? "Gerando..." : "Baixar ATA"}
    </Button>
  );
}
