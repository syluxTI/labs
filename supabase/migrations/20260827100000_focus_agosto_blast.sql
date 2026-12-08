-- Disparo BRL FOCUS agosto/2026 (Brasília, 28–30/08) — funil de 3 mensagens.
--
-- Reaproveita leads.whatsapp_blast (uma linha por campaign+phone, campanha
-- 'focus_agosto'). Diferente da salus_agosto (um botão = um desfecho), aqui o
-- contato percorre etapas, no mesmo padrão de claim do leads.turbo_funnel:
--
--   1  template enviado (imagem + {{customer_name}} + 2 quick replies)
--   2  "Quero mais informações"/"1" → depoimento de empresário + botões
--   3  "Quero participar"/"1"       → lead no Clint + vídeo do Ravell + botões
--   4  "Quero participar"/"1"       → lead no Clint (se ainda não); fim, sem mensagem
--   "Não tenho interesse"/"2" em qualquer etapa → encerra em silêncio (opted_out_at)
--
-- Cada avanço é um UPDATE condicional (WHERE funnel_stage = N), que o Postgres
-- re-checa sob o row lock — retries da Meta nunca reenviam uma etapa. O lead
-- no Clint continua gateado por reply_sent_at (claim único), como na salus.

ALTER TABLE "leads"."whatsapp_blast"
  -- Última mensagem do funil enviada a este contato (1 = só o template).
  ADD COLUMN IF NOT EXISTS "funnel_stage" smallint NOT NULL DEFAULT 1
    CHECK ("funnel_stage" BETWEEN 1 AND 4),
  ADD COLUMN IF NOT EXISTS "funnel_stage_at" timestamptz,
  -- Clicou "Não tenho interesse" (ou digitou 2), em qualquer etapa.
  ADD COLUMN IF NOT EXISTS "opted_out_at" timestamptz;

COMMENT ON COLUMN "leads"."whatsapp_blast"."funnel_stage" IS
  'Campanhas com funil (focus_agosto): última etapa enviada, 1..4. Campanhas de resposta única ficam em 1.';
COMMENT ON COLUMN "leads"."whatsapp_blast"."funnel_stage_at" IS
  'Quando funnel_stage avançou pela última vez.';
COMMENT ON COLUMN "leads"."whatsapp_blast"."opted_out_at" IS
  'Contato pediu para sair (botão "Não tenho interesse" ou "2"). Trava os avanços do funil; nada é enviado.';
