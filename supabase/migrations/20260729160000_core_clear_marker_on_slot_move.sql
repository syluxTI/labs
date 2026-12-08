-- Mover documento de categoria: o marker "não possuo" do slot de destino
-- precisa sair junto.
--
-- Contexto: o consultor vai poder mover um documento que o cliente enviou na
-- categoria errada (`core-move-document`, um UPDATE de `slot`). Se o slot de
-- destino já tiver a marcação "não possuo" (analysis_status='not_available',
-- sem arquivo), o resultado é um slot que ao mesmo tempo declara "o cliente
-- não tem este documento" e contém um arquivo.
--
-- Nada no banco impedia isso: `onboarding_documents_not_available_uniq` só
-- compara markers entre si (índice parcial WHERE analysis_status =
-- 'not_available'), e `onboarding_documents_file_presence_check` é por linha.
-- E o trigger que existia para limpar o marker só disparava AFTER INSERT —
-- servia para o upload do cliente, não para um UPDATE de slot.
--
-- É um estado que a UI do cliente nunca consegue produzir (DocumentosFriosPage
-- esconde "Não possuo este documento" quando o slot tem arquivo), e renderiza
-- errado: o painel "não possuo" substitui a área de upload enquanto o arquivo
-- movido aparece na lista de enviados.
--
-- Quarta vez nesta base que um caminho novo exige alargar um trigger que
-- filtrava demais (advance_from_doc em 20260727130000, advance_from_meeting em
-- 20260729130000, advance_from_cycle_flag em 20260729140000 — esse último
-- também no corpo da função, não só no UPDATE OF).
--
-- O corpo da função não muda: ele já apaga o marker do slot de NEW ignorando a
-- própria linha (`id <> NEW.id`), o que o torna correto para UPDATE também.
-- `core-move-document` apaga o marker explicitamente do mesmo jeito; este
-- trigger é a garantia no banco, para qualquer outro caminho que mexa em slot
-- (script de correção, migration de reclassificação) não deixar o rastro.
DROP TRIGGER IF EXISTS clear_slot_not_available ON core.onboarding_documents;
CREATE TRIGGER clear_slot_not_available
  AFTER INSERT OR UPDATE OF slot ON core.onboarding_documents
  FOR EACH ROW EXECUTE FUNCTION core.trg_clear_slot_not_available();

-- Limpa o rastro que já exista: slot com arquivo E marker ao mesmo tempo.
-- Nenhum caminho de produto criava isso antes desta feature, então na prática
-- deve ser zero linhas — roda por garantia e para a migration ser honesta se
-- alguma correção manual tiver deixado o estado inconsistente.
DELETE FROM core.onboarding_documents m
 WHERE m.analysis_status = 'not_available'
   AND EXISTS (
     SELECT 1 FROM core.onboarding_documents d
      WHERE d.engagement_id = m.engagement_id
        AND d.slot = m.slot
        AND d.id <> m.id
        AND d.file_path IS NOT NULL
   );
