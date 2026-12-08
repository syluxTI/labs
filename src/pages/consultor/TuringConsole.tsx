import { useMemo, useState } from "react";
import { useParams, Navigate } from "react-router-dom";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { useTuringQueue } from "@/hooks/turing/useTuringQueue";
import { useTuringParticipant } from "@/hooks/turing/useTuringParticipant";
import { useTuringEventWithPersonas } from "@/hooks/turing/useTuringAdmin";
import { TuringChatPanel } from "@/components/turing/TuringChatPanel";

export default function TuringConsole() {
  const { eventId } = useParams<{ eventId: string }>();
  const [activeParticipantId, setActiveParticipantId] = useState<string | null>(null);

  const queueQuery = useTuringQueue(eventId);
  const eventWithPersonas = useTuringEventWithPersonas(eventId);
  const active = useTuringParticipant(activeParticipantId);

  const sortedQueue = useMemo(() => {
    const entries = queueQuery.data ?? [];
    return [...entries].sort((a, b) => {
      const aTs = a.last_message?.created_at ?? a.participant.joined_at;
      const bTs = b.last_message?.created_at ?? b.participant.joined_at;
      return bTs.localeCompare(aTs);
    });
  }, [queueQuery.data]);

  if (!eventId) return <Navigate to="/vanguard" replace />;

  return (
    <div className="h-[calc(100vh-4rem)] -mx-4 md:-mx-6 -my-4 md:-my-6 overflow-hidden md:grid md:grid-cols-[320px_1fr] flex flex-col">
      <aside
        className={cn(
          "border-r bg-card min-h-0 flex-col md:flex",
          activeParticipantId ? "hidden md:flex" : "flex flex-1",
        )}
      >
        <div className="px-4 py-3 border-b">
          <p className="text-xs uppercase tracking-wide text-muted-foreground">
            Fila do evento
          </p>
          <p className="font-semibold truncate">
            {eventWithPersonas.data?.event.name ?? "…"}
          </p>
        </div>
        <ScrollArea className="flex-1">
          <div className="flex flex-col">
            {queueQuery.isLoading && (
              <div className="p-4 space-y-2">
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
                <Skeleton className="h-14 w-full" />
              </div>
            )}
            {!queueQuery.isLoading && sortedQueue.length === 0 && (
              <div className="p-6 text-sm text-muted-foreground text-center">
                Nenhum cliente atribuído ainda.
              </div>
            )}
            {sortedQueue.map((entry) => {
              const isActive = entry.participant.id === activeParticipantId;
              const persona = (eventWithPersonas.data?.personas ?? []).find(
                (p) => p.id === entry.participant.persona_id,
              );
              const label = entry.client_name || entry.client_email || "Cliente";
              return (
                <button
                  key={entry.participant.id}
                  type="button"
                  onClick={() => setActiveParticipantId(entry.participant.id)}
                  className={cn(
                    "w-full text-left px-4 py-3 border-b hover:bg-accent transition-colors",
                    isActive && "bg-accent",
                  )}
                >
                  <div className="flex items-start gap-3">
                    <Avatar className="h-10 w-10 shrink-0">
                      <AvatarImage src={persona?.avatar_url ?? undefined} />
                      <AvatarFallback>
                        {label.slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-medium truncate">{label}</p>
                        {entry.unread_count > 0 && (
                          <Badge variant="destructive" className="shrink-0">
                            {entry.unread_count}
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {entry.last_message?.content ||
                          (entry.last_message?.audio_path
                            ? "🎤 áudio"
                            : "sem mensagens")}
                      </p>
                      {entry.last_message?.created_at && (
                        <p className="text-[10px] text-muted-foreground mt-0.5">
                          {formatDistanceToNow(new Date(entry.last_message.created_at), {
                            addSuffix: true,
                            locale: ptBR,
                          })}
                        </p>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </ScrollArea>
      </aside>

      <div
        className={cn(
          "flex-col min-h-0 md:flex",
          activeParticipantId ? "flex flex-1" : "hidden md:flex",
        )}
      >
        {!active.data && (
          <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
            Selecione um cliente na fila para abrir a conversa.
          </div>
        )}
        {active.data && (
          <TuringChatPanel
            participant={active.data.participant}
            persona={active.data.persona}
            state={active.data.state}
            role="responder"
            disabled={
              active.data.event.status === "closed" ||
              active.data.event.status === "revealed"
            }
            onBack={() => setActiveParticipantId(null)}
          />
        )}
      </div>
    </div>
  );
}
