-- Clint sometimes creates two deal_ids for the same lead submission (same
-- contact, same phone, seconds apart). Our PK on deal_id correctly treats
-- them as distinct, so each fires a WhatsApp post — a user-visible duplicate.
-- Add a contact_phone column and a partial index so the poll can do a
-- "did we already send for this phone in the last hour?" check.

alter table public.clint_forwarded_deals
  add column if not exists contact_phone text;

create index if not exists idx_clint_forwarded_phone_recent
  on public.clint_forwarded_deals (contact_phone, sent_at desc)
  where contact_phone is not null;
