-- ============================================================================
-- Match: WhatsApp templates ganham CTA wa.me
-- ============================================================================
--
-- A mensagem WhatsApp enviada pro dono passa a incluir um link wa.me
-- pré-composto apontando pro sender. Ao clicar, abre WhatsApp já endereçado
-- com texto inicial referenciando o anúncio. O edge function match-notify
-- monta o link e injeta via {{wa_me_link}}.

BEGIN;

UPDATE match.notification_templates
SET
  body = E'🤝 *Você recebeu um match no BRL Match!*\n\n*{{sender_name}}* de *{{sender_company}}* demonstrou interesse no seu perfil.\n{{product_text}}{{contacts_text}}\n\n👉 Falar com {{sender_name}} agora: {{wa_me_link}}\n\nOu veja no app: {{matches_url}}',
  variables = '["sender_name","sender_company","product_text","contacts_text","wa_me_link","matches_url"]'::jsonb
WHERE key = 'match_received' AND channel = 'whatsapp';

UPDATE match.notification_templates
SET
  body = E'🎉 *Match mútuo no BRL Match!*\n\nVocês dois demonstraram interesse. *{{sender_name}}* de *{{sender_company}}* tá pronto pra conversar.\n{{product_text}}{{contacts_text}}\n\n👉 Falar com {{sender_name}} agora: {{wa_me_link}}\n\nOu veja no app: {{matches_url}}',
  variables = '["sender_name","sender_company","product_text","contacts_text","wa_me_link","matches_url"]'::jsonb
WHERE key = 'match_mutual' AND channel = 'whatsapp';

COMMIT;
