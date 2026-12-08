import { useMemo, useState } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { toast } from "sonner";
import { Copy, ClipboardCheck, Link2, MessageCircle, CheckCircle2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";

const BORDEAUX = "#93000E";

export interface MonitoriaShareData {
  id: string;
  tema: string;
  descricao: string | null;
  data: string;
  horario: string | null;
  link: string | null;
  apresentador_id: string | null;
}

interface MonitoriaShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  monitoria: MonitoriaShareData | null;
  apresentadorName: string | null;
}

function buildWhatsAppMessage(m: MonitoriaShareData, apresentadorName: string | null) {
  // DB may return "18:00" or "18:00:00" — keep HH:MM for display and build a valid ISO datetime
  const horarioHM = (m.horario || "18:00").slice(0, 5);
  const dataObj = new Date(`${m.data}T${horarioHM}:00`);
  const isValidDate = !Number.isNaN(dataObj.getTime());

  const dataFmt = isValidDate
    ? format(dataObj, "dd 'de' MMMM", { locale: ptBR })
    : m.data;
  const diaSemanaRaw = isValidDate ? format(dataObj, "EEEE", { locale: ptBR }) : "";
  const diaSemana = diaSemanaRaw.charAt(0).toUpperCase() + diaSemanaRaw.slice(1);
  const horarioFmt = horarioHM;

  const lines: string[] = [
    "🎙️ *Monitoria Semanal Vanguard*",
    "",
    `📌 *Tema:* ${m.tema}`,
    `📅 *Data:* ${dataFmt}${diaSemana ? ` (${diaSemana})` : ""}`,
    `🕕 *Horário:* ${horarioFmt}`,
  ];

  if (apresentadorName) {
    lines.push(`👤 *Apresentador:* ${apresentadorName}`);
  }

  if (m.descricao?.trim()) {
    lines.push("");
    lines.push(m.descricao.trim());
  }

  lines.push("");

  if (m.link) {
    lines.push("🔗 *Link da reunião:*");
    lines.push(m.link);
    lines.push("");
  }

  lines.push("Nos vemos lá! 🚀");
  return lines.join("\n");
}

export function MonitoriaShareDialog({
  open,
  onOpenChange,
  monitoria,
  apresentadorName,
}: MonitoriaShareDialogProps) {
  const [linkCopied, setLinkCopied] = useState(false);
  const [msgCopied, setMsgCopied] = useState(false);

  const whatsappMessage = useMemo(
    () => (monitoria ? buildWhatsAppMessage(monitoria, apresentadorName) : ""),
    [monitoria, apresentadorName]
  );

  if (!monitoria) return null;

  const handleCopy = async (text: string, which: "link" | "msg") => {
    try {
      await navigator.clipboard.writeText(text);
      if (which === "link") {
        setLinkCopied(true);
        toast.success("Link copiado!");
        setTimeout(() => setLinkCopied(false), 2000);
      } else {
        setMsgCopied(true);
        toast.success("Mensagem copiada!");
        setTimeout(() => setMsgCopied(false), 2000);
      }
    } catch {
      toast.error("Não foi possível copiar. Copie manualmente.");
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5" style={{ color: BORDEAUX }} />
            Monitoria criada com sucesso
          </DialogTitle>
          <DialogDescription>
            Copie o link e a mensagem para enviar nos grupos de WhatsApp.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Meeting link */}
          <div className="space-y-2">
            <Label className="flex items-center gap-1.5 text-sm">
              <Link2 className="h-3.5 w-3.5" />
              Link da reunião
            </Label>
            {monitoria.link ? (
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0 rounded-md border border-border bg-muted/40 px-3 py-2 text-xs font-mono truncate">
                  {monitoria.link}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="gap-1.5 shrink-0"
                  onClick={() => handleCopy(monitoria.link!, "link")}
                >
                  {linkCopied ? (
                    <>
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </Button>
              </div>
            ) : (
              <div className="rounded-md border border-dashed border-border px-3 py-2 text-xs text-muted-foreground">
                Link ainda não disponível. Verifique a integração com o Google Calendar.
              </div>
            )}
          </div>

          {/* WhatsApp message */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-sm">
                <MessageCircle className="h-3.5 w-3.5" />
                Mensagem para WhatsApp
              </Label>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5"
                onClick={() => handleCopy(whatsappMessage, "msg")}
              >
                {msgCopied ? (
                  <>
                    <ClipboardCheck className="h-3.5 w-3.5" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copiar
                  </>
                )}
              </Button>
            </div>
            <Textarea
              readOnly
              value={whatsappMessage}
              rows={12}
              className="font-mono text-xs leading-relaxed resize-none bg-muted/40"
              onFocus={(e) => e.currentTarget.select()}
            />
            <p className="text-[11px] text-muted-foreground">
              Os asteriscos (<code>*texto*</code>) aparecem como <strong>negrito</strong> no WhatsApp.
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Fechar
          </Button>
          <Button
            className="gap-1.5 text-white"
            style={{ backgroundColor: BORDEAUX }}
            onClick={() => handleCopy(whatsappMessage, "msg")}
          >
            {msgCopied ? (
              <>
                <ClipboardCheck className="h-4 w-4" />
                Mensagem copiada
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" />
                Copiar mensagem
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
