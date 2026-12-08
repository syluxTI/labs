-- =========================================================================
-- clint_sync_state — singleton cursor table for the clint-poll edge function.
--
-- The poll job uses last_seen_created_at as a GTE cursor into Clint's
-- GET /v1/deals?created_at_start=<cursor>. Each successful run advances
-- the cursor to the max(created_at) it observed. seen_lead_ids holds the
-- IDs we've already forwarded so a flapping clock or equal-timestamp
-- collisions don't double-post.
-- =========================================================================

CREATE TABLE public.clint_sync_state (
  -- singleton: only one row ever
  id                    BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (id),
  last_seen_created_at  TIMESTAMPTZ NOT NULL,
  -- IDs of deals already forwarded at exactly last_seen_created_at,
  -- so equal-timestamp collisions don't re-fire. Kept small via the
  -- function (only the deals tied to last_seen_created_at).
  seen_lead_ids         UUID[] NOT NULL DEFAULT '{}',
  last_run_at           TIMESTAMPTZ,
  last_run_status       TEXT
                          CHECK (last_run_status IN ('ok', 'error', 'partial')),
  last_run_error        TEXT,
  last_run_processed    INTEGER NOT NULL DEFAULT 0,
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TRIGGER set_updated_at_clint_sync_state
  BEFORE UPDATE ON public.clint_sync_state
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

COMMENT ON TABLE public.clint_sync_state IS
  'Singleton cursor for clint-poll edge function. Tracks last_seen_created_at + seen ids at that timestamp.';

ALTER TABLE public.clint_sync_state ENABLE ROW LEVEL SECURITY;

-- Seed the singleton row at (now() - 5 minutes) so the first run only
-- pulls leads from the very recent past, not the entire backlog.
INSERT INTO public.clint_sync_state (id, last_seen_created_at)
VALUES (TRUE, now() - interval '5 minutes')
ON CONFLICT (id) DO NOTHING;
