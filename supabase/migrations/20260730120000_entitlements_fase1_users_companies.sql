-- Unificação de entitlements — Fase 1 (TI-390):
-- shared.company_products → shared.users_companies (pertença sem produto).
--
-- A tabela deixa de ser "empresa↔usuário↔PRODUTO" e vira só a PERTENÇA
-- "esse usuário pertence a essa empresa", alinhada à co-propriedade dinâmica
-- (mig 20260626160000: membro herda TODOS os produtos do dono, dinamicamente).
-- O gate de acesso continua por usuário via shared.product_access — isso só
-- muda na Fase 2 (rebuild de company_entitlements).
--
-- Decisões da Fase 0 (work-log 2026-07-29-plano-unificacao-entitlements.md):
--   * sem is_primary — a distinção dono↔membro não é preservada aqui;
--   * nada é backfillado de company_members: dos 646 pares exclusivos, 212 são
--     carteira de staff (regra: staff não vira co-dono), 428 são os mesmos
--     donos que o backfill de profiles.company_id já traz, e os 2 restantes
--     são resíduos (conta de teste + marcobalduino, decidido descartar);
--   * os 37 product_access ativos de usuários sem empresa são 14 staff + 1
--     conta de teste — nenhum cliente real precisa de caminho por-usuário.
--
-- Em prod (medido 2026-07-29): 835 linhas → 479 pares após dedup → ~907 após
-- o backfill dos 428 donos de profiles.company_id.
--
-- Uma view de compat shared.company_products (security_invoker, sem product)
-- mantém as leituras legadas — funções de banco e clientes antigos leem só
-- (company_id, user_id). Quem ESCREVIA com product é reescrito aqui
-- (create_my_company, trigger dw_profile_company_*) ou no mesmo PR
-- (AdminEmpresas, maestro-enroll, salus-enroll).

-- ---------------------------------------------------------------------------
-- (00) Locks upfront, em ordem canônica (profiles primeiro). A 1ª aplicação
--      em prod (2026-07-30 19:36Z) morreu em deadlock 40P01: a transação já
--      segurava o lock exclusivo de company_products (rename) e pediu o de
--      profiles (drop do trigger dw_*), enquanto uma query do app fazia o
--      caminho inverso. Adquirir TUDO de uma vez elimina a ordem AB-BA; a
--      migração espera os locks em fila e roda sem pedir lock novo no meio.
-- ---------------------------------------------------------------------------
-- Em DO block: o runner pode aplicar statements em autocommit (reset local),
-- onde LOCK nu falha; dentro da transação única do apply de prod, os locks
-- adquiridos aqui persistem até o commit da migração.
DO $lock$ BEGIN
  LOCK TABLE shared.profiles, shared.company_products, shared.product_access
    IN ACCESS EXCLUSIVE MODE;
END $lock$;

-- ---------------------------------------------------------------------------
-- (0) Snapshot em quarantine ANTES do dedup + drop de product: as tríades
--     (company_id, user_id, product) são destruídas de forma irrecuperável e
--     não são 100% re-deriváveis de product_access ("usuário tem produto X" é
--     recuperável; "esse vínculo era escopado a maestro nessa empresa" não).
--     Padrão 20260707120000: ~30 dias sem regressão em prod → drop definitivo
--     (na Fase 2, junto com a remoção da view de compat).
-- ---------------------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS quarantine;

CREATE TABLE IF NOT EXISTS quarantine._shared_company_products_fase1_20260730 AS
  SELECT * FROM shared.company_products;
COMMENT ON TABLE quarantine._shared_company_products_fase1_20260730 IS
  'TI-390 (entitlements Fase 1): snapshot integral de shared.company_products antes do dedup + DROP COLUMN product + rename para users_companies (2026-07-30). Preserva as tríades (company_id, user_id, product). Política: ~30 dias sem regressão em prod → drop definitivo.';

-- ---------------------------------------------------------------------------
-- (1) Dedup: 1 linha por (company_id, user_id), preservando a mais antiga.
-- ---------------------------------------------------------------------------
WITH ranked AS (
  SELECT ctid,
         row_number() OVER (
           PARTITION BY company_id, user_id
           ORDER BY granted_at ASC NULLS LAST, product::text ASC
         ) AS rn
  FROM shared.company_products
)
DELETE FROM shared.company_products cp
USING ranked r
WHERE cp.ctid = r.ctid AND r.rn > 1;

