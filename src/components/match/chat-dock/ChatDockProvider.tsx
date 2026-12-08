import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

/**
 * Estado das mini janelas de chat do Match web (computador), como as do
 * LinkedIn e do Facebook: a lista de conversas e até três conversas abertas
 * lado a lado no rodapé, que continuam abertas ao trocar de página (e ao
 * recarregar — fica guardado neste navegador).
 */

export interface DockWindow {
  threadId: string;
  minimized: boolean;
}

interface DockState {
  listOpen: boolean;
  /** A mais recente primeiro (fica mais perto do botão). */
  windows: DockWindow[];
}

interface ChatDockApi extends DockState {
  setListOpen: (open: boolean) => void;
  openWindow: (threadId: string) => void;
  closeWindow: (threadId: string) => void;
  toggleMinimize: (threadId: string) => void;
}

const STORAGE_KEY = "brl.matchWeb.chatDock";
export const DOCK_WINDOW_WIDTH = 328;
const DOCK_GAP = 12;
/** Menu lateral + lista aberta + margens: o que sobra é das janelas. */
const RESERVED_WIDTH = 248 + 340 + 48;

/** Quantas conversas cabem lado a lado nesta largura (1 a 3). */
export function dockCapacity(viewportWidth: number): number {
  return Math.max(1, Math.min(3, Math.floor((viewportWidth - RESERVED_WIDTH) / (DOCK_WINDOW_WIDTH + DOCK_GAP))));
}

/** Abre (ou traz para a frente e expande) uma conversa, respeitando quantas cabem. Pura. */
export function withOpenedWindow(windows: DockWindow[], threadId: string, capacity: number): DockWindow[] {
  const rest = windows.filter((w) => w.threadId !== threadId);
  return [{ threadId, minimized: false }, ...rest].slice(0, capacity);
}

function load(): DockState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { listOpen: false, windows: [] };
    const parsed = JSON.parse(raw) as Partial<DockState>;
    const windows = Array.isArray(parsed.windows)
      ? parsed.windows.filter((w): w is DockWindow => typeof w?.threadId === "string").map((w) => ({ threadId: w.threadId, minimized: !!w.minimized }))
      : [];
    return { listOpen: false, windows: windows.slice(0, 3) };
  } catch {
    return { listOpen: false, windows: [] };
  }
}

const ChatDockContext = createContext<ChatDockApi | null>(null);

export function ChatDockProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DockState>(load);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ windows: state.windows }));
    } catch {
      // modo privado / armazenamento bloqueado: as janelas só não sobrevivem ao recarregar
    }
  }, [state.windows]);

  const setListOpen = useCallback((open: boolean) => setState((s) => ({ ...s, listOpen: open })), []);
  const openWindow = useCallback(
    (threadId: string) =>
      setState((s) => ({ ...s, windows: withOpenedWindow(s.windows, threadId, dockCapacity(window.innerWidth)) })),
    [],
  );
  const closeWindow = useCallback(
    (threadId: string) => setState((s) => ({ ...s, windows: s.windows.filter((w) => w.threadId !== threadId) })),
    [],
  );
  const toggleMinimize = useCallback(
    (threadId: string) =>
      setState((s) => ({
        ...s,
        windows: s.windows.map((w) => (w.threadId === threadId ? { ...w, minimized: !w.minimized } : w)),
      })),
    [],
  );

  const api = useMemo<ChatDockApi>(
    () => ({ ...state, setListOpen, openWindow, closeWindow, toggleMinimize }),
    [state, setListOpen, openWindow, closeWindow, toggleMinimize],
  );
  return <ChatDockContext.Provider value={api}>{children}</ChatDockContext.Provider>;
}

export function useChatDock(): ChatDockApi | null {
  return useContext(ChatDockContext);
}
