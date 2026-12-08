import { Buffer } from "buffer";
globalThis.Buffer = globalThis.Buffer || Buffer;

// Patch DOM methods to prevent "removeChild" / "insertBefore" crashes
// caused by browser extensions (Google Translate, Grammarly, etc.)
// that modify DOM nodes managed by React's reconciler.
if (typeof Node !== "undefined") {
  const origRemoveChild = Node.prototype.removeChild;
  // @ts-expect-error -- intentional monkey-patch
  Node.prototype.removeChild = function <T extends Node>(child: T): T {
    if (child.parentNode !== this) {
      console.warn("[DOM patch] removeChild: node is not a child — skipped (likely browser extension)");
      return child;
    }
    return origRemoveChild.call(this, child) as T;
  };

  const origInsertBefore = Node.prototype.insertBefore;
  // @ts-expect-error -- intentional monkey-patch
  Node.prototype.insertBefore = function <T extends Node>(newNode: T, refNode: Node | null): T {
    if (refNode && refNode.parentNode !== this) {
      console.warn("[DOM patch] insertBefore: ref node is not a child — skipped (likely browser extension)");
      return newNode;
    }
    return origInsertBefore.call(this, newNode, refNode) as T;
  };
}

import "./lib/sentry";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
// Sora font (Match brand) — self-hosted, sem CDN do Google.
import "@fontsource/sora/400.css";
import "@fontsource/sora/500.css";
import "@fontsource/sora/600.css";
import "@fontsource/sora/700.css";
import "@fontsource/sora/800.css";

// Force reload when a dynamic import fails (stale chunk after deploy).
// sessionStorage guard prevents an infinite reload loop if the new HTML is also broken.
// Disabled in dev: Vite HMR/optimizeDeps churn can throw chunk errors that aren't
// recoverable by reloading, and the window.load handler clearing the guard between
// errors lets the reload loop run forever.
if (typeof window !== "undefined" && !import.meta.env.DEV) {
  const GUARD_KEY = "brllabs:chunk-reload";
  const CHUNK_ERROR_RE =
    /Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i;

  const reloadOnce = () => {
    if (sessionStorage.getItem(GUARD_KEY) === "1") return;
    sessionStorage.setItem(GUARD_KEY, "1");
    window.location.reload();
  };

  window.addEventListener("vite:preloadError", (event) => {
    event.preventDefault();
    reloadOnce();
  });

  window.addEventListener("error", (event) => {
    if (CHUNK_ERROR_RE.test(event.message ?? "")) reloadOnce();
  });

  window.addEventListener("unhandledrejection", (event) => {
    const reason = event.reason as { message?: string } | string | undefined;
    const msg =
      typeof reason === "string" ? reason : reason?.message ?? String(reason ?? "");
    if (CHUNK_ERROR_RE.test(msg)) reloadOnce();
  });

  window.addEventListener("load", () => sessionStorage.removeItem(GUARD_KEY));
}

createRoot(document.getElementById("root")!).render(<App />);
