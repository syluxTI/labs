import { useSyncExternalStore } from "react";

// Integração com o navegador: service worker, instalação e badge do ícone.

// ── Ambiente ────────────────────────────────────────────────────────────────

/** O app está aberto como app instalado (tela cheia), não numa aba. */
export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** iPhone/iPad (inclui iPadOS que se identifica como Mac com toque). */
export function isIOS(): boolean {
  if (typeof navigator === "undefined") return false;
  return (
    /iphone|ipad|ipod/i.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

// ── Service worker ──────────────────────────────────────────────────────────

/**
 * Registra o /m/sw.js (escopo /m/). `onNavigate` recebe os pedidos do service
 * worker para abrir uma tela (toque numa notificação com o app já aberto).
 */
export function registerMatchServiceWorker(onNavigate: (url: string) => void): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.addEventListener("message", (event) => {
    const data = event.data as { type?: string; url?: string } | null;
    if (data?.type === "match:navigate" && data.url) onNavigate(data.url);
  });
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/m/sw.js", { scope: "/m/" }).catch((err) => {
      console.warn("[match-pwa] service worker não registrado", err);
    });
  });
}

// ── Instalação ("Adicionar à tela inicial") ─────────────────────────────────

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Chamar o quanto antes (main.tsx): o evento chega uma vez, no carregamento. */
export function captureInstallPrompt(): void {
  if (typeof window === "undefined") return;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    installed = true;
    deferredPrompt = null;
    emit();
  });
}

export interface InstallState {
  /** Já está rodando instalado (ou acabou de instalar). */
  installed: boolean;
  /** Navegador oferece o botão nativo de instalar (Android/Chrome/Edge). */
  canPrompt: boolean;
  /** iPhone/iPad no Safari: instalação manual pelo menu Compartilhar. */
  needsIosInstructions: boolean;
}

function snapshot(): InstallState {
  const standalone = installed || isStandalone();
  return {
    installed: standalone,
    canPrompt: !standalone && deferredPrompt !== null,
    needsIosInstructions: !standalone && isIOS(),
  };
}

let cached = snapshot();
function getSnapshot(): InstallState {
  const next = snapshot();
  if (
    next.installed !== cached.installed ||
    next.canPrompt !== cached.canPrompt ||
    next.needsIosInstructions !== cached.needsIosInstructions
  ) {
    cached = next;
  }
  return cached;
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    getSnapshot,
    getSnapshot,
  );
}

let promptAberto = false;

/**
 * Abre o diálogo nativo de instalação. Devolve true se o usuário aceitou.
 *
 * O Chrome só abre o diálogo logo depois de um toque da pessoa; sem isso ele
 * recusa (NotAllowedError) sem gastar o evento — por isso o evento só é
 * descartado depois que o diálogo abriu, e o botão continua funcionando.
 */
export async function promptInstall(): Promise<boolean> {
  if (!deferredPrompt || promptAberto) return false;
  const prompt = deferredPrompt;
  promptAberto = true;
  try {
    await prompt.prompt();
  } catch (err) {
    promptAberto = false;
    throw err;
  }
  // O evento vale uma vez só: depois do diálogo, sai.
  deferredPrompt = null;
  emit();
  try {
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") installed = true;
    return outcome === "accepted";
  } finally {
    promptAberto = false;
    emit();
  }
}

/** A pessoa tocou na tela há pouco (o navegador ainda aceita abrir o diálogo). */
export function temToqueRecente(): boolean {
  if (typeof navigator === "undefined") return false;
  const ativacao = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation;
  return ativacao?.isActive === true;
}

/**
 * Abre o diálogo de instalação sem pedir outro toque, aproveitando um toque
 * recente — o "Entrar" do login, quando a pessoa veio pelo QR code. Sem toque
 * recente, não tenta (o navegador recusaria) e o botão segue disponível.
 */
export async function tentarInstalarSozinho(): Promise<boolean> {
  if (!deferredPrompt || !temToqueRecente()) return false;
  try {
    return await promptInstall();
  } catch {
    return false;
  }
}

/**
 * O app já está instalado neste aparelho (consultado de uma aba do navegador).
 * Só o Chrome do Android responde, e só para o próprio app — o manifesto
 * declara a si mesmo em `related_applications`. Nos outros, sempre false.
 */
export async function appInstaladoNoAparelho(): Promise<boolean> {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<Array<{ platform: string }>>;
  };
  if (!nav.getInstalledRelatedApps) return false;
  try {
    return (await nav.getInstalledRelatedApps()).some((app) => app.platform === "webapp");
  } catch {
    return false;
  }
}

// ── Badge no ícone do app ───────────────────────────────────────────────────

export function setAppBadge(count: number): void {
  const nav = navigator as Navigator & {
    setAppBadge?: (n?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  if (!nav.setAppBadge) return;
  (count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge?.())?.catch(() => {});
}
