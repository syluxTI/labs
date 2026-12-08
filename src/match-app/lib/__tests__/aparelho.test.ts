import { describe, expect, it } from "vitest";
import { detectarAparelho, iosPrecisaDoSafari, linkParaChrome } from "../aparelho";

const UA = {
  androidChrome:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.81 Mobile Safari/537.36",
  androidSamsung:
    "Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
  androidEdge:
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 EdgA/131.0.0.0",
  androidFirefox: "Mozilla/5.0 (Android 14; Mobile; rv:133.0) Gecko/133.0 Firefox/133.0",
  androidWebView:
    "Mozilla/5.0 (Linux; Android 13; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36",
  androidInstagram:
    "Mozilla/5.0 (Linux; Android 14; SM-A546E Build/UP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Instagram 359.0.0.40.94 Android",
  iphoneSafari:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
  iphoneChromeNovo:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1",
  iphoneChromeAntigo:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 15_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/109.0.5414.83 Mobile/15E148 Safari/604.1",
  iphoneWebView:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  iphoneFacebook:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/470.0.0.40.97]",
  ipadComoMac:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_4) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
  windowsChrome:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
};

describe("detectarAparelho", () => {
  it.each([
    ["androidChrome", "android", "chrome", null],
    ["androidSamsung", "android", "samsung", null],
    ["androidEdge", "android", "edge", null],
    ["androidFirefox", "android", "firefox", null],
    ["androidWebView", "android", "chrome", "webview"],
    ["androidInstagram", "android", "chrome", "instagram"],
    ["iphoneSafari", "ios", "safari", null],
    ["iphoneChromeNovo", "ios", "chrome", null],
    ["iphoneWebView", "ios", "outro", "webview"],
    ["iphoneFacebook", "ios", "outro", "facebook"],
    ["windowsChrome", "desktop", "chrome", null],
    ["macSafari", "desktop", "safari", null],
  ] as const)("%s → %s / %s / app %s", (nome, so, navegador, appInterno) => {
    const a = detectarAparelho({ userAgent: UA[nome], maxTouchPoints: 0 });
    expect(a.so).toBe(so);
    expect(a.navegador).toBe(navegador);
    expect(a.appInterno).toBe(appInterno);
  });

  it("iPad que se apresenta como Mac é iOS (tela de toque)", () => {
    const a = detectarAparelho({ userAgent: UA.ipadComoMac, platform: "MacIntel", maxTouchPoints: 5 });
    expect(a.so).toBe("ios");
    expect(a.navegador).toBe("safari");
    expect(a.iosVersao).toBe(17.4);
  });

  it("lê a versão do iOS", () => {
    expect(detectarAparelho({ userAgent: UA.iphoneSafari }).iosVersao).toBe(18.1);
    expect(detectarAparelho({ userAgent: UA.androidChrome }).iosVersao).toBeNull();
  });
});

describe("iosPrecisaDoSafari", () => {
  it("Chrome no iOS a partir do 16.4 instala sozinho; antes, só pelo Safari", () => {
    expect(iosPrecisaDoSafari(detectarAparelho({ userAgent: UA.iphoneChromeNovo }))).toBe(false);
    expect(iosPrecisaDoSafari(detectarAparelho({ userAgent: UA.iphoneChromeAntigo }))).toBe(true);
    expect(iosPrecisaDoSafari(detectarAparelho({ userAgent: UA.iphoneSafari }))).toBe(false);
    expect(iosPrecisaDoSafari(detectarAparelho({ userAgent: UA.androidChrome }))).toBe(false);
  });
});

describe("linkParaChrome", () => {
  it("monta o intent do Chrome com o endereço de volta", () => {
    expect(linkParaChrome("https://brllabs.com.br/m/instalar")).toBe(
      "intent://brllabs.com.br/m/instalar#Intent;scheme=https;package=com.android.chrome;" +
        "S.browser_fallback_url=https%3A%2F%2Fbrllabs.com.br%2Fm%2Finstalar;end",
    );
  });
});
