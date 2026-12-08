-- Migrate the Google Calendar OAuth client from the personal Gmail project
-- (ti.brl.edu@gmail.com) to the brleducacao.com.br Workspace.
--
-- Every refresh_token in public.staff_profiles was minted under the old
-- client_id and becomes invalid the moment we rotate `GOOGLE_CLIENT_ID` /
-- `GOOGLE_CLIENT_SECRET` in Supabase Secrets. Clear the rows so the CS
-- staff sees the "Connect Google Calendar" CTA again and re-authorizes
-- against the new client — otherwise their next Calendar call returns
-- `invalid_grant` with no path forward in the UI.

update public.staff_profiles
set
  google_refresh_token = null,
  google_calendar_id = null,
  google_calendar_connected = false
where
  google_refresh_token is not null
  or google_calendar_id is not null
  or google_calendar_connected = true;
