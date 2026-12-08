import * as Sentry from "https://deno.land/x/sentry/index.mjs";

const dsn = Deno.env.get("SENTRY_DSN");

if (dsn) {
  Sentry.init({
    dsn,
    environment: Deno.env.get("ENVIRONMENT") ?? "production",
    tracesSampleRate: 0.2,
    beforeSend(event: any) {
      // Strip PII from edge function errors
      delete event.request?.cookies;
      if (event.request?.headers) {
        delete event.request.headers["authorization"];
      }
      return event;
    },
  });
}

export function captureError(
  error: unknown,
  context: { fn: string; operation?: string; extra?: Record<string, unknown> },
) {
  const { fn, operation, extra } = context;
  Sentry.withScope((scope: any) => {
    scope.setTag("edge_function", fn);
    if (operation) scope.setTag("operation", operation);
    if (extra) scope.setExtras(extra);
    Sentry.captureException(error instanceof Error ? error : new Error(String(error)));
  });
}

export async function flush(timeout = 2000) {
  if (dsn) await Sentry.flush(timeout);
}

export { Sentry };
