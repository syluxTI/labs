-- Add 'core' to the product_name enum used by shared.product_access.
--
-- Kept in its own migration because ALTER TYPE ... ADD VALUE cannot be used
-- within the same transaction as the new value (see Phase 1 notes in
-- docs/architecture/database.md).

ALTER TYPE public.product_name ADD VALUE IF NOT EXISTS 'core';
