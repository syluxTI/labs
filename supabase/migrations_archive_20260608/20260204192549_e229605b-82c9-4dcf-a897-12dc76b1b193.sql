-- Inserir disponibilidade semanal para os 3 consultores (segunda a sexta:
-- 10h-12h e 14h-19h). Os IDs referenciam linhas em `consultants` que só
-- existem em produção; o INSERT é gated em uma CTE que só retorna linhas
-- quando o consultor já existe, então um stack local fresco simplesmente
-- não recebe disponibilidade — sem FK error.
WITH availability(consultant_id, day_of_week, start_time, end_time, is_active) AS (
  VALUES
    -- Consultor FP
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 1, '10:00'::time, '12:00'::time, true),
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 1, '14:00'::time, '19:00'::time, true),
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 2, '10:00'::time, '12:00'::time, true),
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 2, '14:00'::time, '19:00'::time, true),
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 3, '10:00'::time, '12:00'::time, true),
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 3, '14:00'::time, '19:00'::time, true),
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 4, '10:00'::time, '12:00'::time, true),
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 4, '14:00'::time, '19:00'::time, true),
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 5, '10:00'::time, '12:00'::time, true),
    ('79d8b6b2-3a40-45e0-b319-c33c90556542'::uuid, 5, '14:00'::time, '19:00'::time, true),
    -- Consultor RH
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 1, '10:00'::time, '12:00'::time, true),
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 1, '14:00'::time, '19:00'::time, true),
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 2, '10:00'::time, '12:00'::time, true),
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 2, '14:00'::time, '19:00'::time, true),
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 3, '10:00'::time, '12:00'::time, true),
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 3, '14:00'::time, '19:00'::time, true),
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 4, '10:00'::time, '12:00'::time, true),
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 4, '14:00'::time, '19:00'::time, true),
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 5, '10:00'::time, '12:00'::time, true),
    ('d2685c45-c28d-446f-b88d-8786293c488f'::uuid, 5, '14:00'::time, '19:00'::time, true),
    -- Consultor VP
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 1, '10:00'::time, '12:00'::time, true),
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 1, '14:00'::time, '19:00'::time, true),
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 2, '10:00'::time, '12:00'::time, true),
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 2, '14:00'::time, '19:00'::time, true),
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 3, '10:00'::time, '12:00'::time, true),
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 3, '14:00'::time, '19:00'::time, true),
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 4, '10:00'::time, '12:00'::time, true),
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 4, '14:00'::time, '19:00'::time, true),
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 5, '10:00'::time, '12:00'::time, true),
    ('1e341778-23cb-4fd3-aaab-f094ebb5cef8'::uuid, 5, '14:00'::time, '19:00'::time, true)
)
INSERT INTO consultant_availability (consultant_id, day_of_week, start_time, end_time, is_active)
SELECT a.consultant_id, a.day_of_week, a.start_time, a.end_time, a.is_active
  FROM availability a
 WHERE EXISTS (SELECT 1 FROM consultants c WHERE c.id = a.consultant_id);