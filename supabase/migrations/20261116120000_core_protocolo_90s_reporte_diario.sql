ALTER TABLE core.protocolo90_config
  ADD COLUMN IF NOT EXISTS coordenador text NOT NULL DEFAULT '' CHECK (char_length(coordenador) <= 60),
  ADD COLUMN IF NOT EXISTS gestor      text NOT NULL DEFAULT '' CHECK (char_length(gestor) <= 60);

COMMENT ON TABLE core.protocolo90_config IS
  'Protocolo 90s (CORE, visão do cliente): equipe na ordem da escada de atendimento, quem coordena e lança o dia, quem confere, meta diária de agendamentos e rituais do dia. Uma linha por acompanhamento.';

ALTER TABLE core.protocolo90_dias
  RENAME COLUMN nota TO gargalo;

ALTER TABLE core.protocolo90_dias
  ALTER COLUMN conferido DROP DEFAULT,
  ALTER COLUMN conferido TYPE text USING (CASE WHEN conferido THEN 'ok' ELSE '' END),
  ALTER COLUMN conferido SET DEFAULT '';

ALTER TABLE core.protocolo90_dias
  ADD CONSTRAINT protocolo90_dias_conferido_chk CHECK (conferido IN ('', 'ok', 'div'));

ALTER TABLE core.protocolo90_dias
  ADD COLUMN IF NOT EXISTS responsavel text    NOT NULL DEFAULT '' CHECK (char_length(responsavel) <= 60),
  ADD COLUMN IF NOT EXISTS meta        integer NOT NULL DEFAULT 0 CHECK (meta >= 0 AND meta <= 10000),
  ADD COLUMN IF NOT EXISTS ausencias   text    NOT NULL DEFAULT '' CHECK (char_length(ausencias) <= 400),
  ADD COLUMN IF NOT EXISTS in_wpp      integer NOT NULL DEFAULT 0 CHECK (in_wpp >= 0),
  ADD COLUMN IF NOT EXISTS in_tel      integer NOT NULL DEFAULT 0 CHECK (in_tel >= 0),
  ADD COLUMN IF NOT EXISTS in_site     integer NOT NULL DEFAULT 0 CHECK (in_site >= 0),
  ADD COLUMN IF NOT EXISTS in_out      integer NOT NULL DEFAULT 0 CHECK (in_out >= 0),
  ADD COLUMN IF NOT EXISTS sla_ok      integer NOT NULL DEFAULT 0 CHECK (sla_ok >= 0),
  ADD COLUMN IF NOT EXISTS esp5        integer NOT NULL DEFAULT 0 CHECK (esp5 >= 0),
  ADD COLUMN IF NOT EXISTS lig_p       integer NOT NULL DEFAULT 0 CHECK (lig_p >= 0),
  ADD COLUMN IF NOT EXISTS lig_r       integer NOT NULL DEFAULT 0 CHECK (lig_r >= 0),
  ADD COLUMN IF NOT EXISTS amostras    integer[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS t_q         integer NOT NULL DEFAULT 0 CHECK (t_q >= 0),
  ADD COLUMN IF NOT EXISTS t_m         integer NOT NULL DEFAULT 0 CHECK (t_m >= 0),
  ADD COLUMN IF NOT EXISTS t_f         integer NOT NULL DEFAULT 0 CHECK (t_f >= 0),
  ADD COLUMN IF NOT EXISTS t_qa        integer NOT NULL DEFAULT 0 CHECK (t_qa >= 0),
  ADD COLUMN IF NOT EXISTS f_qual      integer NOT NULL DEFAULT 0 CHECK (f_qual >= 0),
  ADD COLUMN IF NOT EXISTS f_ofer      integer NOT NULL DEFAULT 0 CHECK (f_ofer >= 0),
  ADD COLUMN IF NOT EXISTS f_ag        integer NOT NULL DEFAULT 0 CHECK (f_ag >= 0),
  ADD COLUMN IF NOT EXISTS f_perd      integer NOT NULL DEFAULT 0 CHECK (f_perd >= 0),
  ADD COLUMN IF NOT EXISTS perdas      jsonb   NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS pessoas     jsonb   NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS pendentes   jsonb   NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS funcionou   text    NOT NULL DEFAULT '' CHECK (char_length(funcionou) <= 2000),
  ADD COLUMN IF NOT EXISTS acoes       text    NOT NULL DEFAULT '' CHECK (char_length(acoes) <= 2000),
  ADD COLUMN IF NOT EXISTS aud_qtd     integer NOT NULL DEFAULT 0 CHECK (aud_qtd >= 0),
  ADD COLUMN IF NOT EXISTS aud_nota    numeric(3,1) NOT NULL DEFAULT 0 CHECK (aud_nota >= 0 AND aud_nota <= 8);

COMMENT ON TABLE core.protocolo90_dias IS
  'Protocolo 90s: o Reporte Diário de um acompanhamento, um registro por dia lançado (entrada de leads, velocidade, temperatura, funil, agenda, por pessoa, pendentes, leitura do dia e conferência da gestão).';
