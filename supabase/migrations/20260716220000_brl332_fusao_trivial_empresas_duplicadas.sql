-- BRL-332 — Fase 1: fusão das 11 duplicatas triviais de shared.companies.
--
-- Cada par (duplicata → canônica) tem um único dono em todas as fontes de
-- vínculo; a canônica é a linha original (mais antiga, com dono/engagement) e a
-- duplicata é a cópia inativa criada pelo import maestro de 2026-07-14, que não
-- deduplicou contra as empresas existentes.
--
-- Em prod as duplicatas são referenciadas apenas por: maestro.products,
-- shared.company_entitlements, shared.company_products e vanguard.company_data
-- (levantamento de 2026-07-16). Ainda assim, o passo final varre TODAS as FKs
-- que apontam para shared.companies e aborta se sobrar referência — se um novo
-- vínculo surgir entre o levantamento e o deploy, a migração falha em vez de
-- órfanar dados. Antes da remoção, as linhas duplicadas são preservadas em
-- quarantine._shared_companies_brl332_20260716 (expurgo futuro, padrão
-- 20260707120000). Idempotente: sem as duplicatas (ex.: banco local), é no-op.

DO $$
DECLARE
  par record;
  fk record;
  restantes bigint;
BEGIN
  CREATE TEMP TABLE fusao_brl332 (dup_id uuid PRIMARY KEY, canon_id uuid NOT NULL) ON COMMIT DROP;
  INSERT INTO fusao_brl332 (dup_id, canon_id) VALUES
    ('162da751-7cb8-4d15-808c-0eabc471e8db', '50a5f114-3e48-4e7d-8855-5ff05727a6c1'), -- Cairo Rezende Advocacia
    ('fb9cc5a7-55f0-4731-979a-6956fb2a5010', 'b7044203-ce9d-4564-828a-563cb8964379'), -- Cimos Engenharia
    ('571b82c4-19f4-41e0-b18d-94f69d406455', '4a1b2e5a-d0ed-422b-8dae-bbdc4102df92'), -- Circuito Solar
    ('30263333-b22d-41de-b5c2-0f9e50665f9d', 'af9303fa-6dfe-4a7f-a84e-4b69b420f141'), -- Clínica Dra. Kelly Castro
    ('25eb1b56-563a-4250-aecc-6a3a10137f4d', '7ff54f27-1576-470d-b6b9-815b35f5d6b0'), -- Clínica Pelvi
    ('c7b42b20-7445-4c3f-9472-61f747492aa9', '11519016-b602-4477-b485-1ae9db4796b6'), -- Clínica Synergie
    ('f5240e33-3689-495e-af6a-8442f78edce4', '568263b1-0288-4ec9-a4e2-0caaea5cca7c'), -- Instituto Casulo
    ('9f5c35c2-ee3d-4582-ab57-16a6e817fc1e', 'c75cfa6d-2593-4936-84c0-5dddb313c867'), -- MASO Clinique
    ('e29a0530-7380-4bc0-9c9d-d5d307e29ef8', '323edf65-039d-4fbe-a358-ad2540582713'), -- Rio Claro Investimentos
    ('07c19806-39e8-4452-ba55-a1069481a223', 'deb277ec-4b11-488b-aef1-c3a391d57fb9'), -- Toninho Contabilidade
    ('260107c4-823d-4307-8d2d-207db9b0200e', '3b728dc7-a4a7-4432-b032-41831a06ee91'); -- VIPCARE

  -- Só funde pares cuja duplicata E canônica existem (no-op em bancos sem os dados).
  DELETE FROM fusao_brl332 f
  WHERE NOT EXISTS (SELECT 1 FROM shared.companies c WHERE c.id = f.dup_id)
     OR NOT EXISTS (SELECT 1 FROM shared.companies c WHERE c.id = f.canon_id);

  -- 1. shared.company_products (PK company_id,user_id,product): move o que a
  --    canônica não tem; o restante é redundante e cai junto com a duplicata.
  --    PRECISA vir antes de maestro.products: o trigger
  --    maestro.tg_products_sync_user_id (BEFORE UPDATE OF company_id) resolve o
  --    assinante da empresa destino via profiles.company_id ∪ company_products,
  --    então a canônica já deve ter os vínculos do dono ao chegar no passo 4.
  UPDATE shared.company_products cp
  SET company_id = f.canon_id
  FROM fusao_brl332 f
  WHERE cp.company_id = f.dup_id
    AND NOT EXISTS (
      SELECT 1 FROM shared.company_products cp2
      WHERE cp2.company_id = f.canon_id AND cp2.user_id = cp.user_id AND cp2.product = cp.product
    );
  DELETE FROM shared.company_products cp USING fusao_brl332 f WHERE cp.company_id = f.dup_id;

  -- 2. shared.company_entitlements (UNIQUE company_id,product): mesmo padrão.
  UPDATE shared.company_entitlements ce
  SET company_id = f.canon_id
  FROM fusao_brl332 f
  WHERE ce.company_id = f.dup_id
    AND NOT EXISTS (
      SELECT 1 FROM shared.company_entitlements ce2
      WHERE ce2.company_id = f.canon_id AND ce2.product = ce.product
    );
  DELETE FROM shared.company_entitlements ce USING fusao_brl332 f WHERE ce.company_id = f.dup_id;

  -- 3. vanguard.company_data (PK company_id): a canônica prevalece; os dados da
  --    duplicata só entram se a canônica não tiver linha.
  UPDATE vanguard.company_data cd
  SET company_id = f.canon_id
  FROM fusao_brl332 f
  WHERE cd.company_id = f.dup_id
    AND NOT EXISTS (SELECT 1 FROM vanguard.company_data cd2 WHERE cd2.company_id = f.canon_id);
  DELETE FROM vanguard.company_data cd USING fusao_brl332 f WHERE cd.company_id = f.dup_id;

  -- 4. maestro.products: PK é id, company_id é FK simples. O trigger
  --    tg_products_sync_user_id reescreve user_id para o assinante da canônica
  --    e aborta se ela não tiver assinante — falha segura, transação reverte.
  UPDATE maestro.products mp
  SET company_id = f.canon_id
  FROM fusao_brl332 f
  WHERE mp.company_id = f.dup_id;

  -- 5. Trava de segurança: nenhuma FK de shared.companies pode ainda apontar
  --    para uma duplicata. Cobre também vínculos criados após o levantamento.
  FOR fk IN
    SELECT DISTINCT tc.table_schema AS s, tc.table_name AS t, kcu.column_name AS c
    FROM information_schema.table_constraints tc
    JOIN information_schema.key_column_usage kcu
      ON tc.constraint_name = kcu.constraint_name AND tc.constraint_schema = kcu.constraint_schema
    JOIN information_schema.constraint_column_usage ccu
      ON tc.constraint_name = ccu.constraint_name AND tc.constraint_schema = ccu.constraint_schema
    WHERE tc.constraint_type = 'FOREIGN KEY'
      AND ccu.table_schema = 'shared' AND ccu.table_name = 'companies'
  LOOP
    EXECUTE format(
      'SELECT count(*) FROM %I.%I WHERE %I IN (SELECT dup_id FROM fusao_brl332)',
      fk.s, fk.t, fk.c
    ) INTO restantes;
    IF restantes > 0 THEN
      RAISE EXCEPTION 'BRL-332: % referência(s) remanescente(s) em %.%.% — fusão abortada',
        restantes, fk.s, fk.t, fk.c;
    END IF;
  END LOOP;

  -- 6. Backup das duplicatas em quarantine (padrão 20260707120000: ~30 dias
  --    sem erro em prod -> drop definitivo) antes de removê-las da tabela viva.
  --    canon_id registra qual empresa absorveu os vínculos de cada duplicata.
  IF EXISTS (SELECT 1 FROM fusao_brl332) THEN
    CREATE TABLE IF NOT EXISTS quarantine._shared_companies_brl332_20260716 AS
      SELECT f.canon_id, c.*
      FROM shared.companies c
      JOIN fusao_brl332 f ON f.dup_id = c.id;
    COMMENT ON TABLE quarantine._shared_companies_brl332_20260716 IS
      'BRL-332: snapshot das 11 empresas duplicadas fundidas em 2026-07-16 (canon_id = empresa canônica que absorveu os vínculos). Política: ~30 dias sem erro em prod -> drop definitivo.';
  END IF;
  DELETE FROM shared.companies c USING fusao_brl332 f WHERE c.id = f.dup_id;

  FOR par IN SELECT count(*) AS n FROM fusao_brl332 LOOP
    RAISE NOTICE 'BRL-332: % duplicata(s) fundida(s)', par.n;
  END LOOP;
END $$;
