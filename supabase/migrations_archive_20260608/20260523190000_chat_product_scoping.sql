-- Isola threads de chat por produto (Vanguard vs CORE).
--
-- Até hoje, public.chat_messages e public.chat_participants eram
-- chaveados apenas por company_id, então se uma empresa tivesse
-- engagement nos dois produtos, as threads se misturavam. Adiciona
-- coluna `product` em ambas as tabelas com default 'vanguard' (todo
-- chat histórico era do Vanguard) e atualiza o índice unique de
-- participants pra incluir produto.
--
-- Isolamento é feito no nível de query da aplicação
-- (.eq('product', X)). RLS continua igual — apenas controla quem
-- ENXERGA mensagens da company. Suficiente porque staff é trusted.

ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS product TEXT NOT NULL DEFAULT 'vanguard'
    CHECK (product IN ('vanguard','core'));

ALTER TABLE public.chat_participants
  ADD COLUMN IF NOT EXISTS product TEXT NOT NULL DEFAULT 'vanguard'
    CHECK (product IN ('vanguard','core'));

-- Índices de query: filtragem comum é (company_id, product) ou
-- (product, sender_type, is_read) pra contagem de não-lidas por produto.
CREATE INDEX IF NOT EXISTS idx_chat_messages_company_product
  ON public.chat_messages (company_id, product);

CREATE INDEX IF NOT EXISTS idx_chat_messages_product_unread
  ON public.chat_messages (product, sender_type, is_read)
  WHERE is_read = false;

-- Unique parcial em chat_participants: um user pode estar ativo no
-- mesmo (company_id) duas vezes desde que produtos sejam diferentes.
-- Drop+recreate porque a versão antiga não incluía product.
DROP INDEX IF EXISTS public.idx_chat_participants_active;
CREATE UNIQUE INDEX idx_chat_participants_active
  ON public.chat_participants (company_id, user_id, product)
  WHERE left_at IS NULL;