-- ---------------------------------------------------------------------------
-- (2) Drop da coluna product + nova PK (company_id, user_id).
--     O índice company_products_user_product_idx cai junto com a coluna.
-- ---------------------------------------------------------------------------
ALTER TABLE shared.company_products DROP CONSTRAINT company_products_pkey;
ALTER TABLE shared.company_products DROP COLUMN product;

-- ---------------------------------------------------------------------------
-- (3) Rename para users_companies + constraints/policies/índice coerentes.
-- ---------------------------------------------------------------------------
ALTER TABLE shared.company_products RENAME TO users_companies;

ALTER TABLE shared.users_companies
  ADD CONSTRAINT users_companies_pkey PRIMARY KEY (company_id, user_id);

ALTER TABLE shared.users_companies
  RENAME CONSTRAINT company_products_company_id_fkey TO users_companies_company_id_fkey;
ALTER TABLE shared.users_companies
  RENAME CONSTRAINT company_products_user_id_fkey TO users_companies_user_id_fkey;
ALTER TABLE shared.users_companies
  RENAME CONSTRAINT company_products_granted_by_fkey TO users_companies_granted_by_fkey;

CREATE INDEX users_companies_user_id_idx ON shared.users_companies (user_id);

ALTER POLICY "company_products: read own" ON shared.users_companies
  RENAME TO "users_companies: read own";
ALTER POLICY "company_products: staff manage" ON shared.users_companies
  RENAME TO "users_companies: staff manage";

COMMENT ON TABLE shared.users_companies IS
  'Pertença usuário↔empresa (Fase 1 da unificação de entitlements, TI-390). Substitui shared.company_products: sem coluna product — membro herda os produtos do dono dinamicamente (co-propriedade, mig 20260626160000). Inclui os donos (backfill de profiles.company_id); o gate de acesso segue em product_access até a Fase 2.';

-- ---------------------------------------------------------------------------
-- (4) Backfill dos donos: todo profiles.company_id vira linha de pertença.
--     (Em prod, +428 pares que só existiam via profiles.company_id.)
-- ---------------------------------------------------------------------------
INSERT INTO shared.users_companies (company_id, user_id)
SELECT pr.company_id, pr.id
  FROM shared.profiles pr
 WHERE pr.company_id IS NOT NULL
ON CONFLICT (company_id, user_id) DO NOTHING;

-- ---------------------------------------------------------------------------
-- (5) View de compat para leitores legados (funções de banco e front antigo
--     leem apenas company_id/user_id). security_invoker: a RLS de
--     users_companies vale para quem consulta. Auto-atualizável — writes sem
--     product passam, mas upsert (ON CONFLICT) não funciona em view: todos os
--     escritores foram apontados para users_companies neste PR.
-- ---------------------------------------------------------------------------
CREATE VIEW shared.company_products
WITH (security_invoker = true) AS
  SELECT company_id, user_id, granted_at, granted_by
    FROM shared.users_companies;

ALTER VIEW shared.company_products OWNER TO postgres;
GRANT SELECT, INSERT, UPDATE, DELETE ON shared.company_products TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON shared.company_products TO service_role;

COMMENT ON VIEW shared.company_products IS
  'Compat (Fase 1, TI-390): espelho de shared.users_companies sem a coluna product. Remover na Fase 2, junto com o repoint das funções que ainda leem company_products.';

-- ---------------------------------------------------------------------------
-- (6) Triggers dual-write.
--     dw_product_access_to_company_products morre: ele só espelhava o grant
--     para a empresa primária do usuário, pertença que o trigger de perfil
--     abaixo + o backfill (4) já garantem sem depender de produto.
--     dw_profile_company_to_company_products vira dw_profile_company_to_
--     users_companies: vincular empresa primária = 1 linha de pertença,
--     independente de o usuário ter produtos ativos.
-- ---------------------------------------------------------------------------
DROP TRIGGER IF EXISTS "dw_product_access_to_company_products" ON shared.product_access;
DROP FUNCTION IF EXISTS shared.dw_product_access_to_company_products();

DROP TRIGGER IF EXISTS "dw_profile_company_to_company_products" ON shared.profiles;
DROP FUNCTION IF EXISTS shared.dw_profile_company_to_company_products();

