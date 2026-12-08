# resend-webhook

Receives [Resend](https://resend.com) delivery events and logs them to
`public.email_events` so we have a record of what happened to every
transactional email we send (password-reset links, leader invites, intake
confirmations, meeting emails, etc.).

This is **inbound telemetry only** — it doesn't send anything. Resend calls it
whenever an email changes state: `email.sent`, `email.delivered`,
`email.delivery_delayed`, `email.bounced`, `email.complained`, `email.opened`,
`email.clicked`, `email.failed`.

History: the previous webhook in the Resend dashboard pointed at
`https://famous-dolphin-448045.netlify.app/api/webhooks/resend`, which never
existed (the app is a Netlify SPA with no API routes), so every delivery 404'd
and Resend disabled the endpoint (BRL-51). This function replaces that URL.

## Setup

1. **Deploy the function and apply the migration**

   ```bash
   npm run deploy:functions -- resend-webhook
   # migration 20260603000000_email_events.sql ships with the next db push
   ```

2. **Point Resend at the new URL.** In the Resend dashboard → *Webhooks*, set
   the endpoint to:

   ```
   https://blrufsaciiefiujeeifn.supabase.co/functions/v1/resend-webhook
   ```

   Subscribe to the events you care about (at minimum `email.bounced` and
   `email.complained`; add `email.delivered` for full delivery tracking).

3. **Set the signing secret.** Resend shows a signing secret for the webhook
   (starts with `whsec_`). Register it as a function secret so the function can
   verify signatures:

   ```bash
   supabase secrets set RESEND_WEBHOOK_SECRET=whsec_xxxxxxxxxxxx
   ```

   For local testing, add it to `supabase/functions/.env.local`.

   If `RESEND_WEBHOOK_SECRET` is unset the function still accepts events but
   logs a warning and skips verification — fine for a first smoke test, **set it
   before relying on the data.**

4. **Re-enable the endpoint** in the Resend dashboard if it was disabled.

## Querying the data

```sql
-- Recent bounces / complaints (the things you actually want to catch)
select received_at, event_type, recipient, subject, bounce_type
from public.email_events
where event_type in ('email.bounced', 'email.complained')
order by received_at desc
limit 50;

-- Full timeline for one email
select event_type, occurred_at
from public.email_events
where email_id = '255aa9e6-6ac8-4b81-9b5c-d85b4ffb80dd'
order by occurred_at;
```

`email_events` is readable by internal staff only (RLS via `is_internal_staff`);
the function writes with the service-role key.

## Notes

- Signatures use the Svix scheme (`svix-id` / `svix-timestamp` /
  `svix-signature` headers) with a 5-minute replay tolerance.
- Writes are idempotent on `svix-id`, so Resend retries won't create duplicates.
- On a DB write error the function returns 500 so Resend retries rather than
  dropping the event.
