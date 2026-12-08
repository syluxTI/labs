-- BRL-221 (Fase 0 do plano de consolidação de redundâncias)
-- 1) Cria o schema de quarentena usado pelas fases seguintes.
-- 2) Dropa tabelas legadas 0-linha sem nenhum consumidor (verificado em
--    2026-07-07: zero usos em código, zero funções/triggers/FKs/views no banco).
-- 3) Move backups pontuais para a quarentena em vez de dropar.

create schema if not exists quarantine;
comment on schema quarantine is
  'Tabelas desativadas aguardando expurgo. Política: ~30 dias sem erro em prod -> drop definitivo. Não conceder USAGE a anon/authenticated nem expor na API.';

-- Legado de agendamento/atribuição nunca populado (0 linhas, sem uso em código).
drop table if exists public.company_assignments;
drop table if exists public.consultant_blocks;
drop table if exists public.consultant_slots;
drop table if exists public.consultant_date_overrides;

-- Backups pontuais de operações já estabilizadas -> quarentena até o expurgo.
alter table if exists core._transcript_split_backup_20260703 set schema quarantine;
alter table if exists salus._backup_d3_realign_20260621 set schema quarantine;
