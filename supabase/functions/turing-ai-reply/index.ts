import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { captureError, flush } from "../_shared/sentry.ts";
import { createLogger } from "../_shared/logger.ts";
import { corsHeaders } from "../_shared/cors.ts";
import { comRegrasDeEstilo, textoSemTravessao } from "../_shared/estilo-ia.ts";

const FN = "turing-ai-reply";
const log = createLogger(FN);

const MODEL = "claude-haiku-4-5-20251001";
const MAX_TOKENS = 400;
const TEMPERATURE = 0.9;
const CONTEXT_LIMIT = 20;

// Three-phase human-pacing model. A real person does NOT start typing the
// instant a message arrives — they read first, think, then start typing.
// We split the wait into two distinct phases so the "digitando…" indicator
// only appears once the persona would actually have begun typing:
//
//   1. Pre-typing pause   → no indicator yet (reading + thinking)
//   2. Typing window      → indicator visible while reply is being "typed"
//
// Claude API time is consumed inside phase 2, so the visible "digitando…"
// duration is roughly (Claude latency + typing delay).
const READING_MS_PER_CHAR = 30;
const MIN_READING_MS = 1200;
const MAX_READING_MS = 5000;
const TYPING_MS_PER_CHAR = 90;
const MIN_TYPING_MS = 2400;
const MAX_TYPING_MS = 18000;

// Audio cap per AI chat. Each AI participant gets at most 5 audio replies
// (~8s of synthesized speech each). Slots are 1-indexed against the count
// of AI replies in the chat, so audio fires on the 2nd, 5th, 8th, 11th and
// 14th reply — same 3-message spacing, just extended further into the chat.
// Budget rationale: 350 participants * 5 audios * 8s ≈ 3.9h ElevenLabs.
const MAX_AI_AUDIOS_PER_CHAT = 5;
const AI_AUDIO_SLOTS = new Set<number>([2, 5, 8, 11, 14]);
const AUDIO_MAX_WORDS = 25; // ~8s of PT-BR speech at typical TTS pace.

const SHORT_REPLY_INSTRUCTION =
  `\n\nIMPORTANTE: Responda em uma única frase curta, no máximo ${AUDIO_MAX_WORDS} palavras, como um áudio rápido de WhatsApp. Tom natural, conversacional, sem listas ou markdown. Não quebre em mensagens separadas, manda tudo numa só.`;

const FIRST_REPLY_INSTRUCTION =
  `\n\nIMPORTANTE: Esta é sua primeira mensagem nessa conversa. Abre com uma saudação formal ("olá", "bom dia", "boa tarde", "prazer em conhecer") e se apresenta em uma frase, no seu papel já definido acima. Nada de "oi", "opa", "fala" — você é profissional. Em outra mensagem curta, pergunta no que pode ajudar. Use linha em branco entre as duas mensagens — elas vão aparecer como bolhas separadas.`;

// Split Claude's reply into separate chat bubbles. Real WhatsApp users send
// 2-3 short messages instead of one long paragraph; the model is instructed
// (in the persona prompt) to leave a blank line between them. We cap at 3 to
// avoid runaway bursts and silently flatten anything longer back into one.
const MAX_REPLY_CHUNKS = 3;
function splitReply(reply: string): string[] {
  const chunks = reply
    .split(/\n\s*\n+/g)
    .map((s) => s.trim())
    .filter(Boolean);
  if (chunks.length === 0) return [reply.trim()];
  if (chunks.length > MAX_REPLY_CHUNKS) return [reply.trim()];
  return chunks;
}

// Brief between-chunk pause — long enough for the previous bubble to land
// and feel like a separate message, short enough to read as a quick burst.
const INTER_CHUNK_MIN_MS = 600;
const INTER_CHUNK_MAX_MS = 1400;

interface ReplyRequest {
  participant_id: string;
}

interface AnthropicMessage {
  role: "user" | "assistant";
  content: string;
}

function withJitter(base: number, factor = 0.25): number {
  const jitter = (Math.random() * 2 - 1) * factor * base;
  return Math.round(Math.max(0, base + jitter));
}

function preTypingDelay(lastClientChars: number): number {
  const base = Math.min(
    MAX_READING_MS,
    Math.max(MIN_READING_MS, lastClientChars * READING_MS_PER_CHAR),
  );
  return withJitter(base);
}

