-- Rename the product "Raio-X 360°" → "Insight 360°" inside stored JSONB reports.
--
-- LLM-generated reports (ai_insights, executive_report, implementation_timeline)
-- contain the old product name baked into narrative text and the capa.subtitulo
-- field. Newly generated reports will use the updated system prompts, but existing
-- rows still contain the old string. This migration rewrites the JSON-as-text so
-- older reports render with the new name too.
--
-- Done as a plain multi-pass text REPLACE on the JSONB-cast-to-text, then re-parsed.
-- Order matters: longer / more-specific phrases first so we don't double-rewrite.

DO $$
DECLARE
  cols text[] := ARRAY['ai_insights', 'ai_insights_original', 'executive_report', 'implementation_timeline'];
  col text;
BEGIN
  FOREACH col IN ARRAY cols LOOP
    EXECUTE format($f$
      UPDATE consulting_sessions
      SET %1$I = REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(
        %1$I::text,
        'Raio-X 360°',  'Insight 360°'),
        'Raio-x 360°',  'Insight 360°'),
        'raio-x 360°',  'insight 360°'),
        'RAIO-X 360°',  'INSIGHT 360°'),
        'Raio-X 360º',  'Insight 360º'),
        'Raio-x 360º',  'Insight 360º'),
        'raio-x 360º',  'insight 360º'),
        'RAIO-X 360º',  'INSIGHT 360º'),
        'RAIO-X',       'INSIGHT 360°'),
        'Raio-X',       'Insight 360°'),
        'Raio-x',       'Insight 360°'),
        'raio-x',       'insight 360°')::jsonb
      WHERE %1$I IS NOT NULL
        AND %1$I::text ~ '[Rr][Aa][Ii][Oo][- ]?[Xx]'
    $f$, col);
  END LOOP;
END $$;
