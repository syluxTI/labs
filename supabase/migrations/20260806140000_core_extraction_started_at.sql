-- BRL — extração de entrevista travada em `processing` para sempre.
--
-- Sintoma: a entrevista do dono da Vitacow tinha transcript (75k chars) mas o
-- botão "Re-extrair respostas" sumia da aba Respostas. O botão é escondido
-- quando `extraction_status = 'processing'` — e a linha estava nesse estado
-- desde 20/07.
--
-- Causa: `core-extract-interview` marca `processing` no começo e só então
-- chama a Anthropic. Quando a chamada passa do teto de wall-clock do gateway
-- (504 observado em prod aos ~150s), o worker morre antes do `catch` que
-- gravaria `failed`. Nenhum dos caminhos de retry recupera a linha: o poller
-- (`core-poll-meeting-transcripts`) só pega `pending`/`failed`, e o
-- `flipExtractionToPending` do `core-fetch-meeting-artifacts` também pula
-- `processing`. Resultado: a UI esconde o botão porque "está rodando", o cron
-- pula porque "está rodando", e nada está rodando.
--
-- `updated_at` não serve pra detectar isso — core.meetings não tem trigger
-- que o mantenha, então ele reflete a última escrita que o setou à mão.
-- Daí a coluna dedicada: com o instante em que a extração COMEÇOU, um
-- `processing` velho é distinguível de um `processing` real.
alter table core.meetings
  add column if not exists extraction_started_at timestamptz;

comment on column core.meetings.extraction_started_at is
  'Instante em que core-extract-interview marcou extraction_status=processing. '
  'Um processing sem started_at, ou mais velho que o limite de stale '
  '(ver CORE_EXTRACTION_STALE_MS), é corrida morta — pode ser re-disparada.';

-- Índice parcial: as varreduras de stale filtram sempre por processing.
create index if not exists meetings_extraction_processing_idx
  on core.meetings (extraction_started_at)
  where extraction_status = 'processing';

-- Cura das linhas já travadas. `extraction_started_at is null` acerta
-- exatamente as corridas anteriores a esta migração — qualquer extração
-- iniciada pelo código novo carimba a coluna, então uma extração em voo no
-- momento do deploy não é derrubada por engano.
--
-- `failed` (e não `pending`) porque é a verdade: a corrida terminou sem
-- resultado. Os dois caminhos de retry aceitam `failed`, então a linha volta
-- pro fluxo normal no próximo ciclo do poller.
update core.meetings
   set extraction_status = 'failed'
 where extraction_status = 'processing'
   and extraction_started_at is null;
