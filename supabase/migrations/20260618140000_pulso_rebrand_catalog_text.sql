-- Rebrand the Pulso catalog text from "Salus" to "Pulso".
--
-- salus.activity_definitions was backfilled from atlas (migration …120004),
-- which carried "Salus" wording into titles and AI system_prompts. The product
-- is now user-facing "Pulso", so rewrite that brand token in the catalog rows
-- (the prompts shape AI output for generic ia_na_pratica/revisor activities).
-- Only the capitalized brand word is touched; the technical schema/keys remain
-- `salus`. Idempotent (re-running finds nothing once rewritten). 0-row no-op
-- locally where the catalog is empty.

UPDATE salus.activity_definitions
SET title         = replace(title, 'Salus', 'Pulso'),
    system_prompt = replace(system_prompt, 'Salus', 'Pulso'),
    updated_at    = now()
WHERE title LIKE '%Salus%' OR system_prompt LIKE '%Salus%';