CREATE OR REPLACE FUNCTION shared.dw_profile_company_to_users_companies() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'shared', 'public', 'pg_temp'
    AS $$
BEGIN
  IF NEW.company_id IS NULL THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'UPDATE' AND NEW.company_id IS NOT DISTINCT FROM OLD.company_id THEN
    RETURN NEW;
  END IF;

  INSERT INTO shared.users_companies (company_id, user_id)
  VALUES (NEW.company_id, NEW.id)
  ON CONFLICT (company_id, user_id) DO NOTHING;

  RETURN NEW;
END;
$$;

ALTER FUNCTION shared.dw_profile_company_to_users_companies() OWNER TO postgres;

CREATE TRIGGER "dw_profile_company_to_users_companies"
  AFTER INSERT OR UPDATE OF "company_id" ON shared.profiles
  FOR EACH ROW EXECUTE FUNCTION shared.dw_profile_company_to_users_companies();

-- ---------------------------------------------------------------------------
-- (7) create_my_company: a pertença da empresa adicional vira 1 linha em
--     users_companies. Cai a exigência de "ao menos um produto ativo" — ela
--     só existia porque product era NOT NULL; no modelo de pertença a linha
--     não depende de produto.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_my_company(
  p_name text,
  p_segment text DEFAULT NULL,
  p_services_description text DEFAULT NULL,
  p_website text DEFAULT NULL,
  p_cnpj text DEFAULT NULL
) RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'shared', 'public', 'pg_temp'
    AS $$
DECLARE
  v_id      uuid;
  v_primary uuid;
  v_cnpj    text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF COALESCE(btrim(p_name), '') = '' THEN
    RAISE EXCEPTION 'nome da empresa é obrigatório';
  END IF;

  -- CNPJ opcional: normaliza para 14 dígitos e barra duplicata ANTES do
  -- insert (a checagem precisa do security definer — RLS esconde as
  -- companies dos outros usuários).
  v_cnpj := NULLIF(regexp_replace(COALESCE(p_cnpj, ''), '\D', '', 'g'), '');
  IF v_cnpj IS NOT NULL THEN
    IF length(v_cnpj) <> 14 THEN
      RAISE EXCEPTION 'CNPJ inválido (14 dígitos)'
        USING ERRCODE = 'check_violation';
    END IF;
    IF EXISTS (SELECT 1 FROM shared.companies c WHERE c.cnpj = v_cnpj) THEN
      RAISE EXCEPTION 'este CNPJ já possui cadastro na plataforma'
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  SELECT company_id INTO v_primary FROM shared.profiles WHERE id = auth.uid();

  -- Nome repetido entre as empresas do próprio usuário = duplicata acidental.
  IF EXISTS (
    SELECT 1 FROM shared.companies c
    WHERE lower(btrim(c.name)) = lower(btrim(p_name))
      AND (c.id = v_primary
           OR EXISTS (SELECT 1 FROM shared.users_companies uc
                       WHERE uc.company_id = c.id AND uc.user_id = auth.uid()))
  ) THEN
    RAISE EXCEPTION 'você já está vinculado a uma empresa com esse nome'
      USING ERRCODE = 'check_violation';
  END IF;

  INSERT INTO shared.companies (name, cnpj, segment, services_description, website,
                                source, journey_status, is_active)
  VALUES (btrim(p_name), v_cnpj, p_segment, p_services_description, p_website,
          'conta', 'client_registered', false)
  RETURNING id INTO v_id;

  IF v_primary IS NULL THEN
    -- Vira a empresa primária; o trigger dw_profile_company_to_users_companies
    -- cria a linha de pertença.
    UPDATE shared.profiles SET company_id = v_id WHERE id = auth.uid();
  ELSE
    INSERT INTO shared.users_companies (company_id, user_id)
    VALUES (v_id, auth.uid())
    ON CONFLICT (company_id, user_id) DO NOTHING;
  END IF;

  RETURN v_id;
END;
$$;

COMMENT ON FUNCTION public.create_my_company IS
  'Criação de empresa pelo próprio usuário (/selecionar-empresa): cria a empresa (fora do pipeline CS) e associa o usuário — primária via profiles.company_id quando não há uma, senão pertença em shared.users_companies (Fase 1 entitlements, TI-390). p_cnpj opcional com checagem de duplicata.';
