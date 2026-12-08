-- Core: "todo usuário VINCULADO à empresa do engajamento é co-DONO e tem visão de
-- dono no Core" — agora de forma DINÂMICA, alinhada ao modelo de produtos-por-
-- empresa da migração 20260624160000 (acesso via empresa C = product_access do
-- DONO de C, calculado dinamicamente; company_products é só PERTENÇA).
--
-- Substitui a abordagem da migração 20260626120000 (descartada), que gateava por
-- uma linha materializada por-membro `shared.company_products(C, user, 'core')`.
-- Aquele check de granularidade per-produto conflitava com o modelo dinâmico:
--   * o grid de /produtos (get_company_products, 20260624160000) já mostra ao
--     membro TODOS os produtos do dono da empresa — inclusive core;
--   * mas o RLS exigia uma linha materializada `product='core'` que o snapshot de
--     vínculo (AdminEmpresas) só preenche com os produtos que o dono tinha NAQUELE
--     instante. Se o dono ganha core depois, o membro nunca recebe a linha e cai
--     no buraco: grid mostra Core, RLS nega o engajamento.
--
-- Modelo adotado (Opção 1): vínculo = co-dono de TUDO que o dono da empresa possui.
-- Sem espelho per-membro, sem trigger de sync, sem drift. Como um core.engagement
-- só existe para empresa que contratou core, ser membro da empresa do engajamento
-- já implica co-domínio no Core.
--
-- NB de segurança: o gate de PRODUTO continua POR USUÁRIO (shared.product_access /
-- useCoreAccess / ClientLayout): quem não tem 'core' liberado no próprio
-- product_access não entra no portal Core, independentemente deste helper. Este
-- helper só decide, DENTRO do Core, quais linhas core.* o usuário enxerga como dono.

CREATE OR REPLACE FUNCTION "core"."is_engagement_owner"("_user_id" "uuid", "_engagement_id" "uuid")
  RETURNS boolean
  LANGUAGE "sql" STABLE SECURITY DEFINER
  SET "search_path" TO 'core', 'shared', 'public', 'pg_temp'
  AS $$
  SELECT EXISTS (
    SELECT 1
    FROM core.engagements e
    WHERE e.id = _engagement_id
      AND (
        -- dono que assinou o contrato (modelo original)
        e.owner_user_id = _user_id
        -- ou dono PRIMÁRIO da empresa do engajamento (shared.profiles.company_id)
        OR EXISTS (
          SELECT 1 FROM shared.profiles p
          WHERE p.id = _user_id AND p.company_id = e.company_id
        )
        -- ou MEMBRO vinculado à empresa do engajamento (qualquer linha em
        -- company_products dessa empresa). Vínculo = co-dono, alinhado ao modelo
        -- dinâmico: o membro já vê os produtos do dono no /produtos, então também
        -- opera o engajamento da empresa como dono.
        OR EXISTS (
          SELECT 1 FROM shared.company_products cp
          WHERE cp.company_id = e.company_id AND cp.user_id = _user_id
        )
      )
  );
$$;

-- As ~13 policies "owner" das tabelas-filhas do Core já passam por este helper,
-- então herdam a nova definição automaticamente. As 5 policies abaixo comparavam
-- owner_user_id = auth.uid() DIRETAMENTE no schema baseline — reescrevemos para
-- passar pelo helper (incluindo a própria core.engagements, sem a qual o membro
-- nem LÊ a linha do engajamento). Idêntico ao que a migração descartada fazia;
-- mantido aqui porque aquela foi removida.

-- core.engagements (tabela-raiz)
DROP POLICY IF EXISTS "core.engagements: owner read" ON "core"."engagements";
CREATE POLICY "core.engagements: owner read" ON "core"."engagements"
  FOR SELECT USING ("core"."is_engagement_owner"("auth"."uid"(), "id"));

DROP POLICY IF EXISTS "core.engagements: owner update" ON "core"."engagements";
CREATE POLICY "core.engagements: owner update" ON "core"."engagements"
  FOR UPDATE USING ("core"."is_engagement_owner"("auth"."uid"(), "id"))
  WITH CHECK ("core"."is_engagement_owner"("auth"."uid"(), "id"));

-- core.meetings (ALL: dono gerencia reuniões do seu engajamento)
DROP POLICY IF EXISTS "core.meetings: owner full access" ON "core"."meetings";
CREATE POLICY "core.meetings: owner full access" ON "core"."meetings"
  USING ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id"))
  WITH CHECK ("core"."is_engagement_owner"("auth"."uid"(), "engagement_id"));

-- core.matriz_decisao (escopada por cycle -> engagement)
DROP POLICY IF EXISTS "core.matriz_decisao: owner read" ON "core"."matriz_decisao";
CREATE POLICY "core.matriz_decisao: owner read" ON "core"."matriz_decisao"
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM "core"."cycles" c
    WHERE c."id" = "matriz_decisao"."cycle_id"
      AND "core"."is_engagement_owner"("auth"."uid"(), c."engagement_id")
  ));

-- core.subcriterio_scores (escopada por cycle -> engagement)
DROP POLICY IF EXISTS "core.subcriterio_scores: owner read" ON "core"."subcriterio_scores";
CREATE POLICY "core.subcriterio_scores: owner read" ON "core"."subcriterio_scores"
  FOR SELECT USING (EXISTS (
    SELECT 1 FROM "core"."cycles" c
    WHERE c."id" = "subcriterio_scores"."cycle_id"
      AND "core"."is_engagement_owner"("auth"."uid"(), c."engagement_id")
  ));
