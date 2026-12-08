// CORS headers used by every browser-facing edge function in this project.
//
// Important: `Access-Control-Allow-Headers: *` does NOT cover `Authorization`
// per the CORS spec — that one always has to be explicitly listed. So we
// pair a broad-but-explicit list with the wildcard. The list below covers
// everything the Supabase JS SDK and Sentry browser SDK send today plus a
// few headers we've seen drift in over the past 12 months. New tracing
// headers from future SDK versions will still be allowed via the `*`.
//
// Every function still performs its own JWT verification via
// `anonClient.auth.getUser(token)`, so the broad CORS allowance has no
// security impact — the wall is the bearer-token check, not the preflight.

export const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": [
    "Authorization",
    "authorization",
    "x-client-info",
    "apikey",
    "content-type",
    "Content-Type",
    "baggage",
    "sentry-trace",
    "traceparent",
    "tracestate",
    "x-region",
    "x-supabase-client-platform",
    "x-supabase-client-platform-version",
    "x-supabase-client-runtime",
    "x-supabase-client-runtime-version",
    "x-supabase-api-version",
    "*",
  ].join(", "),
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
