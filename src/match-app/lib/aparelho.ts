/**
 * Qual aparelho e navegador abriu o app — decide as instruções de instalação.
 *
 * Só pelo user agent (e pelo toque, para o iPad que se diz Mac). Não é
 * segurança, é para mostrar o passo a passo certo; na dúvida, cai no genérico.
 */

export type Sistema = "android" | "ios" | "desktop";

export type Navegador = "chrome" | "samsung" | "edge" | "firefox" | "opera" | "safari" | "outro";

/** Navegador embutido em outro app (link aberto no Instagram, leitor de QR…), que não instala. */
export type AppInterno = "instagram" | "facebook" | "linkedin" | "tiktok" | "whatsapp" | "webview";

export interface Aparelho {
  so: Sistema;
  navegador: Navegador;
  appInterno: AppInterno | null;
  /** Versão do iOS (ex.: 17.4); null fora do iOS ou quando não dá para saber. */
  iosVersao: number | null;
}

export interface Ambiente {
  userAgent: string;
  platform?: string;
  maxTouchPoints?: number;
}

function detectarSistema(ua: string, platform: string, toques: number): Sistema {
  if (/iphone|ipad|ipod/i.test(ua)) return "ios";
  // iPadOS pede a versão de computador: diz que é Mac, mas tem tela de toque.
  if (/macintosh|macintel/i.test(ua + platform) && toques > 1) return "ios";
  if (/android/i.test(ua)) return "android";
  return "desktop";
}

function detectarAppInterno(ua: string, so: Sistema): AppInterno | null {
  if (/instagram/i.test(ua)) return "instagram";
  if (/FBAN|FBAV|FB_IAB|FBIOS/.test(ua)) return "facebook";
  if (/LinkedInApp/i.test(ua)) return "linkedin";
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return "tiktok";
  if (/WhatsApp/i.test(ua)) return "whatsapp";
  // WebView do Android (leitores de QR, apps de banco…): marca "; wv)".
  if (so === "android" && /;\s?wv\)/.test(ua)) return "webview";
  // WebView do iOS: sem o "Safari/" que o Safari e os outros navegadores mandam.
  if (so === "ios" && !/Safari\//.test(ua)) return "webview";
  return null;
}

function detectarNavegador(ua: string, so: Sistema): Navegador {
  if (/SamsungBrowser/i.test(ua)) return "samsung";
  if (/EdgA|EdgiOS|Edg\//.test(ua)) return "edge";
  if (/OPR\/|OPiOS|Opera/.test(ua)) return "opera";
  if (/Firefox|FxiOS/.test(ua)) return "firefox";
  if (/CriOS/.test(ua)) return "chrome";
  if (so === "ios") return /Safari\//.test(ua) ? "safari" : "outro";
  if (/Chrome\//.test(ua)) return "chrome";
  if (/Safari\//.test(ua)) return "safari";
  return "outro";
}

function detectarVersaoIos(ua: string): number | null {
  const m = /OS (\d+)[_.](\d+)/.exec(ua) ?? /Version\/(\d+)\.(\d+)/.exec(ua);
  return m ? Number(`${m[1]}.${m[2]}`) : null;
}

export function detectarAparelho(amb: Ambiente): Aparelho {
  const ua = amb.userAgent ?? "";
  const so = detectarSistema(ua, amb.platform ?? "", amb.maxTouchPoints ?? 0);
  return {
    so,
    navegador: detectarNavegador(ua, so),
    appInterno: detectarAppInterno(ua, so),
    iosVersao: so === "ios" ? detectarVersaoIos(ua) : null,
  };
}

/** O aparelho deste navegador. */
export function aparelhoAtual(): Aparelho {
  if (typeof navigator === "undefined") return { so: "desktop", navegador: "outro", appInterno: null, iosVersao: null };
  return detectarAparelho({
    userAgent: navigator.userAgent,
    platform: navigator.platform,
    maxTouchPoints: navigator.maxTouchPoints,
  });
}

/**
 * No iPhone, só o Safari instalava até o iOS 16.4; dali em diante Chrome, Edge
 * e Firefox também oferecem "Adicionar à Tela de Início" no Compartilhar.
 */
export function iosPrecisaDoSafari(a: Aparelho): boolean {
  return a.so === "ios" && a.navegador !== "safari" && (a.iosVersao === null || a.iosVersao < 16.4);
}

/**
 * Link que abre a página no Chrome a partir de um navegador embutido do
 * Android (intent). Sem Chrome no aparelho, o Android abre o endereço normal.
 */
export function linkParaChrome(urlCompleta: string): string {
  const u = new URL(urlCompleta);
  const semProtocolo = `${u.host}${u.pathname}${u.search}`;
  return (
    `intent://${semProtocolo}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;` +
    `S.browser_fallback_url=${encodeURIComponent(u.toString())};end`
  );
}
