import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Instalação pelo diálogo do navegador (Android/Chrome). O Chrome só abre o
// diálogo logo depois de um toque; sem toque ele recusa sem gastar o evento.

type Pwa = typeof import("../pwa");

function eventoDeInstalacao(opts: { recusarSemToque?: boolean; escolha?: "accepted" | "dismissed" } = {}) {
  const e = new Event("beforeinstallprompt") as Event & {
    prompt: ReturnType<typeof vi.fn>;
    userChoice: Promise<{ outcome: string }>;
  };
  e.prompt = vi.fn(async () => {
    if (opts.recusarSemToque) {
      throw new DOMException("The prompt() method must be called with a user gesture", "NotAllowedError");
    }
  });
  e.userChoice = Promise.resolve({ outcome: opts.escolha ?? "accepted" });
  return e;
}

function definirToque(ativo: boolean | undefined) {
  Object.defineProperty(navigator, "userActivation", {
    configurable: true,
    value: ativo === undefined ? undefined : { isActive: ativo },
  });
}

let pwa: Pwa;

beforeEach(async () => {
  vi.resetModules();
  pwa = await import("../pwa");
  pwa.captureInstallPrompt();
});

afterEach(() => {
  definirToque(undefined);
  delete (navigator as Navigator & { getInstalledRelatedApps?: unknown }).getInstalledRelatedApps;
});

describe("promptInstall", () => {
  it("sem evento do navegador, não faz nada", async () => {
    expect(await pwa.promptInstall()).toBe(false);
  });

  it("recusa por falta de toque não gasta o evento: o botão ainda funciona depois", async () => {
    const e = eventoDeInstalacao({ recusarSemToque: true });
    window.dispatchEvent(e);
    await expect(pwa.promptInstall()).rejects.toThrow(/user gesture/);

    // Agora com toque: o mesmo evento abre o diálogo.
    e.prompt.mockImplementation(async () => {});
    expect(await pwa.promptInstall()).toBe(true);
    expect(e.prompt).toHaveBeenCalledTimes(2);
  });

  it("depois do diálogo o evento sai (vale uma vez)", async () => {
    const e = eventoDeInstalacao({ escolha: "dismissed" });
    window.dispatchEvent(e);
    expect(await pwa.promptInstall()).toBe(false);
    expect(await pwa.promptInstall()).toBe(false);
    expect(e.prompt).toHaveBeenCalledTimes(1);
  });
});

describe("tentarInstalarSozinho", () => {
  it("com toque recente (o Entrar do login), abre o diálogo sem outro toque", async () => {
    const e = eventoDeInstalacao();
    window.dispatchEvent(e);
    definirToque(true);
    expect(await pwa.tentarInstalarSozinho()).toBe(true);
    expect(e.prompt).toHaveBeenCalledTimes(1);
  });

  it("sem toque recente, nem tenta (e o evento fica para o botão)", async () => {
    const e = eventoDeInstalacao();
    window.dispatchEvent(e);
    definirToque(false);
    expect(await pwa.tentarInstalarSozinho()).toBe(false);
    expect(e.prompt).not.toHaveBeenCalled();
    expect(await pwa.promptInstall()).toBe(true);
  });

  it("navegador sem a API de toque: não tenta", async () => {
    window.dispatchEvent(eventoDeInstalacao());
    definirToque(undefined);
    expect(await pwa.tentarInstalarSozinho()).toBe(false);
  });
});

describe("appInstaladoNoAparelho", () => {
  it("sem a API (iPhone, Firefox…), responde não", async () => {
    expect(await pwa.appInstaladoNoAparelho()).toBe(false);
  });

  it("com o app listado pelo Chrome, responde sim", async () => {
    Object.defineProperty(navigator, "getInstalledRelatedApps", {
      configurable: true,
      value: async () => [{ platform: "webapp", url: "https://brllabs.com.br/m/manifest.webmanifest" }],
    });
    expect(await pwa.appInstaladoNoAparelho()).toBe(true);
  });
});