function typingDelay(replyChars: number): number {
  const base = Math.min(
    MAX_TYPING_MS,
    Math.max(MIN_TYPING_MS, replyChars * TYPING_MS_PER_CHAR),
  );
  return withJitter(base);
}

async function callClaude(
  apiKey: string,
  systemPrompt: string,
  messages: AnthropicMessage[],
): Promise<string> {
  const maxRetries = 3;
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        temperature: TEMPERATURE,
        system: comRegrasDeEstilo(systemPrompt),
        messages,
      }),
    });

    if (res.ok) {
      const data = await res.json();
      const text = data.content?.[0]?.text;
      if (typeof text === "string" && text.length > 0) return textoSemTravessao(text.trim());
      throw new Error("Empty Claude response");
    }

    if (res.status === 429 || res.status >= 500) {
      const backoff = 500 * Math.pow(2, attempt);
      log.warn("Claude retry", { status: res.status, attempt, backoff });
      await new Promise((r) => setTimeout(r, backoff));
      continue;
    }

    const errBody = await res.text();
    throw new Error(`Claude ${res.status}: ${errBody.slice(0, 200)}`);
  }
  throw new Error("Claude retries exhausted");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");

    if (!anthropicKey) {
      return new Response(
        JSON.stringify({ error: "ANTHROPIC_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const admin = createClient(supabaseUrl, serviceRoleKey);

    const { participant_id }: ReplyRequest = await req.json();
    if (!participant_id) {
      return new Response(
        JSON.stringify({ error: "participant_id required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: participant, error: pErr } = await admin
      .from("turing_participants")
      .select("id, event_id, persona_id, mode, ai_audio_count")
      .eq("id", participant_id)
      .single();

    if (pErr || !participant) {
      return new Response(
        JSON.stringify({ error: "Participant not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    if (participant.mode !== "ai") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const { data: persona, error: perErr } = await admin
      .from("turing_personas")
      .select("id, system_prompt, elevenlabs_voice_id")
      .eq("id", participant.persona_id)
      .single();

    if (perErr || !persona) {
      return new Response(
        JSON.stringify({ error: "Persona not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const { data: event } = await admin
      .from("turing_events")
      .select("status")
      .eq("id", participant.event_id)
      .single();

    if (!event || event.status !== "open") {
      log.info("Event not open; skipping reply", { event_status: event?.status });
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    const { data: recent } = await admin
      .from("turing_messages")
      .select("sender_type, content, audio_path, created_at")
      .eq("participant_id", participant_id)
      .order("created_at", { ascending: false })
      .limit(CONTEXT_LIMIT);

    const history = (recent ?? []).reverse();

    const claudeMessages: AnthropicMessage[] = history.map((m) => ({
      role: m.sender_type === "client" ? "user" : "assistant",
      content: m.content ?? "(áudio recebido)",
    }));

    if (
      claudeMessages.length === 0 ||
      claudeMessages[claudeMessages.length - 1].role !== "user"
    ) {
      claudeMessages.push({ role: "user", content: "(continue a conversa)" });
    }

    const lastClient = [...history].reverse().find((m) => m.sender_type === "client");
    const lastClientChars = lastClient?.content?.length ?? 40;

    // Decide BEFORE calling Claude whether this reply should also be audio.
    // The slot is 1-indexed against the count of AI replies sent so far —
    // the new reply we're about to generate is reply #(priorAiReplies + 1).
    // We need to know this up front so the right indicator
    // ("digitando…" vs "gravando áudio…") shows during the wait.
    const priorAiReplies = history.filter((m) => m.sender_type === "responder").length;
    const aiReplyIndex = priorAiReplies + 1;
    const audioSlotHit = AI_AUDIO_SLOTS.has(aiReplyIndex);
    const underAudioQuota = (participant.ai_audio_count ?? 0) < MAX_AI_AUDIOS_PER_CHAT;
    const shouldUseAudio =
      audioSlotHit && underAudioQuota && !!persona.elevenlabs_voice_id;

    // Phase 1: read/think pause before any indicator shows. A real person
    // doesn't start typing/recording the instant a message arrives.
    const preDelay = preTypingDelay(lastClientChars);
    log.info("Pre-typing pause", { participant_id, preDelay, lastClientChars });
    await new Promise((r) => setTimeout(r, preDelay));

    // Phase 2: flip the right indicator on. Audio turns surface as
    // "gravando áudio…" so the client doesn't see "digitando…" right
    // before a voice note lands.
    await admin
      .from("turing_participant_state")
      .upsert(
        {
          participant_id,
          responder_typing: !shouldUseAudio,
          responder_recording: shouldUseAudio,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "participant_id" },
      );

    // When emitting audio, instruct Claude to keep this single reply short
    // and voice-friendly so the same text can power both the chat bubble
    // AND the ~8s ElevenLabs synthesis. Audio takes priority over the
    // first-reply greeting hint — first audio reply still arrives as one
    // short voice note, not a split greeting.
    const isFirstAiReply = priorAiReplies === 0;
    // priorAiReplies/aiReplyIndex/shouldUseAudio computed earlier so the
    // typing-vs-recording indicator could be set before the Claude call.
    const systemPrompt = shouldUseAudio
      ? persona.system_prompt + SHORT_REPLY_INSTRUCTION
      : isFirstAiReply
      ? persona.system_prompt + FIRST_REPLY_INSTRUCTION
      : persona.system_prompt;

    let reply: string;
    try {
      reply = await callClaude(anthropicKey, systemPrompt, claudeMessages);
    } catch (err) {
      log.error("Claude failed", { error: String(err) });
      await admin
        .from("turing_participant_state")
        .upsert(
          {
            participant_id,
            responder_typing: false,
            responder_recording: false,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "participant_id" },
        );
      throw err;
    }

    let audioPath: string | null = null;
    if (shouldUseAudio) {
      try {
        const ttsRes = await admin.functions.invoke("turing-tts-elevenlabs", {
          body: {
            text: reply,
            voice_id: persona.elevenlabs_voice_id,
            event_id: participant.event_id,
            participant_id,
          },
        });
        if (ttsRes.data?.audio_path) {
          audioPath = ttsRes.data.audio_path as string;
        } else if (ttsRes.data?.quota_exceeded) {
          log.warn("TTS quota exceeded — falling back to text", { participant_id });
        }
      } catch (err) {
        log.warn("TTS call failed; falling back to text", { error: String(err) });
      }
    }

    // Audio replies always go out as a single bubble (so the voice note and
    // the text bubble line up). Text-only replies may be split into 2-3
    // bubbles when Claude separated thoughts with a blank line.
    const replyChunks = shouldUseAudio ? [reply] : splitReply(reply);
    log.info("Reply chunks", {
      participant_id,
      chunk_count: replyChunks.length,
      total_chars: reply.length,
      audio: !!audioPath,
    });

    for (let i = 0; i < replyChunks.length; i++) {
      const chunk = replyChunks[i];
      const delay = typingDelay(chunk.length);
      log.info("Typing window delay", {
        participant_id,
        delay,
        chunk_index: i + 1,
        chunk_chars: chunk.length,
      });
      await new Promise((r) => setTimeout(r, delay));

      await admin.from("turing_messages").insert({
        participant_id,
        sender_type: "responder",
        content: chunk,
        // Audio is bound to the single reply Claude produced under the
        // SHORT_REPLY_INSTRUCTION, which forces one chunk; attach to it.
        audio_path: i === 0 ? audioPath : null,
      });

      if (i < replyChunks.length - 1) {
        // Tiny pause between bubbles, then refresh the typing indicator so
        // the chat shows "digitando…" again before the next message lands.
        // Multi-chunk only happens on text replies, so recording stays off.
        const interPause = withJitter((INTER_CHUNK_MIN_MS + INTER_CHUNK_MAX_MS) / 2);
        await new Promise((r) => setTimeout(r, interPause));
        await admin
          .from("turing_participant_state")
          .upsert(
            {
              participant_id,
              responder_typing: true,
              responder_recording: false,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "participant_id" },
          );
      }
    }

    if (audioPath) {
      // Bump the per-chat audio counter so subsequent replies see the new
      // value and respect the MAX_AI_AUDIOS_PER_CHAT cap. We keep it as an
      // in-process increment because the row is single-writer per chat.
      await admin
        .from("turing_participants")
        .update({ ai_audio_count: (participant.ai_audio_count ?? 0) + 1 })
        .eq("id", participant_id);
    }

    await admin
      .from("turing_participant_state")
      .upsert(
        {
          participant_id,
          responder_typing: false,
          responder_recording: false,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "participant_id" },
      );

    return new Response(
      JSON.stringify({ ok: true, audio: !!audioPath }),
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
