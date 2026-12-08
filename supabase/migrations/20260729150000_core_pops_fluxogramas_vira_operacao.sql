-- O slot `pops_fluxogramas_internos` ("POPs e fluxogramas de processos
-- internos") estava classificado no pilar PESSOAS. Lugar errado: POP e
-- fluxograma descrevem COMO o trabalho é executado — padronização de rotina,
-- que é Operação. O pilar do slot decide quais subcritérios o consultor pode
-- pontuar ao aprovar o documento, então em Pessoas ele só oferecia liderança,
-- clareza, cultura, produtividade e retenção — nenhum deles é o que um POP
-- evidencia. Corrigido para `operacao` em src/data/core/onboarding-documents.ts
-- e no espelho supabase/functions/_shared/core-onboarding-slots.ts.
--
-- O slot em si não muda de nome (a CHECK de onboarding_documents.slot segue
-- igual, e os arquivos já enviados continuam no lugar). O que precisa de
-- conserto é a NOTA que já foi dada sob o pilar antigo.
--
-- Por que a nota não pode simplesmente ficar: `subcriterio_scores` guarda o
-- próprio `pilar`/`subcriterio` da linha, e a matriz lê essas linhas direto.
-- Uma nota `pessoas/clareza` amarrada a um documento que agora é de Operação
-- seguiria somando evidência de Pessoas — e por §B4 nota de documento VENCE a
-- narrativa do dono e dos líderes, então a evidência de maior peso do pilar
-- estaria vindo do lugar errado.
--
-- Então: apaga a nota antiga e REABRE o documento, do mesmo jeito que
-- `core-reopen-document` faz. Reabrir (em vez de só apagar a nota) é o que
-- evita deixar um "aprovado sem nota" — exatamente o estado que
-- 20260729120000 teve que limpar e que `core-conclude-doc-validation` agora
-- barra. O consultor reavalia o documento com os subcritérios de Operação.
--
-- Escopo real em prod na escrita: 1 documento aprovado com 1 nota
-- (`pessoas/clareza`), no IMOV. Escrito de forma genérica (qualquer doc do
-- slot com nota de pilar 'pessoas') para ser idempotente e cobrir o que for
-- pontuado entre esta migration e o deploy.
--
-- A matriz fica com o valor antigo até um novo cálculo. Não há como chamar
-- `core-compute-matriz` daqui; ela se corrige sozinha quando o consultor
-- reaprovar o documento, porque `core-score-document` dispara o recálculo.

-- 1. Apaga as notas do pilar antigo. Primeiro as notas, depois o status —
--    mesma ordem do core-reopen-document, para nunca existir um documento
--    pendente com nota órfã ainda mandando no cálculo.
DELETE FROM core.subcriterio_scores s
 WHERE s.respondent_kind = 'document'
   AND s.pilar = 'pessoas'
   AND s.respondent_id IN (
     SELECT d.id FROM core.onboarding_documents d
      WHERE d.slot = 'pops_fluxogramas_internos'
   );

-- 2. Reabre os documentos do slot que tinham sido avaliados, para o consultor
--    pontuar de novo sob Operação. Só os que estavam aprovados/reprovados —
--    quem já estava pendente fica como está, e o marker "não possuo"
--    (not_available, sem arquivo) não é avaliação nenhuma.
UPDATE core.onboarding_documents d
   SET analysis_status = 'pending',
       approved_by     = NULL,
       approved_at     = NULL,
       rejected_reason = NULL,
       review_feedback = NULL,
       updated_at      = now()
 WHERE d.slot = 'pops_fluxogramas_internos'
   AND d.analysis_status IN ('approved', 'rejected')
   AND d.file_path IS NOT NULL;

-- 3. Se algum ciclo afetado já tinha o sign-off da validação, ele deixou de
--    ser verdade — mesma limpeza que o core-reopen-document faz.
UPDATE core.cycles c
   SET imersao_docs_validated_at = NULL,
       updated_at = now()
 WHERE c.imersao_docs_validated_at IS NOT NULL
   AND EXISTS (
     SELECT 1 FROM core.onboarding_documents d
      WHERE d.engagement_id = c.engagement_id
        AND d.slot = 'pops_fluxogramas_internos'
        AND d.analysis_status = 'pending'
        AND d.file_path IS NOT NULL
   );

DO $$
DECLARE
  v_pessoas_scores int;
BEGIN
  SELECT count(*) INTO v_pessoas_scores
    FROM core.subcriterio_scores s
    JOIN core.onboarding_documents d ON d.id = s.respondent_id
   WHERE s.respondent_kind = 'document'
     AND d.slot = 'pops_fluxogramas_internos'
     AND s.pilar = 'pessoas';
  IF v_pessoas_scores > 0 THEN
    RAISE EXCEPTION 'Sobraram % notas de pilar pessoas no slot pops_fluxogramas_internos', v_pessoas_scores;
  END IF;
  RAISE NOTICE 'pops_fluxogramas_internos: notas de Pessoas removidas, documentos reabertos para reavaliação em Operação.';
END $$;
