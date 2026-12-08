/**
 * BRL-349 — feed de notificações da equipe interna (apresentação).
 *
 * Componente genérico compartilhado entre Vanguard e CORE. A camada de dados
 * (quais eventos, como escopar) vive nos hooks `useCsNotifications` (Vanguard)
 * e `useCoreNotifications` (CORE); aqui só renderiza. As cores vêm dos tokens
 * `--primary` do tema do portal (`.core-theme` pinta de amarelo automaticamente),
 * então o mesmo componente serve os dois produtos sem troca de classe.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Bell, ArrowUpDown, Check, X, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Item mínimo que o feed sabe renderizar. `type` é uma string livre — cada
 *  produto define seu próprio conjunto e os mapas de estilo/filtro. */
export interface FeedItem {
  key: string;
  type: string;
  companyName: string;
  title: string;
  description?: string;
  createdAt: string;
  cta: { label: string; to: string; state?: Record<string, unknown> };
}

/** Filtro por etapa/assunto. `types: null` = todas. */
export interface FeedFilter {
  id: string;
  label: string;
  types: string[] | null;
}

/** Estilo por tipo: ícone + classes de cor do ícone e da faixa lateral. */
export interface FeedTypeStyle {
  icon: LucideIcon;
  iconClass: string;
  accentClass: string;
}

type SortOrder = "recent" | "oldest";

interface NotificationsFeedProps {
  items: FeedItem[];
  isLoading: boolean;
  lastSeen: string;
  markSeen: () => Promise<unknown> | void;
  dismiss: (key: string) => Promise<unknown> | void;
  filters: FeedFilter[];
  styleFor: Record<string, FeedTypeStyle>;
  /** Acesso do usuário à página. Quando false, mostra `deniedText`. */
  enabled: boolean;
  title?: string;
  subtitleEmpty?: string;
  deniedText?: string;
  emptyTitle?: string;
  emptyText?: string;
}

