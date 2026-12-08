-- Academia — a transcrição da devolutiva de 07/12/2026 estava na aluna errada.
--
-- O QUE ACONTECEU
--
-- A devolutiva da Wesla (WMARECO, 11:00) foi conduzida no link do Meet da
-- devolutiva da Nathálya (17:30): o espaço `uqr-ewfz-vno` registrou dois
-- minutos de conversa e o resto da hora e vinte correu em `knu-wbcq-bfp`.
--
-- Dois defeitos do código transformaram isso numa troca de ficha:
--
--   1. `academia-poll-meeting-transcripts` comparava `end_time` (horário de
--      Brasília) com o relógio UTC do runtime, o que adiantava a janela em
--      três horas. Às 18:40 UTC (15:40 em Brasília) o cron já buscou a
--      transcrição da reunião das 17:30 — quase duas horas antes de ela
--      começar.
--   2. `academia-fetch-meeting-artifacts` escolhia a sessão mais LONGA do
--      espaço do Meet, sem olhar a data. Para a reunião das 17:30 a única
--      sessão existente naquele momento era a conversa das 11h, e ela foi
--      gravada ali, com a ata derivada dela por cima.
--
-- Nenhuma das duas atas chegou a ser aprovada, então nenhuma aluna viu o
-- texto da outra. O conserto de código está em `_shared/google-workspace.ts`
-- (`conferenceRecordWindow` / `filterConferenceRecordsToWindow`) e nas duas
-- funções acima.
--
-- O QUE ESTE ARQUIVO FAZ
--
-- Devolve a conversa para a linha da Wesla, emendada ao trecho de dois minutos
-- que ela já tinha (os dois são a mesma reunião, em ordem cronológica), e
-- esvazia a linha da Nathálya para o poller buscar a transcrição dela de novo,
-- agora com a janela certa. A reunião da Nathálya aconteceu, então o `status`
-- dela continua `completed`.
--
-- Já aplicado em produção em 08/12/2026. As guardas abaixo tornam a migration
-- um no-op em qualquer banco onde a troca não exista (inclusive em prod, numa
-- reexecução) — sem elas, um replay emendaria a transcrição duas vezes.

WITH n AS (
  SELECT transcript, transcript_entries, transcript_pulled_at,
         ata, ata_original, ata_status, ata_generated_at
    FROM academia.meetings
   WHERE id = '79cdf72f-4847-4296-94f4-882b7150bbe9'
),
mov AS (
  UPDATE academia.meetings w
     SET transcript = w.transcript || E'\n' || n.transcript,
         transcript_entries = w.transcript_entries || n.transcript_entries,
         transcript_pulled_at = n.transcript_pulled_at,
         transcript_status = 'ready',
         ata = n.ata,
         ata_original = n.ata_original,
         ata_status = n.ata_status,
         ata_generated_at = n.ata_generated_at,
         status = 'completed',
         updated_at = now()
    FROM n
   WHERE w.id = 'b3748254-aea4-4c6f-85b7-c4bc8fca00ec'
     AND n.transcript LIKE '%ImpérioGlobal%'
     AND w.transcript NOT LIKE '%ImpérioGlobal%'
  RETURNING w.id
)
UPDATE academia.meetings
   SET transcript = NULL,
       transcript_entries = NULL,
       transcript_pulled_at = NULL,
       transcript_status = NULL,
       ata = NULL,
       ata_original = NULL,
       ata_status = NULL,
       ata_generated_at = NULL,
       updated_at = now()
 WHERE id = '79cdf72f-4847-4296-94f4-882b7150bbe9'
   AND EXISTS (SELECT 1 FROM mov);
