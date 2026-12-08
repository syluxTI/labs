-- BRL-104 — Expurgo das tabelas legadas remanescentes do schema public.
--
-- Contexto: o levantamento de 2026-06-10 (work-logs/junho/26-06-10/verify-empty-tables.md)
-- listou 6 candidatas em public. Quatro já foram tratadas — consultant_blocks,
-- consultant_slots e consultant_date_overrides foram dropadas (0 linhas) pela
-- 20260707120000 e nps_questions foi movida para vanguard (20260615170000).
-- Sobraram public.company_products (45 linhas) e public.consultant_availability
-- (34 linhas): dados congelados desde junho, SEM leitor/escritor.
--
-- Verificado em 2026-07-17 (prod blrufsaciiefiujeeifn):
--   * Código (src/ + edge functions): zero refs a consultant_availability;
--     todas as refs a company_products usam .schema("shared") -> apontam para
--     shared.company_products (modelo dono/sócio, ~768 linhas), não a de public.
--   * Banco: nenhuma função/view/trigger referencia public.company_products nem
--     public.consultant_availability (as 10 funções que citam company_products
--     usam só shared.company_products).
--   * pg_stat_user_tables: n_tup_upd = 0 nas duas; contagens idênticas às de
--     junho; último idx_scan de consultant_availability em 2026-03-12.
--   * Nenhuma FK aponta PARA as duas tabelas.
--
-- Ação (padrão 20260707120000/20260716220000): preserva as tabelas inteiras em
-- quarantine via SET SCHEMA (move os dados de forma atômica, tirando-as de
-- public e da API PostgREST num passo só). As FKs de SAÍDA de company_products
-- (-> shared.companies, -> products) são removidas antes para que o snapshot
-- arquivado não bloqueie deletes nas tabelas vivas. Política da quarentena:
-- ~30 dias sem erro em prod -> drop definitivo. Idempotente: usa IF EXISTS, é
-- no-op em bancos que já não têm as tabelas.

create schema if not exists quarantine;

-- company_products: solta as FKs de saída antes de arquivar (evita acoplar o
-- snapshot morto às tabelas vivas shared.companies / products).
alter table if exists public.company_products
  drop constraint if exists company_products_company_id_fkey,
  drop constraint if exists company_products_product_id_fkey;

alter table if exists public.company_products      set schema quarantine;
alter table if exists public.consultant_availability set schema quarantine;

alter table if exists quarantine.company_products
  rename to _company_products_brl104_20260717;
alter table if exists quarantine.consultant_availability
  rename to _consultant_availability_brl104_20260717;

comment on table quarantine._company_products_brl104_20260717 is
  'BRL-104: public.company_products legada (45 linhas, congeladas desde jun/2026, sem leitor/escritor — o app usa shared.company_products). Arquivada em 2026-07-17. Política: ~30 dias sem erro em prod -> drop definitivo.';
comment on table quarantine._consultant_availability_brl104_20260717 is
  'BRL-104: public.consultant_availability legada (34 linhas, congeladas desde jun/2026, sem leitor/escritor). Arquivada em 2026-07-17. Política: ~30 dias sem erro em prod -> drop definitivo.';
