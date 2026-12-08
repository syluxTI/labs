-- Maestro activity scope: thread business_id / product_id through activity_submissions
-- so paid users on multi-business / multi-product plans repeat scope-tagged activities
-- the right number of times.
--
-- Catalog: maestro.activity_definitions (activity_key → scope). Seeded with the
-- user-confirmed classification of the 16-week curriculum.
-- Submissions: nullable business_id and product_id added to maestro.activity_submissions.
--   - Event users keep NULL/NULL (they have no maestro.businesses/products rows).
--   - Paid users' historical rows are backfilled to their primary business/product.
--   - New rows are scoped by the frontend based on activity_definitions.scope.

-- ── 1. Activity scope enum + catalog ────────────────────────────────────────
CREATE TYPE maestro.activity_scope AS ENUM ('user', 'business', 'product');

CREATE TABLE maestro.activity_definitions (
  activity_key TEXT PRIMARY KEY,
  scope        maestro.activity_scope NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE maestro.activity_definitions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can read activity definitions"
  ON maestro.activity_definitions FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Admins manage activity definitions"
  ON maestro.activity_definitions FOR ALL
  USING (maestro.is_admin())
  WITH CHECK (maestro.is_admin());

CREATE TRIGGER trg_activity_definitions_touch_updated_at
  BEFORE UPDATE ON maestro.activity_definitions
  FOR EACH ROW EXECUTE FUNCTION maestro.tg_touch_updated_at();

-- ── 2. Seed the catalog ─────────────────────────────────────────────────────
INSERT INTO maestro.activity_definitions (activity_key, scope) VALUES
  -- Foundation (Week 1) + live event (user-scoped)
  ('bloco-1-prompt-inicial',                'user'),
  ('bloco-1-prompt-estruturado',            'user'),
  ('turing-event-chat',                     'user'),
  ('bloco-8-zmot-reveal',                   'user'),
  ('bloco-8-perfil-pessoal',                'user'),

  -- Branding (Week 2)
  ('bloco-2-audit-10-dimensoes',            'product'),
  ('bloco-2-iceberg-mapping',               'product'),
  ('bloco-3-missao',                        'business'),
  ('bloco-3-visao',                         'business'),
  ('bloco-3-valores',                       'business'),
  ('bloco-3-golden-circle',                 'product'),
  ('bloco-4-posicionamento',                'product'),
  ('bloco-4-cinco-formas',                  'product'),
  ('bloco-5-brand-story',                   'product'),
  ('bloco-5-tom-de-voz',                    'product'),
  ('bloco-5-personalidade',                 'product'),
  ('bloco-6-jornada-cliente',               'product'),
  ('bloco-6-touchpoints',                   'product'),
  ('bloco-7-calendario-conteudo',           'product'),
  ('bloco-9-impacto-branding',              'product'),

  -- Marketing (Week 3)
  ('mkt-bloco-1-diagnostico-empresario',    'product'),
  ('mkt-bloco-2-atrito-jornada',            'product'),
  ('mkt-bloco-3-swot',                      'product'),
  ('mkt-bloco-4-canais-midia',              'product'),
  ('mkt-bloco-4-ia-anuncios',               'product'),
  ('mkt-bloco-5-email-nutricao',            'product'),
  ('mkt-bloco-5-isca-digital',              'product'),
  ('mkt-bloco-5-oferta-irresistivel',       'product'),
  ('mkt-bloco-5-stack-marketing',           'business'),
  ('mkt-bloco-7-dashboard',                 'business'),

  -- Sales (Week 4)
  ('vendas-bloco-1-mapa-consciencia',       'business'),
  ('vendas-bloco-1-organograma',            'business'),
  ('vendas-bloco-3-icp',                    'product'),
  ('vendas-bloco-5-eisenhower',             'business'),
  ('vendas-bloco-5-time-comercial',         'business'),
  ('vendas-bloco-5-proxima-contratacao',    'business'),
  ('vendas-bloco-6-mapa-objecoes',          'product'),
  ('vendas-bloco-6-stack-tecnologia',       'business'),
  ('vendas-bloco-9-mql-sql-sla',            'product'),
  ('vendas-bloco-9-playbook-diagnostico',   'product'),
  ('vendas-bloco-10-regua-relacionamento',  'product'),

  -- IA Prática (Week 5)
  ('ia-bloco-2-radar-gargalos',             'business'),
  ('ia-bloco-3-blueprint-automacao',        'business'),
  ('ia-bloco-5-raio-x-pipeline',            'product'),
  ('ia-bloco-7-governanca-ia',              'business'),
  ('ia-bloco-7-maturidade-ia',              'business');

-- ── 3. Add business_id / product_id to activity_submissions ─────────────────
-- Nullable: NULL/NULL is valid for user-scoped activities and for event users
-- (who have no maestro.businesses/products rows). FK SET NULL on delete keeps
-- the submission history even if a business or product is later removed.
ALTER TABLE maestro.activity_submissions
  ADD COLUMN business_id UUID REFERENCES maestro.businesses(id) ON DELETE SET NULL,
  ADD COLUMN product_id  UUID REFERENCES maestro.products(id)  ON DELETE SET NULL;

CREATE INDEX idx_maestro_activity_submissions_business_id
  ON maestro.activity_submissions (business_id)
  WHERE business_id IS NOT NULL;

CREATE INDEX idx_maestro_activity_submissions_product_id
  ON maestro.activity_submissions (product_id)
  WHERE product_id IS NOT NULL;

-- Reading "what is this user's progress on activity X scoped by Y" is the
-- common query — index covers it for paid users.
CREATE INDEX idx_maestro_activity_submissions_user_key_business
  ON maestro.activity_submissions (user_id, activity_key, business_id)
  WHERE business_id IS NOT NULL;

CREATE INDEX idx_maestro_activity_submissions_user_key_product
  ON maestro.activity_submissions (user_id, activity_key, product_id)
  WHERE product_id IS NOT NULL;

-- ── 4. Backfill paid users' submissions ─────────────────────────────────────
-- Paid users had a single business + (optionally) single product backfilled in
-- the previous migration. Their historical submissions for business-scoped or
-- product-scoped activities point at that primary row. Event users have no
-- businesses/products, so this UPDATE simply doesn't match them — they keep
-- NULL/NULL, matching today's single-track curriculum.

UPDATE maestro.activity_submissions s
SET business_id = b.id
FROM maestro.activity_definitions d
JOIN maestro.businesses b ON b.is_primary
WHERE s.activity_key = d.activity_key
  AND d.scope = 'business'
  AND b.user_id = s.user_id
  AND s.business_id IS NULL;

UPDATE maestro.activity_submissions s
SET product_id = p.id
FROM maestro.activity_definitions d
JOIN maestro.products p ON p.is_primary
WHERE s.activity_key = d.activity_key
  AND d.scope = 'product'
  AND p.user_id = s.user_id
  AND s.product_id IS NULL;

-- ── 5. Comments ─────────────────────────────────────────────────────────────
COMMENT ON TABLE maestro.activity_definitions IS
  'Catalog of Maestro 16-week activities and their scope. Frontend reads scope to know whether a submission must be tagged with business_id or product_id, and how many times the activity multiplies for multi-business / multi-product paid users.';
COMMENT ON COLUMN maestro.activity_submissions.business_id IS
  'Set when the submission belongs to a specific business (scope=business activities). NULL for user-scoped activities and for event users.';
COMMENT ON COLUMN maestro.activity_submissions.product_id IS
  'Set when the submission belongs to a specific product (scope=product activities). NULL for user/business-scoped activities and for event users.';
