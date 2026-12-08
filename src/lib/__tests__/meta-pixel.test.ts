import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const PIXEL = "1308616826982794";

describe("trackMetaPageView", () => {
  beforeEach(() => {
    vi.resetModules();
    delete window.fbq;
    delete window._fbq;
    document.head.querySelectorAll("script[src*='fbevents']").forEach((s) => s.remove());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("não carrega nada fora de produção", async () => {
    vi.stubEnv("PROD", false);
    const { trackMetaPageView } = await import("../meta-pixel");
    trackMetaPageView(PIXEL);
    expect(window.fbq).toBeUndefined();
    expect(document.querySelector("script[src*='fbevents']")).toBeNull();
  });

  it("injeta o script uma vez, faz init uma vez e um PageView por chamada", async () => {
    vi.stubEnv("PROD", true);
    const { trackMetaPageView } = await import("../meta-pixel");
    trackMetaPageView(PIXEL);
    trackMetaPageView(PIXEL);

    expect(document.querySelectorAll("script[src*='fbevents']")).toHaveLength(1);
    expect(window.fbq.disablePushState).toBe(true);
    expect(window.fbq.queue).toEqual([
      ["init", PIXEL],
      ["trackSingle", PIXEL, "PageView"],
      ["trackSingle", PIXEL, "PageView"],
    ]);
  });
});
