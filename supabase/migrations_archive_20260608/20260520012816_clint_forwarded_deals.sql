-- Idempotency log for clint-poll. One row per deal we've forwarded to WhatsApp.
-- The cursor in clint_sync_state remains the high-watermark for pagination,
-- but this table is the source of truth for "did we already send this lead?".

create table if not exists public.clint_forwarded_deals (
  deal_id text primary key,
  sent_at timestamptz not null default now()
);

alter table public.clint_forwarded_deals enable row level security;

-- Service role only. No client-side access.
create policy "service role manages clint_forwarded_deals"
  on public.clint_forwarded_deals
  for all
  to service_role
  using (true)
  with check (true);

-- Backfill from the existing cursor so we don't re-send the last batch.
insert into public.clint_forwarded_deals (deal_id, sent_at)
select unnest(seen_lead_ids), last_seen_created_at
from public.clint_sync_state
where id = true and seen_lead_ids is not null
on conflict (deal_id) do nothing;
