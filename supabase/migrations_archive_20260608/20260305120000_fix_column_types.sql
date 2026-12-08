-- Fix column types: convert TEXT columns (added for CSV import) to proper Postgres types.
-- See migration 20260228140000_add_old_system_columns.sql for context.

-- ══ companies ══════════════════════════════════════════════════════════════════

-- years_in_business TEXT → NUMERIC
ALTER TABLE companies
  ALTER COLUMN years_in_business TYPE NUMERIC
  USING NULLIF(regexp_replace(years_in_business, '[^0-9.]', '', 'g'), '')::NUMERIC;

-- business_units TEXT → INTEGER (extract unit count from free-form text)
ALTER TABLE companies
  ALTER COLUMN business_units TYPE INTEGER
  USING CASE
    -- Already starts with a digit: "4 UNIDADES", "1 conect tower", "2 unidades"
    WHEN business_units ~ '^\d' THEN (regexp_match(business_units, '^\d+'))[1]::INTEGER
    -- Written-out "uma" / "apenas uma" / "somente uma"
    WHEN LOWER(business_units) ~ '(^|\s)(uma|apenas\s+uma|somente\s+uma|apenas\s+1|somente\s+1)\b' THEN 1
    -- "Nenhuma" / "Não possui" / virtual/remote
    WHEN LOWER(business_units) ~ '(nenhuma|não possui|remoto|virtual)' THEN 0
    ELSE NULL
  END;

-- has_partners TEXT → BOOLEAN
ALTER TABLE companies
  ALTER COLUMN has_partners TYPE BOOLEAN
  USING CASE LOWER(TRIM(has_partners))
    WHEN 'sim' THEN TRUE
    WHEN 'não' THEN FALSE
    WHEN 'nao' THEN FALSE
    ELSE NULL
  END;

-- monthly_revenue_2025 TEXT → NUMERIC
ALTER TABLE companies
  ALTER COLUMN monthly_revenue_2025 TYPE NUMERIC
  USING NULLIF(regexp_replace(monthly_revenue_2025, '[^0-9.]', '', 'g'), '')::NUMERIC;

-- projected_revenue_2026 TEXT → NUMERIC
ALTER TABLE companies
  ALTER COLUMN projected_revenue_2026 TYPE NUMERIC
  USING NULLIF(regexp_replace(projected_revenue_2026, '[^0-9.]', '', 'g'), '')::NUMERIC;

-- average_ticket TEXT → NUMERIC
ALTER TABLE companies
  ALTER COLUMN average_ticket TYPE NUMERIC
  USING NULLIF(regexp_replace(average_ticket, '[^0-9.]', '', 'g'), '')::NUMERIC;

-- ══ company_contacts ═══════════════════════════════════════════════════════════

-- birth_date TEXT → DATE
-- Handles: DD/MM/YYYY, DD/MM/YY, DD-MM-YY, DDMMYYYY, "DD de mês de YYYY",
--          "DD mês YYYY" (no "de"), "DD MM YYYY" (space-separated)
CREATE OR REPLACE FUNCTION pg_temp.parse_br_date(txt TEXT) RETURNS DATE AS $$
DECLARE
  m TEXT;
  yr TEXT;
  parts TEXT[];
  month_names TEXT[] := ARRAY[
    'janeiro','fevereiro','março','marco','abril','maio','junho',
    'julho','agosto','setembro','outubro','novembro','dezembro'
  ];
  month_nums TEXT[] := ARRAY[
    '01','02','03','03','04','05','06',
    '07','08','09','10','11','12'
  ];
  i INT;
