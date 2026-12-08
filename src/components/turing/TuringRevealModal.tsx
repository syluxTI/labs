import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Bot, User } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TuringParticipant, TuringPersona } from "@/hooks/turing/types";

interface TuringRevealModalProps {
  open: boolean;
  participant: TuringParticipant;
  persona: TuringPersona;
  humanName?: string | null;
  onClose?: () => void;
}

export function TuringRevealModal({
  open,
  participant,
  persona,
  humanName,
  onClose,
}: TuringRevealModalProps) {
  const wasAi = participant.mode === "ai";

  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose?.()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-2xl">Revelação</DialogTitle>
          <DialogDescription>
            Veja com quem você realmente estava conversando.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 py-4">
          <Avatar className="h-24 w-24 ring-4 ring-primary/20">
            <AvatarImage src={persona.avatar_url ?? undefined} alt={persona.display_name} />
            <AvatarFallback className="text-2xl">
              {persona.display_name.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>

          <div className="text-center">
            <p className="text-sm text-muted-foreground">Você conversou com</p>
            <p className="text-xl font-semibold">{persona.display_name}</p>
          </div>

          <div
            className={cn(
              "flex items-center gap-3 px-5 py-3 rounded-2xl border-2 w-full justify-center",
              wasAi
                ? "border-purple-500/40 bg-purple-500/10 text-purple-900 dark:text-purple-200"
                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
            )}
          >
            {wasAi ? (
              <>
                <Bot className="h-6 w-6" />
                <div className="text-left">
                  <p className="font-semibold">Era uma IA</p>
                  <p className="text-xs opacity-80">
                    Treinada no estilo de {persona.display_name}.
                  </p>
                </div>
              </>
            ) : (
              <>
                <User className="h-6 w-6" />
                <div className="text-left">
                  <p className="font-semibold">Era uma pessoa real</p>
                  {humanName && <p className="text-xs opacity-80">{humanName}</p>}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <Button onClick={onClose}>Fechar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
