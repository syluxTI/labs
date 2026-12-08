import { useMemo, type ReactNode } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, Maximize2, MessageCircle, X } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import { useMatchDmThreads, useUnreadDmTotal } from "@/hooks/match/useMatchDm";
import { useMatchSectionsLock } from "@/hooks/match/useMatchSectionsLock";
import { cn } from "@/lib/utils";
import { ChatScreen } from "@/match-app/screens/ChatScreen";
import { ConversationsScreen } from "@/match-app/screens/ConversationsScreen";
import { CompanyAvatar } from "@/match-app/components/ui";
import { MatchNavProvider, WEB_NAV, type MatchNav } from "@/match-app/lib/nav";
import { DOCK_WINDOW_WIDTH, useChatDock, type DockWindow } from "./ChatDockProvider";

// Chat em mini janelas no Match web (computador), como LinkedIn e Facebook:
// botão flutuante com o número de não lidas → lista de conversas → cada
// conversa numa janela presa ao rodapé, que dá para minimizar, abrir em tela
// cheia ou fechar. Não aparece no celular (lá a conversa abre em tela cheia,
// como no app), na página de Conversas (que já é o chat inteiro), no cadastro
// guiado nem com as seções sociais travadas.

function useDockEnabled(): boolean {
  const isMobile = useIsMobile();
  const { pathname } = useLocation();
  const { locked } = useMatchSectionsLock();
  return (
    !isMobile &&
    !locked &&
    !pathname.startsWith(WEB_NAV.paths.conversas) &&
    !pathname.startsWith(WEB_NAV.paths.boasVindas)
  );
}

/**
 * Mapa de rotas do Match web + "abrir conversa" na mini janela quando o dock
 * está disponível. Fora dele (celular, página de Conversas), abrir conversa
 * navega para ela, como antes.
 */
export function MatchWebNavProvider({ children }: { children: ReactNode }) {
  const dock = useChatDock();
  const enabled = useDockEnabled();
  const openWindow = dock?.openWindow;
  const value = useMemo<MatchNav>(
    () => (enabled && openWindow ? { ...WEB_NAV, openThread: openWindow } : WEB_NAV),
    [enabled, openWindow],
  );
  return <MatchNavProvider value={value}>{children}</MatchNavProvider>;
}

function Badge({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span
      aria-label={`${count} ${count === 1 ? "mensagem não lida" : "mensagens não lidas"}`}
      className={cn(
        "min-w-[20px] rounded-full bg-[#e5304a] px-1.5 text-center text-[11px] font-bold leading-5 text-white",
        className,
      )}
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

function IconBtn({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--match-grey-medium)] hover:bg-black/5 hover:text-[var(--match-grey-shadow)]"
    >
      {children}
    </button>
  );
}

const windowShell =
  "flex flex-col overflow-hidden rounded-t-2xl border border-b-0 border-[var(--match-border)] bg-white shadow-[0_-4px_24px_rgba(16,24,40,0.14)]";

export function MatchChatDock() {
  const dock = useChatDock();
  const enabled = useDockEnabled();
  const navigate = useNavigate();
  const unread = useUnreadDmTotal();
  const threads = useMatchDmThreads();
  const byId = useMemo(() => new Map((threads.data ?? []).map((t) => [t.id, t])), [threads.data]);

  if (!dock || !enabled) return null;

  return (
    <div
      aria-label="Mensagens"
      role="region"
      className="pointer-events-none fixed bottom-0 right-6 z-40 flex flex-row-reverse items-end gap-3"
    >
      {/* Lista (ou o botão flutuante) — fica no canto */}
      {dock.listOpen ? (
        <section
          aria-label="Lista de conversas"
          className={cn(windowShell, "pointer-events-auto h-[min(540px,calc(100dvh-96px))] w-[340px]")}
        >
          <header className="flex h-12 shrink-0 items-center gap-2 border-b border-[var(--match-border)] pl-4 pr-2">
            <MessageCircle className="h-5 w-5 text-[var(--match-navy)]" />
            <h2 className="flex-1 text-[15px] font-semibold text-[var(--match-grey-shadow)]">Mensagens</h2>
            <Badge count={unread} />
            <IconBtn label="Abrir Conversas" onClick={() => navigate(WEB_NAV.paths.conversas)}>
              <Maximize2 className="h-4 w-4" />
            </IconBtn>
            <IconBtn label="Fechar lista" onClick={() => dock.setListOpen(false)}>
              <ChevronDown className="h-5 w-5" />
            </IconBtn>
          </header>
          <div className="min-h-0 flex-1 overflow-y-auto [--match-screen-min:0px]">
            <ConversationsScreen variant="window" onOpenThread={dock.openWindow} />
          </div>
        </section>
      ) : (
        <button
          type="button"
          onClick={() => dock.setListOpen(true)}
          aria-label="Abrir mensagens"
          className="pointer-events-auto relative mb-6 flex h-14 w-14 items-center justify-center rounded-full bg-[var(--match-navy)] text-white shadow-[0_8px_24px_rgba(24,56,112,0.35)] transition-transform hover:scale-105 active:scale-95"
        >
          <MessageCircle className="h-6 w-6" />
          <Badge count={unread} className="absolute -right-1 -top-1 ring-2 ring-white" />
        </button>
      )}

      {/* Conversas abertas — a mais recente mais perto do canto */}
      {dock.windows.map((w) => (
        <ChatWindow
          key={w.threadId}
          window={w}
          partnerName={byId.get(w.threadId)?.partner_name ?? "Conversa"}
          partnerAvatar={byId.get(w.threadId)?.partner_avatar ?? null}
          unread={byId.get(w.threadId)?.unread_count ?? 0}
          onMinimize={() => dock.toggleMinimize(w.threadId)}
          onClose={() => dock.closeWindow(w.threadId)}
        />
      ))}
    </div>
  );
}

function ChatWindow({
  window: w,
  partnerName,
  partnerAvatar,
  unread,
  onMinimize,
  onClose,
}: {
  window: DockWindow;
  partnerName: string;
  partnerAvatar: string | null;
  unread: number;
  onMinimize: () => void;
  onClose: () => void;
}) {
  if (w.minimized) {
    return (
      <section
        aria-label={`Conversa com ${partnerName} (minimizada)`}
        className={cn(windowShell, "pointer-events-auto")}
        style={{ width: DOCK_WINDOW_WIDTH }}
      >
        <div className="flex h-12 items-center gap-2 pl-3 pr-2">
          <button type="button" onClick={onMinimize} className="flex min-w-0 flex-1 items-center gap-2 text-left" aria-label={`Abrir conversa com ${partnerName}`}>
            <CompanyAvatar src={partnerAvatar} name={partnerName} size={30} />
            <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[var(--match-grey-shadow)]">{partnerName}</span>
            <Badge count={unread} />
          </button>
          <IconBtn label="Fechar conversa" onClick={onClose}>
            <X className="h-4 w-4" />
          </IconBtn>
        </div>
      </section>
    );
  }
  return (
    <section
      aria-label={`Conversa com ${partnerName}`}
      className={cn(windowShell, "pointer-events-auto h-[min(460px,calc(100dvh-96px))] [--match-screen-full:100%]")}
      style={{ width: DOCK_WINDOW_WIDTH }}
    >
      <ChatScreen threadId={w.threadId} variant="window" onMinimize={onMinimize} onClose={onClose} />
    </section>
  );
}
