// Reactive, localStorage-backed "active company" selection.
//
// Lives OUTSIDE React context on purpose: it's read by useUserCompany (which
// runs inside AuthProvider), so a context would create a provider-ordering /
// circular-dependency problem with AuthContext. An external store read via
// useSyncExternalStore sidesteps that and stays reactive across components and
// browser tabs.
//
// Keyed per user id so a shared machine never leaks one account's selection
// into another's. See useActiveCompany() for the consumer-facing API.
import { useSyncExternalStore } from "react";

const KEY_PREFIX = "brl.activeCompanyId.";
const EVENT = "brl:active-company-changed";

function keyFor(userId: string): string {
  return `${KEY_PREFIX}${userId}`;
}

export function getActiveCompanyId(userId: string | undefined | null): string | null {
  if (!userId || typeof window === "undefined") return null;
  return window.localStorage.getItem(keyFor(userId));
}

export function setActiveCompanyId(userId: string, companyId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(keyFor(userId), companyId);
  window.dispatchEvent(new Event(EVENT));
}

export function clearActiveCompanyId(userId: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(keyFor(userId));
  window.dispatchEvent(new Event(EVENT));
}

// ── Confirmação de empresa por sessão (BRL-296) ─────────────────────────────
// O usuário SEMPRE escolhe a empresa numa tela dedicada (/selecionar-empresa)
// antes de entrar em /produtos — mesmo tendo uma única empresa. A confirmação
// vive em sessionStorage (por aba); um novo login limpa a confirmação e a tela
// volta a aparecer. Zero empresas ⇒ o gate em /produtos nem se aplica.
const CONFIRM_KEY_PREFIX = "brl.companyConfirmed.";

export function hasConfirmedCompanyThisSession(
  userId: string | undefined | null,
): boolean {
  if (!userId || typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(CONFIRM_KEY_PREFIX + userId) === "1";
  } catch {
    // sessionStorage indisponível (modo privado estrito): não trancar o
    // usuário num loop de seleção — trata como confirmado.
    return true;
  }
}

export function markCompanyConfirmed(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(CONFIRM_KEY_PREFIX + userId, "1");
  } catch {
    /* ignore */
  }
}

export function clearCompanyConfirmation(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(CONFIRM_KEY_PREFIX + userId);
  } catch {
    /* ignore */
  }
}

function subscribe(callback: () => void): () => void {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback); // cross-tab sync
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

/** Reactive read of the persisted active company id for the given user. */
export function useActiveCompanyId(userId: string | undefined | null): string | null {
  return useSyncExternalStore(
    subscribe,
    () => getActiveCompanyId(userId),
    () => null, // SSR / no-window fallback
  );
}
