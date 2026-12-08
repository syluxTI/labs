-- BRL-349 — feed de notificações também no CORE (equipe interna).
--
-- Generaliza `vanguard.cs_notification_state` com uma dimensão de PRODUTO,
-- para que os cursores de "lido" (last_seen_at) e "dispensado"
-- (dismissed_keys) do CORE e do Vanguard não se misturem para o mesmo
-- usuário. Antes: 1 linha por usuário. Agora: 1 linha por usuário por produto.
--
-- Idempotente (drop-if-exists antes de cada add) — seguro no supabase:reset
-- e num eventual replay.

alter table vanguard.cs_notification_state
  add column if not exists product text not null default 'vanguard';

-- Troca a PK de (user_id) para (user_id, product). As linhas já existentes
-- assumem product='vanguard' pelo default acima, então a nova PK não colide.
alter table vanguard.cs_notification_state
  drop constraint if exists cs_notification_state_pkey;

alter table vanguard.cs_notification_state
  add constraint cs_notification_state_pkey primary key (user_id, product);

-- Restringe aos produtos conhecidos.
alter table vanguard.cs_notification_state
  drop constraint if exists cs_notification_state_product_chk;

alter table vanguard.cs_notification_state
  add constraint cs_notification_state_product_chk
  check (product in ('vanguard', 'core'));

-- As policies de RLS existentes filtram por `user_id = auth.uid()` e seguem
-- válidas — a coluna `product` não muda a autorização (o dono continua lendo
-- e escrevendo só as próprias linhas, agora uma por produto).
