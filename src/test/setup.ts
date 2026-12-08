import "@testing-library/jest-dom";

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// IntersectionObserver — required by framer-motion's `whileInView`, Radix
// scroll-area, lazy-loaded images, etc. Missing this polyfill is exactly
// what made the Reveal-stuck-at-opacity-0 bug invisible to tests. The
// mock fires nothing by default; tests that need to simulate visibility
// do so explicitly.
class MockIntersectionObserver {
  readonly root = null;
  readonly rootMargin = "";
  readonly thresholds: ReadonlyArray<number> = [];
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(globalThis as any).IntersectionObserver = MockIntersectionObserver;

class MockResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
(globalThis as any).ResizeObserver = MockResizeObserver;

// JSDOM não implementa PointerEvent. O Radix abre menu/dropdown no
// `pointerdown` e só reage quando `event.button === 0`; sem o construtor, o
// `fireEvent.pointerDown` do testing-library cria um Event genérico, onde
// `button` é undefined — o teste "clica", nada abre, e a falha aparece como
// "o conteúdo do menu não renderiza". Herdando de MouseEvent, `button` e
// `ctrlKey` chegam como o Radix espera.
if (!(globalThis as unknown as { PointerEvent?: unknown }).PointerEvent) {
  class MockPointerEvent extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    readonly isPrimary: boolean;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? "mouse";
      this.isPrimary = init.isPrimary ?? true;
    }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (globalThis as any).PointerEvent = MockPointerEvent;
}

// JSDOM não implementa scrollIntoView. O cmdk (Command/combobox) chama isso ao
// montar, para manter o item selecionado visível, então qualquer teste que
// renderize uma lista de comando quebra com "scrollIntoView is not a function"
// antes de chegar na primeira asserção. No-op é suficiente: o comportamento
// testado é a seleção, não a rolagem.
if (!Element.prototype.scrollIntoView) {
  Element.prototype.scrollIntoView = function scrollIntoView() {};
}

// JSDOM expõe `crypto.getRandomValues` mas NÃO `crypto.subtle`, então qualquer
// código que faça hash (a checagem de senha vazada em src/lib/password.ts, via
// SHA-1 k-anonymity) quebra no teste enquanto funciona no navegador. Cede o
// WebCrypto do Node, que implementa a mesma API.
import { webcrypto } from "node:crypto";

if (!globalThis.crypto?.subtle) {
  Object.defineProperty(globalThis, "crypto", {
    value: webcrypto,
    configurable: true,
    writable: true,
  });
}
