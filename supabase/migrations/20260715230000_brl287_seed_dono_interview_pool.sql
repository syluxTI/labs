-- BRL-287: distribui as entrevistas do dono por carga entre as consultoras.
--
-- Popula core.cs_pool (vazia até aqui — o host era hardcoded na Renata nos
-- edges) com as consultoras visíveis na agenda do CORE: role 'consultant',
-- Google Calendar conectado e is_active_core = true. CS ficam de fora por
-- decisão de produto — entrevista do dono é trabalho de consultora.
--
-- A partir daqui a membership é gerida pelo painel admin (switch "disponível
-- para reuniões" grava cs_pool.active). Idempotente: re-rodar reativa quem
-- já está na pool.
INSERT INTO core.cs_pool (user_id, notes)
SELECT ur.user_id, 'BRL-287: pool de entrevistas do dono'
FROM public.user_roles ur
JOIN public.staff_profiles sp
  ON sp.id = ur.user_id AND sp.google_calendar_connected = true
JOIN shared.profiles p
  ON p.id = ur.user_id AND p.is_active_core = true
WHERE ur.role = 'consultant'
ON CONFLICT (user_id) DO UPDATE SET active = true;
