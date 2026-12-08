-- Add a separate "recording audio" state so the typing indicator can show
-- "gravando áudio…" before an audio reply lands, instead of "digitando…"
-- which is misleading when the next message is a voice note.
--
-- responder_typing stays as-is (text reply path); the edge function sets
-- responder_recording=true on the audio-slot turns and flips back to false
-- when the audio bubble is inserted.

ALTER TABLE public.turing_participant_state
  ADD COLUMN IF NOT EXISTS responder_recording BOOLEAN NOT NULL DEFAULT false;
