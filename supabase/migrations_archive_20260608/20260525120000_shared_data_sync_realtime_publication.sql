-- ============================================================================
-- Realtime publication: shared tables como fonte única de verdade
-- ============================================================================
--
-- Regra suprema: shared.companies / shared.profiles / shared.product_access /
-- public.company_contacts são lidos por múltiplos produtos (Vanguard, Match,
-- Core, Maestro). Adicionar essas tabelas à publication `supabase_realtime`
-- faz com que INSERT/UPDATE/DELETE sejam streamados pros clients em tempo
-- real. O frontend (useSharedDataSync) invalida os query keys correspondentes
-- pra que toda view aberta atualize sem refresh.
--
-- RLS continua aplicado: o usuário só recebe eventos das rows que ele pode
-- selecionar.
--
-- Idempotente: pula tabela que já está na publication.

DO $$
DECLARE
  t_schema text;
  t_name text;
  targets text[][] := ARRAY[
    ARRAY['shared', 'companies'],
    ARRAY['shared', 'profiles'],
    ARRAY['shared', 'product_access'],
    ARRAY['public', 'company_contacts']
  ];
  i int;
BEGIN
  FOR i IN 1 .. array_upper(targets, 1) LOOP
    t_schema := targets[i][1];
    t_name := targets[i][2];
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = t_schema AND tablename = t_name
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE %I.%I', t_schema, t_name);
    END IF;
  END LOOP;
END $$;
