-- =========================================================================
-- GS Engage (AI SDR) ↔ Clint integration
--
-- Leads that land in the Clint origin IA GROWTH (5d1d8272-250b-4ffe-970e-
-- 3a9f57e6cfc1) are pushed into a GS Engage cadence, and GS's progress on each
-- lead is mirrored back onto the Clint card as stage moves so the comercial
-- team tracks everything on the board they already use.
--
-- Three tables, mirroring the proven clint-poll trio:
--   gsengage_synced_leads       — the join table + idempotency gate (deal PK)
--   gsengage_sync_state         — singleton cursor + crash-safe run lock
--   gsengage_webhook_deliveries — dedup for inbound webhook deliveries
--
-- Clint's Origins API is read-only (no endpoint creates or renames stages), so
-- the IA GROWTH pipeline itself is maintained by hand in the Clint UI. Nothing
-- here writes it; the edge functions resolve stages by LABEL at runtime.
-- =========================================================================


-- 1. gsengage_synced_leads --------------------------------------------------
-- One row per Clint deal we've pushed to GS Engage. The primary key is the
-- idempotency gate: the INSERT is the claim, exactly like clint_forwarded_deals.
--
-- current_stage_order enforces the monotonic rule — GS webhooks arrive out of
-- order and get retried, so without a high-watermark a late activity.finished
-- would drag a card backwards from CALL AGENDADA to CONTATO FEITO.

