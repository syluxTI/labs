-- Each enrollment event can own an optional venue (lat/lng/radius + name).
-- Keeps maestro.event_config as the "currently active for check-in" singleton:
-- the admin activates an event, which copies the venue fields to event_config.
ALTER TABLE maestro.enrollment_events
  ADD COLUMN venue_name    TEXT,
  ADD COLUMN latitude      DOUBLE PRECISION,
  ADD COLUMN longitude     DOUBLE PRECISION,
  ADD COLUMN radius_meters INTEGER,
  ADD CONSTRAINT enrollment_events_venue_coords_pair CHECK (
    (latitude IS NULL AND longitude IS NULL)
      OR (latitude IS NOT NULL AND longitude IS NOT NULL)
  ),
  ADD CONSTRAINT enrollment_events_radius_range CHECK (
    radius_meters IS NULL OR (radius_meters BETWEEN 50 AND 5000)
  );
