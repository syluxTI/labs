-- Enforça o formato de CNPJ em shared.companies — só dígitos, 14 posições.
--
-- Política de duas camadas (ver work-logs enforcement-validacao-cnpj-...):
-- o frontend (EditUsuarioDialog, Cadastro, register-company) já normaliza e
-- valida; este CHECK é a rede de segurança no banco que cobre admin, edge
-- functions e qualquer caminho futuro de uma vez.
--
-- IMPORTANTE: a constraint entra como NOT VALID de propósito — enforça
-- INSERTs e UPDATEs novos, mas NÃO valida as linhas já existentes. Há dados
-- legados que não viram um CNPJ de 14 dígitos e ficariam bloqueados num
-- VALIDATE (ver work-logs/junho/26-06-25/cnpjs-nao-formataveis.md):
--   - Clinica santa camila  → 42 dígitos (CNPJs concatenados)
--   - Leala Gestão Remota    → 784.175.972-04 (é um CPF)
--   - Qualquer Enzo          → 1212312312 (dado de teste)
--   + colisão de UNIQUE entre os 2 registros ICBARI (61134560000123)
-- A limpeza desses dados e o posterior `VALIDATE CONSTRAINT` ficam para uma
-- migration futura, depois das decisões de tratamento de cada linha.

ALTER TABLE "shared"."companies"
  ADD CONSTRAINT "companies_cnpj_format_chk"
  CHECK ("cnpj" IS NULL OR "cnpj" ~ '^[0-9]{14}$')
  NOT VALID;
