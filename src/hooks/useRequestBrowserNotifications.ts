/**
 * BRL-348 — pede a permissão nativa de notificação ao ENTRAR no CORE (staff).
 *
 * O usuário quer o prompt nativo do navegador (igual pede pra microfone) ao
 * entrar no site. Tenta pedir no mount (Chrome mostra na hora); se o resultado
 * continuar "default" — Firefox/Safari só mostram o prompt após um gesto —,
 * arma um `pointerdown` once que repete o pedido no 1º clique dentro do CORE.
 */
import { useEffect } from "react";
import {
  notificationsSupported,
  requestNotificationPermission,
} from "@/lib/browser-notifications";

export function useRequestBrowserNotifications(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !notificationsSupported()) return;
    if (Notification.permission !== "default") return;

    let active = true;
    const onGesture = () => {
      if (Notification.permission === "default") void requestNotificationPermission();
    };

    // Tenta no mount; se ainda "default" (navegador exige gesto), tenta no 1º clique.
    void requestNotificationPermission().then((res) => {
      if (active && res === "default") {
        window.addEventListener("pointerdown", onGesture, { once: true });
      }
    });

    return () => {
      active = false;
      window.removeEventListener("pointerdown", onGesture);
    };
  }, [enabled]);
}
