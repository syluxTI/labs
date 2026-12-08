import { createContext, useContext, useState, useCallback, useEffect } from "react";
import { useLocation, Outlet } from "react-router-dom";
import { useAuthContext } from "@/contexts/AuthContext";
import { ProductTopbar } from "./hub-shell/ProductTopbar";
import { ContextualSidebar } from "./hub-shell/ContextualSidebar";
import { inferActiveProduct, type StaffRole } from "./hub-shell/types";

interface HubShellState {
  inside: boolean;
  sidebarOpen: boolean;
  toggleSidebar: () => void;
}

const HubShellContext = createContext<HubShellState>({
  inside: false,
  sidebarOpen: true,
  toggleSidebar: () => {},
});

/**
 * Inner layouts (AdminLayout, ConsultorLayout, CoreLayout) read this to detect
 * the shell wrapper and skip their own SidebarProvider/sidebar — navigation
 * comes from the HubShell's ContextualSidebar instead. Also exposes the
 * sidebar-collapse toggle so headers can render a hamburger button.
 */
export function useHubShell(): HubShellState {
  return useContext(HubShellContext);
}

function deriveInitials(fullName: string | undefined | null, email: string | undefined | null): string {
  const source = fullName?.trim() || email || "U";
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function HubShell() {
  const location = useLocation();
  const { profile, user, role } = useAuthContext();
  // No mobile (< md) a sidebar vira um overlay e começa fechada — aberta ela
  // esmagaria o conteúdo na largura de um celular.
  const [sidebarOpen, setSidebarOpen] = useState(
    () => typeof window === "undefined" || window.matchMedia("(min-width: 768px)").matches,
  );

  // Mobile: a sidebar é um overlay — fecha sozinha ao navegar por um link dela.
  useEffect(() => {
    if (window.matchMedia("(min-width: 768px)").matches) return;
    setSidebarOpen(false);
  }, [location.pathname, location.hash]);

  // Espelha o tema do Hub no <html> enquanto o shell está montado (mesmo
  // padrão do CoreLayout): portais Radix (Dialog, Select, Dropdown, Sheet)
  // montam no document.body, FORA desta árvore — sem isto abrem na paleta
  // clara do Vanguard. Removido no unmount p/ não vazar pros produtos.
  useEffect(() => {
    const root = document.documentElement;
    const added: string[] = [];
    for (const cls of ["core-theme", "dark"]) {
      if (!root.classList.contains(cls)) {
        root.classList.add(cls);
        added.push(cls);
      }
    }
    return () => {
      for (const cls of added) root.classList.remove(cls);
    };
  }, []);

  const toggleSidebar = useCallback(() => setSidebarOpen((v) => !v), []);

  const staffRole: StaffRole | null =
    role === "admin" || role === "director" || role === "consultant" || role === "cs"
      ? role
      : null;

  const activeProduct = inferActiveProduct(location.pathname);
  const userInitials = deriveInitials(profile?.full_name, user?.email);

  return (
    <HubShellContext.Provider value={{ inside: true, sidebarOpen, toggleSidebar }}>
      {/* h-screen + overflow-hidden no shell garante que topbar e sidebar fiquem
          fixas na viewport — o scroll acontece só dentro do <Outlet/>. */}
      <div className="brl-shell flex h-screen w-full flex-col overflow-hidden">
        <ProductTopbar
          activeProduct={activeProduct}
          role={staffRole}
          userInitials={userInitials}
          onToggleSidebar={toggleSidebar}
        />
        <div className="relative flex flex-1 overflow-hidden">
          {sidebarOpen && (
            <>
              {/* Backdrop mobile — clique fecha o overlay. Não cobre a topbar. */}
              <div
                className="absolute inset-0 z-30 bg-black/60 md:hidden"
                onClick={toggleSidebar}
                aria-hidden="true"
              />
              {/* < md: overlay ancorado à esquerda; md+: coluna estática original. */}
              <div className="absolute inset-y-0 left-0 z-40 md:static md:z-auto">
                <ContextualSidebar activeProduct={activeProduct} role={staffRole} />
              </div>
            </>
          )}
          <div className="flex min-w-0 flex-1 flex-col overflow-y-auto">
            <Outlet />
          </div>
        </div>
      </div>
    </HubShellContext.Provider>
  );
}