CREATE TABLE IF NOT EXISTS public.gsengage_synced_leads (
  clint_deal_id        TEXT PRIMARY KEY,
  clint_contact_phone  TEXT,

  -- GS Engage identifiers (24-hex ObjectIds). Null until the push succeeds.
  gs_lead_id           TEXT,
  gs_prospection_id    TEXT,

  -- Highest Clint stage `order` applied so far. The monotonic high-watermark:
  -- a move is only written when the incoming stage's order exceeds this.
  current_stage_order  INTEGER NOT NULL DEFAULT 0,

  outcome              TEXT NOT NULL DEFAULT 'pending'
                         CHECK (outcome IN ('pending', 'synced', 'failed', 'skipped')),
  attempts             INTEGER NOT NULL DEFAULT 0,
  last_status          TEXT,
  last_attempt_at      TIMESTAMPTZ,
  synced_at            TIMESTAMPTZ,

  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at           TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.gsengage_synced_leads IS
  'One row per Clint deal pushed to GS Engage. PK is the idempotency gate; current_stage_order is the monotonic high-watermark that stops out-of-order webhooks moving a card backwards.';

COMMENT ON COLUMN public.gsengage_synced_leads.outcome IS
  'pending = claimed, push not yet confirmed; synced = lead created in GS; failed = push errored, eligible for retry; skipped = deliberately not pushed (e.g. no contact point).';

COMMENT ON COLUMN public.gsengage_synced_leads.current_stage_order IS
  'Highest Clint stage.order written to this deal. A stage move is applied only when the new stage order is strictly greater.';

-- The webhook arrives carrying a GS prospection id and must find the Clint
-- deal — this is the hot lookup on the inbound path.
CREATE INDEX IF NOT EXISTS gsengage_synced_leads_prospection_idx
  ON public.gsengage_synced_leads (gs_prospection_id)
  WHERE gs_prospection_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS gsengage_synced_leads_lead_idx
  ON public.gsengage_synced_leads (gs_lead_id)
  WHERE gs_lead_id IS NOT NULL;

-- Drain query for the retry pass: oldest attempt first.
CREATE INDEX IF NOT EXISTS gsengage_synced_leads_retry_idx
  ON public.gsengage_synced_leads (last_attempt_at NULLS FIRST)
  WHERE outcome IN ('pending', 'failed');

ALTER TABLE public.gsengage_synced_leads ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role manages gsengage_synced_leads"
  ON public.gsengage_synced_leads
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE TRIGGER set_updated_at_gsengage_synced_leads
  BEFORE UPDATE ON public.gsengage_synced_leads
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();


-- 2. gsengage_sync_state ----------------------------------------------------
-- Singleton cursor for the gsengage-sync poller, mirroring clint_sync_state.
-- Deliberately separate from clint_sync_state so a GS outage can never stall
-- clint-poll, which feeds the comercial WhatsApp group.

CREATE TABLE IF NOT EXISTS public.gsengage_sync_state (
  id                    BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  last_seen_created_at  TIMESTAMPTZ NOT NULL,
  seen_deal_ids         TEXT[] NOT NULL DEFAULT '{}',

  last_run_at           TIMESTAMPTZ,
  last_run_status       TEXT CHECK (last_run_status IN ('ok', 'error', 'partial')),
  last_run_error        TEXT,
  last_run_processed    INTEGER NOT NULL DEFAULT 0,

  -- Run lock, reclaimed if run_started_at goes stale (i.e. a crashed run).
  is_running            BOOLEAN NOT NULL DEFAULT FALSE,
  run_started_at        TIMESTAMPTZ,

  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.gsengage_sync_state IS
  'Singleton cursor for the gsengage-sync edge function. Tracks last_seen_created_at + the deal ids seen at exactly that timestamp.';

ALTER TABLE public.gsengage_sync_state ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role manages gsengage_sync_state"
  ON public.gsengage_sync_state
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);

CREATE TRIGGER set_updated_at_gsengage_sync_state
  BEFORE UPDATE ON public.gsengage_sync_state
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed at now() so the first run does NOT sweep in the 121 deals already
-- sitting in IA GROWTH. Those are pre-existing cards; back-filling them would
-- blast a hundred real leads into an AI cadence on the very first tick.
INSERT INTO public.gsengage_sync_state (id, last_seen_created_at)
VALUES (TRUE, now())
ON CONFLICT (id) DO NOTHING;


-- 3. gsengage_webhook_deliveries --------------------------------------------
-- Dedup for inbound GS webhooks. GS's envelope carries a stable `id` and
-- reuses it on retry, so the PK makes redelivery a no-op.

CREATE TABLE IF NOT EXISTS public.gsengage_webhook_deliveries (
  delivery_id      TEXT PRIMARY KEY,
  event            TEXT NOT NULL,
  is_test          BOOLEAN NOT NULL DEFAULT FALSE,
  clint_deal_id    TEXT,
  applied          BOOLEAN NOT NULL DEFAULT FALSE,
  note             TEXT,
  received_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.gsengage_webhook_deliveries IS
  'Idempotency log for inbound GS Engage webhooks, keyed on the envelope id (retries reuse it). `applied` records whether the delivery actually moved a Clint stage.';

CREATE INDEX IF NOT EXISTS gsengage_webhook_deliveries_recent_idx
  ON public.gsengage_webhook_deliveries (received_at DESC);

ALTER TABLE public.gsengage_webhook_deliveries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service role manages gsengage_webhook_deliveries"
  ON public.gsengage_webhook_deliveries
  FOR ALL TO service_role
  USING (true) WITH CHECK (true);


-- 4. Run lock ---------------------------------------------------------------
-- Atomic conditional claim of the singleton row, mirroring clint_poll_acquire.
-- Pool-safe (unlike a session advisory lock) and self-healing after a crash.

CREATE OR REPLACE FUNCTION public.gsengage_sync_acquire(p_stale_minutes INTEGER)
RETURNS BOOLEAN
LANGUAGE sql SECURITY DEFINER
SET search_path TO 'public'
AS $$
  UPDATE public.gsengage_sync_state
  SET is_running = true, run_started_at = now()
  WHERE id = true
    AND (is_running = false
         OR run_started_at IS NULL
         OR run_started_at < now() - make_interval(mins => p_stale_minutes))
  RETURNING true;
$$;

ALTER FUNCTION public.gsengage_sync_acquire(INTEGER) OWNER TO postgres;

REVOKE ALL ON FUNCTION public.gsengage_sync_acquire(INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.gsengage_sync_acquire(INTEGER) TO service_role;
