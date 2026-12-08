-- Feedback do consultor ao cliente na revisão dos documentos frios da
-- Imersão. Preenchido tanto na aprovação (opcional) quanto na reprovação
-- (obrigatório) — e, diferente do rejected_reason (que segue guardando as
-- razões automáticas de skip da edge function), é EXIBIDO ao cliente para
-- orientar o reenvio do documento.
ALTER TABLE core.onboarding_documents
  ADD COLUMN IF NOT EXISTS review_feedback text;

COMMENT ON COLUMN core.onboarding_documents.review_feedback IS
  'Feedback do consultor ao cliente na aprovação/reprovação do documento (visível ao cliente).';
