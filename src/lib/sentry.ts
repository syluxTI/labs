import * as Sentry from "@sentry/react";
import { useEffect } from "react";
import {
  useLocation,
  useNavigationType,
  createRoutesFromChildren,
  matchRoutes,
} from "react-router-dom";

const dsn = import.meta.env.VITE_SENTRY_DSN || "https://f925da9511034044a5f198d9fb22348e@o4510943122227200.ingest.de.sentry.io/4510943127076944";

// Skip Sentry entirely in development. Dev environments frequently have
// ad blockers or extensions that block Sentry's ingest endpoint, which can
// trigger CORS-induced feedback loops between httpClientIntegration and
// captureConsoleIntegration and crash the page.
if (dsn && import.meta.env.PROD) {
  Sentry.init({
    dsn,
    environment: import.meta.env.MODE,

    integrations: [
      Sentry.reactRouterV6BrowserTracingIntegration({
        useEffect,
        useLocation,
        useNavigationType,
        createRoutesFromChildren,
        matchRoutes,
      }),
      Sentry.replayIntegration({
        maskAllText: true,
        blockAllMedia: true,
      }),
      Sentry.browserProfilingIntegration(),
    ],

    tracesSampleRate: 0.2,
    tracePropagationTargets: [/^\//, /supabase\.co/],
    profilesSampleRate: 0.1,

    replaysSessionSampleRate: 0.05,
    replaysOnErrorSampleRate: 1.0,

    sendDefaultPii: false,

    // Prevent Sentry from capturing its own failed ingest requests, which
    // can create infinite loops when the endpoint is blocked (ad blockers,
    // corporate firewalls, offline users).
    denyUrls: [/ingest\.(\w+\.)?sentry\.io/],

    // Known-noise unhandled rejections from @supabase/auth-js navigator.locks
    // on Samsung Internet / Safari — the SDK retries transparently.
    ignoreErrors: [
      "AbortError: signal is aborted without reason",
      "AbortError: The operation was aborted.",
      // Stale-chunk errors after a deploy. `lazyWithRetry` (src/lib/lazyWithRetry.ts)
      // catches these and forces a reload, but the error still bubbles through
      // React's lazy machinery before the reload kicks in. We don't need the
      // duplicate Sentry alert.
      "Failed to fetch dynamically imported module",
      "error loading dynamically imported module",
      "'text/html' is not a valid JavaScript MIME type",
      "import() module script failed",
      "Lazy module resolved without a default export",
      /Cannot read properties of undefined \(reading 'default'\)/,
      /undefined is not an object \(evaluating .*_result\.default.*\)/,
      // Transient network error from supabase-js when the user goes offline
      // mid-mutation. The submit mutation already surfaces a retry CTA.
      "Failed to send a request to the Edge Function",
    ],

    beforeSend(event, hint) {
      const error = hint?.originalException;

      // Skip known non-actionable errors
      if (error instanceof Error) {
        const msg = error.message ?? "";
        // Supabase auth refresh failures when user is logged out — match snake_case
        // and human-readable variants ("Refresh Token Not Found", etc.)
        if (/refresh.token.not.found/i.test(msg)) return null;
        // Pure network errors from offline users — drop entirely; we already
        // get aggregate connectivity signal from Sentry transactions.
        if (msg === "Failed to fetch" || msg === "Load failed") return null;
        // CORS/network errors hitting Sentry's own ingest — never report these
        if (msg.includes("ingest.") && msg.includes("sentry.io")) return null;
        // PostgREST "column does not exist" errors (code 42703) usually mean
        // a migration is still pending in the target environment — frontend
        // already falls back gracefully.
        if (
          msg.includes("does not exist") &&
          (msg.includes("column ") || (error as { code?: string }).code === "42703")
        ) {
          return null;
        }
      }

      // Same filter applied to non-Error payloads (PostgREST returns plain
      // objects with { code, message } via react-query's logger).
      const eventMsg = (event as { message?: string }).message;
      if (typeof eventMsg === "string" && /column .* does not exist/.test(eventMsg)) {
        return null;
      }

      return event;
    },

    beforeBreadcrumb(breadcrumb) {
      // Enrich Supabase fetch breadcrumbs
      if (breadcrumb.category === "fetch" && breadcrumb.data?.url) {
        const url = breadcrumb.data.url as string;
        if (url.includes("supabase.co/rest")) {
          breadcrumb.category = "supabase.query";
        } else if (url.includes("supabase.co/auth")) {
          breadcrumb.category = "supabase.auth";
        } else if (url.includes("supabase.co/functions")) {
          breadcrumb.category = "supabase.edge-function";
        } else if (url.includes("supabase.co/storage")) {
          breadcrumb.category = "supabase.storage";
        }
      }
      return breadcrumb;
    },
  });
}

/**
 * Capture an error to Sentry with structured context.
 * Use this instead of console.error for actionable errors.
 */
export function captureError(
  error: unknown,
  context: {
    source: string;
    operation?: string;
    extra?: Record<string, unknown>;
  },
) {
  const { source, operation, extra } = context;

  Sentry.withScope((scope) => {
    scope.setTag("source", source);
    if (operation) scope.setTag("operation", operation);
    if (extra) scope.setExtras(extra);

    if (error instanceof Error) {
      Sentry.captureException(error);
    } else {
      // Plain-object errors (e.g. Supabase `{ message, code, details }`) would
      // stringify to "[object Object]" and lose all context. JSON-encode them
      // so the Sentry title carries the actual fields.
      let serialized: string;
      if (typeof error === "string") {
        serialized = error;
      } else {
        try {
          serialized = JSON.stringify(error);
        } catch {
          serialized = String(error);
        }
      }
      const wrapped = new Error(serialized);
      // Surface a useful name from common error shapes
      const maybe = error as { name?: string; code?: string } | null;
      if (maybe && typeof maybe === "object") {
        if (typeof maybe.name === "string") wrapped.name = maybe.name;
        else if (typeof maybe.code === "string") wrapped.name = maybe.code;
      }
      Sentry.captureException(wrapped);
    }
  });

  // Keep console.error for dev visibility
  console.error(`[${source}${operation ? `:${operation}` : ""}]`, error);
}

/**
 * Add a manual breadcrumb for important user/data actions.
 */
export function addBreadcrumb(
  category: string,
  message: string,
  data?: Record<string, unknown>,
) {
  Sentry.addBreadcrumb({
    category,
    message,
    data,
    level: "info",
  });
}

export { Sentry };
