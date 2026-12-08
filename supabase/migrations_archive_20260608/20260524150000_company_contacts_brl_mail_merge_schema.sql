-- ============================================================================
-- BRL Mail merge: schema base no BRL-Labs
-- ============================================================================
--
-- Espelha o modelo do BRL Mail no contato do BRL-Labs:
--   - public.company_contacts ganha `last_name` (sobrenome) e
--     `custom_fields jsonb` (mirror direto da coluna custom_fields do BRL Mail).
--   - Cria public.contacts_intake_pending pra contatos do BRL Mail que ainda
--     não batem com nada (sem profile e sem company_contact) — CS revisa e
--     converte manualmente.
--
-- Convenção custom_fields:
--   { "cpf": "123.456.789-00", "faturamento": "1500000", ...,
--     "_formats": { "cpf": "text", "faturamento": "currency", ... } }
-- _formats é inferido na importação por heurística no nome da chave.

BEGIN;

ALTER TABLE public.company_contacts
  ADD COLUMN IF NOT EXISTS last_name     text,
  ADD COLUMN IF NOT EXISTS custom_fields jsonb NOT NULL DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.company_contacts.custom_fields IS
  'Mirror do BRL Mail: { key: "value", ..., _formats: { key: "text|long_text|number|currency|date|url|email|phone" } }. Inferido na importação inicial; admin pode editar quando UI permitir.';

CREATE TABLE IF NOT EXISTS public.contacts_intake_pending (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source                text NOT NULL DEFAULT 'brl_mail',
  list_name             text,
  email                 text NOT NULL,
  name                  text,
  last_name             text,
  phone                 text,
  company_text          text,
  custom_fields         jsonb NOT NULL DEFAULT '{}'::jsonb,
  imported_at           timestamptz NOT NULL DEFAULT now(),
  reviewed_by           uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reviewed_at           timestamptz,
  conversion_company_id uuid REFERENCES shared.companies(id) ON DELETE SET NULL,
  conversion_contact_id uuid REFERENCES public.company_contacts(id) ON DELETE SET NULL,
  notes                 text,
  UNIQUE (source, email)
);

COMMENT ON TABLE public.contacts_intake_pending IS
  'Contatos importados do BRL Mail que ainda não foram vinculados a uma empresa/contato no BRL-Labs. CS revisa e converte caso a caso.';

ALTER TABLE public.contacts_intake_pending ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admin manages contact intake"
  ON public.contacts_intake_pending FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::public.app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::public.app_role));

GRANT SELECT, INSERT, UPDATE, DELETE ON public.contacts_intake_pending
  TO authenticated, service_role;

COMMIT;
