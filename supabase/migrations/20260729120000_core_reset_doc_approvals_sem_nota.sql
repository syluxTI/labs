-- Reabre as aprovações de documento que foram feitas SEM nota.
--
-- Contexto: a pontuação de documento pelo consultor (`core-score-document`) é
-- nova. Toda aprovação que já existia é anterior a ela. Levantamento na prod
-- em 2026-07-29: 43 documentos aprovados, ZERO com nota — nenhuma exceção.
--
-- Isso não é só lacuna de cadastro. Por `docs/core/calculo.md` §B4 a nota de
-- documento VENCE a narrativa (dono + líder) na agregação: quando existe
-- documento, `aggregateSubcriterio` ignora dono/líder. Ou seja, a matriz desses
-- ciclos vem sendo calculada sem a evidência de maior peso, porque ela nunca
-- chegou a ser registrada.
--
-- Devolver o documento para `pending` obriga o consultor a aprovar de novo, e a
-- tela já exige nota pra isso ("Dê ao menos uma nota (1-5) para poder aprovar"
-- — DocumentosFriosPage). Os arquivos no storage não são tocados: só o estado
-- de revisão volta.
--
-- Alcance (42 documentos, 5 engagements, todos com ciclo em `imersao`):
--   CLINICA REGEN   22ce697e-93c0-4d4c-bb00-67c8c3b05f8b  24
--   IMOV            a37657e7-1cd9-4950-b804-30053e9388c0   9
--   ICBARI          196439a8-54fc-4395-a1e5-40da965b68ea   6
--   Circuito solar  eddd6697-66d9-4444-ad6f-32513db65cbb   2
--   Veridium        790eb208-e193-4104-86dc-140831666afe   1
--
-- Fica de fora Gaby Marketing (1 doc): o ciclo dela está em `execucao_guiada`,
-- e pedir re-pontuação de um documento de julho quatro fases atrás não muda
-- nada na prática.
--
-- Nenhum gate regride: `core.fase_complete(cycle_id,'imersao')` já retorna
-- false nos 5 ciclos hoje. E `imersao_docs_confirmed_at` não é tocado — a
-- confirmação do CLIENTE continua valendo, ninguém pede reenvio ao dono.
--
-- O terceiro termo do WHERE (sem nota) é o que torna isto seguro contra
-- replay: em preview branch, `supabase db reset` ou re-execução acidental, ele
-- só alcança aprovação que ainda não tem nota. Assim que o consultor
-- re-aprovar pontuando, a linha sai do alcance para sempre. Idempotente por
-- construção.
--
-- Rollback: não há coluna de histórico. O snapshot dos 42 (approved_by,
-- approved_at, review_feedback) foi tirado antes de aplicar.

UPDATE core.onboarding_documents d
   SET analysis_status = 'pending',
       approved_by     = NULL,
       approved_at     = NULL,
       review_feedback = NULL,
       updated_at      = now()
 WHERE d.analysis_status = 'approved'
   AND EXISTS (
     SELECT 1 FROM core.cycles c
      WHERE c.engagement_id = d.engagement_id
        AND c.current_fase = 'imersao'
   )
   AND NOT EXISTS (
     -- respondent_id é polimórfico: para respondent_kind='document' ele guarda
     -- o onboarding_documents.id. Ver 20260724130000_core_subcriterio_scores_drop_respondent_fk.
     SELECT 1 FROM core.subcriterio_scores s
      WHERE s.respondent_kind = 'document'
        AND s.respondent_id = d.id
   );
