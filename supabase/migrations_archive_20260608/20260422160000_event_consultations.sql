-- Event consultation scheduling for in-person events (QR code flow)

CREATE TABLE IF NOT EXISTS event_consultation_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_date date NOT NULL UNIQUE,
  label text,
  created_at timestamptz DEFAULT now()
);

CREATE TABLE IF NOT EXISTS event_consultation_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  consultant text NOT NULL CHECK (consultant IN ('laine', 'marcia')),
  event_date date NOT NULL REFERENCES event_consultation_days(event_date),
  start_time time NOT NULL,
  end_time time NOT NULL,
  client_name text NOT NULL,
  company_name text NOT NULL,
  monthly_revenue text NOT NULL,
  client_email text,
  client_phone text,
  created_at timestamptz DEFAULT now(),
  UNIQUE (consultant, event_date, start_time)
);

CREATE INDEX IF NOT EXISTS idx_bookings_email ON event_consultation_bookings(client_email);

-- Allow public (anon) to insert bookings and read days/bookings
ALTER TABLE event_consultation_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE event_consultation_bookings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read event days" ON event_consultation_days FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can read bookings" ON event_consultation_bookings FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Anyone can insert bookings" ON event_consultation_bookings FOR INSERT TO anon, authenticated WITH CHECK (true);

-- Seed 3 event days (adjust dates as needed)
INSERT INTO event_consultation_days (event_date, label) VALUES
  ('2026-04-23', 'Dia 1 — 23 de Abril'),
  ('2026-04-24', 'Dia 2 — 24 de Abril'),
  ('2026-04-25', 'Dia 3 — 25 de Abril')
ON CONFLICT (event_date) DO NOTHING;
