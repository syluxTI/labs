-- ============================================================================
-- Match: atualiza templates de email pra usar mailto CTA
-- ============================================================================
--
-- match_received e match_mutual passam a usar o CTA mailto: que abre o cliente
-- de email do dono já endereçado pro interessado, com subject pré-preenchido.
-- O helper match-templates faz fallback pra matches_url se reply_mailto_url
-- vier vazio (sender sem email, edge case).

BEGIN;

UPDATE match.notification_templates
SET
  intro = 'Olá! {{sender_name}} de {{sender_company}} demonstrou interesse no seu anúncio. Clique abaixo pra responder direto pelo seu email.',
  cta_label = 'Responder para {{sender_name}}',
  variables = '["sender_name","sender_company","matches_url","reply_mailto_url"]'::jsonb
WHERE key = 'match_received' AND channel = 'email';

UPDATE match.notification_templates
SET
  intro = 'Vocês dois demonstraram interesse no BRL Match. Clique abaixo pra responder pelo seu email.',
  cta_label = 'Responder para {{sender_name}}',
  variables = '["sender_name","sender_company","matches_url","reply_mailto_url"]'::jsonb
WHERE key = 'match_mutual' AND channel = 'email';

COMMIT;
