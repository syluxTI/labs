import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { MessageSquare } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";
import { motion, AnimatePresence } from "framer-motion";
import {
  AnimatedList,
  AnimatedListItem,
} from "@/components/ui/animations";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { ConversationPreview } from "@/hooks/useInboxConversations";
import { Skeleton } from "@/components/ui/skeleton";

export type SortMode = "recent" | "oldest" | "unread";

interface ConversationListProps {
  conversations: ConversationPreview[];
  selectedCompanyId: string | null;
  onSelectCompany: (companyId: string) => void;
  filterLabel: string;
  isLoading: boolean;
  sortMode: SortMode;
  onSortChange: (mode: SortMode) => void;
}

export function ConversationList({
  conversations,
  selectedCompanyId,
  onSelectCompany,
  filterLabel,
  isLoading,
  sortMode,
  onSortChange,
}: ConversationListProps) {
  // Conversas sem mensagem (last_message_at vazio/inválido) contam como epoch
  // pra irem pro fim na ordem "recentes".
  const ts = (s: string) => {
    const n = Date.parse(s);
    return Number.isNaN(n) ? 0 : n;
  };
  const sorted = [...conversations].sort((a, b) => {
    if (sortMode === "unread") {
      if (a.unread_count > 0 && b.unread_count === 0) return -1;
      if (a.unread_count === 0 && b.unread_count > 0) return 1;
    }
    if (sortMode === "oldest") {
      return ts(a.last_message_at) - ts(b.last_message_at);
    }
    return ts(b.last_message_at) - ts(a.last_message_at);
  });

  return (
    <div className="flex flex-col h-full border-r min-w-0 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 border-b min-w-0">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold truncate">{filterLabel}</h3>
          <p className="text-xs text-muted-foreground">
            {conversations.length} conversa{conversations.length !== 1 ? "s" : ""}
          </p>
        </div>
        <Select
          value={sortMode}
          onValueChange={(v) => onSortChange(v as SortMode)}
        >
          <SelectTrigger className="w-auto h-7 text-xs gap-1 border-0 bg-transparent px-1.5">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="recent">Mais recentes</SelectItem>
            <SelectItem value="oldest">Mais antigas</SelectItem>
            <SelectItem value="unread">Não lidas primeiro</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Body */}
      <ScrollArea className="flex-1 min-h-0">
        {isLoading ? (
          <div className="p-4 space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="flex items-start gap-3">
                <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : sorted.length === 0 ? (
          <div className="p-6 text-center text-muted-foreground">
            <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-50" />
            <p className="text-sm">Nenhuma conversa</p>
          </div>
        ) : (
          <AnimatedList className="divide-y">
            {sorted.map((conv) => (
              <AnimatedListItem key={conv.company_id}>
                <motion.button
                  className={cn(
                    "w-full p-3 text-left transition-colors overflow-hidden",
                    selectedCompanyId === conv.company_id
                      ? "bg-muted border-l-2 border-primary"
                      : "hover:bg-muted/50"
                  )}
                  onClick={() => onSelectCompany(conv.company_id)}
                  whileTap={{ scale: 0.99 }}
                >
                  <div className="flex items-start gap-3">
                    <Avatar className="h-9 w-9 shrink-0">
                      <AvatarImage src={conv.company_logo || undefined} />
                      <AvatarFallback className="text-[10px]">
                        {conv.company_name.substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={cn(
                            "text-sm truncate",
                            conv.unread_count > 0 ? "font-semibold" : "font-medium"
                          )}
                        >
                          {conv.company_name}
                        </span>
                        <span className="text-xs text-muted-foreground whitespace-nowrap shrink-0">
                          {ts(conv.last_message_at)
                            ? formatDistanceToNow(new Date(conv.last_message_at), {
                                addSuffix: false,
                                locale: ptBR,
                              })
                            : ""}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 mt-0.5">
                        <p className="text-xs text-muted-foreground truncate">
                          {conv.last_message ? (
                            <>
                              {conv.sender_type === "client" ? "" : "Você: "}
                              {conv.last_message}
                            </>
                          ) : (
                            <span className="italic opacity-70">
                              Sem mensagens ainda
                            </span>
                          )}
                        </p>
                        <AnimatePresence mode="wait">
                          {conv.unread_count > 0 && (
                            <motion.div
                              initial={{ scale: 0 }}
                              animate={{ scale: 1 }}
                              exit={{ scale: 0 }}
                              transition={{
                                type: "spring",
                                stiffness: 500,
                                damping: 25,
                              }}
                            >
                              <Badge
                                variant="default"
                                className="h-5 min-w-5 flex items-center justify-center text-xs shrink-0"
                              >
                                {conv.unread_count}
                              </Badge>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    </div>
                  </div>
                </motion.button>
              </AnimatedListItem>
            ))}
          </AnimatedList>
        )}
      </ScrollArea>
    </div>
  );
}
