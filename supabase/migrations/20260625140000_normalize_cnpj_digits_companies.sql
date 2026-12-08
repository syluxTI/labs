-- Normaliza shared.companies.cnpj para o formato canônico: só dígitos, 14 posições.
--
-- Complementa a constraint companies_cnpj_format_chk (migration 20260625130000),
-- que entrou NOT VALID para não bloquear dados legados. Aqui limpamos o que dá
-- pra limpar com segurança; o que não dá fica como está (decisão do produto).
--
-- Regra do UPDATE — só toca uma linha quando TODAS valem:
--   (a) tem caractere não-dígito a remover  → evita reescrever quem já está limpo
--   (b) ao remover a pontuação vira 14 dígitos → exclui os irrecuperáveis
--   (c) o valor normalizado não existe em outra linha → preserva o UNIQUE
--       companies_cnpj_key (não cria duplicata ao "desformatar")
--
-- Efeito esperado em prod (verificado read-only em 2026-06-25):
--   11 linhas normalizadas (formatadas → 14 dígitos)
--   220 já em 14 dígitos      → intocadas (sem (a))
--   3 irrecuperáveis          → ficam como estão (falham em (b)):
--        Clinica santa camila (42 díg.), Leala Gestão Remota (CPF),
--        Qualquer Enzo (teste de 10 díg.)
--   1 pulada por colisão      → fica como está (falha em (c)):
--        "Instituto de Cirurgia Bariátrica..." (ativo) colidiria com o
--        registro ICBARI inativo que já guarda 61134560000123 — são
--        duplicatas da mesma empresa, dedupe é decisão à parte.
--
-- Ver work-logs/junho/26-06-25/cnpjs-nao-formataveis.md. A constraint segue
-- NOT VALID: ainda há linhas fora do padrão (as 3 + a colisão), então um
-- VALIDATE CONSTRAINT só depois que essas forem tratadas manualmente.

UPDATE "shared"."companies" AS c
SET "cnpj" = regexp_replace(c."cnpj", '\D', '', 'g')
WHERE c."cnpj" IS NOT NULL
  AND c."cnpj" ~ '[^0-9]'
  AND regexp_replace(c."cnpj", '\D', '', 'g') ~ '^[0-9]{14}$'
  AND NOT EXISTS (
    SELECT 1
    FROM "shared"."companies" AS o
    WHERE o."id" <> c."id"
      AND regexp_replace(o."cnpj", '\D', '', 'g') = regexp_replace(c."cnpj", '\D', '', 'g')
  );
