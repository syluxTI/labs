import { Inbox, Users, Mail, Search, Archive, UserPlus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import type { InboxFilter } from "@/hooks/useInboxConversations";
import { useChatHistoryCount } from "@/hooks/useChatParticipants";
import type { ChatProduct } from "@/hooks/useChatMessages";

interface InboxSidebarProps {
  activeFilter: InboxFilter;
  onFilterChange: (filter: InboxFilter) => void;
  // Partial: o CORE reusa este sidebar com um InboxFilter próprio (sem "sem_cs").
  counts: Partial<Record<InboxFilter, number>>;
  searchTerm: string;
  onSearchChange: (term: string) => void;
  /** Produto para o qual mostrar o badge da aba "Concluídos". Default 'vanguard'
   * pra retrocompat dos callers existentes. */
  product?: ChatProduct;
  /** BRL-349: mostra a aba "Mensagem de clientes sem Cs" (só CS/admin). */
  showUnassignedTab?: boolean;
}

const baseFilterItems: { key: InboxFilter; label: string; icon: typeof Inbox }[] = [
  { key: "mine", label: "Inbox", icon: Inbox },
  { key: "all", label: "Todas", icon: Users },
  { key: "unread", label: "Não lidas", icon: Mail },
];

export function InboxSidebar({
  activeFilter,
  onFilterChange,
  counts,
  searchTerm,
  onSearchChange,
  product = "vanguard",
  showUnassignedTab = false,
}: InboxSidebarProps) {
  const { data: historyCount = 0 } = useChatHistoryCount(product);
  const filterItems = [
    ...baseFilterItems,
    ...(showUnassignedTab
      ? [{ key: "sem_cs" as InboxFilter, label: "Sem CS", icon: UserPlus }]
      : []),
    ...(historyCount > 0
      ? [{ key: "concluded" as InboxFilter, label: "Concluídos", icon: Archive }]
      : []),
  ];
  return (
    <div className="flex flex-col h-full bg-muted/30 overflow-hidden">
      <div className="p-3 border-b">
        <h2 className="text-sm font-semibold mb-3 px-1 truncate">Inbox</h2>
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Buscar..."
            value={searchTerm}
            onChange={(e) => onSearchChange(e.target.value)}
            className="pl-8 h-8 text-sm"
          />
        </div>
      </div>

      <nav className="flex-1 p-2 space-y-0.5 overflow-hidden">
        {filterItems.map(({ key, label, icon: Icon }) => {
          const isActive = activeFilter === key;
          // "Concluídos" não tem unread — mostra o total de empresas históricas
          // (do useChatHistoryCount) como indicativo de "quantos há".
          const count = key === "concluded" ? historyCount : (counts[key] ?? 0);

          return (
            <button
              key={key}
              onClick={() => onFilterChange(key)}
              className={cn(
                "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-sm transition-colors overflow-hidden",
                isActive
                  ? "bg-muted font-medium border-l-2 border-primary"
                  : "hover:bg-muted/60 text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1 text-left truncate">{label}</span>
              {count > 0 && (
                <Badge
                  variant={isActive ? "default" : "secondary"}
                  className="h-5 min-w-5 flex items-center justify-center text-xs px-1.5"
                >
                  {count}
                </Badge>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
