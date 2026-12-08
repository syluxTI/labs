-- Realtime no lugar do polling das notificações (chat + CORE)
--
-- Medição que motivou: com a aba parada numa página do CORE, o app fazia ~12
-- requisições por minuto para sempre — `core_unread_companies_for_me` a cada
-- 10s, e `useCoreNotifications` a cada 15s puxando `engagements.select('*')`
-- inteiro. Trocar o gatilho de timer por evento derruba isso para ~0 em
-- repouso e ainda entrega a notificação mais rápido (evento vs. até 15s).
--
-- Nenhuma das tabelas envolvidas estava na publicação `supabase_realtime`,
-- então assinar não recebia evento nenhum.
--
-- Aproveita para consertar um buraco silencioso: `useSharedDataSync` assina
-- `shared.users_companies` e `shared.company_entitlements` desde as migrações
-- de entitlements (20260730120000 / 20260730150000), mas essas tabelas nunca
-- foram publicadas — dois dos cinco canais de sincronização entre produtos
-- estavam mortos sem ninguém notar.
--
-- REPLICA IDENTITY fica no default (chave primária): os eventos que importam
-- aqui são INSERT/UPDATE, que já trazem a linha nova. FULL só serviria para
-- ler a linha antiga em UPDATE/DELETE e dobraria o volume de WAL.
--
-- RLS continua valendo: o Realtime avalia as policies por assinante, então o
-- CS só recebe evento de linha que ele já podia SELECT.

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN
    SELECT * FROM (VALUES
      -- Chat: alimenta o badge de não-lidas e o toaster de mensagem nova,
      -- nos dois produtos (CORE e Vanguard leem a mesma tabela).
      ('public', 'chat_messages'),
      -- Notificações do CORE: "cliente agendou uma reunião" e
      -- "cliente enviou um documento".
      ('core', 'meetings'),
      ('core', 'onboarding_documents'),
      -- Canais já assinados pelo useSharedDataSync que nunca funcionaram.
      ('shared', 'users_companies'),
      ('shared', 'company_entitlements')
    ) AS v(sch, tbl)
  LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = t.sch
        AND tablename = t.tbl
    ) THEN
      EXECUTE format(
        'ALTER PUBLICATION supabase_realtime ADD TABLE %I.%I',
        t.sch, t.tbl
      );
    END IF;
  END LOOP;
END
$$;