export function NotificationsFeed({
  items,
  isLoading,
  lastSeen,
  markSeen,
  dismiss,
  filters,
  styleFor,
  enabled,
  title = "Notificações",
  subtitleEmpty = "Acompanhe seus clientes em um só lugar.",
  deniedText = "Esta página é exclusiva da equipe interna.",
  emptyTitle = "Tudo em dia por aqui",
  emptyText = "Você está em dia com seus clientes.",
}: NotificationsFeedProps) {
  const navigate = useNavigate();
  const [activeFilter, setActiveFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("recent");

  // Zera o badge ao abrir (uma vez).
  const seenRef = useRef(false);
  useEffect(() => {
    if (!seenRef.current && enabled) {
      seenRef.current = true;
      void markSeen();
    }
  }, [enabled, markSeen]);

  const countByFilter = useMemo(() => {
    const map: Record<string, number> = { all: items.length };
    for (const f of filters) {
      if (!f.types) continue;
      map[f.id] = items.filter((i) => f.types!.includes(i.type)).length;
    }
    return map;
  }, [items, filters]);

  const unreadCount = useMemo(
    () => items.filter((i) => i.createdAt > lastSeen).length,
    [items, lastSeen],
  );

  const visibleItems = useMemo(() => {
    const filter = filters.find((f) => f.id === activeFilter);
    const filtered = filter?.types
      ? items.filter((i) => filter.types!.includes(i.type))
      : items;
    return [...filtered].sort((a, b) => {
      const diff =
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
      return sortOrder === "recent" ? -diff : diff;
    });
  }, [items, activeFilter, sortOrder, filters]);

  if (!enabled) {
    return (
      <div className="max-w-3xl mx-auto py-10 text-center text-muted-foreground">
        {deniedText}
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto pb-10">
      {/* Cabeçalho */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
        <div className="flex items-start gap-3">
          <span className="h-11 w-11 shrink-0 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <Bell className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {items.length === 0
                ? subtitleEmpty
                : unreadCount > 0
                  ? `${unreadCount} nova${unreadCount > 1 ? "s" : ""} · ${items.length} no total`
                  : `${items.length} notificaç${items.length > 1 ? "ões" : "ão"}`}
            </p>
          </div>
        </div>

        <Select
          value={sortOrder}
          onValueChange={(v) => setSortOrder(v as SortOrder)}
        >
          <SelectTrigger className="w-[180px] h-9">
            <ArrowUpDown className="h-4 w-4 mr-1.5 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="recent">Mais recentes</SelectItem>
            <SelectItem value="oldest">Mais antigas</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Filtros por etapa */}
      <div className="flex flex-wrap gap-2 mb-5">
        {filters.map((f) => {
          const count = countByFilter[f.id] ?? 0;
          if (f.id !== "all" && count === 0) return null;
          const active = activeFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setActiveFilter(f.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card text-muted-foreground border-border hover:bg-muted hover:text-foreground",
              )}
            >
              {f.label}
              <span
                className={cn(
                  "inline-flex items-center justify-center min-w-[1.25rem] h-5 rounded-full px-1 text-xs font-semibold",
                  active ? "bg-primary-foreground/20" : "bg-muted",
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Lista */}
      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-20 rounded-xl border bg-card animate-pulse" />
          ))}
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="py-20 text-center text-muted-foreground border rounded-xl bg-card">
          <div className="h-14 w-14 mx-auto mb-3 rounded-full bg-muted flex items-center justify-center">
            <Check className="h-6 w-6 opacity-50" />
          </div>
          <p className="font-medium text-foreground">{emptyTitle}</p>
          <p className="text-sm mt-1">
            {activeFilter === "all" ? emptyText : "Nenhuma notificação nesta categoria."}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visibleItems.map((item) => {
            const style = styleFor[item.type];
            const Icon = style?.icon ?? Bell;
            const isUnread = item.createdAt > lastSeen;
            return (
              <div
                key={item.key}
                className={cn(
                  "group relative flex items-stretch gap-0 rounded-xl border overflow-hidden transition-all hover:shadow-sm",
                  isUnread ? "border-primary/25 bg-primary/[0.03]" : "border-border bg-card",
                )}
              >
                {/* Faixa de cor lateral */}
                <span className={cn("w-1 shrink-0", style?.accentClass ?? "bg-primary")} />

                <div className="flex items-start gap-3.5 p-4 flex-1 min-w-0">
                  <span
                    className={cn(
                      "h-10 w-10 shrink-0 rounded-full flex items-center justify-center",
                      style?.iconClass ?? "text-primary bg-primary/10",
                    )}
                  >
                    <Icon className="h-[18px] w-[18px]" />
                  </span>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-[15px] font-semibold text-foreground truncate">
                        {item.title}
                      </p>
                      {isUnread && (
                        <span className="h-2 w-2 rounded-full bg-primary shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      <span className="font-medium text-foreground/70">
                        {item.companyName}
                      </span>
                      {" · "}
                      {formatDistanceToNow(new Date(item.createdAt), {
                        addSuffix: true,
                        locale: ptBR,
                      })}
                    </p>
                    {item.description && (
                      <p className="text-sm text-muted-foreground/90 mt-2 rounded-lg bg-muted/50 px-3 py-2 line-clamp-2">
                        {item.description}
                      </p>
                    )}
                    <div className="mt-2.5">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8"
                        onClick={() =>
                          navigate(
                            item.cta.to,
                            item.cta.state ? { state: item.cta.state } : undefined,
                          )
                        }
                      >
                        {item.cta.label}
                      </Button>
                    </div>
                  </div>

                  <button
                    type="button"
                    title="Dispensar"
                    onClick={() => void dismiss(item.key)}
                    className="h-8 w-8 shrink-0 inline-flex items-center justify-center rounded-full text-muted-foreground/60 hover:text-foreground hover:bg-muted transition-colors opacity-0 group-hover:opacity-100 focus:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
