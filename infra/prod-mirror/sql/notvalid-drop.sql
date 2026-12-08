-- Antes da carga: retira as CHECK constraints NOT VALID (guardando a definição).
-- NOT VALID quer dizer "não vale para linhas antigas" — em produção há linhas
-- antigas que não as cumprem (ex.: companies_cnpj_format_chk), e num restore
-- toda linha entra como nova. notvalid-restore.sql as recoloca, ainda NOT VALID,
-- na mesma transação. Constraints válidas continuam barrando a carga.
CREATE TEMP TABLE _mirror_notvalid ON COMMIT DROP AS
SELECT conrelid::regclass::text AS tbl, conname, pg_get_constraintdef(oid) AS def
FROM pg_constraint
WHERE contype = 'c' AND NOT convalidated;

DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM _mirror_notvalid LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', r.tbl, r.conname);
  END LOOP;
END $$;
