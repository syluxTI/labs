import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

// Receives Resend delivery events (email.delivered, email.bounced, ...) and
// logs them to public.email_events. Resend signs webhooks with Svix, so we
// verify the signature before trusting the body.
//
// Env:
//   RESEND_WEBHOOK_SECRET  Svix signing secret from the Resend dashboard
//                          (starts with "whsec_"). If unset, signature checks
//                          are skipped — set it before going live.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, svix-id, svix-timestamp, svix-signature",
};

interface ResendEvent {
  type: string;
  created_at?: string;
  data?: {
    email_id?: string;
    from?: string;
    to?: string[] | string;
    subject?: string;
    created_at?: string;
    bounce?: { type?: string; subType?: string; message?: string };
  };
}

// --- Svix signature verification --------------------------------------------

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Verifies a Svix-signed webhook. Returns true when the signature is valid and
// the timestamp is within tolerance. `secret` is the raw "whsec_..." value.
async function verifySvixSignature(
  secret: string,
  headers: Headers,
  body: string,
): Promise<boolean> {
  const id = headers.get("svix-id") ?? headers.get("webhook-id");
  const timestamp =
    headers.get("svix-timestamp") ?? headers.get("webhook-timestamp");
  const signatureHeader =
    headers.get("svix-signature") ?? headers.get("webhook-signature");

  if (!id || !timestamp || !signatureHeader) return false;

  // Reject stale deliveries (replay protection): 5-minute tolerance.
  const now = Math.floor(Date.now() / 1000);
  const ts = Number.parseInt(timestamp, 10);
  if (!Number.isFinite(ts) || Math.abs(now - ts) > 60 * 5) return false;

  const rawSecret = secret.startsWith("whsec_") ? secret.slice(6) : secret;
  const key = await crypto.subtle.importKey(
    "raw",
    base64ToBytes(rawSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const toSign = new TextEncoder().encode(`${id}.${timestamp}.${body}`);
  const sigBuf = await crypto.subtle.sign("HMAC", key, toSign);
  const expected = bytesToBase64(new Uint8Array(sigBuf));

  // Header is a space-separated list of "v1,<base64sig>" entries.
  return signatureHeader.split(" ").some((entry) => {
    const comma = entry.indexOf(",");
    const sig = comma === -1 ? entry : entry.slice(comma + 1);
    return sig.length > 0 && timingSafeEqual(sig, expected);
  });
}

// ----------------------------------------------------------------------------

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const signingSecret = Deno.env.get("RESEND_WEBHOOK_SECRET");

  // Read the raw body BEFORE parsing — signature is computed over the exact bytes.
  const rawBody = await req.text();

  if (signingSecret) {
    const valid = await verifySvixSignature(signingSecret, req.headers, rawBody);
    if (!valid) {
      console.error("Invalid Resend webhook signature");
      return new Response(JSON.stringify({ error: "Invalid signature" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
  } else {
    console.warn(
      "RESEND_WEBHOOK_SECRET not set — accepting webhook without signature verification",
    );
  }

  let event: ResendEvent;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const supabase = createClient(supabaseUrl, supabaseKey);

  const data = event.data ?? {};
  const recipient = data.to == null
    ? null
    : Array.isArray(data.to)
    ? data.to
    : [data.to];

  // Idempotent on svix-id: Resend retries failed deliveries of the same event.
  const svixId = req.headers.get("svix-id") ?? req.headers.get("webhook-id");

  const { error } = await supabase
    .from("email_events")
    .upsert(
      {
        svix_id: svixId,
        event_type: event.type,
        email_id: data.email_id ?? null,
        recipient,
        sender: data.from ?? null,
        subject: data.subject ?? null,
        bounce_type: data.bounce?.type ?? null,
        payload: event,
        occurred_at: event.created_at ?? data.created_at ?? null,
      },
      { onConflict: "svix_id", ignoreDuplicates: true },
    );

  if (error) {
    console.error("Error logging email event:", error);
    // Return 500 so Resend retries — we don't want to silently drop events.
    return new Response(JSON.stringify({ error: "Failed to log event" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  return new Response(
    JSON.stringify({ success: true, event: event.type }),
    {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    },
  );
});
