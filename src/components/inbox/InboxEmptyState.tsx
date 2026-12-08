import { MessageSquare } from "lucide-react";

export function InboxEmptyState() {
  return (
    <div className="flex-1 flex items-center justify-center text-muted-foreground h-full">
      <div className="text-center">
        <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-50" />
        <p className="text-sm">Selecione uma conversa para começar</p>
      </div>
    </div>
  );
}
