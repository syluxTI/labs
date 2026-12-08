import { lazy, type ComponentType } from "react";

const RELOAD_FLAG = "lazy-chunk-reload";

// Heuristics for "the bundle the browser has is older than what's deployed":
// dynamic-import network failure, or the manifest entry resolved to undefined
// (which surfaces later as `Cannot read properties of undefined (reading 'default')`).
function isChunkLoadError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  const msg = err.message ?? "";
  return (
    /Failed to fetch dynamically imported module/i.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /'text\/html' is not a valid JavaScript MIME type/i.test(msg) ||
    /import\(\) module script failed/i.test(msg)
  );
}

/**
 * Wrap React.lazy() so a stale-chunk failure (typically caused by a deploy
 * invalidating bundle hashes while a tab is still open) triggers exactly one
 * full reload. The session flag prevents an infinite reload loop if the failure
 * is genuinely a code bug rather than a stale chunk.
 */
export function lazyWithRetry<T extends ComponentType<unknown>>(
  factory: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    const triggerReload = (): Promise<{ default: T }> => {
      sessionStorage.setItem(RELOAD_FLAG, "1");
      window.location.reload();
      // Never-resolving promise keeps the Suspense fallback visible until the
      // reload kicks in.
      return new Promise<{ default: T }>(() => {});
    };

    try {
      const mod = await factory();
      // Stale-manifest case the original implementation missed: the factory
      // resolves to a module with no `default` export. React surfaces this
      // later as `Cannot read properties of undefined (reading 'default')`
      // thrown deep inside the lazy machinery, *outside* this try/catch —
      // so we must validate the shape here and force a reload before React
      // ever touches it.
      if (!mod || (mod as { default?: unknown }).default === undefined) {
        if (!sessionStorage.getItem(RELOAD_FLAG)) return triggerReload();
        throw new Error(
          "Lazy module resolved without a default export — likely stale bundle after deploy",
        );
      }
      sessionStorage.removeItem(RELOAD_FLAG);
      return mod;
    } catch (err) {
      if (isChunkLoadError(err) && !sessionStorage.getItem(RELOAD_FLAG)) {
        return triggerReload();
      }
      throw err;
    }
  });
}
