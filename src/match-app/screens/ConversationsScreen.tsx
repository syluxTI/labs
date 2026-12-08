import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { MessageCircle } from "lucide-react";
import { useAuthContext } from "@/contexts/AuthContext";
import { useMatchDmThreads } from "@/hooks/match/useMatchDm";
import { useMyInterests } from "@/hooks/match/useMatchInterests";
import { getMatchDisplayName } from "@/components/match/display-name";
import { cn } from "@/lib/utils";
import { CompanyAvatar, EmptyState, ScreenHeader, Spinner } from "../components/ui";
import { useOpenChat } from "../hooks/useMatchActions";
import { threadTime } from "../lib/format";
import { useMatchNav } from "../lib/nav";

/** Lista de conversas (WhatsApp) + novos matches ainda sem conversa (Tinder). */
/**
 * - `activeThreadId`: conversa aberta ao lado da lista (Match web no computador), destacada.
 * - `onOpenThread`: em vez de navegar, entrega a conversa escolhida (mini janela do Match web).
 * - `variant="window"`: dentro da mini janela, que já tem cabeçalho próprio.
 */
export function ConversationsScreen({
  activeThreadId,
  onOpenThread,
  variant = "page",
}: { activeThreadId?: string; onOpenThread?: (threadId: string) => void; variant?: "page" | "window" } = {}) {
  const { paths } = useMatchNav();
  const navigate = useNavigate();
  const { company } = useAuthContext();
  const threads = useMatchDmThreads();
  const interests = useMyInterests();
  const { openChat } = useOpenChat();

  const newMatches = useMemo(() => {
    const withThread = new Set((threads.data ?? []).map((t) => t.partner_company_id));
    const seen = new Set<string>();
    return [...(interests.data?.received ?? []), ...(interests.data?.sent ?? [])]
      .filter((i) => i.status === "mutual")
      .map((i) => ({
        id: i.from_company_id === company?.id ? i.to_company_id : i.from_company_id,
        name: getMatchDisplayName(i.partner.profile, i.partner.company),
        avatar: i.partner.profile?.featured_image_url ?? i.partner.company?.logo_url ?? null,
      }))
      .filter((p) => {
        if (withThread.has(p.id) || seen.has(p.id)) return false;
        seen.add(p.id);
        return true;
      });
  }, [threads.data, interests.data, company?.id]);

  const list = threads.data ?? [];

  return (
    <div className="min-h-[var(--match-screen-min,100%)] bg-white">
      {variant === "page" ? <ScreenHeader large title="Conversas" /> : null}

      {newMatches.length > 0 ? (
        <section className="border-b border-[var(--match-border)] pb-3 pt-3">
          <h2 className="mb-2 px-4 text-[13px] font-semibold text-[var(--match-navy)]">Novos matches</h2>
          <div className="no-scrollbar flex gap-3 overflow-x-auto px-4">
            {newMatches.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => openChat(p.id)}
                className="flex w-[68px] shrink-0 flex-col items-center gap-1"
              >
                <CompanyAvatar src={p.avatar} name={p.name} size={64} ring />
                <span className="w-full truncate text-center text-[11px] text-[var(--match-grey-shadow)]">{p.name}</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {threads.isLoading ? (
        <Spinner />
      ) : list.length === 0 ? (
        <EmptyState icon={<MessageCircle className="h-7 w-7" />} title="Nenhuma conversa ainda">
          {newMatches.length > 0
            ? "Toque num novo match aí em cima para começar a conversa."
            : "Quando você e outra empresa derem match uma na outra, vocês podem conversar por aqui."}
        </EmptyState>
      ) : (
        <ul>
          {list.map((t) => {
            const unread = t.unread_count > 0;
            return (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => (onOpenThread ? onOpenThread(t.id) : navigate(paths.conversa(t.id)))}
                  aria-current={t.id === activeThreadId ? "true" : undefined}
                  className={cn(
                    "flex w-full items-center gap-3 px-4 py-2.5 text-left active:bg-black/5",
                    t.id === activeThreadId ? "bg-[var(--match-accent-soft)]" : "hover:bg-black/[0.02]",
                  )}
                >
                  <CompanyAvatar src={t.partner_avatar} name={t.partner_name || ""} size={54} />
                  <span className="min-w-0 flex-1 border-b border-[var(--match-border)] py-2">
                    <span className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate text-[15px] font-semibold text-[var(--match-grey-shadow)]">
                        {t.partner_name}
                      </span>
                      <span className={cn("shrink-0 text-xs", unread ? "font-semibold text-[#2e9e5e]" : "text-[var(--match-grey-medium)]")}>
                        {threadTime(t.last_message_at)}
                      </span>
                    </span>
                    <span className="mt-0.5 flex items-center gap-2">
                      <span
                        className={cn(
                          "min-w-0 flex-1 truncate text-[13px]",
                          unread ? "font-semibold text-[var(--match-grey-shadow)]" : "text-[var(--match-grey-medium)]",
                        )}
                      >
                        {t.last_message_preview || "Comece a conversa 👋"}
                      </span>
                      {unread ? (
                        <span className="min-w-[20px] rounded-full bg-[#2e9e5e] px-1.5 text-center text-[11px] font-bold leading-5 text-white">
                          {t.unread_count}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
