CREATE TABLE IF NOT EXISTS core.protocolo90_config (
  engagement_id uuid PRIMARY KEY REFERENCES core.engagements(id) ON DELETE CASCADE,
  equipe        jsonb NOT NULL DEFAULT '[]'::jsonb,
  meta_dia      integer NOT NULL DEFAULT 0 CHECK (meta_dia >= 0 AND meta_dia <= 10000),
  rituais       jsonb NOT NULL DEFAULT '[]'::jsonb,
  plano_feito   integer[] NOT NULL DEFAULT '{}',
  updated_by    uuid DEFAULT auth.uid(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE core.protocolo90_config IS
  'Protocolo 90s (CORE, visão do cliente): equipe na ordem da escada de atendimento, meta diária de agendamentos e rituais do dia. Uma linha por acompanhamento.';

CREATE TABLE IF NOT EXISTS core.protocolo90_leads (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  engagement_id uuid NOT NULL REFERENCES core.engagements(id) ON DELETE CASCADE,
  data          date NOT NULL,
  nome          text NOT NULL DEFAULT '' CHECK (char_length(nome) <= 80),
  canal         text NOT NULL CHECK (canal IN ('whatsapp', 'telefone', 'perdida', 'site', 'presencial')),
  tempo         text CHECK (tempo IS NULL OR tempo IN ('90s', '3min', '5min', 'mais')),
  temperatura   text CHECK (temperatura IS NULL OR temperatura IN ('quente', 'morno', 'frio')),
  etapa         text NOT NULL DEFAULT 'novo'
                CHECK (etapa IN ('novo', 'atendimento', 'qualificado', 'oferta', 'agendado', 'perdido')),
  dono          text CHECK (dono IS NULL OR char_length(dono) <= 60),
  motivo        text CHECK (motivo IS NULL OR char_length(motivo) <= 60),
  proximo       text NOT NULL DEFAULT '' CHECK (char_length(proximo) <= 200),
  prazo         text CHECK (prazo IS NULL OR prazo IN ('hoje', 'amanha', '72h')),
  fechado_em    date,
  created_by    uuid DEFAULT auth.uid(),
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE core.protocolo90_leads IS
  'Protocolo 90s: um registro por lead (canal, tempo até uma pessoa assumir, temperatura, etapa, dono). Todos os indicadores do dia são derivados daqui.';

CREATE INDEX IF NOT EXISTS protocolo90_leads_engagement_data_idx
  ON core.protocolo90_leads (engagement_id, data DESC);

CREATE TABLE IF NOT EXISTS core.protocolo90_dias (
  engagement_id       uuid NOT NULL REFERENCES core.engagements(id) ON DELETE CASCADE,
  data                date NOT NULL,
  amanha_total        integer NOT NULL DEFAULT 0 CHECK (amanha_total >= 0),
  amanha_confirmadas  integer NOT NULL DEFAULT 0 CHECK (amanha_confirmadas >= 0),
  compareceram        integer NOT NULL DEFAULT 0 CHECK (compareceram >= 0),
  faltaram            integer NOT NULL DEFAULT 0 CHECK (faltaram >= 0),
  faltas_reagendadas  integer NOT NULL DEFAULT 0 CHECK (faltas_reagendadas >= 0),
  rituais             jsonb NOT NULL DEFAULT '{}'::jsonb,
  nota                text NOT NULL DEFAULT '' CHECK (char_length(nota) <= 2000),
  conferido           boolean NOT NULL DEFAULT false,
  parecer             text NOT NULL DEFAULT '' CHECK (char_length(parecer) <= 2000),
  updated_by          uuid DEFAULT auth.uid(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (engagement_id, data)
);

COMMENT ON TABLE core.protocolo90_dias IS
  'Protocolo 90s: o que não se deriva dos leads em um dia (agenda de amanhã, comparecimento, rituais cumpridos, nota e conferência da gestão).';

DROP TRIGGER IF EXISTS protocolo90_config_touch ON core.protocolo90_config;
CREATE TRIGGER protocolo90_config_touch
  BEFORE UPDATE ON core.protocolo90_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS protocolo90_leads_touch ON core.protocolo90_leads;
CREATE TRIGGER protocolo90_leads_touch
  BEFORE UPDATE ON core.protocolo90_leads
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS protocolo90_dias_touch ON core.protocolo90_dias;
CREATE TRIGGER protocolo90_dias_touch
  BEFORE UPDATE ON core.protocolo90_dias
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

ALTER TABLE core.protocolo90_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.protocolo90_leads  ENABLE ROW LEVEL SECURITY;
ALTER TABLE core.protocolo90_dias   ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "core.protocolo90_config: staff full access" ON core.protocolo90_config;
CREATE POLICY "core.protocolo90_config: staff full access"
  ON core.protocolo90_config FOR ALL TO authenticated
  USING ((SELECT public.is_internal_staff(auth.uid())))
  WITH CHECK ((SELECT public.is_internal_staff(auth.uid())));

DROP POLICY IF EXISTS "core.protocolo90_config: cliente full access" ON core.protocolo90_config;
CREATE POLICY "core.protocolo90_config: cliente full access"
  ON core.protocolo90_config FOR ALL TO authenticated
  USING (
    core.is_engagement_owner((SELECT auth.uid()), engagement_id)
    OR core.is_engagement_leader((SELECT auth.uid()), engagement_id)
  )
  WITH CHECK (
    core.is_engagement_owner((SELECT auth.uid()), engagement_id)
    OR core.is_engagement_leader((SELECT auth.uid()), engagement_id)
  );

DROP POLICY IF EXISTS "core.protocolo90_leads: staff full access" ON core.protocolo90_leads;
CREATE POLICY "core.protocolo90_leads: staff full access"
  ON core.protocolo90_leads FOR ALL TO authenticated
  USING ((SELECT public.is_internal_staff(auth.uid())))
  WITH CHECK ((SELECT public.is_internal_staff(auth.uid())));

DROP POLICY IF EXISTS "core.protocolo90_leads: cliente full access" ON core.protocolo90_leads;
CREATE POLICY "core.protocolo90_leads: cliente full access"
  ON core.protocolo90_leads FOR ALL TO authenticated
  USING (
    core.is_engagement_owner((SELECT auth.uid()), engagement_id)
    OR core.is_engagement_leader((SELECT auth.uid()), engagement_id)
  )
  WITH CHECK (
    core.is_engagement_owner((SELECT auth.uid()), engagement_id)
    OR core.is_engagement_leader((SELECT auth.uid()), engagement_id)
  );

DROP POLICY IF EXISTS "core.protocolo90_dias: staff full access" ON core.protocolo90_dias;
CREATE POLICY "core.protocolo90_dias: staff full access"
  ON core.protocolo90_dias FOR ALL TO authenticated
  USING ((SELECT public.is_internal_staff(auth.uid())))
  WITH CHECK ((SELECT public.is_internal_staff(auth.uid())));

DROP POLICY IF EXISTS "core.protocolo90_dias: cliente full access" ON core.protocolo90_dias;
CREATE POLICY "core.protocolo90_dias: cliente full access"
  ON core.protocolo90_dias FOR ALL TO authenticated
  USING (
    core.is_engagement_owner((SELECT auth.uid()), engagement_id)
    OR core.is_engagement_leader((SELECT auth.uid()), engagement_id)
  )
  WITH CHECK (
    core.is_engagement_owner((SELECT auth.uid()), engagement_id)
    OR core.is_engagement_leader((SELECT auth.uid()), engagement_id)
  );

GRANT SELECT, INSERT, UPDATE, DELETE ON core.protocolo90_config TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.protocolo90_leads  TO authenticated, service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON core.protocolo90_dias   TO authenticated, service_role;
