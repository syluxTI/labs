
CREATE TABLE IF NOT EXISTS match.events (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title       text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  description text CHECK (description IS NULL OR char_length(description) <= 4000),
  starts_at   timestamptz NOT NULL,
  ends_at     timestamptz,
  -- Nome do local ("Auditório BRL", "Online"…) e, opcional, o endereço que
  -- vira link de mapa no app.
  location    text NOT NULL CHECK (char_length(btrim(location)) BETWEEN 1 AND 200),
  address     text CHECK (address IS NULL OR char_length(address) <= 300),
  created_by  uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT events_ends_after_start CHECK (ends_at IS NULL OR ends_at > starts_at)
);

COMMENT ON TABLE match.events IS
  'Eventos do BRL Match cadastrados pelo admin (Match › Admin › Eventos) e listados na aba Eventos do app. Respostas em match.event_responses.';

CREATE INDEX IF NOT EXISTS events_starts_at_idx ON match.events (starts_at);

DROP TRIGGER IF EXISTS events_updated_at ON match.events;
CREATE TRIGGER events_updated_at
  BEFORE UPDATE ON match.events
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE match.events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Quem usa o Match vê os eventos" ON match.events;
CREATE POLICY "Quem usa o Match vê os eventos" ON match.events
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "Admin gerencia os eventos" ON match.events;
CREATE POLICY "Admin gerencia os eventos" ON match.events
  FOR ALL TO authenticated
  USING ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)))
  WITH CHECK ((SELECT public.has_role(auth.uid(), 'admin'::public.app_role)));

GRANT SELECT, INSERT, UPDATE, DELETE ON match.events TO authenticated;

-- ── 2. Respostas ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS match.event_responses (
  event_id     uuid NOT NULL REFERENCES match.events(id) ON DELETE CASCADE,
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- Empresa ativa de quem respondeu, no momento da resposta.
  company_id   uuid REFERENCES shared.companies(id) ON DELETE SET NULL,
  status       text NOT NULL CHECK (status IN ('confirmado', 'recusado')),
  responded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id, user_id)
);

COMMENT ON TABLE match.event_responses IS
  'Presença confirmada ou recusada em um evento do Match, por pessoa. Gravada só via match.responder_evento.';

CREATE INDEX IF NOT EXISTS event_responses_user_idx ON match.event_responses (user_id);

ALTER TABLE match.event_responses ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Cada um vê a própria resposta, equipe todas" ON match.event_responses;
CREATE POLICY "Cada um vê a própria resposta, equipe todas" ON match.event_responses
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    OR (SELECT public.is_internal_staff(auth.uid()))
  );

GRANT SELECT ON match.event_responses TO authenticated;

CREATE OR REPLACE FUNCTION match.responder_evento(
  p_event_id   uuid,
  p_status     text,
  p_company_id uuid DEFAULT NULL
) RETURNS match.event_responses
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid     uuid := auth.uid();
  v_inicio  timestamptz;
  v_empresa uuid := p_company_id;
  v_row     match.event_responses;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '28000';
  END IF;
  IF NOT shared.has_product_access(v_uid, 'match'::public.product_name) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('confirmado', 'recusado') THEN
    RAISE EXCEPTION 'invalid_status' USING ERRCODE = '22023';
  END IF;

  SELECT e.starts_at INTO v_inicio FROM match.events e WHERE e.id = p_event_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'event_not_found' USING ERRCODE = 'P0002';
  END IF;
  IF v_inicio <= now() THEN
    RAISE EXCEPTION 'event_started' USING ERRCODE = '22023',
      HINT = 'As respostas fecham quando o evento começa.';
  END IF;

  IF v_empresa IS NOT NULL AND v_empresa NOT IN (SELECT shared.my_company_ids()) THEN
    v_empresa := NULL;
  END IF;

  INSERT INTO match.event_responses AS r (event_id, user_id, company_id, status)
  VALUES (p_event_id, v_uid, v_empresa, p_status)
  ON CONFLICT (event_id, user_id) DO UPDATE
    SET status       = EXCLUDED.status,
        company_id   = coalesce(EXCLUDED.company_id, r.company_id),
        responded_at = now()
  RETURNING * INTO v_row;

  RETURN v_row;
END;
$$;

REVOKE ALL ON FUNCTION match.responder_evento(uuid, text, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION match.responder_evento(uuid, text, uuid) TO authenticated;

-- ── 3. Lista do admin ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION match.respostas_do_evento(p_event_id uuid)
RETURNS TABLE (
  user_id      uuid,
  nome         text,
  email        text,
  empresa      text,
  company_id   uuid,
  status       text,
  responded_at timestamptz
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT r.user_id,
         coalesce(nullif(btrim(p.full_name), ''), p.email, u.email::text)::text AS nome,
         coalesce(p.email, u.email::text)::text                               AS email,
         coalesce(nullif(btrim(c.trading_name), ''), c.name)::text             AS empresa,
         r.company_id,
         r.status,
         r.responded_at
    FROM match.event_responses r
    LEFT JOIN shared.profiles  p ON p.id = r.user_id
    LEFT JOIN auth.users       u ON u.id = r.user_id
    LEFT JOIN shared.companies c ON c.id = r.company_id
   WHERE r.event_id = p_event_id
   ORDER BY r.status, lower(coalesce(nullif(btrim(p.full_name), ''), p.email, u.email::text));
END;
$$;

REVOKE ALL ON FUNCTION match.respostas_do_evento(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION match.respostas_do_evento(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION match.eventos_admin()
RETURNS TABLE (
  id          uuid,
  title       text,
  description text,
  starts_at   timestamptz,
  ends_at     timestamptz,
  location    text,
  address     text,
  created_at  timestamptz,
  updated_at  timestamptz,
  confirmados integer,
  recusados   integer
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
#variable_conflict use_column
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin'::public.app_role) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  SELECT e.id, e.title, e.description, e.starts_at, e.ends_at, e.location, e.address,
         e.created_at, e.updated_at,
         (count(*) FILTER (WHERE r.status = 'confirmado'))::integer,
         (count(*) FILTER (WHERE r.status = 'recusado'))::integer
    FROM match.events e
    LEFT JOIN match.event_responses r ON r.event_id = e.id
   GROUP BY e.id
   ORDER BY e.starts_at DESC;
END;
$$;

REVOKE ALL ON FUNCTION match.eventos_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION match.eventos_admin() TO authenticated;

DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['events', 'event_responses'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON match.%I', 'Match: exige acesso ao produto', t);
    EXECUTE format(
      'CREATE POLICY %I ON match.%I AS RESTRICTIVE FOR ALL TO authenticated, anon '
      'USING ((SELECT shared.has_product_access(auth.uid(), %L::public.product_name))) '
      'WITH CHECK ((SELECT shared.has_product_access(auth.uid(), %L::public.product_name)))',
      'Match: exige acesso ao produto', t, 'match', 'match'
    );
  END LOOP;
END $$;
