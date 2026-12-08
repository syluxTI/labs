// Entrada do PWA do BRL Match (/m) — servida por m.html, separada do app
// principal: carrega só o código do Match e tem manifesto/service worker próprios.
import "@/lib/sentry";
import { useEffect } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, useNavigate } from "react-router-dom";
import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthProvider } from "@/contexts/AuthContext";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { MatchBrandingApplier } from "@/components/match/layout/MatchBrandingApplier";
import { captureError } from "@/lib/sentry";
import "@/index.css";
// Sora (fonte da marca Match), empacotada — funciona offline.
import "@fontsource/sora/400.css";
import "@fontsource/sora/500.css";
import "@fontsource/sora/600.css";
import "@fontsource/sora/700.css";
import "@fontsource/sora/800.css";
import { MATCH_PWA_BASE } from "./config";
import { MatchApp } from "./App";
import { CelebrationProvider } from "./components/Celebration";
import { captureInstallPrompt, registerMatchServiceWorker } from "./lib/pwa";

captureInstallPrompt();

// Toque numa notificação com o app aberto: o service worker pede para navegar.
let navigateInApp: ((to: string) => void) | null = null;
registerMatchServiceWorker((url) => {
  const target = new URL(url, window.location.origin);
  const inApp = target.pathname.replace(new RegExp(`^${MATCH_PWA_BASE}`), "") || "/";
  if (navigateInApp) navigateInApp(inApp + target.search);
  else window.location.assign(target.href);
});

function NavigateBridge() {
  const navigate = useNavigate();
  useEffect(() => {
    navigateInApp = (to) => navigate(to);
    return () => {
      navigateInApp = null;
    };
  }, [navigate]);
  return null;
}

// Arquivo antigo depois de um deploy (import dinâmico quebrado): recarrega uma vez.
if (!import.meta.env.DEV) {
  const GUARD = "brl:match-pwa-chunk-reload";
  const reloadOnce = () => {
    if (sessionStorage.getItem(GUARD) === "1") return;
    sessionStorage.setItem(GUARD, "1");
    window.location.reload();
  };
  window.addEventListener("vite:preloadError", (e) => {
    e.preventDefault();
    reloadOnce();
  });
  window.addEventListener("load", () => sessionStorage.removeItem(GUARD));
}

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
  queryCache: new QueryCache({
    onError: (error, query) =>
      captureError(error, { source: "match-pwa", operation: "query", extra: { queryKey: query.queryKey } }),
  }),
  mutationCache: new MutationCache({
    onError: (error) => captureError(error, { source: "match-pwa", operation: "mutation" }),
  }),
});

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <BrowserRouter basename={MATCH_PWA_BASE}>
          <NavigateBridge />
          <MatchBrandingApplier />
          <CelebrationProvider>
            <MatchApp />
          </CelebrationProvider>
          <Toaster offset="calc(env(safe-area-inset-top) + 12px)" />
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>,
);
