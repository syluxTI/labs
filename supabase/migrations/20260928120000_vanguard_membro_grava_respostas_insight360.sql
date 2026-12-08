-- Insight 360° não salvava as respostas de quem NÃO criou a sessão.
--
-- A migração 20260630140000 tornou o Vanguard "member-aware" na LEITURA
-- (shared.user_in_company) mas deixou de propósito as policies de ESCRITA
-- escopadas por respondent_id, apostando que "o membro vira respondente ao
-- criar a sessão". A aposta falha no caso normal: vanguard.diagnostic_sessions
-- é uma sessão POR EMPRESA (o app faz getOrCreate por company_id +
-- diagnostic_id), então o segundo usuário da mesma empresa recebe a sessão
-- alheia — respondent_id != auth.uid().
--
-- Efeito para esse usuário: enxerga o formulário e as respostas (SELECT é
-- member-aware), mas TODO write é barrado pela RLS:
--   * vanguard.diagnostic_answers  -> resposta nunca é gravada
--   * vanguard.diagnostic_sessions -> current_question_index/current_block_id
--     não avançam, e os status de materiais (metadata) não persistem
-- Como o PostgREST devolve 0 linhas afetadas em vez de erro, o front não tinha
-- o que mostrar: o cliente respondia o bloco, saía e voltava do zero.
--
-- Correção: alinhar a escrita à leitura — qualquer usuário vinculado à empresa
-- (dono primário OU membro) grava as respostas e o avanço da SUA empresa.
-- As policies de staff (is_internal_staff) continuam intactas.

-- ---------------------------------------------------------------------------
-- vanguard.diagnostic_answers — INSERT/UPDATE/DELETE por empresa
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Respondents can manage own answers" ON "vanguard"."diagnostic_answers";

DROP POLICY IF EXISTS "Clients can write own company answers" ON "vanguard"."diagnostic_answers";
CREATE POLICY "Clients can write own company answers" ON "vanguard"."diagnostic_answers"
  FOR ALL
  USING ("session_id" IN (
    SELECT "ds"."id" FROM "vanguard"."diagnostic_sessions" "ds"
    WHERE "shared"."user_in_company"("auth"."uid"(), "ds"."company_id")
  ))
  WITH CHECK ("session_id" IN (
    SELECT "ds"."id" FROM "vanguard"."diagnostic_sessions" "ds"
    WHERE "shared"."user_in_company"("auth"."uid"(), "ds"."company_id")
  ));

COMMENT ON POLICY "Clients can write own company answers" ON "vanguard"."diagnostic_answers" IS
  'Qualquer usuario vinculado a empresa (dono primario ou membro) responde o Insight 360 da propria empresa. Substitui a policy respondent_id-only, que silenciava o autosave para o segundo usuario da empresa (a sessao e por empresa, nao por usuario).';

-- ---------------------------------------------------------------------------
-- vanguard.diagnostic_sessions — UPDATE (posicao, status, metadata) por empresa
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS "Respondents can update own sessions" ON "vanguard"."diagnostic_sessions";

DROP POLICY IF EXISTS "Clients can update own company sessions" ON "vanguard"."diagnostic_sessions";
CREATE POLICY "Clients can update own company sessions" ON "vanguard"."diagnostic_sessions"
  FOR UPDATE
  USING ("shared"."user_in_company"("auth"."uid"(), "company_id"))
  WITH CHECK ("shared"."user_in_company"("auth"."uid"(), "company_id"));

COMMENT ON POLICY "Clients can update own company sessions" ON "vanguard"."diagnostic_sessions" IS
  'Avanco do formulario (current_block_id/current_question_index), status e metadata.materialStatuses gravaveis por qualquer usuario vinculado a empresa. Antes: respondent_id-only, o que travava o registro de progresso do segundo usuario.';
