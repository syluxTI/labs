/**
 * Meta (Facebook) Pixel carregado sob demanda — só nas páginas públicas de
 * captação que chamam `trackMetaPageView`, não no app inteiro.
 *
 * Equivale ao snippet oficial do Meta, com dois ajustes para SPA:
 * - `init` roda uma vez por pixel (o snippet colado num componente repetiria
 *   a cada montagem e o fbq avisa "Duplicate Pixel ID");
 * - `disablePushState` impede o fbq de disparar PageView sozinho nas
 *   navegações client-side, o que vazaria o rastreio para as demais rotas.
 *
 * O `<noscript>` do snippet não se aplica: sem JS a SPA nem renderiza.
 */

export const MAPA_ACELERACAO_PIXEL_ID = "1308616826982794";

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
  disablePushState?: boolean;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

const initialized = new Set<string>();

function ensureFbq(): Fbq {
  if (window.fbq) return window.fbq;

  const fbq = function (...args: unknown[]) {
    if (fbq.callMethod) fbq.callMethod(...args);
    else fbq.queue.push(args);
  } as Fbq;
  fbq.push = fbq;
  fbq.loaded = true;
  fbq.version = "2.0";
  fbq.queue = [];
  fbq.disablePushState = true;
  window.fbq = fbq;
  if (!window._fbq) window._fbq = fbq;

  const script = document.createElement("script");
  script.async = true;
  script.src = "https://connect.facebook.net/en_US/fbevents.js";
  document.head.appendChild(script);

  return fbq;
}

/** Inicializa o pixel (uma vez) e registra um PageView. No-op fora de produção. */
export function trackMetaPageView(pixelId: string) {
  if (!import.meta.env.PROD || typeof window === "undefined") return;

  const fbq = ensureFbq();
  if (!initialized.has(pixelId)) {
    fbq("init", pixelId);
    initialized.add(pixelId);
  }
  fbq("trackSingle", pixelId, "PageView");
}
