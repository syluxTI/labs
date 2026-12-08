-- ============================================================================
-- Match: templates de notificação ganham campos estruturados (email)
-- ============================================================================
--
-- A v1 da tabela armazenava HTML cru em `body`. Admin via raw HTML na UI de
-- edição. Pra deixar a edição WYSIWYG (preview clicável, sem HTML exposto),
-- quebramos o email em campos editáveis (title, intro, cta_label,
-- footer_note) — o wrapper visual fica fixo no edge function helper.
--
-- WhatsApp segue usando `body` (texto puro).

BEGIN;

ALTER TABLE match.notification_templates
  ADD COLUMN IF NOT EXISTS title       TEXT,
  ADD COLUMN IF NOT EXISTS intro       TEXT,
  ADD COLUMN IF NOT EXISTS cta_label   TEXT,
  ADD COLUMN IF NOT EXISTS footer_note TEXT;

-- Popular emails existentes a partir do conteúdo atual.
-- Idempotente: só sobrescreve onde title ainda é NULL.

UPDATE match.notification_templates SET
  title       = 'Você recebeu um match',
  intro       = 'No BRL Match alguém demonstrou interesse no seu perfil:',
  cta_label   = 'Ver no BRL Match',
  footer_note = 'Você está recebendo este email porque seu perfil está publicado no BRL Match.'
WHERE key = 'match_received' AND channel = 'email' AND title IS NULL;

UPDATE match.notification_templates SET
  title       = 'Match mútuo!',
  intro       = 'Vocês dois demonstraram interesse — comece a conversa:',
  cta_label   = 'Ver no BRL Match',
  footer_note = 'Você está recebendo este email porque seu perfil está publicado no BRL Match.'
WHERE key = 'match_mutual' AND channel = 'email' AND title IS NULL;

UPDATE match.notification_templates SET
  title       = 'Sua indicação se cadastrou!',
  intro       = 'Olá {{referrer_name}}, alguém entrou no BRL Match pelo seu link:',
  cta_label   = 'Ver minhas indicações',
  footer_note = 'Você está recebendo este email porque seu link de indicação BRL Match foi usado.'
WHERE key = 'referral_joined' AND channel = 'email' AND title IS NULL;

-- Email agora deriva o corpo dos campos estruturados; body é opcional pra
-- email (whatsapp ainda usa).
ALTER TABLE match.notification_templates
  ALTER COLUMN body DROP NOT NULL;

COMMIT;
