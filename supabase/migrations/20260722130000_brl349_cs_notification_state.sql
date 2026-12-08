-- BRL-349 — estado de leitura do feed de notificações do CS (Vanguard).
--
-- O feed é um read-model (agrega company_timeline_events + chat + KR + NPS em
-- runtime). Esta tabela guarda só o estado por-usuário: até quando o CS "viu"
-- o feed (cursor do badge) e quais cards ele dispensou. Uma linha por usuário.
--
-- Idempotente (create if not exists + drop policy if exists) — pode reaplicar
-- sem travar a fila de deploy.

create table if not exists vanguard.cs_notification_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  last_seen_at timestamptz not null default now(),
  dismissed_keys text[] not null default '{}',
  updated_at timestamptz not null default now()
);

alter table vanguard.cs_notification_state enable row level security;

drop policy if exists "cs_notification_state_select_own" on vanguard.cs_notification_state;
create policy "cs_notification_state_select_own"
  on vanguard.cs_notification_state for select
  using (auth.uid() = user_id);

drop policy if exists "cs_notification_state_insert_own" on vanguard.cs_notification_state;
create policy "cs_notification_state_insert_own"
  on vanguard.cs_notification_state for insert
  with check (auth.uid() = user_id);

drop policy if exists "cs_notification_state_update_own" on vanguard.cs_notification_state;
create policy "cs_notification_state_update_own"
  on vanguard.cs_notification_state for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

grant usage on schema vanguard to authenticated;
grant select, insert, update on vanguard.cs_notification_state to authenticated;
