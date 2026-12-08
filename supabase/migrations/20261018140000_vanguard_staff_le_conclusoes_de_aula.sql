-- ============================================================================
-- vanguard.trilha_aula_completions — staff interno pode LER as conclusões
-- ============================================================================
--
-- Hoje a tabela só tem policies de dono (`auth.uid() = user_id`) para SELECT,
-- INSERT e DELETE. As irmãs já liberam leitura pro staff:
--   trilhas_questions  → trilhas_questions_staff_all  (is_internal_staff)
--   trilhas_responses  → trilhas_responses_staff_all  (is_internal_staff)
--
-- Sem leitura aqui, a aba "Excluir módulos" do Hub não consegue dizer se há
-- algo a excluir numa aula: das 171 aulas das trilhas, apenas 102 têm pergunta
-- — nas outras 69 (aula só de vídeo) o ÚNICO registro do cliente é a conclusão.
-- O admin veria "nada a excluir" em 40% das aulas, mesmo com a aula concluída.
--
-- Só SELECT, e só para staff interno. Escrita continua sendo do dono; quem
-- apaga em nome do cliente é a RPC `vanguard.admin_reset_trilhas`, que é
-- SECURITY DEFINER e exige admin.
--
-- `(select ...)` em volta da chamada: a função é STABLE, então assim ela vira
-- InitPlan avaliado uma vez por query, em vez de uma vez por linha — mesma
-- regra da migration 20261018120000.
-- ============================================================================

DROP POLICY IF EXISTS "trilha_aula_completions_staff_select"
  ON "vanguard"."trilha_aula_completions";

CREATE POLICY "trilha_aula_completions_staff_select"
  ON "vanguard"."trilha_aula_completions"
  FOR SELECT
  USING ((SELECT "public"."is_internal_staff"(auth.uid())));
