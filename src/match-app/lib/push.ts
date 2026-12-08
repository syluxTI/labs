import { matchClient } from "@/integrations/supabase/match-client";
import { VAPID_PUBLIC_KEY } from "../config";
import { isIOS, isStandalone } from "./pwa";

// Push no navegador: inscrição do aparelho e registro no banco
// (match.save_push_subscription / match.delete_push_subscription).

export type PushSupport =
  | "supported"
  /** iPhone fora do app instalado: o iOS só permite push em app instalado. */
  | "ios-needs-install"
  | "unsupported";

export function getPushSupport(): PushSupport {
  if (typeof window === "undefined") return "unsupported";
  const hasApis =
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (isIOS() && !isStandalone()) return "ios-needs-install";
  return hasApis ? "supported" : "unsupported";
}

export function urlBase64ToUint8Array(base64: string): Uint8Array {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      },
    );
  });
}

/** Registro do service worker já ATIVO (a inscrição de push exige isso). */
async function registration(): Promise<ServiceWorkerRegistration> {
  const reg =
    (await navigator.serviceWorker.getRegistration("/m/")) ??
    (await navigator.serviceWorker.register("/m/sw.js", { scope: "/m/" }));
  if (reg.active) return reg;
  return withTimeout(
    navigator.serviceWorker.ready,
    15_000,
    "O app ainda está terminando de carregar. Tente de novo em instantes.",
  );
}

async function saveSubscription(sub: PushSubscription): Promise<void> {
  const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  const { error } = await (matchClient as any).rpc("save_push_subscription", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys?.p256dh,
    p_auth: json.keys?.auth,
    p_user_agent: navigator.userAgent,
  });
  if (error) throw error;
}

/** Pede permissão (se preciso), inscreve o aparelho e registra no banco. */
export async function enablePush(): Promise<"enabled" | "denied"> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  const reg = await registration();
  const existing = await reg.pushManager.getSubscription();
  const sub =
    existing ??
    (await withTimeout(
      reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      }),
      30_000,
      "Não foi possível falar com o serviço de notificações. Verifique a internet e tente de novo.",
    ));
  await saveSubscription(sub);
  return "enabled";
}

/** Remove a inscrição deste aparelho (no navegador e no banco). */
export async function disablePush(): Promise<void> {
  const reg = await navigator.serviceWorker.getRegistration("/m/");
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  await (matchClient as any).rpc("delete_push_subscription", { p_endpoint: sub.endpoint });
  await sub.unsubscribe();
}

/** Este aparelho tem inscrição ativa? */
export async function hasPushSubscription(): Promise<boolean> {
  if (getPushSupport() !== "supported") return false;
  const reg = await navigator.serviceWorker.getRegistration("/m/");
  return !!(await reg?.pushManager.getSubscription());
}

/**
 * Na abertura do app: se a permissão já foi dada, garante que a inscrição
 * atual está registrada para o usuário logado (troca de usuário no aparelho,
 * rotação de chave pelo navegador).
 */
export async function syncPushSubscription(): Promise<void> {
  if (getPushSupport() !== "supported" || Notification.permission !== "granted") return;
  try {
    const reg = await registration();
    const sub = await reg.pushManager.getSubscription();
    if (sub) await saveSubscription(sub);
  } catch (err) {
    console.warn("[match-pwa] sincronizar push falhou", err);
  }
}
