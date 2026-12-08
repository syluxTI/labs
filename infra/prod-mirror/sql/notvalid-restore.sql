-- Depois da carga: recoloca as CHECK constraints NOT VALID retiradas por
-- notvalid-drop.sql (a definição já traz o "NOT VALID").
DO $$
DECLARE r record;
BEGIN
  FOR r IN SELECT * FROM _mirror_notvalid LOOP
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', r.tbl, r.conname, r.def);
  END LOOP;
END $$;
