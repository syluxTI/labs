import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function json(body: Record<string, unknown>, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

// ─── Haversine distance (meters) ──────────────────────────────────
function haversineMeters(
  lat1: number, lng1: number,
  lat2: number, lng2: number,
): number {
  const R = 6_371_000; // Earth radius in meters
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ─── TOTP-like access code generation ─────────────────────────────
// Produces a 6-digit numeric code from a secret + time window.
// Both this function and the admin display page derive the same code.
async function generateTOTP(secret: string, windowIndex: number): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const data = enc.encode(String(windowIndex));
  const sig = await crypto.subtle.sign("HMAC", key, data);
  const arr = new Uint8Array(sig);
  // Take first 4 bytes as a 32-bit unsigned int, mod 1_000_000 → 6-digit code
  const num = ((arr[0] << 24) | (arr[1] << 16) | (arr[2] << 8) | arr[3]) >>> 0;
  return String(num % 1_000_000).padStart(6, "0");
}

const CODE_WINDOW_SECONDS = 300; // 5 minutes

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    // ── Auth ────────────────────────────────────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Missing authorization" }, 401);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      db: { schema: "maestro" },
    });

    // Verify JWT to get user
    const token = authHeader.replace("Bearer ", "");
    const { data: { user }, error: authError } = await createClient(
      SUPABASE_URL,
      Deno.env.get("SUPABASE_ANON_KEY")!,
    ).auth.getUser(token);

    if (authError || !user) return json({ error: "Unauthorized" }, 401);

    // ── Parse body ──────────────────────────────────────────────
    const body = await req.json();
    const { method, day_number } = body;

    if (!method || !day_number || day_number < 1 || day_number > 3) {
      return json({ error: "Invalid request: need method and day_number (1-3)" }, 400);
    }

    // ── Load event config ───────────────────────────────────────
    const { data: config, error: configError } = await supabase
      .from("event_config")
      .select("*")
      .limit(1)
      .single();

    if (configError || !config) {
      return json({ error: "No event configured" }, 404);
    }

    // ── Validate by method ──────────────────────────────────────
    let metadata: Record<string, unknown> = {};

    if (method === "geolocation") {
      const { latitude, longitude } = body;
      if (typeof latitude !== "number" || typeof longitude !== "number") {
        return json({ error: "Missing latitude/longitude" }, 400);
      }

      const distance = haversineMeters(
        latitude, longitude,
        config.latitude, config.longitude,
      );

      if (distance > config.radius_meters) {
        return json({
          error: "Too far from venue",
          distance_meters: Math.round(distance),
          max_meters: config.radius_meters,
        }, 403);
      }

      metadata = { latitude, longitude, distance_meters: Math.round(distance) };

    } else if (method === "access_code") {
      const { code } = body;
      if (!code || typeof code !== "string") {
        return json({ error: "Missing access code" }, 400);
      }

      const now = Math.floor(Date.now() / 1000);
      const currentWindow = Math.floor(now / CODE_WINDOW_SECONDS);

      // Accept current window and previous window (grace period)
      const validCodes = await Promise.all([
        generateTOTP(config.code_secret, currentWindow),
        generateTOTP(config.code_secret, currentWindow - 1),
      ]);

      if (!validCodes.includes(code)) {
        return json({ error: "Invalid or expired code" }, 403);
      }

      metadata = { code_window: currentWindow };

    } else {
      return json({ error: "Invalid method: use 'geolocation' or 'access_code'" }, 400);
    }

    // ── Insert check-in ─────────────────────────────────────────
    const { error: insertError } = await supabase
      .from("checkins")
      .upsert(
        {
          user_id: user.id,
          day_number,
          method,
          metadata,
        },
        { onConflict: "user_id,day_number", ignoreDuplicates: true },
      );

    if (insertError) {
      console.error("Checkin insert error:", insertError);
      return json({ error: "Failed to record check-in" }, 500);
    }

    // ── Return updated unlocked days ────────────────────────────
    const { data: checkins } = await supabase
      .from("checkins")
      .select("day_number")
      .eq("user_id", user.id);

    const maxDay = Math.max(...(checkins || []).map((c: { day_number: number }) => c.day_number));
    const unlockedDays = Array.from({ length: maxDay }, (_, i) => i + 1);

    return json({ success: true, unlocked_days: unlockedDays });

  } catch (err) {
    console.error("maestro-checkin error:", err);
    return json({ error: "Internal server error" }, 500);
  }
});
