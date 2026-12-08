-- Allow ATA edits to be tracked in report_diffs. The AtaReviewDialog records a
-- diff with report_type='ata' on approve (mirroring the devolutiva/executive/
-- cronograma flow), which the original CHECK constraint rejected (HTTP 400).

alter table public.report_diffs
  drop constraint if exists report_diffs_report_type_check;

alter table public.report_diffs
  add constraint report_diffs_report_type_check
  check (report_type in ('devolutiva', 'cronograma', 'executive', 'ata'));