BEGIN
  IF txt IS NULL OR TRIM(txt) = '' THEN RETURN NULL; END IF;
  txt := TRIM(txt);

  -- DD/MM/YYYY (4-digit year)
  IF txt ~ '^\d{2}/\d{2}/\d{4}$' THEN
    parts := string_to_array(txt, '/');
    RETURN (parts[3] || '-' || parts[2] || '-' || parts[1])::DATE;
  END IF;

  -- DD/MM/YY (2-digit year) — assume 19xx for birth dates
  IF txt ~ '^\d{2}/\d{2}/\d{2}$' THEN
    parts := string_to_array(txt, '/');
    yr := CASE WHEN parts[3]::INT > 30 THEN '19' ELSE '20' END || parts[3];
    RETURN (yr || '-' || parts[2] || '-' || parts[1])::DATE;
  END IF;

  -- DD-MM-YY (dashes, 2-digit year)
  IF txt ~ '^\d{2}-\d{2}-\d{2}$' THEN
    parts := string_to_array(txt, '-');
    yr := CASE WHEN parts[3]::INT > 30 THEN '19' ELSE '20' END || parts[3];
    RETURN (yr || '-' || parts[2] || '-' || parts[1])::DATE;
  END IF;

  -- DD-MM-YYYY (dashes, 4-digit year)
  IF txt ~ '^\d{2}-\d{2}-\d{4}$' THEN
    parts := string_to_array(txt, '-');
    RETURN (parts[3] || '-' || parts[2] || '-' || parts[1])::DATE;
  END IF;

  -- DDMMYYYY (8 digits)
  IF txt ~ '^\d{8}$' THEN
    RETURN (substr(txt,5,4) || '-' || substr(txt,3,2) || '-' || substr(txt,1,2))::DATE;
  END IF;

  -- DD MM YYYY (space-separated digits)
  IF txt ~ '^\d{2}\s+\d{2}\s+\d{4}$' THEN
    parts := regexp_split_to_array(txt, '\s+');
    RETURN (parts[3] || '-' || parts[2] || '-' || parts[1])::DATE;
  END IF;

  -- "DD de mês de YYYY" or "DD mês YYYY" (with or without "de")
  FOR i IN 1..array_length(month_names, 1) LOOP
    IF LOWER(txt) LIKE '%' || month_names[i] || '%' THEN
      -- Extract day (first number) and year (4-digit number)
      m := (regexp_match(txt, '(\d{1,2})'))[1];
      yr := (regexp_match(txt, '(\d{4})'))[1];
      IF m IS NOT NULL AND yr IS NOT NULL THEN
        RETURN (yr || '-' || month_nums[i] || '-' || LPAD(m, 2, '0'))::DATE;
      END IF;
    END IF;
  END LOOP;

  -- Last resort: try native cast
  BEGIN RETURN txt::DATE; EXCEPTION WHEN OTHERS THEN RETURN NULL; END;
END;
$$ LANGUAGE plpgsql;

ALTER TABLE company_contacts
  ALTER COLUMN birth_date TYPE DATE
  USING pg_temp.parse_br_date(birth_date);

-- marital_status TEXT → TEXT with CHECK (normalize values first)
UPDATE company_contacts SET marital_status = CASE LOWER(TRIM(marital_status))
  WHEN 'casado'         THEN 'casado'
  WHEN 'casada'         THEN 'casado'
  WHEN 'solteiro'       THEN 'solteiro'
  WHEN 'solteira'       THEN 'solteiro'
  WHEN 'divorciado'     THEN 'divorciado'
  WHEN 'divorciada'     THEN 'divorciado'
  WHEN 'separado'       THEN 'separado'
  WHEN 'separada'       THEN 'separado'
  WHEN 'viúvo'          THEN 'viuvo'
  WHEN 'viúva'          THEN 'viuvo'
  WHEN 'noivo'          THEN 'noivo'
  WHEN 'noiva'          THEN 'noivo'
  WHEN 'união estável'  THEN 'uniao_estavel'
  WHEN 'uniao estavel'  THEN 'uniao_estavel'
  WHEN 'divorciado/solteiro' THEN 'divorciado'
  WHEN 'divorciada/solteira' THEN 'divorciado'
  ELSE marital_status
END
WHERE marital_status IS NOT NULL;

ALTER TABLE company_contacts
  ADD CONSTRAINT chk_marital_status
  CHECK (marital_status IS NULL OR marital_status IN (
    'solteiro','casado','uniao_estavel','divorciado','separado','viuvo','noivo'
  ));

-- children TEXT → BOOLEAN
ALTER TABLE company_contacts
  ALTER COLUMN children TYPE BOOLEAN
  USING CASE
    WHEN children IS NULL THEN NULL
    WHEN LOWER(TRIM(children)) IN ('não', 'nao', 'no', 'nenhum') THEN FALSE
    ELSE TRUE
  END;
