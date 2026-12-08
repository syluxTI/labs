import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";

const FN = "turing-tts-elevenlabs";
const log = createLogger(FN);

const DEFAULT_MAX_CALLS_PER_MINUTE = 500;
const MODEL_ID = "eleven_multilingual_v2";

interface TtsRequest {
  text: string;
  voice_id: string;
  event_id: string;
  participant_id: string;
}

// eleven_multilingual_v2 reads "Laine" with PT vowel rules (~"la-EE-ne"),
// but the persona's name is pronounced like the English word "line" (/laɪn/).
// Respell phonetically in the TTS text only — the chat bubble keeps "Laine".
function normalizeForTts(text: string): string {
  return text.replace(/\bLaine\b/gi, "Lain");
}

async function consumeQuota(
  // deno-lint-ignore no-explicit-any
  admin: any,
): Promise<boolean> {
  const windowStart = new Date();
  windowStart.setSeconds(0, 0);
  const windowIso = windowStart.toISOString();

  const { data, error } = await admin.rpc("turing_tts_quota_consume", {
    p_window: windowIso,
    p_max: DEFAULT_MAX_CALLS_PER_MINUTE,
  });

  if (error) {
    log.warn("Quota RPC missing, falling back to naive upsert", {
      error: error.message,
    });
    const { data: existing } = await admin
      .from("turing_tts_quota")
      .select("calls_used, max_calls")
      .eq("window_start", windowIso)
      .maybeSingle();
    const used = existing?.calls_used ?? 0;
    const max = existing?.max_calls ?? DEFAULT_MAX_CALLS_PER_MINUTE;
    if (used >= max) return false;
    await admin.from("turing_tts_quota").upsert(
      { window_start: windowIso, calls_used: used + 1, max_calls: max },
      { onConflict: "window_start" },
    );
    return true;
  }
  return data === true;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const elevenlabsKey = Deno.env.get("ELEVENLABS_API_KEY");

    if (!elevenlabsKey) {
      return new Response(
        JSON.stringify({ error: "ELEVENLABS_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const body: TtsRequest = await req.json();
    const { text, voice_id, event_id, participant_id } = body;

    if (!text || !voice_id || !event_id || !participant_id) {
      return new Response(
        JSON.stringify({ error: "text, voice_id, event_id, participant_id required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const allowed = await consumeQuota(admin);
    if (!allowed) {
      log.warn("TTS quota exceeded — falling back to text-only", { participant_id });
      return new Response(
        JSON.stringify({ quota_exceeded: true, audio_path: null }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const ttsRes = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(voice_id)}`,
      {
        method: "POST",
        headers: {
          "xi-api-key": elevenlabsKey,
          "Content-Type": "application/json",
          Accept: "audio/mpeg",
        },
        body: JSON.stringify({
          text: normalizeForTts(text),
          model_id: MODEL_ID,
          voice_settings: {
            stability: 0.5,
            similarity_boost: 0.8,
            style: 0.25,
            use_speaker_boost: true,
          },
        }),
      },
    );

    if (!ttsRes.ok) {
      const errBody = await ttsRes.text();
      log.error("ElevenLabs API error", { status: ttsRes.status, body: errBody });
      return new Response(
        JSON.stringify({ error: `ElevenLabs returned ${ttsRes.status}`, detail: errBody }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const audioBuf = new Uint8Array(await ttsRes.arrayBuffer());
    const path = `${event_id}/${participant_id}/${Date.now()}_ai.mp3`;

    const { error: uploadErr } = await admin.storage
      .from("turing-audio")
      .upload(path, audioBuf, { contentType: "audio/mpeg", upsert: false });

    if (uploadErr) {
      log.error("Upload failed", { error: uploadErr.message });
      throw uploadErr;
    }

    log.info("TTS generated", { participant_id, bytes: audioBuf.length, path });

    return new Response(
      JSON.stringify({ audio_path: path, size: audioBuf.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    log.error("Unhandled error", { error: String(error) });
    captureError(error, { fn: FN });
    await flush();
    return new Response(
      JSON.stringify({ error: "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
