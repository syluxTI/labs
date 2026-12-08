/**
 * BRL-348 — notificação NATIVA do navegador (Web Notifications API) para
 * mensagens de clientes no CORE.
 *
 * Complementa o toast + som do site (que continuam): quando o consultor/CS
 * está com o CORE aberto numa aba mas SEM foco (outra aba/app/minimizado),
 * dispara o pop-up nativo do SO. O controle liga/desliga é a própria permissão
 * do navegador (igual microfone) — não há preferência persistida no app.
 *
 * Sem service worker / push: só funciona com a página viva numa aba.
 * Tudo best-effort (try/catch) — navegadores sem suporte apenas não notificam.
 */

const NOTIFICATION_ICON = "/android-chrome-192x192.png";

export function notificationsSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function notificationPermission(): NotificationPermission | "unsupported" {
  if (!notificationsSupported()) return "unsupported";
  return Notification.permission;
}

/**
 * Pede a permissão nativa se ainda estiver "default". Retorna o resultado
 * (ou o estado atual se já respondido / não suportado). Best-effort.
 */
export async function requestNotificationPermission(): Promise<
  NotificationPermission | "unsupported"
> {
  if (!notificationsSupported()) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

interface ChatNotificationParams {
  title: string;
  body?: string;
  /** Agrupa notificações da mesma conversa (substitui em vez de empilhar). */
  tag?: string;
  onClick?: () => void;
}

/**
 * Dispara a notificação nativa SÓ quando faz sentido: permissão concedida e a
 * janela do app está fora de foco (senão o toast do site já basta e evitamos
 * duplicar). Clicar foca a aba e executa onClick.
 */
export function showChatNotification({
  title,
  body,
  tag,
  onClick,
}: ChatNotificationParams): void {
  try {
    if (!notificationsSupported() || Notification.permission !== "granted") return;
    // Só notifica nativamente quando o usuário NÃO está olhando o app.
    if (typeof document !== "undefined" && document.hasFocus()) return;

    const notification = new Notification(title, {
      body,
      tag,
      icon: NOTIFICATION_ICON,
    });
    notification.onclick = () => {
      try {
        window.focus();
        onClick?.();
      } finally {
        notification.close();
      }
    };
  } catch {
    // navegador sem suporte / bloqueado — ignora
  }
}
