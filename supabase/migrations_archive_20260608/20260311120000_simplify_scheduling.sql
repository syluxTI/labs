-- Simplify consultant scheduling: drop unused availability/blocks/overrides/slots tables
-- and remove per-consultant scheduling settings columns.
-- All consultants now share fixed hours (09:00-11:00, 15:00-17:30), max 3 sessions/day,
-- with global load balancing.

DROP TABLE IF EXISTS consultant_slots CASCADE;
DROP TABLE IF EXISTS consultant_blocks CASCADE;
DROP TABLE IF EXISTS consultant_date_overrides CASCADE;
DROP TABLE IF EXISTS consultant_availability CASCADE;

ALTER TABLE consultants DROP COLUMN IF EXISTS session_duration_minutes;
ALTER TABLE consultants DROP COLUMN IF EXISTS buffer_before_minutes;
ALTER TABLE consultants DROP COLUMN IF EXISTS buffer_after_minutes;
ALTER TABLE consultants DROP COLUMN IF EXISTS min_notice_hours;
ALTER TABLE consultants DROP COLUMN IF EXISTS max_advance_days;
