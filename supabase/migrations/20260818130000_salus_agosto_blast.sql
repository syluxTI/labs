-- Disparo Salus agosto/2026 — campanha de template MM Lite + funil de resposta.
--
-- Reaproveita leads.whatsapp_blast (uma linha por campaign+phone). A campanha
-- 'salus_agosto' difere da 'salus_sao_paulo_junho' no que acontece DEPOIS do
-- template: o contato responde por um dos dois botões do template, e cada
-- botão tem um desfecho próprio —
--
--   "Tenho interesse"        → mensagem de espera + contato criado no Clint na
--                              fase SDR + tag disparo_salus_agosto
--   "Não tenho interesse"    → mensagem de despedida; sai da lista
--
-- As colunas abaixo registram esse desfecho. As de etapa 1 (template_*) e as de
-- resposta (replied_at, reply_sent_at, clint_contact_id...) já existem na
-- tabela original e são reaproveitadas como estão.

ALTER TABLE "leads"."whatsapp_blast"
  -- Qual botão o contato clicou. NULL = ainda não respondeu, ou respondeu com
  -- texto livre (que não avança o funil).
  ADD COLUMN IF NOT EXISTS "reply_outcome" text
    CHECK ("reply_outcome" IN ('interested', 'not_interested')),
  -- Deal criado no Clint (só para quem clicou "Tenho interesse").
  ADD COLUMN IF NOT EXISTS "clint_deal_id" text,
  ADD COLUMN IF NOT EXISTS "clint_deal_at" timestamptz;

COMMENT ON COLUMN "leads"."whatsapp_blast"."reply_outcome" IS
  'Botão clicado no template: interested | not_interested. NULL = sem resposta ou resposta em texto livre.';
COMMENT ON COLUMN "leads"."whatsapp_blast"."clint_deal_id" IS
  'Deal criado no Clint na fase SDR quando o contato clica "Tenho interesse".';

-- O webhook resolve o contato pelo TELEFONE, sem saber a campanha de antemão —
-- a chave única é (campaign, phone), cujo índice não serve para essa busca.
-- Sem este índice cada mensagem recebida vira um seq scan na tabela inteira.
CREATE INDEX IF NOT EXISTS "whatsapp_blast_phone_idx"
  ON "leads"."whatsapp_blast" ("phone");
